import {useLayoutEffect,useState,useRef,useEffect} from "react";
import {Frame,type Preview} from "./access";
import {api,type Visitor} from "./api";
import Invoice from "./invoice";
import {SupplierComparison,Quotation} from "./trade";
import {Membership,Usage} from "./membership";
import {event} from "./metrics";
import home from "../lib/pages/home.html";
import forecast from "../lib/pages/forecasting-demo.html";
import stock from "../lib/pages/stock-recovery.html";
import tutorials from "../lib/pages/tutorials.html";
import services from "../lib/pages/ai-solutions.html";
import about from "../lib/pages/about.html";
import {connectApp} from "../public/assets/app.mjs";
import {connectServices} from "../public/assets/services.mjs";
import "./home.css";
import "./commerce.css";

const routes:Record<string,[string,string,string?]>={
  "/":["home","Home",home],
  "/forecasting-demo":["forecast","Demand forecast",forecast],
  "/stock-recovery":["stock","Stock recovery",stock],
  "/tutorials":["tutorials","Video tutorials",tutorials],
  "/ai-solutions":["services","AI services",services],
  "/about":["about","About the founder",about],
  "/invoice-check":["invoice","Invoice check"],
  "/supplier-comparison":["compare","Supplier comparison"],
  "/quotation":["quote","Quotations"],
  "/plans":["pricing","Subscription plans"],
  "/usage":["usage","Site activity"]
};
function move(anchor:string){
 const target=anchor?document.getElementById(anchor.slice(1)):null;
 if(target)target.scrollIntoView?.();else window.scrollTo(0,0);
}
function Page({tool,source,query,anchor,portable,visitor}:{tool:string;source:string;query:string;anchor:string;portable:boolean;visitor:Visitor}){
 const page=useRef<HTMLDivElement>(null);
 let html=source;
 if(portable)html=source.replace(/ srcset="[^"]*"/g,'').replace('/assets/distribution.webp',window.tcEmbedded!.photo).replaceAll('/assets/icons.svg#','#');
 useLayoutEffect(()=>{
   const root=page.current!,params=new URLSearchParams(query);
   if(tool==='services')connectServices(root,params,event,portable,{
     mode:visitor.contactMode,email:visitor.email,
     send:fields=>api('contact',{uid:visitor.uid,...fields})
   });
   else if(tool!=='about'&&tool!=='tutorials')connectApp(root,tool,params,anchor,event);
   if(anchor)move(anchor);
 },[tool,query,anchor,portable,visitor]);
 return <div ref={page} data-tool={tool} dangerouslySetInnerHTML={{__html:html}}/>;
}
export function Portal({initial,preview}:{initial:Visitor;preview?:Preview}){
 const [visitor,update]=useState(initial);
 const portable=!!preview;
 const [route,go]=useState(()=>portable?'/':location.pathname+location.search+location.hash);
 const current=new URL(route,'https://preview.invalid');
 const candidate=current.pathname.replace(/\/$/,'')||'/';
 const path=Object.hasOwn(routes,candidate)&&(candidate!=='/usage'||visitor.owner)?candidate:'/';
 const [tool,title,source]=routes[path];
 const sample=current.searchParams.get('sample')==='1';
 useLayoutEffect(()=>{
  document.title=title+' | TiedChain';
  event(tool);
  if(portable&&!current.hash)window.scrollTo(0,0);
 },[route]);
 useEffect(()=>{
  const protect=(e:BeforeUnloadEvent)=>{
    if(!document.querySelector('[data-unsaved=true]'))return;
    e.preventDefault();e.returnValue=true;
  };
  window.addEventListener('beforeunload',protect);
  return ()=>window.removeEventListener('beforeunload',protect);
 },[]);
 function click(e:React.MouseEvent){
   const el=(e.target as Element).closest('a');
   if(!el)return;
   const dest=el.getAttribute('href')||'';
   if(dest.startsWith('mailto:'))event('mail');
   if(!portable||(!dest.startsWith('/')&&!dest.startsWith('#')))return;
   e.preventDefault();
   const menu=el.closest('details');if(menu)menu.open=false;
   if(dest.startsWith('#')){move(dest);return}
   if(dest===route){window.scrollTo(0,0);return}
   if(document.querySelector('[data-unsaved=true]')&&!window.confirm('Leave this page? Unsaved entries in this tool will be cleared.'))return;
   go(dest);
 }
 return <div onClick={click} className="tc-portal"><Frame visitor={visitor} path={path} preview={preview}>
 <div key={route} className="tc-body">
 {source?<Page tool={tool} source={source} query={current.search} anchor={current.hash} portable={portable} visitor={visitor}/>:
  tool==='invoice'?<Invoice role={visitor.role!} initial={sample}/>:
  tool==='compare'?<SupplierComparison initial={sample}/>:
  tool==='quote'?<Quotation initial={sample}/>:
  tool==='pricing'?<Membership visitor={visitor} offline={portable} change={plan=>update({...visitor,plan})}/>:<Usage offline={portable}/>}
 </div>
 </Frame></div>
}
