import {decodeJwt} from 'jose';

const endpoint='https://identitytoolkit.googleapis.com/v1/accounts:';
const permitted=new Set(['signUp','signInWithPassword','sendOobCode','lookup']);
export class FirebaseError extends Error {
  constructor(code){super(code);this.code=code}
}
// Keep only known error identifiers from the upstream API, never its raw response.
const providerReasons=new Set([
  'API_KEY_INVALID','API_KEY_SERVICE_BLOCKED','API_KEY_HTTP_REFERRER_BLOCKED','API_KEY_IP_ADDRESS_BLOCKED',
  'SERVICE_DISABLED','CONSUMER_INVALID','CONFIGURATION_NOT_FOUND','PROJECT_NOT_FOUND','OPERATION_NOT_ALLOWED',
  'ADMIN_ONLY_OPERATION','INVALID_API_KEY','INVALID_EMAIL','INVALID_PASSWORD','EMAIL_NOT_FOUND','USER_DISABLED',
  'INVALID_LOGIN_CREDENTIALS','EMAIL_EXISTS','WEAK_PASSWORD','PASSWORD_DOES_NOT_MEET_REQUIREMENTS',
  'TOO_MANY_ATTEMPTS_TRY_LATER','QUOTA_EXCEEDED','INVALID_CONTINUE_URI','UNAUTHORIZED_DOMAIN',
  'MISSING_RECAPTCHA_TOKEN','INVALID_RECAPTCHA_TOKEN','RECAPTCHA_NOT_ENABLED'
]);
function providerError(data,status){
  const detail=Array.isArray(data?.error?.details)?data.error.details.find(x=>providerReasons.has(x?.reason))?.reason:null;
  if(detail)return detail;
  const message=typeof data?.error?.message==='string'?data.error.message:'';
  const code=message.match(/^([A-Z][A-Z0-9_]+)(?:\s*:|$)/)?.[1];
  if(providerReasons.has(code))return code;
  if(/API key not valid|invalid API key/i.test(message))return 'API_KEY_INVALID';
  if(status===403)return 'PROVIDER_FORBIDDEN';
  if(status===429)return 'TOO_MANY_ATTEMPTS_TRY_LATER';
  return 'PROVIDER_ERROR';
}
export function createFirebaseRequest(fetcher=fetch){
 return async function request(method,body,key){
  if(!permitted.has(method))throw new FirebaseError('UNAVAILABLE');
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
   let response;
   try{response=await fetcher(endpoint+method+'?key='+encodeURIComponent(key),{
     method:'POST',headers:{'Content-Type':'application/json','X-Firebase-Locale':'en'},
     body:JSON.stringify(body),redirect:'error',signal:controller.signal
   })}catch{throw new FirebaseError('PROVIDER_NETWORK')}
   let data;
   try{data=await response.json()}catch{throw new FirebaseError(response.status===403?'PROVIDER_FORBIDDEN':'PROVIDER_RESPONSE')}
   if(!response.ok)throw new FirebaseError(providerError(data,response.status));
   if(!data||typeof data!=='object')throw new FirebaseError('PROVIDER_RESPONSE');
   return data;
  }finally{clearTimeout(timer)}
 }
}
const request=createFirebaseRequest();
// The server talks directly to Firebase over HTTPS. Client-supplied tokens are never accepted.
export function createEmailAuth(call=request){
  const check=(data,project)=>{
    if(typeof data.idToken!=='string'||typeof data.localId!=='string')throw new FirebaseError('UNAVAILABLE');
    let claims; try{claims=decodeJwt(data.idToken)}catch{throw new FirebaseError('UNAVAILABLE')}
    if(claims.aud!==project||claims.iss!=='https://securetoken.google.com/'+project||
      claims.sub!==data.localId||claims.firebase?.sign_in_provider!=='password')throw new FirebaseError('UNAVAILABLE');
    return data.idToken;
  };
  return async function emailAuth(action,{email,password,key,project,origin}){
    if(action==='reset'){
      try{await call('sendOobCode',{requestType:'PASSWORD_RESET',email,continueUrl:origin},key)}
      catch(err){if(!['EMAIL_NOT_FOUND','USER_DISABLED'].includes(err.code))throw err}
      return {sent:true};
    }
    const data=await call(action==='register'?'signUp':'signInWithPassword',{email,password,returnSecureToken:true},key);
    const idToken=check(data,project);
    if(action==='register'||action==='resend'){
      await call('sendOobCode',{requestType:'VERIFY_EMAIL',idToken,continueUrl:origin},key);
      return {sent:true};
    }
    if(action!=='login')throw new FirebaseError('UNAVAILABLE');
    const lookup=await call('lookup',{idToken},key);
    const user=lookup.users?.[0];
    if(!user||user.localId!==data.localId||user.disabled===true||typeof user.email!=='string'||
      user.email.toLowerCase()!==email.toLowerCase())throw new FirebaseError('UNAVAILABLE');
    if(user.emailVerified!==true)throw new FirebaseError('EMAIL_NOT_VERIFIED');
    return {subject:user.localId,email:user.email};
  }
}
export const emailAuth=createEmailAuth();
