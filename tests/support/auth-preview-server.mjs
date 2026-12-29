// Local-only browser regression fixture. It never contacts Supabase or creates real users.
import {createServer} from 'node:http';
const user={id:'00000000-0000-4000-8000-000000000001',email:'preview@example.test',app_metadata:{membership_plan:'Free'}};
const token='fixture.'+Buffer.from(JSON.stringify({app_metadata:user.app_metadata})).toString('base64url')+'.fixture';
const server=createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:5175');
 res.setHeader('Access-Control-Allow-Headers','authorization,apikey,content-type,prefer');
 res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,OPTIONS');
 res.setHeader('Content-Type','application/json');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 const path=new URL(req.url,'http://127.0.0.1:8787').pathname;
 if(path==='/auth/v1/token'){res.end(JSON.stringify({access_token:token,refresh_token:'local-preview-only',expires_at:Math.floor(Date.now()/1000)+3600,user}));return;}
 if(path==='/auth/v1/logout'){res.writeHead(503);res.end(JSON.stringify({message:'Simulated mobile network failure'}));return;}
 if(path==='/auth/v1/user'){res.end(JSON.stringify(user));return;}
 if(path==='/rest/v1/rpc/is_admin'){res.end('false');return;}
 if(path==='/rest/v1/rpc/daily_tracker_access'){res.end(JSON.stringify({allowed:false,paid:false,startedAt:null,expiresAt:null,serverNow:new Date().toISOString(),trialDays:5}));return;}
 if(path==='/rest/v1/user_settings'){res.end(JSON.stringify([{user_id:user.id,journal_preferences:{},preferences:{}}]));return;}
 res.end('[]');
});
server.listen(8787,'127.0.0.1',()=>process.stdout.write('Local auth preview ready on 127.0.0.1:8787; logout intentionally returns 503.\n'));
