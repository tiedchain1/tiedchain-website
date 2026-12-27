import {useEffect,useRef,useState} from 'react';
import {ArrowRight,ArrowLeft,FileSpreadsheet,FlaskConical,Plus,Printer,Trash2,Upload} from 'lucide-react';
import {type Row,key} from '../lib/check';
import {loadPdf} from '../lib/reader';
import {fileTools} from '../lib/file-tools';
import {compareLists,inputList,listFields,listHead,sampleLists,money,currencies,sampleQuote,quoteTotals,comparisonSheets} from '../lib/trade';
import {event} from './metrics';
import {dayKey} from '../lib/catalog.mjs';

function Currency({value,set}:{value:string;set:(s:string)=>void}){
 return <label>Currency<select value={value} onChange={e=>set(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
}
async function download(name:string,sheets:unknown[]){
 const {writeWorkbook}=await (await fileTools()).excel();
 await writeWorkbook('TiedChain_'+name+'.xlsx',sheets);event('export');
}
function Excel({name,sheets,label='Export Excel'}:{name:string;sheets:()=>unknown[];label?:string}){
 const [failed,fail]=useState(false),[busy,setBusy]=useState(false);
 return <><button type="button" className="tc-btn" disabled={busy} onClick={async()=>{setBusy(true);fail(false);try{await download(name,sheets())}catch{fail(true)}finally{setBusy(false)}}}><FileSpreadsheet size={17}/>{busy?'Preparing…':label}</button>{failed&&<span role="alert">Could not prepare Excel. Try again.</span>}</>
}
function Grid({label,rows,fields,heads,change,limit=500}:{label:string;rows:Row[];fields:string[];heads:string[];change:(rows:Row[])=>void;limit?:number}){
 const [page,setPage]=useState(0),start=25*Math.min(page,Math.max(0,Math.ceil(rows.length/25)-1));
 const text=['code','name'];
 return <div className="tr-grid">
 <div className="scroll-table editor" tabIndex={0} role="region" aria-label={label}><table><thead><tr>{heads.map(h=><th key={h}>{h}</th>)}<th aria-label="Remove item"/></tr></thead>
 <tbody>{rows.slice(start,start+25).map((r,z)=>{
  const i=start+z;
  return <tr key={i}>{fields.map((f,j)=><td key={f}><input aria-label={label+' · '+heads[j]+' · row '+(i+1)} inputMode={text.includes(f)?'text':'decimal'} value={r[f]??''} maxLength={f==='name'?140:f==='code'?70:20} placeholder={text.includes(f)?(f==='code'?'Code':'Description'):'—'} onChange={e=>change(rows.map((l,n)=>n===i?{...l,[f]:e.target.value}:l))}/></td>)}
  <td><button className="icon-btn" type="button" aria-label={'Remove '+label+' row '+(i+1)} onClick={()=>change(rows.filter((_,n)=>n!==i))}><Trash2 size={16}/></button></td></tr>
 })}</tbody></table></div>
 <div className="tc-flex"><button type="button" disabled={rows.length>=limit} className="text-btn" onClick={()=>{change([...rows,{}]);setPage(Math.floor(rows.length/25))}}><Plus size={16}/>Add product</button>
 <div className="btns">{start>0&&<button type="button" className="text-btn" onClick={()=>setPage(start/25-1)}>Previous</button>}<small>{rows.length?start+1:0}–{Math.min(rows.length,start+25)} of {rows.length}</small>{start+25<rows.length&&<button className="text-btn" type="button" onClick={()=>setPage(start/25+1)}>Next</button>}</div></div></div>
}
function Section({title,intro,children}:{title:string;intro:string;children:React.ReactNode}){
 return <div className="tc-flex heading"><div><h1>{title}</h1><p>{intro}</p></div><div className="btns">{children}</div></div>
}
function top(){window.scrollTo(0,0)}
const blankLists=():Row[][]=>[[{}],[{}]];
function compareSample(){return sampleLists.map(list=>list.map(x=>({...x})))}
export function SupplierComparison({initial}:{initial:boolean}){
 const [lists,setLists]=useState(initial?compareSample:blankLists),[sample,setSample]=useState(initial);
 const [names,setNames]=useState(initial?['Seabrook Drinks','Orchard Wholesale']:['Supplier A','Supplier B']);
 const [currency,setCurrency]=useState('EUR'),[quantity,setQuantity]=useState('20'),[overrides,setOverrides]=useState<Record<string,string>>({});
 const [info,setInfo]=useState(['','']),[busy,setBusy]=useState(false),[err,setErr]=useState('');
 const [result,setResult]=useState<ReturnType<typeof compareLists>|null>(null);
 const [verified,verify]=useState(false);
 const [batch,reload]=useState(0);
 const prices=money(currency),unit=money(currency,4);
 const problem=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(err)problem.current?.focus()},[err]);
 function reset(use:boolean){
  if(!sample&&lists.some(a=>a.some(r=>Object.values(r).some(Boolean)))&&!window.confirm('Replace both lists and clear the quantities?'))return;
  setLists(use?compareSample():blankLists());setNames(use?['Seabrook Drinks','Orchard Wholesale']:['Supplier A','Supplier B']);
  setSample(use);setInfo(['','']);setErr('');setCurrency('EUR');setQuantity('20');setOverrides({});setResult(null);verify(false);reload(v=>v+1);top();
 }
 function replace(index:number,rows:Row[]){
  setLists(lists.map((s,i)=>i===index?rows:s));setErr('');verify(false);
 }
 async function receive(i:number,file:File){
  if(lists[i].some(row=>Object.values(row).some(Boolean))&&!window.confirm('Replace the products in this list?'))return;
  setBusy(true);setErr('');
  try{
   let rows:Row[],note='';
   if(/\.pdf$/i.test(file.name)){
    const pdf=await loadPdf(file,'prices');
    try{
     if(!pdf.rows.length||pdf.rows.length>500)throw Error('Could not find 1–500 product rows. Check the PDF text or enter the list manually.');
     rows=pdf.rows;
     note=' · '+pdf.skipped+' possible skipped rows · '+pdf.unreadPages.length+' pages without rows. Check packs and add any discounts or gifts manually.';
     event('pdf');
    }finally{await pdf.pdf.destroy()}
   }else{
    const reader=await (await fileTools()).excel();
    rows=inputList(await reader.readRows(file,true));event('sheet');
   }
   replace(i,rows);setInfo(info.map((v,j)=>i===j?file.name+' · '+rows.length+' products'+note:v));reload(v=>v+1);
  }catch(e){setErr((e as Error).message)}finally{setBusy(false)}
 }
 function calculate(){
  try{
   if(names.some(n=>!n.trim())||key(names[0])===key(names[1]))throw Error('Enter two different supplier names.');
   if(!sample&&!verified)throw Error('Confirm the codes, prices, terms and case sizes before comparing.');
   setResult(compareLists(lists[0],lists[1],overrides,quantity));
   setErr('');event(sample?'sample':'compare_result');top();
  }catch(e){setErr((e as Error).message)}
 }
 const codes=Array.from(new Set(lists.flat().map(r=>key(r.code)).filter(Boolean)));
 const [a,b]=names;
 const label=(index:number)=>index?'B':'A';
 return <main className="tc-shell audit commerce" data-unsaved={!sample&&lists.some(l=>l.some(r=>Object.values(r).some(Boolean)))} id="main">
 <Section title="Supplier comparison" intro="Compare two price lists by SKU, using the same billed quantities.">
 {result?<><button className="tc-btn" onClick={()=>{setResult(null);top()}}><ArrowLeft size={17}/>Edit lists</button>
 <Excel name={(sample?'Sample_':'')+'Supplier_Comparison'} sheets={()=>comparisonSheets(result,a,b,currency,sample)}/></>:<>
 <Excel label="Excel template" name="Supplier_Template" sheets={()=>[['Price list',[listHead,...sampleLists[0].map(r=>listFields.map(f=>r[f]??''))]]]}/>
 {!sample&&<button className="tc-btn" disabled={busy} onClick={()=>reset(true)}><FlaskConical size={17}/>Use sample lists</button>}</>}
 </Section>
 {sample&&<div className="sample-note"><FlaskConical size={17}/>Fictional supplier lists<button className="text-btn" onClick={()=>reset(false)}>Use my data</button></div>}
 {!result?<><section className="tc-panel options">
 <div className="trade-fields"><Currency value={currency} set={setCurrency}/><label>Default billed cases per SKU<input value={quantity} inputMode="numeric" onChange={e=>setQuantity(e.target.value)}/></label></div>
 <p className="trade-hint">Use the same currency and case size for each SKU. Enter sequential discounts as percentages. A 10 + 1 offer gives one extra case per ten billed. Freight and VAT are excluded.</p>
 </section>
 <fieldset className="plain" disabled={busy}>{lists.map((list,i)=><section className="tc-panel options" key={i}>
 <div className="tc-flex"><label className="supplier-label"><span>{label(i)}</span><input aria-label={'Supplier '+label(i)} value={names[i]} maxLength={80} onChange={e=>setNames(names.map((n,j)=>j===i?e.target.value:n))}/></label>
 {!sample&&<label className="tc-btn picker"><Upload size={17}/>Import PDF or spreadsheet<input type="file" aria-label={'Price list '+label(i)} accept=".pdf,.xlsx,.xls,.csv,.tsv" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void receive(i,f)}}/></label>}</div>
 {info[i]&&<p className="trade-hint" role="status">{info[i]}</p>}
 <Grid key={batch} label={'List '+label(i)} fields={listFields} heads={listHead} rows={list} change={r=>replace(i,r)}/>
 </section>)}</fieldset>
 {busy&&<p className="reading" role="status">Reading price list…</p>}
 {codes.length>0&&<details className="tc-panel per-item"><summary>Set quantities by SKU ({codes.length})</summary><p className="trade-hint">Leave a field empty to use the default quantity.</p><div className="trade-fields">{codes.map(c=><label key={c}>{c}<input placeholder={quantity} inputMode="numeric" value={Object.hasOwn(overrides,c)?overrides[c]:''} onChange={e=>setOverrides({...overrides,[c]:e.target.value})}/></label>)}</div></details>}
 <p className="trade-hint">PDF import reads SKU, description and list price. Check all rows and add case sizes and offers before comparing. For spreadsheets, use the template and enter 10 for 10%. Up to 500 products per supplier.</p>
 <div className="tc-flex confirm">{sample?<span className="file-help">You can edit these sample prices and offers.</span>:<label className="agree"><input type="checkbox" checked={verified} onChange={e=>verify(e.target.checked)}/>I checked the SKUs, terms, currency and pack sizes.</label>}
 <button className="tc-btn main-btn" disabled={busy} onClick={calculate}>Compare suppliers<ArrowRight size={17}/></button></div>
 {err&&<p role="alert" ref={problem} tabIndex={-1} className="alert">{err}</p>}</>:<>
 <section className="stats">
 {[[a,prices.format(result.costA/100)],[b,prices.format(result.costB/100)],['Lowest mixed invoice',prices.format(result.split/100)],['Comparable SKUs',result.matched+' / '+result.lines.length]].map(([k,v],i)=><div key={i}><span>{k}</span><strong>{i<3&&!result.matched?'—':v}</strong></div>)}</section>
 <section className="tc-panel findings"><h2>Cost per delivered case</h2><p className="trade-hint">Each price includes sequential discounts and free cases. Invoice totals above use matched lines only and the same number of billed cases. The lowest mixed invoice takes the smaller bill for each comparable SKU.</p>
 {result.excluded>0&&<p className="alert">{result.excluded} {result.excluded===1?'product':'products'} excluded. Check missing SKUs and pack sizes before ordering.</p>}
 <div className="scroll-table" tabIndex={0}><table><thead><tr>{['Product','Billed','A · '+a,'B · '+b,'Lower case cost','Invoice A − B'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{result.lines.map(l=><tr key={l.code}><td><b>{l.name||l.code}</b><small>{l.code}</small></td><td>{l.x?.paid??l.y?.paid}</td>
 {[l.x,l.y].map((x,i)=><td key={i}>{x?<><b>{unit.format(x.unit/100)}</b><small>{prices.format(x.cents/100)} net · {x.free} free</small><small>{x.pack?x.pack+' units':'Pack not specified'} · {x.discount}</small></>:'—'}</td>)}
 <td><span className={'flag '+(l.reason?'':'ok')}>{l.reason||(l.winner==='A'?a:l.winner==='B'?b:'Tie')}</span></td><td>{l.diff===null?'—':prices.format(l.diff/100)}</td></tr>)}</tbody></table></div>
 <p className="trade-hint">Positive differences mean A charges more. A lower case cost can still mean a larger invoice when extra cases are included.</p></section>
 </>}
 </main>
}

const quoteFields=['code','name','qty','price','discount','vat'];
const quoteHeaders=['SKU','Product','Cases','Case price','Discount %','VAT %'];
function quoteDetails(sample:boolean){
 const today=dayKey();
 const end=new Date(today+'T12:00:00Z');end.setUTCDate(end.getUTCDate()+14);
 return {seller:sample?'Harbour Trading':'',contact:sample?'sales@harbour.example':'',customer:sample?'Bay Street Café':'',
  ref:sample?'Q-1048':'',date:today,until:dayKey(end),currency:'EUR',
  terms:sample?'Delivery to one address within five working days of order confirmation. Payment due within 30 days.':''};
}
const quoteRows=(sample:boolean):Row[]=>sample?sampleQuote.map(r=>({...r})):[{qty:'1',discount:'0'}];
export function Quotation({initial}:{initial:boolean}){
 const [sample,sampleMode]=useState(initial),[items,change]=useState(()=>quoteRows(initial));
 const [data,set]=useState(()=>quoteDetails(initial)),[report,finish]=useState<ReturnType<typeof quoteTotals>|null>(null);
 const [err,setErr]=useState(''),[batch,reload]=useState(0);
 const prices=money(data.currency),unit=money(data.currency,4);
 function reset(next:boolean){
  if(!sample&&(data.customer||data.contact||data.terms||data.ref||data.seller||items.some(r=>r.name||r.price||r.code))&&!window.confirm('Replace this draft?'))return;
  sampleMode(next);set(quoteDetails(next));change(quoteRows(next));finish(null);setErr('');reload(v=>v+1);top();
 }
 function preview(){
  try{
   if(!data.seller.trim()||!data.customer.trim()||!data.ref.trim())throw Error('Include the issuer, customer and quotation reference.');
   if(!data.date||!data.until||data.date>data.until)throw Error('Enter a valid issue date and an expiry date on or after it.');
   const result=quoteTotals(items);
   finish(result);setErr('');event(sample?'sample':'quote_result');top();
  }catch(e){setErr((e as Error).message)}
 }
 function field(k:keyof typeof data,title:string,date=false){
  return <label>{title}<input value={data[k]} type={date?'date':'text'} maxLength={120} onChange={e=>set({...data,[k]:e.target.value})}/></label>
 }
 const {seller,customer,ref,contact,date,until,currency,terms}=data;
 const toSheets=()=>[['Quotation',[[sample?'Sample quotation':'Quotation',ref],['From',seller],['Contact',contact],['For',customer],['Issued',date],['Valid until',until],['Currency',currency],
   [],[...quoteHeaders,'Net amount','Tax','Line total'],...report!.lines.map(x=>[x.code,x.name,x.qty,x.price,x.discount,x.vat,x.cents/100,x.vatCents/100,(x.cents+x.vatCents)/100]),[],
   ['Subtotal',report!.net/100],['VAT',report!.tax/100],['Total',report!.total/100],['Terms',terms]]]];
 return <main className="tc-shell audit commerce quote-builder" data-unsaved={!sample&&!!(data.seller||data.contact||data.customer||data.terms||data.ref||items.some(r=>r.name||r.price||r.code))} id="main">
 <Section title={report?'Quotation preview':'Create a quotation'} intro="Prepare an itemised offer for a customer. Nothing is sent automatically.">
 {report?<><button className="tc-btn" onClick={()=>{finish(null);top()}}><ArrowLeft size={17}/>Edit quote</button>
 <Excel name={(sample?'Sample_':'')+'Quotation'} sheets={toSheets}/>
 <button className="tc-btn main-btn" onClick={()=>window.print()}><Printer size={17}/>Print / Save PDF</button></>:!sample&&<button className="tc-btn" onClick={()=>reset(true)}><FlaskConical size={17}/>Use sample quote</button>}
 </Section>
 {sample&&<div className="sample-note"><FlaskConical size={17}/>Fictional example with illustrative VAT<button className="text-btn" onClick={()=>reset(false)}>Start my quote</button></div>}
 {!report?<><section className="tc-panel options"><h2>Quotation details</h2>
 <div className="trade-fields">{field('seller','Your business')}{field('contact','Contact details (optional)')}{field('customer','Prepared for')}{field('ref','Quote reference')}{field('date','Issue date',true)}{field('until','Valid until',true)}</div></section>
 <section className="tc-panel options"><div className="tc-flex"><h2>Products and prices</h2><Currency value={currency} set={currency=>set({...data,currency})}/></div>
 <p className="trade-hint">Use prices before VAT. Enter the applicable VAT percentage for each item, including zero where appropriate. Discounts apply before tax.</p>
 <Grid key={batch} label="Quotation" fields={quoteFields} heads={quoteHeaders} rows={items} change={change} limit={200}/>
 <label>Delivery, payment and other terms<textarea rows={3} value={terms} maxLength={1800} placeholder="Add delivery arrangements and payment terms" onChange={e=>set({...data,terms:e.target.value})}/></label></section>
 {err&&<p role="alert" className="alert">{err}</p>}<div className="tc-flex confirm"><span className="file-help">Save your quote before leaving this page.</span><button className="tc-btn main-btn" onClick={preview}>Preview quotation<ArrowRight size={17}/></button></div></>:
 <><article className="tc-panel quote-paper">
 <header><div><h2>{seller}</h2><p>{contact}</p></div><div><b>{sample?'SAMPLE QUOTATION':'QUOTATION'}</b><h3>{ref}</h3></div></header>
 <div className="quote-to"><div><small>Prepared for</small><h3>{customer}</h3></div><div><p>Issued {date}</p><p>Valid until {until}</p></div></div>
 <div className="scroll-table" tabIndex={0}><table><thead><tr>{['Product','Cases','Case price','Discount','VAT','Line net'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{report.lines.map((l,i)=><tr key={i}><td><b>{l.name}</b><small>{l.code}</small></td><td>{l.qty}</td><td>{unit.format(l.price)}</td><td>{l.discount}%</td><td>{l.vat}%</td><td>{prices.format(l.cents/100)}</td></tr>)}</tbody></table></div>
 <dl>{[['Net subtotal',report.net],['VAT',report.tax],['Total · '+currency,report.total]].map(([k,n])=><div key={k}><dt>{k}</dt><dd>{prices.format(Number(n)/100)}</dd></div>)}</dl>
 {terms&&<div className="conditions"><b>Terms and delivery</b><p>{terms}</p></div>}
 </article><div className="tc-flex confirm"><p className="file-help">Choose Save as PDF in the print dialog. Turn off browser headers and footers for a clean copy.</p><button className="tc-btn" onClick={()=>reset(false)}>New quotation</button></div></>}
 </main>
}
