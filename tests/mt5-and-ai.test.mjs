import { test } from "node:test";
import assert from "node:assert/strict";
import { startSerialPolling } from "../src/lib/mt5-polling.ts";
import handler from "../api/ai-analysis.js";

test("poller skips overlapping ticks, uses selected interval and stops", async () => {
  let scheduled, result, count = 0, cleared = false;
  const stop = startSerialPolling(() => { count++; return new Promise(resolve => { result = resolve; }); },
    30000, (callback, interval) => { assert.equal(interval, 30000); scheduled = callback; return 8; },
    timer => { assert.equal(timer, 8); cleared = true; });
  assert.equal(count, 1);
  scheduled(); scheduled(); assert.equal(count, 1);
  result(); await new Promise(resolve => setImmediate(resolve));
  scheduled(); assert.equal(count, 2);
  stop(); result(); await new Promise(resolve => setImmediate(resolve));
  scheduled(); assert.equal(count, 2); assert.equal(cleared, true);
});

const reply = () => ({ code: null, body: null, setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
test("provider readiness checks the key and model without sharing trades or requesting a completion", async () => {
  Object.assign(process.env, { SUPABASE_URL:"https://example.invalid", SUPABASE_ANON_KEY:"anon-test", OPENROUTER_API_KEY:"test-secret", OPENROUTER_MODEL:"test/model" });
  const original = globalThis.fetch, calls = [];
  globalThis.fetch = async (address, init) => {
    const url = new URL(address); calls.push(url.pathname);
    const out = value=>new Response(JSON.stringify(value), {status:200});
    if (url.pathname === "/auth/v1/user") return out({id:"u1"});
    if (url.pathname.endsWith("/rpc/can_use_ai_analysis")) return out(true);
    if (url.pathname.endsWith("/rpc/read_analysis_cache")) return out({});
    if (url.pathname === "/api/v1/key") { assert.equal(init.headers.Authorization,"Bearer test-secret"); return out({data:{}}); }
    if (url.pathname === "/api/v1/models") return out({data:[{id:"test/model"}]});
    throw Error("Unexpected request");
  };
  try {
    const res=reply();
    await handler({method:"GET",headers:{authorization:"Bearer test"},query:{accountId:"12345678-1234-1234-1234-123456789abc",checkProvider:"1"}},res);
    assert.equal(res.body.providerStatus,"ready");
    assert.ok(!calls.includes("/api/v1/chat/completions") && !calls.includes("/rest/v1/trades"));
    assert.ok(!JSON.stringify(res.body).includes("test-secret"));
  } finally {
    globalThis.fetch=original;
    for (const key of ["SUPABASE_URL","SUPABASE_ANON_KEY","OPENROUTER_API_KEY","OPENROUTER_MODEL"]) delete process.env[key];
  }
});
test("AI authenticates and scopes both data queries; only allowed snapshot fields sent", async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://example.invalid", SUPABASE_ANON_KEY: "anon-test", OPENROUTER_API_KEY: "test-secret", OPENROUTER_MODEL: "test/model" });
  const original = globalThis.fetch;
  let external = 0;
  globalThis.fetch = async (address, init) => {
    const url = new URL(address);
    const out = value => new Response(JSON.stringify(value), { status: 200 });
    if (url.pathname === "/auth/v1/user") return out({ id: "u1" });
    if (url.pathname.endsWith("/rpc/can_use_ai_analysis")) return out(true);
    if (url.pathname.endsWith("/api_connections")) {
      assert.equal(url.searchParams.get("user_id"), "eq.u1");
      assert.equal(url.searchParams.get("id"), "eq.12345678-1234-1234-1234-123456789abc");
      return out([{ account_label: "100:Test", current_balance: 100, mt5_snapshot: { positions: [{ symbol: "TEST", volume: 1, password: "do-not-send" }] } }]);
    }
    if (url.pathname.endsWith("/trades")) { assert.equal(url.searchParams.get("user_id"), "eq.u1"); assert.equal(url.searchParams.get("mt5_account_label"), "eq.100:Test"); return out([{ symbol: "TEST", pnl: 1 }]); }
    if (url.pathname.endsWith("/rpc/claim_ai_analysis")) return out(true);
    if (url.pathname.endsWith("/rpc/save_analysis_cache")) return out(true);
    if (url.hostname === "openrouter.ai") {
      external++;
      const request = JSON.parse(init.body);
      assert.equal(request.model, "test/model");
      assert.equal(request.provider.zdr, true);
      assert.equal(request.provider.data_collection, "deny");
      assert.ok(!init.body.includes("do-not-send"));
      assert.ok(!init.body.includes("test-secret"));
      return out({ model: "test/model", choices: [{ message: { content: "Mock analysis" } }] });
    }
    throw new Error("Unexpected request");
  };
  try {
    const unauth = reply();
    await handler({ method: "POST", headers: {}, body: { consent: true, question: "", accountId: "12345678-1234-1234-1234-123456789abc" } }, unauth);
    assert.equal(unauth.code, 401);
    const rejected = reply();
    await handler({ method: "POST", headers: { authorization: "Bearer test" }, body: { consent: false, question: "" } }, rejected);
    assert.equal(rejected.code, 400);
    const success = reply();
    await handler({ method: "POST", headers: { authorization: "Bearer test" }, body: { consent: true, question: "", accountId: "12345678-1234-1234-1234-123456789abc" } }, success);
    assert.equal(success.code, 200); assert.equal(success.body.analysis, "Mock analysis"); assert.equal(external, 1);
  } finally {
    globalThis.fetch = original;
    for (const key of ["SUPABASE_URL","SUPABASE_ANON_KEY","OPENROUTER_API_KEY","OPENROUTER_MODEL"]) delete process.env[key];
  }
});

test("AI membership status and analysis are fail-closed; revoked membership does not call OpenRouter", async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://example.invalid", SUPABASE_ANON_KEY: "anon-test", OPENROUTER_API_KEY: "test-secret", OPENROUTER_MODEL: "test/model" });
  const original = globalThis.fetch;
  let permitted = false, unavailable = false, revokedDuringClaim = false, dataReads = 0;
  globalThis.fetch = async address => {
    const url = new URL(address);
    const out = value => new Response(JSON.stringify(value), { status: 200 });
    if (url.pathname === "/auth/v1/user") return out({ id: "u1" });
    if (url.pathname.endsWith("/rpc/can_use_ai_analysis")) return unavailable ? new Response("", { status: 503 }) : out(permitted);
    if (url.pathname.endsWith("/api_connections")) { dataReads++; return out([{ status: "connected", account_label: "100:Test" }]); }
    if (url.pathname.endsWith("/trades")) { dataReads++; return out([]); }
    if (url.pathname.endsWith("/rpc/claim_ai_analysis") && revokedDuringClaim) { permitted = false; return out(false); }
    assert.fail("Denied requests must never reach OpenRouter");
  };
  const call = async method => {
    const res = reply();
    await handler({ method, headers: { authorization: "Bearer test" }, body: { consent: true, question: "", accountId: "12345678-1234-1234-1234-123456789abc" } }, res);
    return res;
  };
  try {
    assert.deepEqual((await call("GET")).body, { allowed: false });
    const denied = await call("POST");
    assert.equal(denied.code, 403);
    assert.equal(denied.body.code, "ELITE_REQUIRED");
    assert.match(denied.body.error, /Upgrade to Elite/);
    assert.equal(dataReads, 0);
    unavailable = true;
    assert.equal((await call("GET")).code, 503);
    assert.equal((await call("POST")).code, 503);
    assert.equal(dataReads, 0);
    unavailable = false; permitted = true;
    assert.deepEqual((await call("GET")).body, { allowed: true });
    revokedDuringClaim = true;
    assert.equal((await call("POST")).code, 403);
    assert.deepEqual((await call("GET")).body, { allowed: false });
  } finally {
    globalThis.fetch = original;
    for (const key of ["SUPABASE_URL","SUPABASE_ANON_KEY","OPENROUTER_API_KEY","OPENROUTER_MODEL"]) delete process.env[key];
  }
});

test("AI rejects foreign account IDs and invalid model config before sending data", async () => {
  Object.assign(process.env, { SUPABASE_URL: "https://example.invalid", SUPABASE_ANON_KEY: "anon-test", OPENROUTER_API_KEY: "test-secret", OPENROUTER_MODEL: "test/model" });
  const original = globalThis.fetch;
  let reads = 0;
  globalThis.fetch = async address => {
    const url = new URL(address);
    const out = value => new Response(JSON.stringify(value), { status: 200 });
    if (url.pathname === "/auth/v1/user") return out({ id: "u1" });
    if (url.pathname.endsWith("/rpc/can_use_ai_analysis")) return out(true);
    if (url.pathname.endsWith("/api_connections")) {
      reads++;
      assert.equal(url.searchParams.get("user_id"), "eq.u1");
      return out([]); // No matching account belongs to this user.
    }
    assert.fail("Must not read trades or contact the model for unavailable accounts");
  };
  try {
    const call = async () => {
      const res = reply();
      await handler({ method: "POST", headers: { authorization: "Bearer test" }, body: { consent: true, question: "", accountId: "12345678-1234-1234-1234-123456789abc" } }, res);
      return res;
    };
    assert.equal((await call()).code, 409);
    process.env.OPENROUTER_MODEL = "sk-test-secret";
    const invalid = await call();
    assert.equal(invalid.code, 503);
    assert.match(invalid.body.error, /model ID/);
    assert.ok(!invalid.body.error.includes("sk-test-secret"));
    assert.equal(reads, 1);
  } finally {
    globalThis.fetch = original;
    for (const key of ["SUPABASE_URL","SUPABASE_ANON_KEY","OPENROUTER_API_KEY","OPENROUTER_MODEL"]) delete process.env[key];
  }
});

test("12-hour cooldown returns saved selected-account analysis without OpenRouter", async () => {
 const original=globalThis.fetch;
 Object.assign(process.env,{SUPABASE_URL:"https://example.invalid",SUPABASE_ANON_KEY:"anon-test",OPENROUTER_API_KEY:"test-secret",OPENROUTER_MODEL:"test/model"});
 const accountId="12345678-1234-1234-1234-123456789abc";
 const cached={analysis:"Saved review",model:"test/model",generatedAt:"2026-12-22T00:00:00Z"};
 let aiCalls=0;
 globalThis.fetch=async(address,init)=>{
  const u=new URL(address);const out=value=>new Response(JSON.stringify(value),{status:200});
  if(u.pathname==="/auth/v1/user")return out({id:"u1"});
  if(u.pathname.endsWith("/rpc/can_use_ai_analysis"))return out(true);
  if(u.pathname.endsWith("/api_connections"))return out([{account_label:"100:Test"}]);
  if(u.pathname.endsWith("/trades"))return out([]);
  if(u.pathname.endsWith("/rpc/claim_ai_analysis"))return out(false);
  if(u.pathname.endsWith("/rpc/read_analysis_cache")){assert.equal(JSON.parse(init.body).p_account,accountId);return out({result:cached,nextAt:"2026-12-22T12:00:00Z"});}
  if(u.hostname==="openrouter.ai")aiCalls++;
  throw Error("Unexpected request");
 };
 try{
  const get=reply();await handler({method:"GET",headers:{authorization:"Bearer test"},query:{accountId}},get);
  assert.equal(get.body.result.analysis,"Saved review");
  const post=reply();await handler({method:"POST",headers:{authorization:"Bearer test"},body:{question:"",consent:true,accountId}},post);
  assert.equal(post.code,200);assert.equal(post.body.cached,true);assert.equal(post.body.analysis,"Saved review");assert.equal(aiCalls,0);
 }finally{globalThis.fetch=original;for(const key of ["SUPABASE_URL","SUPABASE_ANON_KEY","OPENROUTER_API_KEY","OPENROUTER_MODEL"])delete process.env[key];}
});
