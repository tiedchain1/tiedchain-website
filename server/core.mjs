import {plans,events,dayKey} from '../lib/catalog.mjs';
import {contactAddress,contactDraft} from '../lib/contact.mjs';
import {randomBytes,createHash} from 'node:crypto';
import {Buffer} from 'node:buffer';
const publicFiles=new Set(['/login.js','/login.css','/marketing.css','/marketing-video.js','/intro-player.css','/demo.js','/assets/distribution-sm.webp','/assets/passage.webp','/assets/tiedchain-logo.jpg','/assets/discover-tiedchain.jpg','/assets/tutorials/demand-forecast.jpg','/assets/tutorials/stock-recovery.jpg',
  '/assets/dm-sans-400Regular.woff','/assets/dm-sans-700Bold.woff','/assets/dm-sans-license.txt']);
const publicVideoPaths=new Set(['/assets/discover-tiedchain.mp4','/assets/tutorials/demand-forecast.mp4','/assets/tutorials/stock-recovery.mp4']);
const routes=new Set(['/','/account','/invoice-check','/forecasting-demo','/stock-recovery','/ai-solutions','/about','/supplier-comparison','/quotation','/tutorials','/plans','/usage']);
// Public marketing content is intentionally separate from authenticated workspace files.
const marketingPages=new Map([
  ['/tools/demand-forecasting','/marketing/demand-forecasting.html'],
  ['/tools/stock-recovery','/marketing/stock-recovery.html'],
  ['/tools/invoice-analysis','/marketing/invoice-analysis.html'],
  ['/tools/supplier-price-comparison','/marketing/supplier-price-comparison.html'],
  ['/tools/quotation-generator','/marketing/quotation-generator.html']
]);
const token=()=>randomBytes(32).toString('hex');
const hash=s=>createHash('sha256').update(s).digest('hex');
const result=(data,status=200,headers={})=>Response.json(data,{status,headers});
const error=(reason,status=400)=>result({error:reason},status);
const now=()=>Math.floor(Date.now()/1000);
const validRole=role=>role==='merchant'||role==='student';
const safeId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const emailOf=v=>typeof v==='string' && v.length<=254 && /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[a-zA-Z]{2,}$/.test(v.trim())?v.trim().toLowerCase():'';
// The Assets binding can ignore Range and send the full MP4. Construct exact
// single-range responses when that happens, so the browser can seek immediately.
async function publicVideo(request,assets,path){
  if(!publicVideoPaths.has(path))return error('not_found',404);
  const url=new URL(path,request.url);
  const head=request.method==='HEAD';
  const source=await assets.fetch(new Request(url,{method:request.method}));
  if(source.status!==200)return source;
  const headers=new Headers(source.headers);
  headers.set('Accept-Ranges','bytes');
  const range=request.headers.get('Range');
  const validator=request.headers.get('If-Range');
  const etag=headers.get('ETag');
  const lastModified=headers.get('Last-Modified');
  const matchesValidator=!validator||(etag&&!etag.startsWith('W/')&&validator===etag)||
    (lastModified&&Number.isFinite(Date.parse(validator))&&Date.parse(lastModified)<=Date.parse(validator));
  const parts=range?.match(/^bytes=(\d*)-(\d*)$/i);
  if(head||!parts||(!parts[1]&&!parts[2])||!matchesValidator)
    return new Response(head?null:source.body,{status:200,headers});
  // Only the three explicitly allowlisted public videos can reach this path.
  const data=new Uint8Array(await source.arrayBuffer());
  const total=data.byteLength;
  let first=parts[1]?Number(parts[1]):Math.max(0,total-Number(parts[2]));
  let last=parts[1]&&parts[2]?Math.min(Number(parts[2]),total-1):total-1;
  headers.delete('Content-Encoding');
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||first>=total||last<first){
    headers.set('Content-Range',`bytes */${total}`);
    headers.set('Content-Length','0');
    return new Response(null,{status:416,headers});
  }
  headers.set('Content-Range',`bytes ${first}-${last}/${total}`);
  headers.set('Content-Length',String(last-first+1));
  return new Response(data.subarray(first,last+1),{status:206,headers});
}
function secure(res,google,emailEnabled,indexable=false){
  const headers=new Headers(res.headers);
  headers.set('Cache-Control','private, no-store');
  headers.set('Referrer-Policy','strict-origin-when-cross-origin');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('X-Frame-Options','DENY');
  headers.set('X-Robots-Tag',indexable&&res.status===200?'index, follow':'noindex, nofollow');
  headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security','max-age=31536000');
  const g=google?' https://accounts.google.com':'';
  const firebase=emailEnabled?' https://identitytoolkit.googleapis.com':'';
  headers.set('Content-Security-Policy',[
   "default-src 'self'","base-uri 'none'","form-action 'self'","object-src 'none'","frame-ancestors 'none'",
   "script-src 'self'"+g,"style-src 'self' 'unsafe-inline'"+g,"worker-src 'self' blob:",
   "img-src 'self' data: blob:","media-src 'self' blob:","font-src 'self' data: blob:","connect-src 'self' blob:"+g+firebase,"frame-src 'self'"+g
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
export function createHandler({verifyGoogle,verifyFirebase,firebaseVerificationReady}){
  const name='__Host-tc_session';
  const cookie=(v,age)=>({'Set-Cookie':name+'='+v+'; Max-Age='+age+'; HttpOnly; SameSite=Lax; Path=/; Secure'});
  return async function handle(request,env){
    const db=env.DB;
    const url=new URL(request.url);
    const path=url.pathname;
    const method=request.method;
    let indexable=false;
    const googleId=env.AUTH_METHOD==='google'&&/^[\w-]+\.apps\.googleusercontent\.com$/.test(env.GOOGLE_CLIENT_ID||'')?env.GOOGLE_CLIENT_ID:null;
    // Publish only the Firebase web SDK key verified against the authorised fingerprint.
    const firebaseKey=typeof env.FIREBASE_API_KEY==='string'&&/^AIza[A-Za-z0-9_-]{35}$/.test(env.FIREBASE_API_KEY)&&hash(env.FIREBASE_API_KEY)===env.FIREBASE_WEB_KEY_SHA256?env.FIREBASE_API_KEY:null;
    const firebaseProject=typeof env.FIREBASE_PROJECT_ID==='string'&&env.FIREBASE_PROJECT_ID===env.FIREBASE_WEB_PROJECT_ID?env.FIREBASE_PROJECT_ID:null;
    const emailEnabled=!!(firebaseKey&&firebaseProject&&verifyFirebase);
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
    const signIn=async(user,provider,expires)=>{
      const s=token(),life=provider==='firebase'?Math.min(3600,Math.floor(expires-now())):8*3600;
      if(!Number.isFinite(life)||life<1)return error('sign_in',401);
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
    async function federated(provider,subject,rawEmail,expires){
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
      return signIn(user,provider,expires);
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
        if(path==='/terms'||path==='/terms/')return env.ASSETS.fetch(new Request(new URL('/terms.html',url.origin),{method}));
        // Public training clips and promotional video only, not workbooks or other workspace assets.
        if(publicVideoPaths.has(path)){
          return publicVideo(request,env.ASSETS,path);
        }
        // Serve static, crawlable marketing pages. Never publish the sign-in page or workspace.
        const normalized=path.replace(/\/$/,'');
        if(marketingPages.has(normalized)){
          if(path!==normalized){
            const target=new URL(request.url);target.pathname=normalized;
            return Response.redirect(target.href,308);
          }
          indexable=true;
          return env.ASSETS.fetch(new Request(new URL(marketingPages.get(normalized),url.origin),{method}));
        }
        if(path==='/demo')return env.ASSETS.fetch(new Request(new URL('/marketing/demo.html',url.origin),{method}));
        if(path.startsWith('/tools/'))return error('not_found',404);
        if(path==='/'&&!url.searchParams.has('access')){
          // Signed-in and role-selection visitors keep the existing entry point.
          const visitor=sid&&db&&googleId?await lookup():null;
          if(!visitor){
            indexable=true;
            return env.ASSETS.fetch(new Request(new URL('/marketing/index.html',url.origin),{method}));
          }
        }
        if(path==='/robots.txt'||path==='/sitemap.xml'){
          return env.ASSETS.fetch(new Request(new URL(path,url.origin),{method}));
        }
        // The protected workspace remains behind the existing sign-in flow.
        if(routes.has(path)||routes.has(path.replace(/\/$/,''))||path==='/index.html'||publicFiles.has(path)){
          const source=new URL(publicFiles.has(path)?path:'/index.html',url.origin);
          return env.ASSETS.fetch(new Request(source,{method}));
        }
        if(!db||!googleId)return error('not_configured',503);
        // A read-only, rate-limited readiness check exercises the actual public signing keys.
        if(path==='/api/email/status'){
          if(!emailEnabled||!firebaseVerificationReady)return result({ready:false},503);
          if(!await limit('firebase-readiness',client,5,60))return error('rate',429);
          const ready=await firebaseVerificationReady();
          return result({ready:ready===true},ready===true?200:503);
        }
        const visitor=await lookup();
        if(path==='/api/start')return result({visitor:visitor?{...visitor,metrics,owner:owner(visitor),contactMode}:null,local:false,googleId,emailEnabled,firebaseWebKey:emailEnabled?firebaseKey:null,appleEnabled:false,mail:false});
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
      if(!['/api/google/start','/api/google','/api/email/session','/api/email/register','/api/email/login','/api/email/resend','/api/email/reset','/api/contact','/api/event','/api/plan','/api/profile','/api/logout'].includes(path))return error('not_found',404);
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
        // Old cached pages must reload; passwords are no longer processed by the Worker.
        if(path!=='/api/email/session')return error('email_reload',409);
        if(!emailEnabled)return error('not_configured',503);
        if(Object.keys(body).join(',')!=='idToken'||typeof body.idToken!=='string'||body.idToken.length>10000||!body.idToken)return error('invalid');
        if(!await limit('firebase-session-ip',client,35,900))return error('rate',429);
        try{
          const identity=await verifyFirebase(body.idToken,firebaseProject);
          if(!await limit('firebase-session-user',identity.subject,12,900))return error('rate',429);
          return federated('firebase',identity.subject,identity.email,identity.expires);
        }catch(e){
          if(e.code==='EMAIL_NOT_VERIFIED')return error('email_unverified',403);
          if(e.code==='CERTIFICATE_UNAVAILABLE')return error('email_certificate_unavailable',503);
          return error('credentials',401);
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
    try{return secure(await route(),googleId,emailEnabled,indexable)}
    catch{return secure(error('unavailable',503),googleId,emailEnabled)}
  }
}
