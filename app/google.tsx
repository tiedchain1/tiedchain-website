import {useEffect,useRef,useState} from "react";
import {api} from "./api";

let load:Promise<void>|undefined;
function loadGoogle(){
  if(!load)load=new Promise<void>((resolve,reject)=>{
    const el=document.createElement('script');
    el.src='https://accounts.google.com/gsi/client';el.async=true;
    el.onload=()=>resolve();el.onerror=()=>reject(Error("Google sign-in could not load. Check your connection and reload the page."));
    document.head.appendChild(el);
  });
  return load;
}
export function GoogleButton({clientId}:{clientId:string}){
 const ref=useRef<HTMLDivElement>(null);
 const [error,setError]=useState(''),[status,setStatus]=useState('Loading Google sign-in…');
 useEffect(()=>{
    let active=true;
    const timer=setTimeout(()=>{if(active&&!ref.current?.querySelector('iframe'))setError("Google is taking longer than expected. Allow Google sign-in and reload the page.")},15000);
    void Promise.all([loadGoogle(),api('google/start',{})]).then(([,data])=>{
      if(!active||!ref.current)return;
      if(!window.google)throw Error("Google sign-in is unavailable. Reload the page to try again.");
      const nonce=data.nonce;
      const id=window.google.accounts.id;
      id.initialize({client_id:clientId,nonce,auto_select:false,callback:async ({credential})=>{
        clearTimeout(timer);setError('');setStatus('Signing you in…');
        try{await api('google',{nonce,credential});location.replace('/')}
        catch(err){setStatus('');setError((err as Error).message+' Reload to try again.')}
      }});
      setError('');setStatus('');
      id.renderButton(ref.current,{theme:'outline',size:'large',width:Math.min(400,ref.current.offsetWidth),text:'continue_with',locale:'en',shape:'rectangular'});
    }).catch(err=>{clearTimeout(timer);if(active){setStatus('');setError(err.message)}});
    return ()=>{active=false;clearTimeout(timer)};
 },[clientId]);
 return <><div className="google-holder" ref={ref}/>{status&&!error&&<small role="status">{status}</small>}{error&&<><p role="alert" className="notice warn">{error}</p><button className="text-link" type="button" onClick={()=>location.reload()}>Reload sign-in</button></>}</>
}
