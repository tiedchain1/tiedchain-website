import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {generateKeyPair,SignJWT} from 'jose';
import {build} from 'esbuild';
import {database} from './support.mjs';
import {createHandler} from '../server/core.mjs';
import {createFirebaseVerifier,FirebaseError} from '../server/firebase.mjs';

const config=JSON.parse(readFileSync('wrangler.jsonc','utf8')),origin=config.vars.APP_ORIGIN;
const fakeKey='AIza'+'x'.repeat(35),project='sample-project';
const envSetup={...config.vars,FIREBASE_API_KEY:fakeKey,FIREBASE_PROJECT_ID:project,FIREBASE_WEB_PROJECT_ID:project,FIREBASE_WEB_KEY_SHA256:createHash('sha256').update(fakeKey).digest('hex')};
test('Email session accepts only verified identity tokens and protects member files',async t=>{
 const db=database();t.after(()=>db.close());
 let verified=false,called=0;
 const env={...envSetup,DB:db,ASSETS:{fetch:async r=>new Response(new URL(r.url).pathname)}};
 const handle=createHandler({verifyGoogle:async()=>{throw Error('not used')},firebaseVerificationReady:async()=>true,verifyFirebase:async(token,p)=>{
  assert.equal(token,'sample-token');assert.equal(p,project);called++;
  if(!verified)throw new FirebaseError('EMAIL_NOT_VERIFIED');
  return {subject:'email-buyer',email:'buyer@example.com',expires:Math.floor(Date.now()/1000)+3600};
 }});
 let cookie='';
 const get=p=>handle(new Request(origin+p,{headers:{cookie}}),env);
 const post=async(p,data,source=origin)=>{
  const response=await handle(new Request(origin+'/api/'+p,{method:'POST',headers:{'X-TiedChain':'1','Content-Type':'application/json',origin:source,cookie},body:JSON.stringify(data)}),env);
  if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0];return response;
 };
 const start=await get('/api/start');const setup=await start.json();
 assert.equal(setup.emailEnabled,true);assert.equal(setup.firebaseWebKey,fakeKey);
 assert.deepEqual(await (await get('/api/email/status')).json(),{ready:true});
 assert.match(start.headers.get('Content-Security-Policy'),/connect-src[^;]*https:\/\/identitytoolkit\.googleapis\.com/);
 assert.equal((await post('email/register',{email:'buyer@example.com',password:'fake-password'})).status,409);
 assert.equal((await post('email/session',{idToken:'sample-token'},'https://unrelated.example')).status,403);
 assert.equal((await post('email/session',{idToken:'sample-token',email:'other@example.com'})).status,400);
 assert.equal((await get('/workspace.js')).status,401);
 const unverified=await post('email/session',{idToken:'sample-token'});
 assert.equal(unverified.status,403);assert.equal((await unverified.json()).error,'email_unverified');
 verified=true;assert.equal((await post('email/session',{idToken:'sample-token'})).status,200);
 const profile=(await (await get('/api/start')).json()).visitor;
 assert.equal(profile.provider,'firebase');assert.equal(profile.email,'buyer@example.com');assert.equal(profile.role,null);
 assert.equal((await get('/workspace.js')).status,401);
 assert.equal((await post('profile',{uid:profile.uid,role:'merchant'})).status,200);
 assert.equal((await get('/workspace.js')).status,200);
 await post('logout',{});assert.equal((await get('/workspace.js')).status,401);
 assert.equal((await post('email/session',{idToken:'sample-token'})).status,200);
 assert.equal((await (await get('/api/start')).json()).visitor.role,'merchant');assert.equal(called,3);
});
test('Never disclose an unconfirmed key or enable an unexpected Firebase project',async t=>{
 const db=database();t.after(()=>db.close());
 const handler=createHandler({verifyGoogle:async()=>{},verifyFirebase:async()=>{throw Error('must not call')}});
 for(const env of [{...envSetup,FIREBASE_API_KEY:'AIza'+'y'.repeat(35),DB:db},{...envSetup,FIREBASE_PROJECT_ID:'other-project',DB:db},{...config.vars,DB:db}]){
  const response=await handler(new Request(origin+'/api/start'),env);const start=await response.json();
  assert.equal(start.emailEnabled,false);assert.equal(start.firebaseWebKey,null);
  assert.doesNotMatch(response.headers.get('Content-Security-Policy'),/identitytoolkit/);
 }
});
test('Firebase JWT verification rejects forged, unverified, expired and wrong-project tokens',async()=>{
 const {publicKey,privateKey}=await generateKeyPair('RS256');
 const wrong=(await generateKeyPair('RS256')).privateKey;
 const verify=createFirebaseVerifier(async header=>{assert.equal(header.kid,'sample');return publicKey});
 const now=Math.floor(Date.now()/1000),claims={aud:project,iss:'https://securetoken.google.com/'+project,sub:'uid',email:'buyer@example.com',email_verified:true,auth_time:now,iat:now,exp:now+3600,firebase:{sign_in_provider:'password'}};
 const issue=(overrides={},key=privateKey)=>new SignJWT({...claims,...overrides}).setProtectedHeader({alg:'RS256',kid:'sample'}).sign(key);
 assert.equal((await verify(await issue(),project)).subject,'uid');
 await assert.rejects(verify(await issue({email_verified:false}),project),{code:'EMAIL_NOT_VERIFIED'});
 for(const [overrides,key] of [[{aud:'other-project'}],[{iss:'https://invalid.example'}],[{exp:now-10}],[{auth_time:now-400}],[{firebase:{sign_in_provider:'google.com'}}],[{},wrong]])await assert.rejects(verify(await issue(overrides,key),project),{code:'INVALID_TOKEN'});
});
test('Browser calls Firebase directly, sends only token to TiedChain, and requests verification after signup',async t=>{
 const bundle=await build({entryPoints:['app/firebase.ts'],bundle:true,format:'esm',platform:'node',write:false});
 const {firebaseAccess}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
 const calls=[];const previousFetch=globalThis.fetch,previousLocation=globalThis.location;
 t.after(()=>{globalThis.fetch=previousFetch;if(previousLocation===undefined)delete globalThis.location;else globalThis.location=previousLocation});
 globalThis.location={origin};
 globalThis.fetch=async (url,options)=>{
  const body=JSON.parse(options.body);calls.push({url,body,options});
  if(url==='/api/email/session')return Response.json({ok:true});
  if(url.includes('accounts:signUp')||url.includes('accounts:signInWithPassword'))return Response.json({idToken:'sample-id-token'});
  return Response.json({email:'buyer@example.com'});
 };
 assert.deepEqual(await firebaseAccess('register','buyer@example.com','123456',fakeKey),{sent:true});
 assert.equal(calls.length,2);assert.match(calls[0].url,/identitytoolkit\.googleapis\.com.*signUp/);assert.equal(calls[0].body.password,'123456');assert.equal(calls[1].body.requestType,'VERIFY_EMAIL');
 assert.deepEqual(await firebaseAccess('login','buyer@example.com','123456',fakeKey),{ok:true});
 assert.deepEqual(calls.at(-1).body,{idToken:'sample-id-token'});assert.equal(calls.at(-1).url,'/api/email/session');
 assert.deepEqual(await firebaseAccess('reset','buyer@example.com','',fakeKey),{sent:true});assert.equal(calls.at(-1).body.requestType,'PASSWORD_RESET');
 globalThis.fetch=async()=>Response.json({error:{message:'INVALID_LOGIN_CREDENTIALS'}},{status:400});
 await assert.rejects(firebaseAccess('login','buyer@example.com','fake',fakeKey),{code:'credentials'});
 globalThis.fetch=async()=>{throw Error('network')};await assert.rejects(firebaseAccess('login','buyer@example.com','fake',fakeKey),{code:'email_provider_network'});
});
