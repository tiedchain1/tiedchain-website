import React from "react";
import type {ReactNode} from "react";
import {Check,GraduationCap,Store} from 'lucide-react';
import type {Role} from "./api";
import {Brand} from "./brand";
const choices=[{role:"merchant",name:"Merchant",text:"I manage purchasing, sales or inventory.",Icon:Store},{role:"student",name:"Student",text:"I’m learning how supply chains work.",Icon:GraduationCap}] as const;
export function Roles({initial}:{initial?:Role|null}){
 return <fieldset><legend>What’s your role?</legend>
  {choices.map(({role,name,text,Icon})=><label key={role} className="role">
    <input type="radio" name="role" value={role} defaultChecked={role===initial} required/>
    <span className="role-icon"><Icon size={24} strokeWidth={1.7}/></span><span><b>{name}</b><small>{text}</small></span><span className="radio"><Check size={14} strokeWidth={3}/></span>
  </label>)}
 </fieldset>
}
export function Shell({children,local,promo=false}:{children:ReactNode;local?:boolean;promo?:boolean}){
 return <main className="entry">
  <div className={promo?"port port-with-promo":"port"}><div className="port-top"><Brand/></div>{promo&&<section className="discover-promo" aria-labelledby="discover-title"><h2 id="discover-title">Discover TiedChain</h2><p>See how we work together to improve the supply chain, from source to consumer.</p><div className="intro-player" data-intro-player=""><video controls playsInline preload="none" width={960} height={540} poster="/assets/discover-tiedchain.jpg" aria-label="Discover TiedChain introduction"><source src="/assets/discover-tiedchain.mp4?v=4" type="video/mp4"/>Your browser does not support embedded video playback.</video><div className="intro-controls" data-player-controls="" hidden role="group" aria-label="Introduction video controls"><div className="intro-timeline"><input type="range" min="0" max="100" defaultValue="0" step="0.01" data-video-seek="" aria-label="Video playback position" disabled/><span data-video-time="">0:00 / 1:28</span></div><div className="intro-actions"><button type="button" data-video-start="" disabled>Restart</button><button type="button" data-video-back="" disabled aria-label="Back 10 seconds">−10s</button><button type="button" data-video-toggle="">Play</button><button type="button" data-video-forward="" disabled aria-label="Forward 10 seconds">+10s</button><button type="button" data-video-end="" disabled>End</button></div><div className="intro-options"><button type="button" data-video-mute="">Mute</button><button type="button" data-video-fullscreen="">Fullscreen</button><button type="button" data-video-retry="" hidden>Reload video</button></div></div><p className="intro-status" data-video-status="" role="status" hidden></p></div></section>}<div className="port-caption"><p>Supply chain tools</p><h2>Every detail<br/>counts.</h2></div></div>
  <div className="entry-main">
    <section className="enrol">{children}</section>
    <div className="entry-foot"><span>© TiedChain</span><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><a href="mailto:tiedchain1@gmail.com">Contact support</a></div>
  </div>
 </main>
}
