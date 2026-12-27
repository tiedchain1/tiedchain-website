import {api,apiError,ApiError} from './api';

type Action='login'|'register'|'reset'|'resend';
const endpoint='https://identitytoolkit.googleapis.com/v1/accounts:';
const reasons:Record<string,string>={
 API_KEY_INVALID:'email_setup_key',INVALID_API_KEY:'email_setup_key',CONSUMER_INVALID:'email_setup_key',
 API_KEY_SERVICE_BLOCKED:'email_setup_restricted',API_KEY_HTTP_REFERRER_BLOCKED:'email_setup_restricted',API_KEY_IP_ADDRESS_BLOCKED:'email_setup_restricted',
 SERVICE_DISABLED:'email_setup_provider',CONFIGURATION_NOT_FOUND:'email_setup_provider',PROJECT_NOT_FOUND:'email_setup_provider',OPERATION_NOT_ALLOWED:'email_setup_provider',ADMIN_ONLY_OPERATION:'email_setup_provider',MISSING_RECAPTCHA_TOKEN:'email_setup_provider',INVALID_RECAPTCHA_TOKEN:'email_setup_provider',RECAPTCHA_NOT_ENABLED:'email_setup_provider',
 INVALID_CONTINUE_URI:'email_setup_link',UNAUTHORIZED_DOMAIN:'email_setup_link',EMAIL_EXISTS:'email_exists',WEAK_PASSWORD:'password',PASSWORD_DOES_NOT_MEET_REQUIREMENTS:'password',TOO_MANY_ATTEMPTS_TRY_LATER:'rate',QUOTA_EXCEEDED:'rate',INVALID_LOGIN_CREDENTIALS:'credentials',INVALID_PASSWORD:'credentials',EMAIL_NOT_FOUND:'credentials',USER_DISABLED:'credentials',INVALID_EMAIL:'email'
};
async function request(method:'signUp'|'signInWithPassword'|'sendOobCode',data:Record<string,unknown>,key:string){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  let response:Response;
  try{response=await fetch(endpoint+method+'?key='+encodeURIComponent(key),{
   method:'POST',headers:{'Content-Type':'application/json','X-Firebase-Locale':'en'},body:JSON.stringify(data),
   credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal
  })}catch{throw apiError('email_provider_network')}
  const body=await response.json().catch(()=>{throw apiError(response.status===403?'email_setup_restricted':'email_provider_response')});
  if(!response.ok){
   const msg=typeof body?.error?.message==='string'?body.error.message:'';
   const detail=Array.isArray(body?.error?.details)?body.error.details.find((v:{reason?:string})=>v?.reason&&Object.hasOwn(reasons,v.reason))?.reason:undefined;
   const code=detail||msg.match(/^([A-Z][A-Z0-9_]+)(?:\s*:|$)/)?.[1]||(/API key not valid|invalid API key/i.test(msg)?'API_KEY_INVALID':'');
   const result=reasons[code]||(response.status===403?'email_setup_restricted':response.status===429?'rate':'email_unavailable');
   throw Object.assign(apiError(result),{providerCode:code});
  }
  if(!body||typeof body!=='object')throw apiError('email_provider_response');
  return body;
 }finally{clearTimeout(timer)}
}
// Firebase handles passwords and verification emails. Only a short-lived signed
// ID token reaches TiedChain; no Firebase credentials are kept in web storage.
export async function firebaseAccess(action:Action,email:string,password:string,key:string){
 email=email.trim().toLowerCase();
 if(action==='reset'){
  try{await request('sendOobCode',{requestType:'PASSWORD_RESET',email,continueUrl:location.origin},key)}
  catch(err){if(!(err instanceof ApiError)||err.code!=='credentials')throw err}
  return {sent:true};
 }
 const data=await request(action==='register'?'signUp':'signInWithPassword',{email,password,returnSecureToken:true},key);
 const idToken=data.idToken;
 if(typeof idToken!=='string'||idToken.length>10000)throw apiError('email_provider_response');
 if(action==='login')return api('email/session',{idToken});
 try{await request('sendOobCode',{requestType:'VERIFY_EMAIL',idToken,continueUrl:location.origin},key)}
 catch(err){
  if(action==='register')throw new ApiError('verification_pending','Your account was created, but the verification email could not be sent. Sign in and select Resend verification email.');
  throw err;
 }
 return {sent:true};
}
