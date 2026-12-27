import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from './support.mjs';
import {readFileSync} from 'node:fs';
import {createHandler} from '../server/core.mjs';
import {createEmailAuth,createFirebaseRequest,FirebaseError} from '../server/firebase.mjs';

const config=JSON.parse(readFileSync('wrangler.jsonc','utf8')),origin=config.vars.APP_ORIGIN;
const fakeKey='sample-public-firebase-web-key',project='tiedchain';
test('Verified email sign-up, login, reset, role and contact without Google',async t=>{
 const db=database();t.after(()=>db.close());
 const authCalls=[];let verified=false;
 const env={...config.vars,FIREBASE_API_KEY:fakeKey,FIREBASE_PROJECT_ID:project,DB:db,
  ASSETS:{fetch:async r=>new Response(new URL(r.url).pathname)}};
 const handle=createHandler({verifyGoogle:async()=>{throw Error('not used')},
  emailAuth:async (action,{email,password,key})=>{
   assert.equal(key,fakeKey);assert.equal(email,'buyer@example.com');authCalls.push(action);
   if(action==='login'){
    assert.equal(password,'483920');
    if(!verified)throw new FirebaseError('EMAIL_NOT_VERIFIED');
    return {subject:'email-buyer',email};
   }
   return {sent:true};
  }});
 let cookie='';
 const get=p=>handle(new Request(origin+p,{headers:{cookie}}),env);
 const post=async(p,data,source=origin)=>{
  const response=await handle(new Request(origin+'/api/'+p,{method:'POST',
   headers:{'X-TiedChain':'1','Content-Type':'application/json',origin:source,cookie},body:JSON.stringify(data)}),env);
  if(response.headers.has('Set-Cookie'))cookie=response.headers.get('Set-Cookie').split(';')[0];
  return response;
 };
 assert.equal((await (await get('/api/start')).json()).emailEnabled,true);
 const user={email:'buyer@example.com',password:'483920'};
 assert.equal((await post('email/register',{...user,password:'short'})).status,400);
 assert.equal((await post('email/register',user,'https://unrelated.example')).status,403);
 assert.deepEqual(await (await post('email/register',user)).json(),{sent:true});
 assert.equal((await get('/workspace.js')).status,401);
 const unverified=await post('email/login',user);
 assert.equal(unverified.status,403);assert.equal((await unverified.json()).error,'email_unverified');
 assert.deepEqual(await (await post('email/resend',user)).json(),{sent:true});
 verified=true;
 assert.equal((await post('email/login',user)).status,200);
 const profile=(await (await get('/api/start')).json()).visitor;
 assert.equal(profile.provider,'firebase');assert.equal(profile.email,user.email);assert.equal(profile.role,null);
 assert.equal((await get('/workspace.js')).status,401);
 assert.equal((await post('profile',{uid:profile.uid,role:'merchant'})).status,200);
 assert.equal((await get('/workspace.js')).status,200);
 await post('logout',{});
 assert.equal((await get('/workspace.js')).status,401);
 assert.equal((await post('email/login',user)).status,200);
 assert.equal((await (await get('/api/start')).json()).visitor.role,'merchant');
 assert.deepEqual(await (await post('email/reset',{email:user.email})).json(),{sent:true});
 assert.equal((await post('email/reset',{email:user.email,redirect:'https://example.test'})).status,400);
 assert.deepEqual(authCalls,['register','login','resend','login','login','reset']);
});
test('Email feature remains closed until configured',async t=>{
 const db=database();t.after(()=>db.close());
 const handler=createHandler({verifyGoogle:async()=>{},emailAuth:async()=>{throw Error('must not call')}});
 const env={...config.vars,DB:db};
 const start=await handler(new Request(origin+'/api/start'),env);
 assert.equal((await start.json()).emailEnabled,false);
 const r=await handler(new Request(origin+'/api/email/login',{method:'POST',headers:{origin,'X-TiedChain':'1','Content-Type':'application/json'},body:JSON.stringify({email:'test@example.com',password:'123456789012345'})}),env);
 assert.equal(r.status,404);
});
test('Identity service verifies project, provider and address ownership',async()=>{
 const jwt=(claims)=>['e30',Buffer.from(JSON.stringify(claims)).toString('base64url'),'fake-signature'].join('.');
 let verified=false,projectId=project,provider='password',lookEmail='buyer@example.com',calls=[];
 const emailAuth=createEmailAuth(async (method,data,key)=>{
  assert.equal(key,fakeKey);calls.push(method);
  if(method==='signInWithPassword'||method==='signUp')return {localId:'1234',idToken:jwt({sub:'1234',aud:projectId,iss:'https://securetoken.google.com/'+projectId,firebase:{sign_in_provider:provider}})};
  if(method==='lookup')return {users:[{email:lookEmail,emailVerified:verified,localId:'1234'}]};
  if(method==='sendOobCode'){assert.equal(data.continueUrl,origin);return {}}
  throw Error('unexpected');
 });
 const args={email:'buyer@example.com',password:'483920',key:fakeKey,project,origin};
 await assert.rejects(emailAuth('login',args),{code:'EMAIL_NOT_VERIFIED'});
 verified=true;
 assert.deepEqual(await emailAuth('login',args),{subject:'1234',email:args.email});
 assert.deepEqual(await emailAuth('register',args),{sent:true});
 assert.deepEqual(calls.slice(-2),['signUp','sendOobCode']);
 assert.deepEqual(await emailAuth('reset',args),{sent:true});
 lookEmail='other@example.com';
 await assert.rejects(emailAuth('login',args),{code:'UNAVAILABLE'});
 lookEmail=args.email;projectId='wrong-project';
 await assert.rejects(emailAuth('login',args),{code:'UNAVAILABLE'});
 projectId=project;provider='google.com';
 await assert.rejects(emailAuth('login',args),{code:'UNAVAILABLE'});
});

// No real identity requests are made: exercise known responses and failure modes with a fake transport.
test('Distinguishes safe identity service failure codes without exposing raw messages',async()=>{
 const args=['signInWithPassword',{email:'check@example.invalid',password:'fake-password'},fakeKey];
 for(const [status,body,expected] of [
  [400,{error:{message:'INVALID_LOGIN_CREDENTIALS'}},'INVALID_LOGIN_CREDENTIALS'],
  [400,{error:{message:'API key not valid. Please pass a valid API key.'}},'API_KEY_INVALID'],
  [403,{error:{message:'blocked',details:[{reason:'API_KEY_SERVICE_BLOCKED'}]}},'API_KEY_SERVICE_BLOCKED'],
  [403,{error:{message:'secret details not for browser'}},'PROVIDER_FORBIDDEN'],
  [400,{error:{message:'OPERATION_NOT_ALLOWED'}},'OPERATION_NOT_ALLOWED'],
  [500,{error:{message:'unexpected private details'}},'PROVIDER_ERROR']
 ]){
  const call=createFirebaseRequest(async()=>Response.json(body,{status}));
  await assert.rejects(call(...args),{code:expected});
 }
 await assert.rejects(createFirebaseRequest(async()=>{throw Error('network')})(...args),{code:'PROVIDER_NETWORK'});
 await assert.rejects(createFirebaseRequest(async()=>new Response('<html>',{status:502}))(...args),{code:'PROVIDER_RESPONSE'});
});
