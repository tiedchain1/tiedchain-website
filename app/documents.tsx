"use client";
import {useEffect,useRef,useState} from "react";
import {Plus, Trash2, ClipboardPaste, ZoomIn, ZoomOut, FileText, Download, ScanText, FileSearch, PencilLine, ChevronDown, X, Upload, Check, Percent, Tags, ReceiptText} from "lucide-react";
import {fields,labels,validate,title,kinds,parseNumber} from "@/lib/check";
import {readPasted} from "@/lib/reader";
import type {Row,Kind} from "@/lib/check";
import type {Parsed} from "@/lib/reader";
export type Source={name:string;rows:Row[];file?:File;parsed?:Parsed;confirmed:boolean;sample?:boolean};
export type Sources=Record<Kind,Source>;
export const empty=():Source=>({name:"",rows:[],confirmed:false});
export function sourceSet():Sources{return {prices:empty(),terms:empty(),invoice:empty()}}
const specs={
 prices:{Icon:Tags,short:"Price list",intro:"Product codes, groups and the agreed price per case.",hint:"Use one row per SKU. Assign the same group code to products that share an offer. Enter the list price before discounts and VAT."},
 terms:{Icon:Percent,short:"Terms",intro:"Sequential discounts and free case offers by SKU or group.",hint:"Use the SKU or group code from your price list. Discounts apply one after another. A SKU discount replaces the group sequence. Leave all three blank to inherit it. Buy 10 and Free 3 means three cases for every ten billed."},
 invoice:{Icon:ReceiptText,short:"Invoice",intro:"Billed quantities, free cases, discounts and net line totals.",hint:"Enter billed and free cases separately. Use 0 billed for a free-only line. Case price is before discounts. Net line is the total after discounts, before VAT. It takes precedence if both are provided."}
};
export function FileBox({kind,src,busy,onOpen,onRead,onRemove}:{kind:Kind;src:Source;busy:boolean;onOpen:()=>void;onRead:(f:File)=>void;onRemove:()=>void}){
 const ref=useRef<HTMLInputElement>(null);
 const [hover,setHover]=useState(false);
 const {Icon,intro}=specs[kind];
 const active=!!src.name;
 return <section className={"file-box "+kind+(active?" filled":"")+(hover?" hover":"")} onDragOver={e=>{e.preventDefault();setHover(true)}} onDragLeave={()=>setHover(false)} onDrop={e=>{e.preventDefault();setHover(false);if(!busy&&e.dataTransfer.files[0])onRead(e.dataTransfer.files[0])}}>
   <div className="tc-flex"><span className="pict"><Icon size={24} strokeWidth={1.8}/></span>{active?<button className="icon-btn" type="button" disabled={busy} onClick={onRemove} aria-label={"Remove "+title[kind]}><X size={19}/></button>:<span className="extension">PDF</span>}</div>
   <h2>{title[kind]}</h2><p>{intro}</p>
   <input type="file" accept=".pdf,application/pdf" aria-label={title[kind]+" PDF"} hidden ref={ref} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)onRead(f)}}/>
   {active?<div className="attached"><FileText size={20}/><div><b title={src.name}>{src.name}</b><small>{src.rows.length} rows · {src.confirmed?"Confirmed":"Review required"}</small></div></div>:<button type="button" className="drop-file" onClick={()=>ref.current?.click()} disabled={busy}><Upload size={19}/>Choose PDF<span>or drop a file here</span></button>}
   <button className="text-btn" type="button" disabled={busy} onClick={onOpen}><PencilLine size={15}/>{active?"Review entries":"Enter manually"}</button>
 </section>;
}
export function FileTabs({active,sources,change}:{active:Kind;sources:Sources;change:(k:Kind)=>void}){
 return <div className="file-tabs" aria-label="Review documents">{kinds.map(k=>{
 const {Icon,short}=specs[k];const src=sources[k];
 return <button type="button" key={k} className={k===active?"active":""} aria-pressed={k===active} onClick={()=>change(k)}>
 {src.confirmed?<Check className="yes" size={19}/>:<Icon size={19}/>}<span>{short}</span><small>{src.name?src.rows.length:"–"}</small></button>
 })}</div>
}
function Viewer({doc}:{doc:Source}){
 const [p,setP]=useState(1),[zoom,setZoom]=useState(1),[text,setText]=useState(false),[error,setError]=useState(false);
 const area=useRef<HTMLDivElement>(null);
 const parsed=doc.parsed!;
 useEffect(()=>{
  let dead=false;
  setError(false);
  if(!text)parsed.pdf.getPage(p).then(async page=>{
    if(dead)return;
    const c=document.createElement("canvas");
    const natural=page.getViewport({scale:1});
    const v=page.getViewport({scale:Math.min(2400/natural.width,2900/natural.height)});
    c.width=Math.floor(v.width);c.height=Math.floor(v.height);c.setAttribute("aria-label","Page "+p+" of "+doc.name);
    await page.render({canvas:c,viewport:v}).promise;
    if(!dead)area.current?.replaceChildren(c);
  }).catch(()=>{if(!dead)setError(true)});
  return ()=>{dead=true};
 },[parsed,p,text]);
 function download(){
   if(!doc.file)return;
   const url=URL.createObjectURL(doc.file);
   const a=document.createElement("a");a.href=url;a.download=doc.file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),12000);
 }
 return <div className="viewer"><div className="doc-tools">
  <b title={doc.name}>{doc.name}</b>
  {parsed.pages.length>1&&<select aria-label="Document page" value={p} onChange={e=>setP(+e.target.value)}>{parsed.pages.map((_,i)=><option key={i} value={i+1}>Page {i+1} of {parsed.pages.length}</option>)}</select>}
  {!text&&<><button className="icon-btn" aria-label="Zoom out" disabled={zoom<=.75} onClick={()=>setZoom(zoom-.25)}><ZoomOut size={18}/></button><button className="icon-btn" aria-label="Zoom in" disabled={zoom>=3} onClick={()=>setZoom(zoom+.25)}><ZoomIn size={18}/></button></>}
  <button className="text-btn" onClick={()=>setText(!text)}>{text?<FileText size={17}/>:<ScanText size={17}/>}{text?"PDF":"Text"}</button>
  <button className="icon-btn" aria-label="Download original PDF" title="Download original PDF" onClick={download}><Download size={18}/></button>
 </div>
 <div className="paper-view">{text?<pre>{parsed.pages[p-1]||"No readable text on this page. Enter the lines manually."}</pre>:error?<p>Unable to preview this page. Download the original PDF to check the entries.</p>:<div key={p} ref={area} style={{width:zoom*100+"%",maxWidth:zoom*760+"px"}}/>}</div></div>
}
function Header({kind}:{kind:Kind}){
 return <>{fields[kind].map(f=><th key={f} className={"f-"+f}>{kind==="terms"&&f==="code"?"SKU / group":labels[f]}</th>)}</>;
}
const limit=40;
export function Editor({kind,src,onChange,onConfirm,onBack,refTotal,setRefTotal,ready}:{kind:Kind;src:Source;onChange:(rows:Row[])=>void;onConfirm:()=>void;onBack:()=>void;refTotal:string;setRefTotal:(s:string)=>void;ready:boolean}){
 const [show,setShow]=useState(!!src.parsed);
 const [paste,setPaste]=useState(""),[pasting,setPasting]=useState(false),[issue,setIssue]=useState("");
 const [page,setPage]=useState(0);
 const start=Math.min(page,Math.max(0,Math.ceil(src.rows.length/limit)-1))*limit;
 function update(rows:Row[]){setIssue("");onChange(rows)}
 function add(rows:Row[]){
   const current=src.rows.filter(r=>fields[kind].some(f=>f!=="scope"&&r[f]?.trim()));
   if(current.length+rows.length>5000){setIssue("Use up to 5,000 rows per document.");return}
   update([...current,...rows]);setPage(Math.floor(current.length/limit));
 }
 function confirm(){
   const msg=validate(kind,src.rows);
   if(msg){setIssue(msg); const idx=/^Row (\d+)/.exec(msg);if(idx)setPage(Math.floor((Number(idx[1])-1)/limit));return}
   if(kind==="invoice"&&refTotal.trim()&&(parseNumber(refTotal)===null||!Number.isFinite(parseNumber(refTotal)))){setIssue("Enter a valid net total or clear the optional field.");return}
   onConfirm();
 }
 const {parsed}=src;
 return <section className="tc-panel sheet">
   <div className="tc-flex sheet-title"><h2>Review {title[kind].toLowerCase()}</h2>
   {parsed&&<button type="button" className="tc-btn" onClick={()=>setShow(!show)}><FileSearch size={17}/>{show?"Hide original":"View original"}</button>}</div>
   <p className="guide">{specs[kind].hint}</p>
   {parsed&&<div className={"import-info "+(parsed.unreadPages.length||parsed.skipped?"attention":"")}>
    {parsed.unreadPages.length>0&&<b>No rows detected on {parsed.unreadPages.length===1?"page":"pages"} {parsed.unreadPages.join(", ")}. </b>}
    {!!parsed.skipped&&<b>{parsed.skipped} {parsed.skipped===1?"line with numbers needs":"lines with numbers need"} a manual check. </b>}
    {src.rows.some(r=>r._converted)&&<b>We treated lines with a 100% discount and zero net as free cases. Verify these entries. </b>}Check every page against the original. Add missing lines and correct any values before confirming.
   </div>}
   {show&&parsed&&<Viewer doc={src}/>}
   <div className="tc-flex data-actions"><b>{src.rows.length} {src.rows.length===1?"entry":"entries"}</b><div className="btns">
     <button className="text-btn" onClick={()=>{setPasting(!pasting);setIssue("")}}><ClipboardPaste size={16}/>Paste rows</button>
     <button className="text-btn" onClick={()=>add([{scope:"SKU"}])}><Plus size={17}/>Add row</button></div></div>
   {pasting&&<div className="paste-zone"><label>Paste columns in table order, separated by tabs or semicolons<textarea value={paste} rows={3} onChange={e=>setPaste(e.target.value)} placeholder={fields[kind].map(f=>labels[f]).join("; ")}/></label>
   <button className="tc-btn" onClick={()=>{try{const rows=readPasted(kind,paste);if(!rows.length)throw Error("Paste at least one row.");add(rows);setPaste("");setPasting(false)}catch(e){setIssue((e as Error).message)}}}>Append rows</button></div>}
   {src.rows.length?<div className="scroll-table" role="region" aria-label="Edit document lines" tabIndex={0}><table className={"editor editor-"+kind}><thead><tr><th>Row</th><Header kind={kind}/><th aria-label="Actions"/></tr></thead>
    <tbody>{src.rows.slice(start,start+limit).map((r,i)=>{
     const n=start+i;
     function set(f:string,v:string){const rows=src.rows.slice();rows[n]={...r,[f]:v};update(rows)}
     return <tr key={n}><td>{n+1}{r._page&&<small>p. {r._page}</small>}</td>
      {fields[kind].map(f=><td key={f}>{f==="scope"?<select aria-label={"Scope row "+(n+1)} value={r.scope||""} onChange={e=>set(f,e.target.value)}><option value="" disabled>Pick</option><option>SKU</option><option>Group</option></select>:<input aria-label={labels[f]+" row "+(n+1)} maxLength={f==="name"?160:70} autoComplete="off" inputMode={["code","group","name"].includes(f)?"text":"decimal"} value={r[f]??""} onChange={e=>set(f,e.target.value)} placeholder="–"/>}</td>)}
      <td><button className="icon-btn" aria-label={"Delete row "+(n+1)} onClick={()=>update(src.rows.filter((_,j)=>j!==n))}><Trash2 size={16}/></button></td></tr>
    })}</tbody></table></div>:<button className="empty-add" onClick={()=>add([{scope:"SKU"}])}><Plus size={17}/>Add your first row</button>}
   {src.rows.length>limit&&<div className="btns pagination"><button disabled={start===0} className="tc-btn" onClick={()=>setPage(start/limit-1)}>Previous</button>{start+1}–{Math.min(src.rows.length,start+limit)} of {src.rows.length}<button disabled={start+limit>=src.rows.length} className="tc-btn" onClick={()=>setPage(start/limit+1)}>Next</button></div>}
   {kind==="invoice"&&<label className="total-field">Invoice net total, excluding VAT {src.parsed?.total&&"· Check the extracted amount"}<input inputMode="decimal" placeholder="Optional cross-check" value={refTotal} onChange={e=>{setRefTotal(e.target.value);setIssue("")}}/></label>}
   {issue&&<p role="alert" className="alert">{issue}</p>}
   <div className="tc-flex confirm"><button className="tc-btn" onClick={onBack}>Back to documents</button><button className="tc-btn main-btn" onClick={confirm}><Check size={18}/>{ready?"Confirm & check invoice":"Confirm "+specs[kind].short.toLowerCase()}</button></div>
 </section>
}

