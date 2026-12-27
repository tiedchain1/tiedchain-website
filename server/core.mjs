import {plans,events,dayKey} from '../lib/catalog.mjs';
import {contactAddress,contactDraft} from '../lib/contact.mjs';
import {randomBytes,createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
const publicFiles=new Set(['/login.js','/login.css','/assets/passage.webp','/assets/tiedchain-logo.jpg',
  '/assets/dm-sans-400Regular.woff','/assets/dm-sans-700Bold.woff','/assets/dm-sans-license.txt']);
const routes=new Set(['/','/account','/invoice-check','/forecasting-demo','/stock-recovery','/ai-solutions','/about','/supplier-comparison','/quotation','/plans','/usage']);
const token=()=>randomBytes(32).toString('hex');
const hash=s=>createHash('sha256').update(s).digest('hex');
const result=(data,status=200,headers={})=>Response.json(data,{status,headers});
const error=(reason,status=400)=>result({error:reason},status);
const now=()=>Math.floor(Date.now()/1000);
const validRole=role=>role==='merchant'||role==='student';
const safeId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const emailOf=v=>typeof v==='string' && v.length<=254 && /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[a-zA-Z]{2,}$/.test(v.trim())?v.trim().toLowerCase():'';
function secure(res,google){
  const headers=new Headers(res.headers);
  headers.set('Cache-Control','private, no-store');
  headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('X-Frame-Options','DENY');
  headers.set('X-Robots-Tag','noindex, nofollow');
  headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security','max-age=31536000');
  const g=google?' https://accounts.google.com':'';
  headers.set('Content-Security-Policy',[
   "default-src 'self'","base-uri 'none'","form-action 'self'","object-src 'none'","frame-ancestors 'none'",
   "script-src 'self'"+g,"style-src 'self' 'unsafe-inline'"+g,"worker-src 'self' blob:",
   "img-src 'self' data: blob:","font-src 'self' data: blob:","connect-src 'self' blob:"+g,"frame-src 'self'"+g
  ].join('; '));
  return new Response(res.body,{status:res.status,headers});
}
async function smallBody(request){
  if(Number(request.headers.get('Content-Length'))>12000)return null;
  const reader=request.body?.getReader();
  if(!reader)return null;
  let length=0,bytes=[];
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    length+=value.byteLength;
    if(length>12000){await reader.cancel();return null}
    bytes.push(value);
  }
  try{
    const raw=Buffer.concat(bytes).toString('utf8');
    const body=JSON.parse(raw);
    return body&&typeof body==='object'&&!Array.isArray(body)?body:null;
  }catch{return null}
}
function cookieValue(req,key){
  const c=req.headers.get('Cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(key+'='));
  const v=c?.slice(key.length+1);
  return safeId(v)?v:null;
}
export function createHandler({verifyGoogle,emailAuth}){
  const name='__Host-tc_session';
  const cookie=(v,age)=>({'Set-Cookie':name+'='+v+'; Max-Age='+age+'; HttpOnly; SameSite=Lax; Path=/; Secure'});
  return async function handle(request,env){
    const db=env.DB;
    const url=new URL(request.url);
    const path=url.pathname;
    const method=request.method;
    const googleId=env.AUTH_METHOD==='google'&&/^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID||'')?env.GOOGLE_CLIENT_ID:null;
    const firebaseKey=typeof env.FIREBASE_API_KEY==='string'&&/^[A-Za-z0-9_-]{20,128}$/.test(env.FIREBASE_API_KEY)?env.FIREBASE_API_KEY:null;
    const firebaseProject=typeof env.FIREBASE_PROJECT_ID==='string'&&/^[a-z][a-z0-9-]{4,29}$/.test(env.FIREBASE_PROJECT_ID)?env.FIREBASE_PROJECT_ID:null;
    const emailEnabled=!!(firebaseKey&&firebaseProject&&emailAuth);
    const contactMode=(typeof env.CONTACT_EMAIL?.send==='function'&&emailOf(env.EMAIL_FROM)?'send':'draft');
    const allowed=email=>env.ACCESS_MODE==='members'||(env.ACCESS_MODE==='invite'&&
      (env.INVITED_EMAILS||'').split(',').some(s=>s.trim().toLowerCase()===email.toLowerCase()));
    const cookieToken=cookieValue(request,name);
    const sid=cookieToken?hash(cookieToken):null;
    const sql=(q,...args)=>args.length?db.prepare(q).bind(...args):db.prepare(q);
    const metrics=env.PREVIEW_METRICS==='enabled';
    const owner=user=>metrics&&(!!env.METRICS_OWNER&&user.email===emailOf(env.METRICS_OWNER));
    const counter=event=>sql('INSERT INTO tc_activity(day,event,total) VALUES(?,?,1) ON CONFLICT(day,event) DO UPDATE SET total=total+1',dayKey(),event);
    const lookup=async()=>{
      if(!sid)return null;
      const user=await sql("SELECT a.uid, a.email, a.role, s.expires, (SELECT plan FROM tc_demo_plans WHERE uid=a.uid) AS plan, substr(a.federated_id,1,instr(a.federated_id,':')-1) AS provider FROM tc_sessions s JOIN tc_accounts a ON s.uid=a.uid WHERE s.id_hash=? AND s.expires>?",sid,now()).first();
      return (user?.provider==='google'||(emailEnabled&&user?.provider==='firebase'))&&allowed(user.email)?user:null;
    };
    const close=async()=>{if(sid)await sql('DELETE FROM tc_sessions WHERE id_hash=?',sid).run()};
    const signIn=async(user,provider)=>{
      const s=token(),life=provider==='firebase'?3600:8*3600;
      const batch=[sql('DELETE FROM tc_sessions WHERE expires<=? OR id_hash=?',now(),sid||'-'),
        sql('INSERT INTO tc_sessions(id_hash,uid,expires) SELECT ?,uid,? FROM tc_accounts WHERE uid=? AND password IS ?',hash(s),now()+life,user.uid,user.password??null)];
      const [,insert]=await db.batch(batch);
      if(!insert.meta?.changes)return error('sign_in',401);
      if(metrics&&user.role)try{await counter('visits').run()}catch{}
      return result({ok:true,choose:!user.role},200,cookie(s,life));
    };
    async function limit(group,key,max,seconds){
      const t=now();
      const entry=await sql('INSERT INTO tc_limits(key_hash,used,expires) VALUES(?,1,?) ON CONFLICT(key_hash) DO UPDATE SET used=CASE WHEN expires<=? THEN 1 ELSE used+1 END, expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING used',
        hash(group+'|'+key),t+seconds,t,t).first();
      return entry.used<=max;
    }
    const clean=()=>db.batch([sql('DELETE FROM tc_challenges WHERE expires<=?',now()),
      sql('DELETE FROM tc_limits WHERE expires<=?',now()),sql('DELETE FROM tc_sessions WHERE expires<=?',now())]);
    const client=request.headers.get('CF-Connecting-IP')||'local';
    async function federated(provider,subject,rawEmail){
      const email=emailOf(rawEmail);
      if(!email||typeof subject!=='string'||!subject||subject.length>255)return error('identity',401);
      if(!allowed(email))return error('invite',403);
      const id=provider+':'+subject;
      let user=await sql('SELECT * FROM tc_accounts WHERE federated_id=?',id).first();
      if(!user){
        const uid=crypto.randomUUID();
        const r=await sql('INSERT OR IGNORE INTO tc_accounts(uid,email,federated_id,created) VALUES(?,?,?,?)',uid,email,id,now()).run();
        if(!r.meta?.changes)return error('original',409);
        user={uid};
      }else if(user.email!==email)return error('original',409);
      return signIn(user,provider);
    }
    async function route(){
      const reading=method==='GET'||method==='HEAD';
      if(reading&&env.APP_ORIGIN==='https://tiedchain.com'&&
         ['tiedchain.com','www.tiedchain.com','tiedchain-website.tiedchain1.workers.dev'].includes(url.host)&&
         (url.origin!==env.APP_ORIGIN||path==='/ai-solutions.html'||path==='/index.html')){
        const target=new URL(env.APP_ORIGIN);
        target.pathname=path==='/ai-solutions.html'?'/ai-solutions':path==='/index.html'?'/':path;
        target.search=url.search;
        return Response.redirect(target.href,308);
      }
      if(url.protocol!=='https:'||env.APP_ORIGIN!==url.origin)return error('not_configured',503);
      if(method==='GET'||method==='HEAD'){
        if(path==='/privacy'||path==='/privacy/')return env.ASSETS.fetch(new Request(new URL('/privacy.html',url.origin),{method}));
        // Public HTML contains only the sign-in bundle. Each workspace file is gated below.
        if(routes.has(path)||routes.has(path.replace(/\/$/,''))||path==='/index.html'||publicFiles.has(path)){
          const source=new URL(publicFiles.has(path)?path:'/index.html',url.origin);
          return env.ASSETS.fetch(new Request(source,{method}));
        }
        if(!db||!googleId)return error('not_configured',503);
        const visitor=await lookup();
        if(path==='/api/start')return result({visitor:visitor?{...visitor,metrics,owner:owner(visitor),contactMode}:null,local:false,googleId,emailEnabled,appleEnabled:false,mail:false});
        if(!visitor||!validRole(visitor.role))return error('sign_in',401);
        if(path==='/api/usage'){
          if(!owner(visitor))return error('not_found',404);
          const stamp=new Date(dayKey()+'T12:00:00Z');
          stamp.setUTCDate(stamp.getUTCDate()-29);
          const since=dayKey(stamp);
          const {results}=await sql('SELECT day,event,total FROM tc_activity WHERE day>=? ORDER BY day DESC,event',since).all();
          return result({counts:results});
        }
        if(!/^\/(?:workspace\.(?:js|css)|(?:assets|sample|pdfjs)\/[a-zA-Z0-9_./-]+)$/.test(path) || path.includes('..'))return error('not_found',404);
        return env.ASSETS.fetch(new Request(new URL(path,url.origin),{method}));
      }
      if(method!=='POST'||!path.startsWith('/api/'))return error('method',405);
      if(!['/api/google/start','/api/google','/api/email/register','/api/email/login','/api/email/resend','/api/email/reset','/api/contact','/api/event','/api/plan','/api/profile','/api/logout'].includes(path))return error('not_found',404);
      if(request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site'||
         request.headers.get('X-TiedChain')!=='1'||request.headers.get('Content-Type')?.split(';')[0]!=='application/json')
        return error('invalid_origin',403);
      if(!db||!googleId)return error('not_configured',503);
      const body=await smallBody(request);
      if(!body)return error('invalid');
      if(path==='/api/logout'){
        await close();
        return result({ok:true},200,cookie('',0));
      }
      if(path==='/api/contact'){
        const user=await lookup();
        if(!user||!validRole(user.role))return error('sign_in',401);
        if(body.uid!==user.uid)return error('session_changed',403);
        if(contactMode!=='send')return error('no_mail',503);
        if(Object.keys(body).sort().join(',')!=='company,message,topic,uid')return error('invalid');
        const replyTo=emailOf(user.email);
        const draft=contactDraft(body,replyTo);
        if(!draft)return error('invalid');
        if(!await limit('contact-ip',client,20,900)||!await limit('contact-user',user.uid,4,900))return error('rate',429);
        // The atomic limiter keeps only a short-lived digest. Never retry a send automatically.
        if(!await limit('contact-repeat',JSON.stringify([user.uid,draft.subject,draft.text]),1,60))
          return error('contact_duplicate',409);
        try{
          const response=await env.CONTACT_EMAIL.send({
            from:emailOf(env.EMAIL_FROM),to:contactAddress,replyTo,subject:draft.subject,text:draft.text
          });
          if(typeof response?.messageId!=='string'||!response.messageId.trim())return error('contact_unknown',502);
        }catch{return error('contact_unknown',502)}
        return result({accepted:true});
      }
      if(path==='/api/event'||path==='/api/plan'){
        const user=await lookup();
        if(!user||!validRole(user.role))return error('sign_in',401);
        if(path==='/api/event'){
          if(!metrics)return error('not_found',404);
          if(Object.keys(body).length!==1||typeof body.event!=='string'||!Object.hasOwn(events,body.event)||['visits','activate','cancel'].includes(body.event))return error('invalid');
          if(!await limit('metrics',sid,300,600))return error('rate',429);
          await counter(body.event).run();
          return result({ok:true});
        }
        if(body.uid!==user.uid)return error('session_changed',403);
        if(Object.keys(body).length!==2||!Object.hasOwn(body,'plan')||
           !(body.plan===null||plans.some(p=>p.id===body.plan)))return error('invalid');
        if(!await limit('plans',user.uid,50,600))return error('rate',429);
        if(user.plan!==body.plan){
          const change=body.plan===null?sql('DELETE FROM tc_demo_plans WHERE uid=?',user.uid):
            sql('INSERT INTO tc_demo_plans(uid,plan) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET plan=excluded.plan',user.uid,body.plan);
          await db.batch([change,...(metrics?[counter(body.plan?'activate':'cancel')]:[])]);
        }
        return result({plan:body.plan,simulated:true,chargedCents:0});
      }
      if(path==='/api/profile'){
        const user=await lookup();
        if(!user)return error('sign_in',401);
        if(body.uid!==user.uid)return error('session_changed',403);
        if(Object.keys(body).sort().join(',')!=='role,uid'||!validRole(body.role))return error('invalid_role');
        await sql('UPDATE tc_accounts SET role=? WHERE uid=?',body.role,user.uid).run();
        if(metrics&&!user.role)try{await counter('visits').run()}catch{}
        return result({ok:true});
      }
      if(path.startsWith('/api/email/')){
        if(!emailEnabled)return error('not_found',404);
        const action=path.split('/').pop();
        const keys=Object.keys(body).sort().join(',');
        const email=emailOf(body.email);
        if(!email||keys!==(action==='reset'?'email':'email,password'))return error('invalid');
        if(!allowed(email))return error('invite',403);
        if(action!=='reset'&&(typeof body.password!=='string'||body.password.length>128||
           (action==='register'?body.password.length<6:body.password.length<1)))return error('password');
        // Limit attempts before contacting the identity provider. No password or token is persisted.
        const mailAction=action==='reset'||action==='resend'||action==='register';
        if(!await limit('email-ip',client,35,900)||!await limit(mailAction?'email-send':'email-login',email,mailAction?5:12,900))
          return error('rate',429);
        try{
          const identity=await emailAuth(action,{email,password:body.password,key:firebaseKey,project:firebaseProject,origin:env.APP_ORIGIN});
          if(action==='login')return federated('firebase',identity.subject,identity.email);
          return result({sent:identity.sent===true});
        }catch(e){
          if(e.code==='EMAIL_NOT_VERIFIED')return error('email_unverified',403);
          if(e.code==='EMAIL_EXISTS')return error('email_exists',409);
          if(e.code==='WEAK_PASSWORD'||e.code==='PASSWORD_DOES_NOT_MEET_REQUIREMENTS')return error('password');
          if(e.code==='TOO_MANY_ATTEMPTS_TRY_LATER'||e.code==='QUOTA_EXCEEDED')return error('rate',429);
          if(['INVALID_LOGIN_CREDENTIALS','INVALID_PASSWORD','EMAIL_NOT_FOUND','USER_DISABLED','INVALID_EMAIL'].includes(e.code))return error('credentials',401);
          if(['API_KEY_INVALID','INVALID_API_KEY','CONSUMER_INVALID'].includes(e.code))return error('email_setup_key',503);
          if(['API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED','PROVIDER_FORBIDDEN'].includes(e.code))return error('email_setup_restricted',503);
          if(['SERVICE_DISABLED','CONFIGURATION_NOT_FOUND','PROJECT_NOT_FOUND','OPERATION_NOT_ALLOWED','ADMIN_ONLY_OPERATION','MISSING_RECAPTCHA_TOKEN','INVALID_RECAPTCHA_TOKEN','RECAPTCHA_NOT_ENABLED'].includes(e.code))return error('email_setup_provider',503);
          if(['INVALID_CONTINUE_URI','UNAUTHORIZED_DOMAIN'].includes(e.code))return error('email_setup_link',503);
          if(e.code==='PROVIDER_NETWORK')return error('email_provider_network',503);
          if(e.code==='PROVIDER_RESPONSE'||e.code==='UNAVAILABLE')return error('email_provider_response',503);
          return error('email_unavailable',503);
        }
      }
      if(!await limit('client',client,55,600))return error('rate',429);
      if(path==='/api/google/start'&&googleId){
        if(Object.keys(body).length)return error('invalid');
        await clean();
        const nonce=token();
        await sql('INSERT INTO tc_challenges(id_hash,kind,email,code_hash,expires) VALUES(?,?,?,?,?)',hash(nonce),'google',hash(nonce),'',now()+600).run();
        return result({nonce});
      }
      if(path==='/api/google'&&googleId){
        const {nonce,credential}=body;
        if(!safeId(nonce)||typeof credential!=='string')return error('google',401);
        const spent=await sql("DELETE FROM tc_challenges WHERE id_hash=? AND expires>? AND kind='google' RETURNING id_hash",hash(nonce),now()).first();
        if(!spent)return error('google',401);
        let id;
        try{id=await verifyGoogle(credential,googleId,nonce)}catch{return error('google',401)}
        return federated('google',id.googleId,id.email);
      }
      return error('not_found',404);
    }
    try{return secure(await route(),googleId)}
    catch{return secure(error('unavailable',503),googleId)}
  }
}
