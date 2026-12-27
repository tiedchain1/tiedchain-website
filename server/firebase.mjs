import {decodeJwt} from 'jose';

const endpoint='https://identitytoolkit.googleapis.com/v1/accounts:';
const permitted=new Set(['signUp','signInWithPassword','sendOobCode','lookup']);
export class FirebaseError extends Error {
  constructor(code){super(code);this.code=code}
}
async function request(method,body,key){
  if(!permitted.has(method))throw new FirebaseError('UNAVAILABLE');
  const response=await fetch(endpoint+method+'?key='+encodeURIComponent(key),{
    method:'POST',headers:{'Content-Type':'application/json','X-Firebase-Locale':'en'},
    body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(12000)
  }).catch(()=>{throw new FirebaseError('UNAVAILABLE')});
  const data=await response.json().catch(()=>{throw new FirebaseError('UNAVAILABLE')});
  if(!response.ok)throw new FirebaseError(String(data.error?.message||'UNAVAILABLE').split(' : ')[0]);
  return data;
}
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
