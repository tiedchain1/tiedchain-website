import {importX509,jwtVerify} from 'jose';

// Google's documented Firebase ID-token signing certificate endpoint. The browser
// cannot choose a key URL or send its own verification key.
const certEndpoint='https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
export class FirebaseError extends Error {
  constructor(code){super(code);this.code=code}
}
function createCertificateResolver(fetcher=fetch){
  let cache=null,pending=null;
  async function load(){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetcher(certEndpoint,{redirect:'error',signal:controller.signal});
      if(!response.ok)throw Error('Certificate service unavailable');
      const json=await response.json();
      const entries=Object.entries(json).filter(([kid,cert])=>/^[\w-]{1,128}$/.test(kid)&&typeof cert==='string'&&cert.startsWith('-----BEGIN CERTIFICATE-----'));
      if(!entries.length||entries.length>30)throw Error('Certificate service unavailable');
      const keys=new Map(await Promise.all(entries.map(async ([kid,cert])=>[kid,await importX509(cert,'RS256')])));
      const maxAge=Number((response.headers.get('Cache-Control')||'').match(/(?:^|[,\s])max-age=(\d+)/i)?.[1]||0);
      cache={keys,expires:Date.now()+1000*Math.min(maxAge,21600)};
      return cache;
    }catch{throw new FirebaseError('CERTIFICATE_UNAVAILABLE')}
    finally{clearTimeout(timer)}
  }
  const currentCertificates=()=>cache&&cache.expires>Date.now()?Promise.resolve(cache):(pending||(pending=load().finally(()=>{pending=null})));
  const resolve=async header=>{
    if(header.alg!=='RS256'||typeof header.kid!=='string'||!header.kid||header.kid.length>128)throw new FirebaseError('INVALID_TOKEN');
    const current=await currentCertificates();
    const key=current.keys.get(header.kid);
    if(!key)throw new FirebaseError('INVALID_TOKEN');
    return key;
  };
  resolve.ready=async()=>{await currentCertificates();return true};
  return resolve;
}
export function createFirebaseVerifier(resolveKey=createCertificateResolver()){
  return async function verifyFirebase(idToken,project){
    let payload;
    try{
      ({payload}=await jwtVerify(idToken,resolveKey,{
        issuer:'https://securetoken.google.com/'+project,audience:project,algorithms:['RS256'],
        requiredClaims:['sub','iat','exp','auth_time'],maxTokenAge:'5m',clockTolerance:5
      }));
    }catch(err){if(err?.code==='CERTIFICATE_UNAVAILABLE')throw err;throw new FirebaseError('INVALID_TOKEN')}
    const now=Math.floor(Date.now()/1000);
    if(typeof payload.sub!=='string'||!payload.sub||payload.sub.length>128||payload.aud!==project||
       typeof payload.auth_time!=='number'||payload.auth_time>now+5||payload.auth_time<now-305||
       typeof payload.iat!=='number'||payload.iat>now+5||typeof payload.exp!=='number'||payload.exp<=now||payload.firebase?.sign_in_provider!=='password'||
       payload.firebase?.tenant||typeof payload.email!=='string')throw new FirebaseError('INVALID_TOKEN');
    if(payload.email_verified!==true)throw new FirebaseError('EMAIL_NOT_VERIFIED');
    return {subject:payload.sub,email:payload.email.trim().toLowerCase(),expires:payload.exp};
  }
}
const certificates=createCertificateResolver();
export const verifyFirebase=createFirebaseVerifier(certificates);
export async function firebaseVerificationReady(){try{return await certificates.ready()}catch{return false}}
