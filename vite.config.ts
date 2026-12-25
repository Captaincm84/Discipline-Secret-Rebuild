import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { marketHealth } from "./server/market-health.mjs";
import { readDailyReports } from "./server/daily-reports.mjs";
import { fetchFedNews } from "./server/fed-news.mjs";
import { fetchEcbRates } from "./server/ecb-rates.mjs";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig(({mode})=>({
  plugins: [react(), tailwindcss(), {
    name:"local-market-health",
    configureServer(server) {
      const env=loadEnv(mode,rootDir,"VITE_");
      server.middlewares.use("/api/market-health",async(req,res)=>{
        if (req.method!=="GET") { res.statusCode=405; res.end(); return; }
        try {
          const report=await marketHealth(fetch,env);
          res.setHeader("Content-Type","application/json");
          res.end(JSON.stringify(report));
        } catch { res.statusCode=502; res.end(); }
      });
      server.middlewares.use("/api/market-reports",async(req,res)=>{
        if (req.method!=="GET") { res.statusCode=405; res.end(); return; }
        try {
          const rows=await readDailyReports(fetch,env);
          res.setHeader("Content-Type","application/json"); res.end(JSON.stringify({rows}));
        } catch { res.statusCode=503; res.end(); }
      });
      server.middlewares.use("/api/market-news",async(req,res)=>{
        if (req.method!=="GET") { res.statusCode=405; res.end(); return; }
        try {
          const items=await fetchFedNews();
          res.setHeader("Content-Type","application/json");res.end(JSON.stringify({items,checkedAt:new Date().toISOString()}));
        } catch { res.statusCode=502;res.end(); }
      });
      server.middlewares.use("/api/fx-rates",async(req,res)=>{
        if (req.method!=="GET") {res.statusCode=405;res.end();return;}
        try {
          const data=await fetchEcbRates();
          res.setHeader("Content-Type","application/json");res.end(JSON.stringify(data));
        } catch {res.statusCode=502;res.end();}
      });
    }
  }],
  resolve: { alias: { "@": resolve(rootDir, "src") } },
}));
