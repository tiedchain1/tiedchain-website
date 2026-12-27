import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,exportJWK,SignJWT} from 'jose';
import {createCertificateResolver,createFirebaseVerifier} from '../server/firebase.mjs';
test('official signing key resolver caches JWKs and fails closed',async()=>{
 const {publicKey,privateKey}=await generateKeyPair('RS256',{extractable:true});
 const jwk={...await exportJWK(publicKey),kid:'sample',alg:'RS256',use:'sig'};
 let requests=0;
 const resolver=createCertificateResolver(async(url,options)=>{
   requests++;assert.equal(url,'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
   assert.equal(options.redirect,'manual');
   return Response.json({keys:[jwk]},{headers:{'Cache-Control':'public, max-age=60'}});
 });
 assert.equal(await resolver.ready(),true);
 const project='sample-project',now=Math.floor(Date.now()/1000),claims={aud:project,iss:'https://securetoken.google.com/'+project,sub:'uid',email:'buyer@example.com',email_verified:true,auth_time:now,iat:now,exp:now+3600,firebase:{sign_in_provider:'password'}};
 const verify=createFirebaseVerifier(resolver);
 const issue=(overrides={},key=privateKey,kid='sample')=>new SignJWT({...claims,...overrides}).setProtectedHeader({alg:'RS256',kid}).sign(key);
 assert.equal((await verify(await issue(),project)).subject,'uid');
 assert.equal(requests,1);
 await assert.rejects(verify(await issue({email_verified:false}),project),{code:'EMAIL_NOT_VERIFIED'});
 const wrong=(await generateKeyPair('RS256')).privateKey;
 for(const [overrides,key,kid] of [[{aud:'wrong-project'}],[{iss:'https://invalid.example'}],[{exp:now-10}],[{auth_time:now-400}],[{firebase:{sign_in_provider:'google.com'}}],[{},wrong],[{},privateKey,'unknown']])await assert.rejects(verify(await issue(overrides,key,kid),project),{code:'INVALID_TOKEN'});
 const unavailable=createCertificateResolver(async()=>Response.json({}, {status:503}));
 await assert.rejects(unavailable.ready(),{code:'CERTIFICATE_UNAVAILABLE'});
});

test('signing key resolver does not follow redirects',async()=>{
 const requested=[];
 const resolver=createCertificateResolver(async(url,options)=>{
   requested.push(url);assert.equal(options.redirect,'manual');
   return new Response(null,{status:302,headers:{Location:'https://invalid.example/keys'}});
 });
 await assert.rejects(resolver.ready(),{code:'CERTIFICATE_UNAVAILABLE'});
 assert.deepEqual(requested,[
   'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
   'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
 ]);
});
