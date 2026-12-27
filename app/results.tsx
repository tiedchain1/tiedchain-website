"use client";
import {useState} from "react";
import {CircleCheck, ChevronDown,FileSpreadsheet,SlidersHorizontal, PencilLine, CircleAlert} from "lucide-react";
import {event} from "./metrics";
import {modes} from "@/lib/check";
import type {Report} from "@/lib/check";
import {exportWorkbook,workbook} from "@/lib/report";
import type {Sources} from "./documents";

export default function Results({report:r,sample,sources,settings,edit,back}:{report:Report;sample:boolean;sources:Sources;settings:{supplier:string;reference:string;currency:string};edit:()=>void;back:()=>void}){
 const {supplier,reference,currency}=settings;
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 const affected=r.charges.filter(c=>c.issues.length);
 const [all,setAll]=useState(!affected.length);
 const rows=all?r.charges:affected;
 const fmt=new Intl.NumberFormat("en-IE",{style:"currency",currency});
 const cents=(x:number|null)=>x===null?"—":fmt.format(x/100);
 const unit=(x:number|null)=>x===null?"Not stated":new Intl.NumberFormat("en-IE",{style:"currency",currency,maximumFractionDigits:4}).format(x);
 const signed=(x:number|null)=>(x&&x>0?"+":"")+cents(x);
 const draft=[
   "Hello,","", "Could you please review "+(reference?"invoice "+reference:"the invoice")+" against the agreed terms?",
   ...affected.map(c=>[c.code,c.name,c.issues.join(", "),c.expected===null?"List price missing":"expected "+cents(c.expected)+", invoiced "+cents(c.actual)+" (difference "+signed(c.diff)+")"].filter(Boolean).join(" — ")),
   ...r.gifts.filter(g=>g.missing||g.extra).map(g=>g.scope+" "+g.code+" — "+g.due+" free cases due, "+g.credited+" allocated"+(g.missing?", "+g.missing+" missing":"")+(g.extra?", "+g.extra+" extra":"")),
   ...r.extraFree.map(g=>g.code+" — "+g.free+" extra free cases"),
   "", "Please confirm the differences and any corrections or credits due.","Thank you."
 ].join("\n");
 const incomplete=!!(r.unmatched||r.unmatchedRules.length);
 const wrong=!!(affected.length||r.missing||r.extra);
 async function download(){
   setError("");setBusy(true);
   try{await exportWorkbook(workbook(r,currency,supplier,reference,sources,sample),sample);event("export")}catch{setError("Could not export the report. Try the Excel download again.")}
   finally{setBusy(false)}
 }
 return <div className="report">
   <div className="tc-flex report-head"><div><h2>{[supplier,reference].filter(Boolean).join(" · ")||"Invoice summary"}</h2><p>{r.charges.length} invoice lines · {currency} excluding VAT · {modes[r.mode]}</p></div>
   <div className="btns"><button className="tc-btn" onClick={edit}><PencilLine size={16}/>Review entries</button><button className="tc-btn main-btn" disabled={busy} onClick={download}><FileSpreadsheet size={18}/>{busy?"Preparing…":"Export Excel"}</button></div></div>
   {error&&<p role="alert" className="alert">{error}</p>}
   {incomplete&&<div className="alert"><CircleAlert size={18}/> Partial check. {r.unmatched>0&&<span>{r.unmatched} invoice lines without a list price are excluded from monetary comparisons. </span>}
    {!!r.unmatchedRules.length&&<span>Terms outside the price list include {r.unmatchedRules.map(t=>t.scope+" "+t.code).join(", ")}. </span>}Check the product groups before relying on free case counts.</div>}
   {!wrong&&!incomplete&&<div className="success"><CircleCheck size={19}/> All confirmed lines and free case quantities match within tolerance.</div>}
   <div className="stats">
    <div><span>Above agreement</span><strong className={r.over?"warn-text":""}>{cents(r.over)}</strong><small>Before any credits</small></div>
    <div><span>Below agreement</span><strong>{cents(r.under)}</strong><small>Shown separately</small></div>
    <div><span>Missing free cases</span><strong className={r.missing?"warn-text":""}>{r.missing}</strong><small>{r.extra} additional cases</small></div>
    <div><span>Unpriced lines</span><strong>{r.unmatched}</strong><small>Out of {r.charges.length} lines</small></div>
   </div>
   <section className="tc-panel findings">
   <div className="tc-flex"><h2>Invoice lines</h2>
   <div className="segment"><button aria-pressed={!all} onClick={()=>setAll(false)}>Differences ({affected.length})</button><button aria-pressed={all} onClick={()=>setAll(true)}>All ({r.charges.length})</button></div>
   </div>
   {rows.length?<div className="scroll-table" role="region" aria-label="Charge comparison" tabIndex={0}><table><thead><tr><th>Product / SKU</th><th>Billed cases</th><th>Agreed net</th><th>Invoiced net</th><th>Difference</th><th>Finding</th></tr></thead>
    <tbody>{rows.map(c=><tr key={c.source}><td><details className="why"><summary>{c.name||c.code}<ChevronDown size={16}/></summary><div>
      <p>{c.detail}</p><p>Agreed case price {unit(c.list)} · Invoice case price {unit(c.billedPrice)}</p><p>Agreed discounts {c.terms} · Invoice discounts {c.applied}</p>
      <p>{c.paid} billed · {c.free} free · Invoice {c.source}</p></div></details><small>{c.code}</small></td>
     <td>{c.paid}</td><td>{cents(c.expected)}</td><td>{cents(c.actual)}</td><td className={c.diff!==null&&c.diff>r.tolerance?"warn-text":""}><b>{signed(c.diff)}</b></td><td><span className={"flag "+(!c.issues.length?"ok":"")}>{c.issues.join(" · ")||"Matches"}</span></td></tr>)}</tbody>
    </table></div>:<p className="empty-line">No price or discount differences found.</p>}
    <div className="reconcile"><b>All priced lines</b><span>Agreed {cents(r.expectedTotal)}</span><span>Invoiced {cents(r.billed)}</span><span>Net difference {signed(r.billed-r.expectedTotal)}</span></div>
    <p className="footnote">Open a product for its calculation. We apply discounts in sequence, round the line once and compare it with the stated net. The tolerance is {cents(r.tolerance)} per line.</p>
   </section>
   <section className="tc-panel findings"><h2>Free case offers</h2>
   {r.gifts.length?<div className="scroll-table" role="region" aria-label="Gift comparison" tabIndex={0}><table>
    <thead><tr><th>Offer</th><th>Deal</th><th>Eligible</th><th>Due</th><th>Allocated</th><th>Missing</th><th>Extra</th></tr></thead>
    <tbody>{r.gifts.map(g=><tr key={g.scope+g.code}><td><b>{g.scope} · {g.code}</b><small>{g.names}</small></td><td>{g.buy} + {g.gift}</td><td>{g.eligible}</td><td>{g.due}</td><td>{g.credited}</td><td><b className={g.missing?"warn-text":""}>{g.missing}</b></td><td>{g.extra}</td></tr>)}</tbody>
    </table></div>:<p className="empty-line">No free case offer applies to the matched products.</p>}
    {r.extraFree.map(x=><p className="footnote" key={x.code}>{x.code} · {x.free} free cases without an applicable offer.</p>)}
    <p className="footnote">Only complete batches of billed cases earn free cases. Each free case is allocated once.{r.mode==="stack"?" SKU offers take first priority. Remaining free cases count toward the group.":""} Missing cases have no monetary value in this report.</p>
   </section>
   {wrong&&<details className="tc-panel findings supplier-draft"><summary>Prepare a supplier email</summary>
   <p className="trade-hint">Review the findings before copying. This draft stays in this tab.</p>
   <textarea aria-label="Supplier email draft" rows={9} defaultValue={draft}/>
   <button className="text-btn" onClick={async e=>{
    const button=e.currentTarget,field=button.parentElement!.querySelector('textarea')!;
    try{await navigator.clipboard.writeText(field.value);button.textContent='Copied'}catch{field.select();button.textContent='Use Copy on the selected text'}
   }}>Copy draft</button></details>}
   <div className="tc-flex confirm"><p className="file-help">Verify discrepancies against the agreement before requesting a credit.</p><button className="tc-btn" onClick={back}><SlidersHorizontal size={17}/>Edit agreement settings</button></div>
 </div>;
}

