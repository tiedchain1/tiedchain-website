import {fileTools} from "./file-tools";
import {fields,blank,parseNumber,key} from "./check";
import type {Kind,Row} from "./check";
export type TextMark={str:string;transform:number[];width:number;height:number};
type Token={value:string;x:number;right:number;y:number;h:number};
export type TextLine={tokens:Token[];page:number;text:string};
const plain=(s:string)=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/ς/g,"σ").replace(/[^\p{L}\p{N}]+/gu,"");
const aliases:Record<string,string[]> = {
 code:["sku","code","item code","product code","product id","sku code","item no","reference","ref","barcode","article","item","EAN","κωδ","κωδικός","κωδ είδους","κωδικος ειδους","κωδικος προιοντος","κωδικος υλικου"],
 name:["description","product","name","item description","product name","περιγραφη","περιγραφη ειδους","ονομασια","ειδος","υλικο","προιον"],
 group:["group","category","family","product group","ομαδα","ομαδα ειδων","κατηγορια","οικογενεια"],
 scope:["scope","applies to","type","τυπος","εφαρμογη","πεδιο"],
 price:["price","case price","unit","list price","unit price","price per case","price case","price eur","list","gross price","price unit","τιμη","τιμη μοναδος","τιμη μοναδας","τιμη μον","τιμη κιβ","τιμη κιβωτιου","τιμοκαταλογος","τιμη πωλησης","αρχικη τιμη","τιμη καταλογου"],
 paid:["paid","billed","paid cases","billed cases","qty","quantity","units","cases","charged","ποσοτητα","ποσ","ποσοτ","κιβωτια","κιβ","χρεωμενα","χρεωση","τεμαχια"],
 buy:["buy","buy cases","for every","per","threshold","paid","αγορα","αγορες","ανα","στα","ποσοτητα","κιβ","χρεωμενα"],
 free:["free","free qty","free cases","gifts","gift","bonus","bonus cases","free goods","free units","δωρο","δωρα","δωρεαν","δωρεαν κιβωτια","δωρ","δωρα κιβ","παροχη","κιβ δωρο"],
 net:["net","net amount","net total","net line","line net","line total","net value","amount excl vat","καθαρη αξια","αξια μετα εκπτωσεων","καθ αξια","καθ αξ","αξια προ φπα","συνολικη καθαρη αξια"],
};
for(const i of [1,2,3])aliases["d"+i]=["d"+i,"disc "+i,"discount "+i,"discount"+i+"%","εκπτωση "+i,"εκπτ "+i,"εκπ "+i,"εκ "+i,i+"η εκπτωση","ε"+i,...(i===1?["discount","disc","εκπτ","εκπτωση","εκπ"]:[])];
for(const k of Object.keys(aliases))aliases[k]=aliases[k].map(plain);
export function linesFromPage(marks:TextMark[],page:number){
 const words:Token[]=[];
 for(const mark of marks){
  if(!mark.str?.trim()||!mark.transform)continue;
  const x=mark.transform[4],y=mark.transform[5],h=mark.height||10;
  const scale=mark.width/Math.max(1,mark.str.length);
  for(const match of mark.str.matchAll(/\S+(?: [^\s]+)*/g)){
    const pos=x+(match.index??0)*scale;
    words.push({value:match[0].trim(),x:pos,right:pos+scale*match[0].length,y,h});
  }
 }
 words.sort((a,b)=>b.y-a.y||a.x-b.x);
 const lines:TextLine[]=[];
 for(const t of words){
  const current=lines.at(-1),first=current?.tokens[0];
  if(first&&current&&Math.abs(t.y-first.y)<=Math.max(1.7,Math.min(first.h,t.h)*.36))current.tokens.push(t);
  else lines.push({tokens:[t],page,text:""});
 }
 for(const l of lines){
  l.tokens.sort((a,b)=>a.x-b.x);
  l.text=l.tokens.map(t=>t.value).join("  ");
 }
 return lines;
}
type Column={field:string;x:number;right:number};
function header(tokens:Token[],kind:Kind){
 const allowed=[...fields[kind],...(kind==="invoice"?["name"]:[])];
 const columns:Column[]=[];
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i];let match="",end=i;
  for(let j=i;j<Math.min(i+3,tokens.length);j++){
   if(j>i&&tokens[j].x-tokens[j-1].right>Math.max(t.h*.55,6))break;
   const label=plain(tokens.slice(i,j+1).map(a=>a.value).join(" "));
   const field=allowed.find(f=>aliases[f].includes(label));
   if(field){match=field;end=j}
  }
  columns.push({field:match,x:t.x,right:tokens[end].right});i=end;
 }
 // Some commercial terms omit the scope and use a Group heading instead.
 if(kind==="terms"&&!columns.some(c=>c.field==="code"))columns.forEach((c,i)=>{if(aliases.group.includes(plain(tokens[i]?.value||"")))c.field="family"});
 const matches=columns.map(c=>c.field).filter(Boolean);
 if(new Set(matches).size!==matches.length)return null;
 if(!matches.includes("code")&&!matches.includes("family"))return null;
 const ok=kind==="prices"?matches.includes("price"):kind==="terms"?matches.some(f=>["d1","d2","d3","buy","free"].includes(f)):matches.includes("paid")&&matches.some(f=>["net","price"].includes(f));
 return ok?columns:null;
}
function mapLine(kind:Kind,line:TextLine,cols:Column[]):Row|null{
 const row:Row={_page:String(line.page)};
 for(const token of line.tokens){
  let index=cols.findIndex((c,i)=>i===cols.length-1||token.x<Math.min(cols[i+1].x-2,(c.right+cols[i+1].x)/2));
  if(index<0)index=cols.length-1;
  const f=cols[index].field;
  if(f)row[f]=((row[f]||"")+" "+token.value).trim();
 }
 if(row.family){row.scope="Group";row.code=row.family;delete row.family}
 if(!row.code||/^(sub ?total|total|net total|amount|vat|page|συνολο|μεταφορα|γενικο συνολο)(\s|$)/i.test(row.code.normalize('NFD').replace(/\p{M}/gu,''))||row.code.length>70)return null;
 if(kind==="terms"){
  const scope=plain(row.scope||"");
  if(["group","ομαδα","family","category","κατηγορια"].includes(scope))row.scope="Group";
  else if(!scope||["sku","item","κωδικοσ","code","product","ειδοσ"].includes(scope))row.scope="SKU";
 }
 if(kind==="invoice"&&parseNumber(row.paid)&&parseNumber(row.net)===0&&[row.d1,row.d2,row.d3].some(x=>parseNumber(x)===100)&&!parseNumber(row.free)){
  row.free=row.paid;row.paid="0";row._converted="yes";
 }
 const numbers=fields[kind].filter(k=>!["scope","code","name","group"].includes(k));
 if(!numbers.some(k=>!blank(row[k])&&Number.isFinite(parseNumber(row[k]))))return null;
 return row;
}
function simpleOffer(text:string,page:number):Row|null{
 const s=text.normalize("NFD").replace(/\p{M}/gu,"").trim();
 const m=s.match(/^(SKU|CODE|GROUP|ΚΩΔΙΚΟΣ|ΟΜΑΔΑ)\s*[:#-]?\s*([\p{L}\d._-]+)\s+(.+)$/iu);
 if(!m)return null;
 const ds=[...m[3].matchAll(/(\d{1,3}(?:[.,]\d+)?)\s*%/g)].map(v=>v[1]);
 const bonus=m[3].match(/(?:^|\s)(\d+)\s*\+\s*(\d+)(?![\d%])/)
   ??m[3].match(/(?:buy|for every)\s+(\d+)\s*(?:cases?)?\s*[,.-]?\s*(?:get|receive)\s+(\d+)\s+(?:free|complimentary)/i)
   ??m[3].match(/(?:αγορα|στα|ανα|καθε)\s+(\d+)\s*(?:κιβωτια|κιβ\.?)?\s*[,.-]?\s*(?:παιρνετε\s+)?(\d+)\s*(?:κιβωτια\s+)?(?:δωρ)/iu);
 if(ds.length>3||(!bonus&&!ds.length))return null;
 return {code:m[2],scope:["group","ομαδα"].includes(plain(m[1]))?"Group":"SKU",d1:ds[0]||"",d2:ds[1]||"",d3:ds[2]||"",buy:bonus?.[1]||"",free:bonus?.[2]||"",_page:String(page)};
}
export function readTable(kind:Kind,pages:TextLine[][]){
 const rows:Row[]=[],unreadPages:number[]=[];let cols:Column[]|null=null;let skipped=0;
 for(const [p,lines] of pages.entries()){
  const start=rows.length;
  for(const l of lines){
   if(/(?:^|\s)\d+ *(\/|of) *\d+$/i.test(l.text.trim())&&l.tokens.some(t=>t.value==="/"))continue;
   const h=header(l.tokens,kind);
   if(h){cols=h;continue}
   if(/^(net total|subtotal|grand total|total|συνολο)(?:\s|$)/i.test(l.text.normalize("NFD").replace(/\p{M}/gu,""))){cols=null;continue}
   const rule=kind==="terms"&&!cols?simpleOffer(l.text,l.page):null;
   const row=rule??(cols?mapLine(kind,l,cols):null);
   if(row)rows.push(row);
   else if(cols&&l.tokens.length>=3&&!/(?:^|\s)\d+ *(\/|of) *\d+$/i.test(l.text.trim())&&/\d/.test(l.text))skipped++;
  }
  if(rows.length===start)unreadPages.push(p+1);
 }
 return {rows,unreadPages,skipped};
}
export function readPasted(kind:Kind,text:string){
 const rows:Row[]=[];
 for(const l of text.trimEnd().split(/\r?\n/)){
   if(!l.trim())continue;
   const cells=l.split(/\t|;/).map(s=>s.trim());
   if(aliases.code.includes(plain(cells[0]))||kind==="terms"&&aliases.scope.includes(plain(cells[0]))) continue;
   if(cells.length>fields[kind].length)throw new Error("Too many columns. Use the same order as the table.");
   if(cells.length<2)throw new Error("Separate columns with tabs or semicolons.");
   const row=Object.fromEntries(fields[kind].map((k,i)=>[k,cells[i]??""]));
   if(kind==="terms"&&["GROUP","SKU"].includes(key(row.scope)))row.scope=key(row.scope)==="SKU"?"SKU":"Group";
   rows.push(row);
 }
 return rows;
}
export type PageView={width:number;height:number};
export type PDFPage={getViewport:(arg:{scale:number})=>PageView;getTextContent:()=>Promise<{items:TextMark[]}>; render:(args:{canvas:HTMLCanvasElement;viewport:PageView})=>{promise:Promise<void>}};
export type PDFDocument={numPages:number;getPage:(page:number)=>Promise<PDFPage>;destroy:()=>Promise<void>};
export type Parsed={total:string;rows:Row[];unreadPages:number[];skipped:number;pdf:PDFDocument;pages:string[]};
export async function inspectPdf(pdf:PDFDocument,kind:Kind):Promise<Parsed>{
 if(pdf.numPages>120)throw new Error("Split documents longer than 120 pages before importing.");
 const pages:TextLine[][]=[];
 for(let i=1;i<=pdf.numPages;i++){
   const page=await pdf.getPage(i);
   const text=await page.getTextContent();
   pages.push(linesFromPage(text.items,i));
 }
 const result=readTable(kind,pages);
 if(result.rows.length>5000)throw new Error("Split the document into smaller files of up to 5,000 lines.");
 const nets=pages.flat().map(l=>l.text.normalize("NFD").replace(/\p{M}/gu,"").trim().match(/^(?:net total|total excl(?:uding)?\.? vat|συνολο καθαρησ αξιασ|συνολικη καθαρη αξια)\s*[:=]?\s*((?:€|£|\$|EUR|GBP|USD)?\s*[\d.,]+(?:\s*(?:€|£|\$|EUR|GBP|USD))?)$/iu)?.[1]).filter(x=>x&&Number.isFinite(parseNumber(x)));
 const total=kind==="invoice"&&nets.length===1?String(parseNumber(nets[0])):"";
 return {...result,total,pdf,pages:pages.map(lines=>lines.map(l=>l.text).join("\n"))};
}
export async function loadPdf(file:File,kind:Kind){
 if(!file.size||file.size>25*1024*1024)throw new Error("Choose a non-empty PDF up to 25 MB.");
 const lib=await (await fileTools()).pdf();
 if(!window.tcEmbedded)lib.GlobalWorkerOptions.workerSrc="/pdfjs/pdf.worker.min.mjs";
 const task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true,standardFontDataUrl:window.tcEmbedded?undefined:"/pdfjs/standard_fonts/",useWasm:false});
 try {
   const pdf=await task.promise;
   return await inspectPdf(pdf,kind);
 }catch(e){
   await task.destroy().catch(()=>{});
   if(e instanceof Error&&/^(Split|Choose)/.test(e.message))throw e;
   throw new Error("This PDF could not be read. Use an unlocked PDF or enter its lines manually.");
 }
}

