export type Role="student"|"merchant";
export type Visitor={email:string,uid:string,role:Role|null,expires:number,provider:string|null,plan?:import("../lib/catalog.mjs").Plan|null,owner?:boolean,metrics?:boolean,contactMode?:"preview"|"draft"|"send"};
export type Setup={local:boolean,visitor:Visitor|null,googleId:string|null,emailEnabled:boolean,firebaseWebKey?:string|null,appleEnabled:boolean,mail:boolean};
const messages:Record<string,string>={
  unavailable:"TiedChain is temporarily unavailable. Please try again.",
  not_configured:"Account access is not configured for this address.",
  invalid_origin:"Open TiedChain in a new tab and try again.",
  invalid:"Check your entries and try again.",
  session_changed:"Your session changed. Refresh this page.",
  sign_in:"Your session ended. Sign in again.",
  email:"Enter a valid email address.",
  invite:"Access is currently limited to invited accounts.",
  rate:"Too many attempts. Please wait 15 minutes and try again.",
  credentials:"Check your email and password and try again.",
  email_unverified:"Verify your email address before signing in.",
  email_exists:"Try signing in or resetting your password for this email.",
  email_unavailable:"Email access is temporarily unavailable. Try again or contact support.",
  email_setup_key:"Email access is unavailable due to a configuration problem. Contact support. (E01)",
  email_setup_restricted:"The identity service declined the connection. Contact support. (E02)",
  email_setup_provider:"Email access is not available in the identity service configuration. Contact support. (E03)",
  email_setup_link:"The email verification link is not configured correctly. Contact support. (E07)",
  email_provider_network:"The identity service could not be reached. Try again later. (E04)",
  email_reload:"This page was updated. Refresh and try again.",
  email_certificate_unavailable:"Your identity could not be verified right now. Try again later. (E08)",
  email_provider_response:"The identity service returned an unexpected response. Contact support. (E05)",
  password:"Use 6 to 128 characters for your password.",
  invalid_role:"Choose Merchant or Student to continue.",
  code:"This code is incorrect or has expired. Check the code or request a new one.",
  no_mail:"Email delivery is unavailable. Try again later or contact support.",
  contact_duplicate:"A matching request was made in the last minute. No second email was sent.",
  contact_unknown:"The email service did not confirm the request. Check before sending again.",
  already:"An account already exists for this address. Sign in or reset your password.",
  no_record:"No local account uses that address. Create an account first.",
  google:"Google sign-in could not be verified. Use a Gmail or Google Workspace account.",
  original:"Use your original sign-in method for this account."
};
export class ApiError extends Error {constructor(public code:string,message:string){super(message)}}
export function apiError(code:string){return new ApiError(code,messages[code]||messages.unavailable)}
export async function api(path:string,data?:unknown){
  const res=await fetch('/api/'+path,data===undefined?{cache:'no-store'}:{
    method:'POST',headers:{'Content-Type':'application/json','X-TiedChain':'1'},body:JSON.stringify(data),cache:'no-store'
  }).catch(()=>{throw Error('Connection interrupted. Please try again.')});
  const body=await res.json().catch(()=>({error:"unavailable"}));
  if(!res.ok||body.error)throw apiError(body.error);
  return body;
}
export async function logout(){
  try{
    await api('logout',{});
    if('BroadcastChannel' in window){
      const ch=new BroadcastChannel('tiedchain-session');ch.postMessage('logout');ch.close();
    }
    location.replace('/');
  }catch{window.alert('Sign-out failed. Check your connection and try again.')}
}
export function watchSession(visitor:Visitor){
  if('BroadcastChannel' in window){
    const channel=new BroadcastChannel('tiedchain-session');
    channel.onmessage=()=>location.replace('/');
  }
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)void api('start').then(({visitor:current})=>{
      if(!current||current.uid!==visitor.uid||current.role!==visitor.role)location.replace('/');
    }).catch(()=>{});
  });
  setTimeout(()=>location.reload(),Math.max(1000,visitor.expires*1000-Date.now()+1200));
}
