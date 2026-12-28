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
  <div className={promo?"port port-with-promo":"port"}><div className="port-top"><Brand/></div>{promo&&<section className="discover-promo" aria-labelledby="discover-title"><h2 id="discover-title">Discover TiedChain</h2><p>See how we work together to improve the supply chain, from source to consumer.</p><video controls playsInline preload="none" poster="/assets/discover-tiedchain.jpg" aria-label="Discover TiedChain — introduction video in English with English captions"><source src="/assets/discover-tiedchain.mp4" type="video/mp4"/>Your browser does not support video playback.</video></section>}<div className="port-caption"><p>Supply chain tools</p><h2>Every detail<br/>counts.</h2></div></div>
  <div className="entry-main">
    <section className="enrol">{children}</section>
    <div className="entry-foot"><span>© TiedChain</span><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a><a href="mailto:tiedchain1@gmail.com">Contact support</a></div>
  </div>
 </main>
}
