import {useState,type FormEvent} from 'react';
import {Mail,LockKeyhole,Eye,EyeOff} from 'lucide-react';
import {ApiError} from './api';
import {firebaseAccess} from './firebase';

type Mode='login'|'register'|'reset';
export function accessMode():Mode{
 const requested=new URLSearchParams(location.search).get('access');
 return requested==='register'||requested==='reset'?requested:'login';
}
export function EmailAccess({webKey}:{webKey:string}){
 const [mode,setMode]=useState<Mode>(accessMode),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[resend,setResend]=useState(false);
 const change=(next:Mode)=>{setMode(next);setPassword('');setConfirm('');setShow(false);setError('');setNotice('');setResend(false)};
 async function submit(action:Mode|'resend'){
   if(busy)return;
   setError('');setNotice('');
   if(action==='register'&&password!==confirm){setError('Passwords do not match.');return}
   setBusy(true);
   try{
     const response=await firebaseAccess(action,email,password,webKey);
     if(action==='login'){location.replace('/');return}
     if(response.sent!==true)throw Error('The request could not be completed. Try again.');
     if(action==='reset'){
       change('login');history.replaceState(null,'','/');setNotice('If an eligible account exists, check your inbox for password reset instructions.');
     }else{
       change('login');history.replaceState(null,'','/');setNotice('Check your inbox and spam folder for a verification link. After verifying your email, sign in here.');
     }
   }catch(err){
     if(err instanceof ApiError&&err.code==='email_unverified')setResend(true);
     if(err instanceof ApiError&&err.code==='verification_pending'){change('login');history.replaceState(null,'','/');}
     setError((err as Error).message);
   }finally{setBusy(false)}
 }
 const handle=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();void submit(mode)};
 return <>
   <div className="divider">or continue with email</div>
   <form className="tc-auth email-access" onSubmit={handle}>
      <div className="tc-field">
        <label htmlFor="email-access">Email address</label>
        <div className="tc-input"><Mail aria-hidden="true" size={18}/><input id="email-access" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);setResend(false)}} disabled={busy}/></div>
      </div>
      {mode!=='reset'&&<div className="tc-field">
        <div className="label-line"><label htmlFor="password-access">Password</label>{mode==='login'&&<a className="text-link" href="/?access=reset">Forgot password?</a>}</div>
        <div className="tc-input"><LockKeyhole aria-hidden="true" size={18}/><input id="password-access" type={show?'text':'password'} autoComplete={mode==='register'?'new-password':'current-password'} required maxLength={128} minLength={mode==='register'?6:1} value={password} onChange={e=>{setPassword(e.target.value);setResend(false)}} placeholder={mode==='register'?'Create a password':'Enter your password'} disabled={busy}/><button type="button" className="reveal" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
        {mode==='register'&&<small>Use at least 6 characters. A longer, unique password is recommended.</small>}
      </div>}
      {mode==='register'&&<div className="tc-field"><label htmlFor="confirm-access">Confirm password</label><div className="tc-input"><LockKeyhole aria-hidden="true" size={18}/><input id="confirm-access" type={show?'text':'password'} autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)} required minLength={6} maxLength={128} placeholder="Repeat your password" disabled={busy}/></div></div>}
      {notice&&<p className="notice" role="status">{notice}</p>}
      {error&&<p className="notice warn" role="alert">{error}</p>}
      {resend&&mode==='login'&&<button className="text-link resend" type="button" disabled={busy||!email||!password} onClick={()=>void submit('resend')}>Resend verification email</button>}
      <button className="tc-btn main-btn wide" type="submit" disabled={busy}>{busy?'Please wait…':mode==='register'?'Create account':mode==='reset'?'Send reset link':'Sign in'}</button>
      {mode==='login'?<p className="switch">New to TiedChain? <a className="text-link" href="/?access=register">Create an account</a></p>:<p className="switch"><a className="text-link" href="/">Back to sign in</a></p>}
   </form>
 </>
}
