import {createRoot} from "react-dom/client";
import {useState,type FormEvent} from "react";
import {ShieldCheck,UserRound} from "lucide-react";
import {Shell,Roles} from "./shell";

import {GoogleButton} from "./google";
import {EmailAccess} from "./email";
import {api,logout,watchSession,type Setup,type Visitor} from "./api";
import "./globals.css";
import "./login.css";

function Notice({msg}:{msg:string}){return msg?<p role="alert" className="notice warn">{msg}</p>:null}
function MemberEntry({config}:{config:Setup}){
 return <>
   <h1>Welcome to TiedChain</h1>
   <p>{config.emailEnabled?"Sign in or create your account to get started.":"Use your Google account to sign up or sign in."}</p>
   {config.googleId?<div className="providers"><GoogleButton clientId={config.googleId}/></div>:
    <Notice msg="Sign-in is temporarily unavailable. Please contact support."/>}
   {config.emailEnabled&&config.firebaseWebKey&&<EmailAccess webKey={config.firebaseWebKey}/>}
   <div className="member-info">
     <p>New here? Choose Merchant or Student after you sign in. All five tools are free to try. No card required.</p>
     <p>{config.emailEnabled?"Use Google or any valid email address. We save your verified email, account ID, role and trial plan. Files you analyse stay in your browser.":"Use a Gmail or Google Workspace account. We save your email, Google account ID, role and trial plan. Files you analyse stay in your browser."}</p>

   </div>
 </>
}
function Account({visitor}:{visitor:Visitor}){
 const updating=!!visitor.role;
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(busy)return;
   setError('');setBusy(true);
   const form=new FormData(e.currentTarget);
   try{
     await api("profile",{uid:visitor.uid,role:form.get("role")});
     location.replace('/');
   }catch(err){setError((err as Error).message);setBusy(false)}
 }
 return <>
   <h1>{updating?"Your account":"Choose your role"}</h1>
   <p>{updating?'Manage how you use TiedChain.':'Choose the option that best describes you.'}</p>
   <p className="provider-chosen">{visitor.provider==='google'?'Signed in with Google':'Signed in with email'}</p>
   <div className="signed"><UserRound aria-hidden="true" size={18}/><span>{visitor.email}</span><button className="text-link" onClick={()=>void logout()}>Sign out</button></div>
   <form onSubmit={e=>void save(e)}>
     <Roles initial={visitor.role}/>
     <Notice msg={error}/>
     <button type="submit" disabled={busy} className="tc-btn main-btn wide">{updating?"Save changes":"Create account"}</button>
     {updating&&<a href="/" className="cancel">Return home</a>}
   </form>
   <p className="trust"><ShieldCheck size={18}/>Your role is saved to your account. Invoice files stay in your browser.</p>
   {updating&&<p className="trust">To delete your account, contact support from your registered address.</p>}
 </>
}
async function boot(){
 const root=document.getElementById('root')!;
 try{
   const data:Setup=await api('start');
   const {visitor,local}=data;
   if(visitor)watchSession(visitor);
   if(visitor?.role&&location.pathname.replace(/\/$/,'')!=='/account'){
     const css=document.createElement('link');css.rel='stylesheet';css.href='/workspace.css';document.head.appendChild(css);
     await new Promise<void>((resolve,reject)=>{
       const script=document.createElement('script');script.type='module';script.src='/workspace.js';
       script.onload=()=>resolve();script.onerror=()=>reject(Error("The workspace could not load. Please reload this page."));
       document.head.appendChild(script);
     });
     window.openWorkspace(visitor);return;
   }
   document.title=(visitor?'Account':'Sign up or sign in')+' | TiedChain';
   createRoot(root).render(<Shell local={local} promo={!visitor&&location.pathname==="/"}>{visitor?<Account visitor={visitor}/>:<MemberEntry config={data}/>}</Shell>);
 }catch(err){
   createRoot(root).render(<Shell><h1>Account access</h1><p>{(err as Error).message}</p><a className="tc-btn main-btn wide" href="/">Try again</a></Shell>);
 }
}
void boot();
