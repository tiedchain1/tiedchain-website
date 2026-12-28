import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../server/core.mjs';

const origin='https://tiedchain.com';
const visitor={uid:'sample',email:'buyer@example.com',role:'merchant',provider:'google'};
function fixtures(user=null) {
 const env={AUTH_METHOD:'google',GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',APP_ORIGIN:origin,ACCESS_MODE:'members',
  DB:{prepare:()=>({bind:()=>({first:async()=>user})})},
  ASSETS:{fetch:async r=>new Response(r.method==='HEAD'?null:new URL(r.url).pathname,{headers:{'Content-Type':'text/html'}})}};
 const handle=createHandler({verifyGoogle:async()=>{throw Error('not used')}});
 const get=(path,{cookie='',method='GET',host=origin}={})=>handle(new Request(host+path,{method,headers:{cookie}}),env);
 return {get};
}
test('Public home and tool information are indexable without an account',async()=>{
 const {get}=fixtures();
 for(const [path,file] of [
  ['/','/marketing/index.html'],
  ['/?utm_source=linkedin','/marketing/index.html'],
  ['/tools/demand-forecasting','/marketing/demand-forecasting.html'],
  ['/tools/stock-recovery','/marketing/stock-recovery.html'],
  ['/tools/invoice-analysis','/marketing/invoice-analysis.html'],
  ['/tools/supplier-price-comparison','/marketing/supplier-price-comparison.html'],
  ['/tools/quotation-generator','/marketing/quotation-generator.html']]){
  const r=await get(path);assert.equal(r.status,200);assert.equal(await r.text(),file);assert.equal(r.headers.get('X-Robots-Tag'),'index, follow');
  assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');assert.match(r.headers.get('Content-Security-Policy'),/frame-ancestors 'none'/);
 }
 const head=await get('/',{method:'HEAD'});assert.equal(head.status,200);assert.equal(head.headers.get('X-Robots-Tag'),'index, follow');
 const trailing=await get('/tools/demand-forecasting/');assert.equal(trailing.status,308);assert.equal(trailing.headers.get('Location'),origin+'/tools/demand-forecasting');
});
test('Login routes and private assets remain non-indexable',async()=>{
 const {get}=fixtures();
 for(const path of ['/?access=signin','/?access=register','/?access=reset','/account','/invoice-check','/forecasting-demo','/stock-recovery','/supplier-comparison','/quotation']){
  const r=await get(path);assert.equal(r.status,200);assert.equal(await r.text(),'/index.html');assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');
 }
 for(const path of ['/workspace.js','/workspace.css','/sample/invoice.pdf','/assets/data.mjs','/assets/tutorials/demand-forecast.mp4','/pdfjs/pdf.min.mjs','/api/usage']){
  const r=await get(path);assert.equal(r.status,401);assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');
 }
});
test('Existing signed-in and role-selection flows still serve the private shell',async()=>{
 const cookie='__Host-tc_session='+'a'.repeat(64);
 for(const person of [visitor,{...visitor,role:null}]){
  const {get}=fixtures(person);const r=await get('/',{cookie});
  assert.equal(await r.text(),'/index.html');assert.equal(r.headers.get('X-Robots-Tag'),'noindex, nofollow');
 }
 const {get}=fixtures(null);const expired=await get('/',{cookie});assert.equal(await expired.text(),'/marketing/index.html');
 const member=fixtures(visitor);assert.equal((await member.get('/workspace.js',{cookie})).status,200);
});
test('SEO documents, brand assets and privacy/terms work without login',async()=>{
 const {get}=fixtures();
 for(const path of ['/robots.txt','/sitemap.xml','/marketing.css','/assets/tiedchain-logo.jpg','/assets/distribution-sm.webp','/assets/discover-tiedchain.jpg','/assets/discover-tiedchain.mp4','/privacy','/terms']){
  assert.equal((await get(path)).status,200);
 }
 const r=await get('/tools/unknown');assert.notEqual(r.headers.get('X-Robots-Tag'),'index, follow');
});

test('Simulated sign-in, role selection and sign-out preserve the correct home routing',async t=>{
 const {database}=await import('./support.mjs');
 const db=database();
 t.after(()=>db.close());
 const env={AUTH_METHOD:'google',GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',APP_ORIGIN:origin,ACCESS_MODE:'members',DB:db,
  ASSETS:{fetch:async r=>new Response(new URL(r.url).pathname)}};
 const handle=createHandler({verifyGoogle:async(credential,id,nonce)=>{
  assert.equal(credential,'fake-'+nonce);assert.equal(id,env.GOOGLE_CLIENT_ID);
  return {googleId:'fake-id',email:'buyer@example.com'};
 }});
 let cookie='';
 const get=path=>handle(new Request(origin+path,{headers:{cookie}}),env);
 const post=async(path,data)=>{
  const response=await handle(new Request(origin+'/api/'+path,{method:'POST',
   headers:{'X-TiedChain':'1','Content-Type':'application/json',origin,cookie},body:JSON.stringify(data)}),env);
  if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0];
  return response;
 };
 assert.equal(await (await get('/')).text(),'/marketing/index.html');
 const {nonce}=await (await post('google/start',{})).json();
 assert.equal((await post('google',{nonce,credential:'fake-'+nonce})).status,200);
 assert.equal(await (await get('/')).text(),'/index.html');
 const {visitor}=await (await get('/api/start')).json();
 assert.equal(visitor.role,null);
 assert.equal((await get('/workspace.js')).status,401);
 assert.equal((await post('profile',{uid:visitor.uid,role:'merchant'})).status,200);
 assert.equal(await (await get('/')).text(),'/index.html');
 assert.equal((await get('/workspace.js')).status,200);
 assert.equal((await post('logout',{})).status,200);
 assert.equal(await (await get('/')).text(),'/marketing/index.html');
 assert.equal((await get('/workspace.js')).status,401);
});
