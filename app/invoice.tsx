"use client";
import {useEffect,useRef,useState} from "react";
import {Check, FileCheck2, FlaskConical, ShieldCheck, RotateCcw, SlidersHorizontal, X, BookOpen, Info, FilePlus2} from "lucide-react";
import {event} from "./metrics";
import {check,modeHelp,modes,kinds,parseNumber,title,netCents} from "@/lib/check";
import type {GiftMode,Kind,Row,Report} from "@/lib/check";
import {loadPdf} from "@/lib/reader";
import {FileBox,FileTabs,Editor,empty,sourceSet} from "./documents";
import type {Source,Sources} from "./documents";
import Results from "./results";
import "./invoice.css";

const headline=["Invoice check","Review entries","Invoice report"];
const sub=["Compare your supplier’s invoice with the price list and commercial terms.","Check the imported rows against each original document before confirming.","Review price and discount differences separately from free cases."];
const defaults={mode:"stack" as GiftMode,currency:"EUR",tolerance:"0.01",supplier:"",reference:""};
function dispose(src:Source){if(src.parsed)void src.parsed.pdf.destroy().catch(()=>{});}
function isReal(s:Sources){return kinds.some(k=>!!s[k].name&&!s[k].sample)}
async function sampleSource(k:Kind):Promise<Source>{
 const embedded=window.tcEmbedded?.pdfs[k];
 const res=embedded?new Response(Uint8Array.from(atob(embedded),c=>c.charCodeAt(0))):await fetch("/sample/"+k+".pdf");
 if(!res.ok)throw Error("Could not load the example. Try again.");
 const name=title[k]+".pdf";
 const file=new File([await res.blob()],name,{type:"application/pdf"});
 const parsed=await loadPdf(file,k);
 return {...empty(),name,parsed,file,rows:parsed.rows,sample:true};
}
export default function Invoice({role,initial=false}:{role:"merchant"|"student";initial?:boolean}){
 const [sources,setSources]=useState<Sources>(sourceSet);
 const [step,setStep]=useState(0),[active,setActive]=useState<Kind>("prices");
 const [busy,setBusy]=useState(""),[error,setError]=useState("");
 const [settings,setSettings]=useState(defaults),[refTotal,setRefTotal]=useState("");
 const [report,setReport]=useState<Report|null>(null);
 const [confirm,setConfirm]=useState<"reset"|"sample"|"next"|null>(null);
 const dialog=useRef<HTMLDialogElement>(null);
 const start=useRef<HTMLHeadingElement>(null);
 const live=useRef(true);
 const last=useRef(sources);last.current=sources;
 useEffect(()=>()=>{live.current=false;kinds.forEach(k=>dispose(last.current[k]))},[]);
 const touched=kinds.some(k=>sources[k].name);
 const sample=kinds.some(k=>sources[k].sample);
 const complete=kinds.every(k=>sources[k].confirmed);
 const real=isReal(sources);
 const [learn,setLearn]=useState(role==="student");
 const update=(k:keyof typeof defaults,value:string)=>{setSettings(p=>({...p,[k]:value}));setReport(null);setError("")};
 useEffect(()=>{if(confirm)dialog.current?.showModal();else if(dialog.current?.open)dialog.current.close()},[confirm]);
 function go(s:number){setStep(s);setError("");requestAnimationFrame(()=>{start.current?.focus({preventScroll:true});window.scrollTo({top:0,behavior:"instant"})})}
 function edit(k:Kind,current=sources){
   if(!current[k].name)setSources({...current,[k]:{...empty(),name:"Manual entry",rows:[k==="terms"?{scope:"SKU"}:{}]}});
   setActive(k);go(1);
 }
 function replace(k:Kind,src:Source){
   dispose(sources[k]);setSources({...sources,[k]:src});setReport(null);setError("");
   if(k==="invoice")setRefTotal(src.parsed?.total||"");
 }
 // A sample link from Home uses the same importer as the in-app action.
 useEffect(()=>{
   const url=new URL(window.location.href);
   if(!initial&&url.searchParams.get("sample")!=="1")return;
   if(window.tcEmbedded){void example();return}
   url.searchParams.delete("sample");
   window.history.replaceState(window.history.state,"",url);
   void example();
 },[]);
 function clear(next=false){
   if(next){replace("invoice",empty());setSettings({...settings,reference:""})}
   else{kinds.forEach(k=>dispose(sources[k]));setSources(sourceSet());setRefTotal("");setSettings(defaults);setReport(null)}
   go(0);
 }
 async function example(){
   setBusy("Reading three sample PDFs…");setError("");
   const data=sourceSet();
   try{
    for(const k of kinds){data[k]=await sampleSource(k);if(!live.current){kinds.forEach(id=>dispose(data[id]));return}}
    kinds.forEach(k=>dispose(sources[k]));
    setSources(data);setReport(null);setSettings({...defaults,supplier:"Seabrook Drinks",reference:"INV-1048"});setRefTotal(data.invoice.parsed?.total||"");
    edit("prices",data);
   }catch(e){kinds.forEach(k=>dispose(data[k]));setError((e as Error).message)}finally{setBusy("")}
 }
 async function read(k:Kind,f:File){
   if(!/\.pdf$/i.test(f.name)){setError("Select a PDF for the "+title[k].toLowerCase()+".");return}
   setBusy("Reading "+f.name+"…");setError("");
   try{
    const parsed=await loadPdf(f,k);if(!live.current){await parsed.pdf.destroy();return}event("pdf");
    replace(k,{...empty(),parsed,rows:parsed.rows,file:f,name:f.name});
   }catch(e){setError((e as Error).message)}finally{setBusy("")}
 }
 function review(data:Sources){
   const next=kinds.find(k=>!data[k].confirmed);
   if(next){
     if(!data[next].name){go(0);return}
     edit(next,data);return;
   }
   try{
    const result=check({prices:data.prices.rows,terms:data.terms.rows,invoice:data.invoice.rows},settings.mode,netCents(Number(settings.tolerance),1,[]));
    if(refTotal.trim()&&Math.abs(netCents(parseNumber(refTotal)??0,1,[])-result.billedAll)>result.tolerance){
      setActive("invoice");setStep(1);setSources({...data,invoice:{...data.invoice,confirmed:false}});
      requestAnimationFrame(()=>window.scrollTo({top:0}));setError("The entries total "+(result.billedAll/100).toFixed(2)+" "+settings.currency+", which differs from the invoice total you entered. Check for missing lines, extra charges or VAT.");
      return;
    }
    setReport(result);event(sample?"sample":"invoice_result");go(2);
   }catch(e){setError((e as Error).message)}
 }
 function approved(){
   const data={...sources,[active]:{...sources[active],confirmed:true}};
   setSources(data);review(data);
 }
 function entries(rows:Row[]){
   setSources({...sources,[active]:{...sources[active],rows,confirmed:false}});
   setError("");setReport(null);
 }
 const commands={reset:()=>clear(),sample:example,next:()=>clear(true)};
 const errorBar=error?<p role="alert" className="alert">{error}</p>:null;
 return <main className="tc-shell audit" data-unsaved={real} id="main">
 <div className="tc-flex heading">
  <div><h1 ref={start} tabIndex={-1}>{headline[step]}</h1><p>{sub[step]}</p></div>
  <div className="btns">
   {step!==2&&<button type="button" className="icon-btn reset" title="How it works" aria-label="How it works" aria-pressed={learn} onClick={()=>setLearn(!learn)}><BookOpen size={19}/></button>}
   {touched&&<button type="button" className="icon-btn reset" title="Start over" aria-label="Start over" disabled={!!busy} onClick={()=>setConfirm("reset")}><RotateCcw size={18}/></button>}
   {step===0&&!sample&&<button type="button" className="tc-btn sample-btn" disabled={!!busy} onClick={()=>real?setConfirm("sample"):example()}><FlaskConical size={18}/>Try sample PDFs</button>}
   {step===2&&!sample&&<button className="tc-btn" onClick={()=>setConfirm("next")}><FilePlus2 size={17}/>Next invoice</button>}
  </div>
 </div>
 {learn&&step!==2&&<aside className="lesson"><div><b>How the check works</b><p>Start with three PDFs from one supplier, all in the same currency and unit. Confirm the price list, then the terms and finally the invoice. For example, a €10 case with 10% and 5% discounts costs €8.55. A group deal can combine 10 peach and 6 lemon cases to reach a 16-case threshold.</p></div><button className="icon-btn" onClick={()=>setLearn(false)} aria-label="Close guide"><X size={17}/></button></aside>}
 {sample&&<div className="sample-note"><FlaskConical size={17}/><span>Sample · Fictional data</span><button className="text-btn" onClick={()=>setConfirm("reset")}>Exit sample</button></div>}
 {busy&&<div role="status" className="reading">{busy}</div>}
 {step===0&&<>
   <div className="tc-flex row-label"><h2>Documents</h2><p>One supplier · PDF up to 25 MB each</p></div>
   <div className="inputs">{kinds.map(k=><FileBox key={k} kind={k} src={sources[k]} busy={!!busy} onRead={f=>{if(sample){setError("Exit the sample first to add your own documents.");return}if(!sources[k].name||window.confirm("Replace this document and its entries?"))void read(k,f)}} onOpen={()=>edit(k)}
     onRemove={()=>{if(sample){setConfirm("reset");return}if(!sources[k].rows.length||window.confirm("Remove "+title[k].toLowerCase()+" and its entries?"))replace(k,empty())}}/>)}</div>
   {errorBar}
   <section className="tc-panel options"><h2><SlidersHorizontal size={19}/>Agreement settings</h2>
   <div className="setting-grid">
     <label>Overlapping free case offers<select value={settings.mode} onChange={e=>update("mode",e.target.value)}>{Object.entries(modes).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
     <label>Currency<select value={settings.currency} onChange={e=>update("currency",e.target.value)}><option value="EUR">EUR (€)</option><option value="GBP">GBP (£)</option><option value="USD">USD ($)</option></select></label>
     <label>Line tolerance<select value={settings.tolerance} onChange={e=>update("tolerance",e.target.value)}>{["0.00","0.01","0.02","0.05","0.10"].map(a=><option key={a} value={a}>{a} {settings.currency}</option>)}</select></label>
   </div>
   <p className="mode-info"><Info size={16}/>{modeHelp[settings.mode]}</p>
   <details className="optional"><summary>Supplier and invoice reference <span>(optional)</span><span className="chev">+</span></summary>
   <div className="metadata"><label>Supplier<input value={settings.supplier} maxLength={100} onChange={e=>update("supplier",e.target.value)}/></label>
   <label>Invoice reference<input value={settings.reference} maxLength={64} onChange={e=>update("reference",e.target.value)}/></label></div></details>
   </section>
   <div className="tc-flex confirm"><p className="privacy-message"><ShieldCheck size={18}/>Documents stay in this browser tab. Closing it clears your entries.</p>
   <button className="tc-btn main-btn" disabled={!!busy||!kinds.every(k=>sources[k].name)} onClick={()=>review(sources)}><FileCheck2 size={18}/>{complete?"Check invoice":"Review documents"}</button></div>
   <p className="file-help">Text PDFs work best. For scans, unusual layouts or written agreements, enter or correct the rows manually. Use prices per case before VAT.</p>
 </>}
 {step===1&&<>
   <FileTabs sources={sources} active={active} change={k=>sources[k].name?edit(k):go(0)}/>
   {errorBar}
   <Editor key={active} kind={active} src={sources[active]} onChange={entries} onConfirm={approved} onBack={()=>go(0)}
    refTotal={refTotal} setRefTotal={s=>{setRefTotal(s);entries(sources.invoice.rows)}} ready={kinds.every(k=>k===active||sources[k].confirmed)}/>
   <div className="current-settings"><span>{settings.currency} · {modes[settings.mode]} · {settings.tolerance} line tolerance</span><button className="text-btn" onClick={()=>go(0)}>Edit settings</button></div>
 </>}
 {step===2&&report&&<Results report={report} sample={sample} sources={sources} settings={settings} edit={()=>edit("invoice")} back={()=>go(0)}/>}
 <dialog ref={dialog} onCancel={()=>setConfirm(null)} className="tc-dialog">
  <h2>{confirm==="reset"?"Clear this check?":confirm==="next"?"Check another invoice?":"Load the sample?"}</h2><p>{confirm==="next"?"Keep the price list and commercial terms. The current invoice and report will be cleared.":"This will clear all current files and entries from this tab."}</p>
  <div className="btns"><button className="tc-btn" onClick={()=>setConfirm(null)}>Cancel</button><button className="tc-btn main-btn" onClick={()=>{if(confirm)commands[confirm]();setConfirm(null)}}>{confirm==="reset"?"Clear all":confirm==="next"?"Continue":"Use sample"}</button></div>
 </dialog>
 </main>
}

