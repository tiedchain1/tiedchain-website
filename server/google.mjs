import {createRemoteJWKSet,jwtVerify} from 'jose';
const keys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export async function verifyGoogle(token,clientId,nonce){
  const {payload}=await jwtVerify(token,keys,{
    issuer:['accounts.google.com','https://accounts.google.com'],audience:clientId,
    algorithms:['RS256'],requiredClaims:['sub','iat','exp','nonce'],maxTokenAge:'10m'
  });
  return googleAccount(payload,nonce);
}
export function googleAccount(payload,nonce){
  if(!nonce || payload.nonce!==nonce || !payload.sub || typeof payload.sub!=='string' ||
      payload.email_verified!==true || typeof payload.email!=='string')throw Error('Invalid identity');
  // Do not automatically merge an email/password account with a Google account.
  // Non-Gmail domains without Workspace need a direct email check instead.
  if(!payload.email.toLowerCase().endsWith('@gmail.com')&&!payload.hd)throw Error('Email ownership');
  return {googleId:payload.sub,email:payload.email.trim().toLowerCase()};
}
