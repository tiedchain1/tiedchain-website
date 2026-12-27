import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database} from './support.mjs';
import {createHandler} from '../server/core.mjs';
import {googleAccount} from '../server/google.mjs';
const config=JSON.parse(readFileSync('wrangler.jsonc','utf8'));
const origin=config.vars.APP_ORIGIN;
for(const role of ['merchant','student']){
 test('Membership, files, plan and contact for '+role, async t=>{
   const sent=[],address=role+'@gmail.com';
   const env={...config.vars,GOOGLE_CLIENT_ID:'test.apps.googleusercontent.com',DB:database(),
     ASSETS:{fetch:async r=>new Response(new URL(r.url).pathname)},
     CONTACT_EMAIL:{send:async m=>{sent.push(m);return {messageId:'sample'}}}};
   t.after(()=>env.DB.close());
   const handle=createHandler({verifyGoogle:async (credential,id,nonce)=>{
     assert.equal(credential,'sample-'+nonce);assert.equal(id,env.GOOGLE_CLIENT_ID);
     return googleAccount({sub:'local-'+role,email:address,email_verified:true,nonce},nonce)
   }});
   let cookie='';
   const get=(p)=>handle(new Request(origin+p,{headers:{cookie}}),env);
   const post=async(p,data,source=origin)=>{
     const response=await handle(new Request(origin+'/api/'+p,{method:'POST',
       headers:{'X-TiedChain':'1','Content-Type':'application/json',origin:source,cookie},
       body:JSON.stringify(data)}),env);
     if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0];
     return response;
   };
   const who=async()=> (await (await get('/api/start')).json()).visitor;
   const enter=async()=>{
     const {nonce}=await (await post('google/start',{})).json();
     const credentials={credential:'sample-'+nonce,nonce};
     assert.equal((await post('google',credentials)).status,200);
     assert.equal((await post('google',credentials)).status,401);
   };
   const protectedFiles=['/workspace.js','/workspace.css','/sample/invoice.pdf','/sample/terms.pdf','/sample/prices.pdf','/assets/data.mjs','/pdfjs/pdf.min.mjs'];
   assert.equal(await (await get('/invoice-check')).text(),'/index.html');
   assert.equal(await (await get('/privacy')).text(),'/privacy.html');
   assert.equal(await (await get('/privacy/')).text(),'/privacy.html');
   assert.equal(await (await get('/terms')).text(),'/terms.html');
   assert.equal(await (await get('/terms/')).text(),'/terms.html');
   for(const path of ['/privacy','/terms'])assert.equal((await handle(new Request(origin+path,{method:'HEAD'}),env)).status,200);
   assert.equal((await post('google/start',{},'https://example.test')).status,403);
   for(const p of ['preview','begin','login','apple/start'])assert.equal((await post(p,{})).status,404);
   for(const p of protectedFiles)assert.equal((await get(p)).status,401);
   await enter();
   const user=await who(),uid=user.uid;
   assert.equal(user.role,null);
   for(const p of protectedFiles)assert.equal((await get(p)).status,401);
   assert.equal((await post('profile',{uid,role:'other'})).status,400);
   assert.equal((await post('profile',{uid,role})).status,200);
   for(const p of protectedFiles)assert.equal((await get(p)).status,200);
   assert.equal((await get('/api/usage')).status,404);
   for(const plan of ['starter','professional','business']){
     assert.deepEqual(await (await post('plan',{uid,plan})).json(),{plan,simulated:true,chargedCents:0});
   }
   const form={uid,company:'Sample',topic:'general',message:'Test only'};
   assert.equal((await post('contact',{...form,to:'other@example.test'})).status,400);
   assert.equal((await post('contact',form)).status,200);
   assert.equal((await post('contact',form)).status,409);
   assert.equal(sent.length,1);
   assert.equal(sent[0].to,'tiedchain1@gmail.com');assert.equal(sent[0].from,'contact@notify.tiedchain.com');assert.equal(sent[0].replyTo,address);
   await post('logout',{});assert.equal(await who(),null);
   await enter();assert.equal((await who()).role,role);assert.equal((await who()).plan,'business');
   await post('logout',{});assert.equal((await get('/workspace.js')).status,401);
 });
}
test('Only the primary site handles sign-in',async ()=>{
 const handler=createHandler({verifyGoogle:async()=>{throw Error('not used')}});
 const redirect=await handler(new Request('https://www.tiedchain.com/ai-solutions.html?ref=one'),config.vars);
 assert.equal(redirect.headers.get('location'),'https://tiedchain.com/ai-solutions?ref=one');
 assert.equal((await handler(new Request('https://unrelated.example.test/api/start'),config.vars)).status,503);
 assert.equal(config.assets.run_worker_first,true);
 assert.equal(config.assets.directory,'./dist');
});

test('Google identity rejects unverified, incorrect nonce and unsupported email ownership', () => {
 const payload={sub:'google-user',email:'buyer@gmail.com',email_verified:true,nonce:'expected'};
 assert.deepEqual(googleAccount(payload,'expected'),{googleId:'google-user',email:'buyer@gmail.com'});
 assert.throws(()=>googleAccount({...payload,email_verified:false},'expected'));
 assert.throws(()=>googleAccount(payload,'different'));
 assert.throws(()=>googleAccount({...payload,email:'buyer@example.com'},'expected'));
 assert.deepEqual(googleAccount({...payload,email:'buyer@example.com',hd:'example.com'},'expected'),{googleId:'google-user',email:'buyer@example.com'});
});
