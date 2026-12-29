/** End this browser session immediately, even when remote revocation is unavailable. */
export function signOutLocally<T>(session:T|null,clear:()=>void,notify:()=>void,revoke:(session:T,signal:AbortSignal)=>Promise<unknown>,timeoutMs=8000):Promise<void> {
 clear();
 notify();
 if(!session)return Promise.resolve();
 const controller=new AbortController();
 let timer:ReturnType<typeof setTimeout>;
 const timeout=new Promise<void>(resolve=>{timer=setTimeout(()=>{controller.abort();resolve();},timeoutMs);});
 return Promise.race([Promise.resolve().then(()=>revoke(session,controller.signal)),timeout])
  .then(()=>{},()=>{})
  .finally(()=>clearTimeout(timer));
}
