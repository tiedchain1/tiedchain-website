import {blank,discountText,key,netCents,parseNumber,type Row,validate} from "./check";
export const currencies=['EUR','USD','GBP'];
export const money=(currency:string,digits=2)=>new Intl.NumberFormat('en-IE',{style:'currency',currency,minimumFractionDigits:2,maximumFractionDigits:digits});
function amount(raw:string,what:string,max:number,whole=false,positive=false){
 const n=parseNumber(raw);
 if(n===null||!Number.isFinite(n)||n>max||positive&&n===0||whole&&!Number.isInteger(n)||
   (raw.includes('%')&&max!==100))throw Error(what+' must be '+(positive?'a positive ':'a non-negative ')+(whole?'whole number':'number')+' up to '+max+'.');
 return n;
}
function percent(raw:string,title:string){return blank(raw)?0:amount(raw,title,100)}
function integer(raw:string,title:string,positive=false){return !positive&&blank(raw)?0:amount(raw,title,100000,true,positive)}
export function inputList(grid:unknown[][]):Row[]{
 const clean=(v:unknown)=>String(v??'').trim();
 const norm=(a:unknown)=>clean(a).normalize("NFD").toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,'');
 const aliases:Record<string,string[]>={
  code:['sku','code','product code','product id','item code','barcode','ean','κωδ','κωδικός','κωδικός είδους'],
  name:['description','name','item description','product','product description','περιγραφή','είδος','περιγραφή είδους'],
  price:['case price','price','unit price','list price','price per case','τιμή','τιμή μονάδας','τιμή κιβωτίου','τιμή τιμοκαταλόγου'],
  pack:['pack','pack size','units per case','τεμάχια ανά κιβώτιο'],
  buy:['buy','buy cases','αγορά'],free:['free','free cases','δώρα','δωρεάν'],
  d1:['discount','disc 1','d1','discount 1','έκπτωση','έκπτωση 1','1η έκπτωση'],
  d2:['disc 2','d2','discount 2','έκπτωση 2','2η έκπτωση'],d3:['disc 3','d3','discount 3','έκπτωση 3','3η έκπτωση']
 };
 const labels=new Map(Object.entries(aliases).flatMap(([field,terms])=>terms.map(t=>[norm(t),field] as const)));
 for(let i=0;i<Math.min(15,grid.length);i++){
   const columns=grid[i].map(c=>labels.get(norm(c)));
   if(!columns.includes('code')||!columns.includes('price'))continue;
   if(new Set(columns.filter(Boolean)).size!==columns.filter(Boolean).length)throw Error('Use just one column for each field.');
   const rows=grid.slice(i+1).filter(row=>row.some(v=>clean(v))).map(row=>{
    const value:Row={};
    columns.forEach((f,j)=>{if(f)value[f]=clean(row[j])});return value;
   });
   if(!rows.length||rows.length>500)throw Error('Select a price list with 1 to 500 products.');
   return rows;
 }
 throw Error('Include SKU and Case price columns, or use the Excel template.');
}
export const listFields=['code','name','pack','price','d1','d2','d3','buy','free'];
export const listHead=['SKU','Product','Units per case','Case price','Disc. 1 %','Disc. 2 %','Disc. 3 %','Buy','Free'];
export function compareLists(left:Row[],right:Row[],quantities:Record<string,string>,fallback:string){
 const base=integer(fallback,'Default cases',true);
 function catalogue(lines:Row[],label:string){
  const issue=validate('prices',lines);
  if(issue)throw Error(label+' · '+issue);
  if(lines.length>500)throw Error('Use up to 500 rows in each price list.');
  return new Map(lines.map((line,i)=>{
   const code=key(line.code),context=label+' · row '+(i+1)+' · ';
   const paid=Object.hasOwn(quantities,code)&&quantities[code]!==''?integer(quantities[code],context+'Cases',true):base;
   const ds=[1,2,3].map(n=>percent(line['d'+n],context+'Discount '+n));
   const pack=blank(line.pack)?null:integer(line.pack,context+'Units per case',true);
   const buy=integer(line.buy,context+'Buy'),bonus=integer(line.free,context+'Free');
   if(!!buy!==!!bonus)throw Error(context+'enter both Buy and Free or leave them blank.');
   const price=amount(line.price,context+'Price',100000,false,true);
   const cents=netCents(price,paid,ds),free=buy?Math.floor(paid/buy)*bonus:0;
   return [code,{paid,cents,pack,free,delivered:paid+free,price,discount:discountText(ds),name:line.name||'',unit:cents/(paid+free)}] as const;
  }));
 }
 const a=catalogue(left,'First list'), b=catalogue(right,'Second list');
 let costA=0,costB=0,matched=0,split=0;
 const lines=[...new Set([...a.keys(),...b.keys()])].map(code=>{
  const x=a.get(code),y=b.get(code),name=x?.name||y?.name||'';
  if(!x||!y||x.pack!==y.pack)return {code,name,x,y,reason:!x?'Missing in A':!y?'Missing in B':'Check pack size',winner:'',diff:null};
  costA+=x.cents;costB+=y.cents;matched++;split+=Math.min(x.cents,y.cents);
  const delta=BigInt(x.cents)*BigInt(y.delivered)-BigInt(y.cents)*BigInt(x.delivered);
  return {code,name,x,y,reason:'',winner:delta<0n?'A':delta>0n?'B':'Tie',diff:x.cents-y.cents};
 });
 return {lines,matched,costA,costB,split,excluded:lines.length-matched};
}
export function comparisonSheets(result:ReturnType<typeof compareLists>,a:string,b:string,currency:string,sample:boolean){
 const one=(name:string)=>['Pack','List price','Discounts','Free cases','Line net','Net per delivered case'].map(h=>name+' · '+h);
 return [
  ['Summary',[['Price list comparison',sample?'Sample':'Confirmed'],['Currency',currency],['Comparable products',result.matched],['Excluded products',result.excluded],
   ['A · '+a,result.costA/100],['B · '+b,result.costB/100],['Lowest invoice cost by SKU',result.split/100],
   ['Basis','Same billed quantities, before freight and tax. Ranking includes free cases. Totals use comparable lines only.']]],
  ['By SKU',[['SKU','Product','Billed cases',...one('A'),...one('B'),'A minus B net','Best delivered case cost','Check'],
   ...result.lines.map(l=>[l.code,l.name,l.x?.paid??l.y?.paid,...[l.x,l.y].flatMap(x=>x?[x.pack,x.price,x.discount,x.free,x.cents/100,x.unit/100]:Array(6).fill(null)),l.diff===null?null:l.diff/100,l.winner==='A'?a:l.winner==='B'?b:l.winner,l.reason])]]
 ];
}
export function quoteTotals(rows:Row[]){
 if(!rows.length||rows.length>200)throw Error('Add between 1 and 200 items.');
 let net=0,tax=0;
 const lines=rows.map((r,i)=>{
  const label='Row '+(i+1)+' · ';
  if(!r.name?.trim())throw Error(label+'enter a product name.');
  const qty=integer(r.qty,label+'Cases',true),price=amount(r.price,label+'Price',100000);
  const discount=percent(r.discount,label+'Discount'),vat=amount(r.vat,label+'VAT',100);
  const cents=netCents(price,qty,[discount]);
  const vatCents=Number((BigInt(cents)*BigInt(Math.round(vat*10000))+500000n)/1000000n);
  net+=cents;tax+=vatCents;
  return {code:r.code||'',name:r.name,qty,price,discount,vat,cents,vatCents};
 });
 return {lines,net,tax,total:net+tax};
}
export const sampleLists:Row[][]=[
 [{code:'TC-240',name:'Lime sparkling water',pack:'24',price:'12.00',d1:'10',d2:'5',buy:'10',free:'1'},
  {code:'TC-251',name:'Cold brew coffee',pack:'12',price:'18',d1:'5'},
  {code:'TC-268',name:'Ginger tonic',pack:'24',price:'16.50',d1:'10'},
  {code:'TC-281',name:'Orange soda',pack:'24',price:'12'}],
 [{code:'TC-240',name:'Lime sparkling water',pack:'24',price:'9.95'},
  {code:'TC-251',name:'Cold brew coffee',pack:'12',price:'17.50',d1:'6'},
  {code:'TC-268',name:'Ginger tonic',pack:'24',price:'16.50',d1:'10',buy:'12',free:'1'},
  {code:'TC-281',name:'Orange soda',pack:'12',price:'8.50'}]
];
export const sampleQuote:Row[]=[
 {code:'TC-240',name:'Lime sparkling water · 24 × 330 ml',qty:'20',price:'14',discount:'5',vat:'20'},
 {code:'TC-251',name:'Cold brew coffee · 12 × 250 ml',qty:'10',price:'21',discount:'0',vat:'20'}
];
