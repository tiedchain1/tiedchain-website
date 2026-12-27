import {fileTools} from "./file-tools";
import {fields,kinds,labels,title,modes} from "./check";
import type {Report,Row,Kind} from "./check";
export const value=(cents:number|null)=>cents===null?null:cents/100;
export const chargeLabels=["SKU","Product","Invoice row","Billed cases","Free cases","Agreed case price","Invoice case price","Agreed discounts","Invoice discounts","Expected net","Invoice net","Difference","Reason","Calculation"];
export function workbook(report:Report,currency:string,supplier:string,ref:string,sources:Record<Kind,{name:string;rows:Row[]}>,sample:boolean){
 const charges=report.charges.map(r=>[r.code,r.name,r.source,r.paid,r.free,r.list,r.billedPrice,r.terms,r.applied,value(r.expected),value(r.actual),value(r.diff),r.issues.join(", ")||"Matches",r.detail]);
 const giftRows=report.gifts.map(g=>[g.scope,g.code,g.names,g.eligible,g.buy,g.gift,g.due,g.credited,g.missing,g.extra]);
 for(const x of report.extraFree)giftRows.push(["SKU",x.code,"No free case offer",0,0,0,0,0,0,x.free]);
 const summary=[
  ["Invoice check",sample?"Fictional example":"Confirmed inputs"],
  ["Supplier",supplier||"Not specified"],["Invoice",ref||"Not specified"],["Currency excluding VAT",currency],
  ["Free case policy",modes[report.mode]],["Tolerance per line",value(report.tolerance)],
  ["Net total entered",value(report.billedAll)],["Invoice net on matched products",value(report.billed)],
  ["Expected net on matched products",value(report.expectedTotal)],["Above agreed amount",value(report.over)],
  ["Below agreed amount",value(report.under)],["Free cases short",report.missing],["Additional free cases",report.extra],
  ["Unpriced invoice rows",report.unmatched],["Policy codes outside price list",report.unmatchedRules.map(x=>x.scope+" "+x.code).join(", ")||"None"],
  ...kinds.map(k=>[title[k],sources[k].name]),["Sign convention","Positive difference means the invoice is higher."],
  ["Rules","Free cases are counted once. Financial totals omit unpriced lines and keep differences above and below separate."],
  ["Review","Verify these findings with your supplier before requesting a credit."]];
 return [
  ["Summary",summary],
  ["Charge differences",[chargeLabels,...charges.filter((_,i)=>report.charges[i].issues.length)]],
  ["Free cases",[["Scope","Code","Products","Eligible cases","Buy","Free per batch","Free due","Allocated","Missing","Extra"],...giftRows]],
  ["All invoice lines",[chargeLabels,...charges]],
  ...kinds.map(k=>[title[k],[["PDF page",...fields[k].map(f=>k==="terms"&&f==="code"?"SKU or group":labels[f])],
  ...sources[k].rows.map(r=>[r._page??"",...fields[k].map(f=>r[f]??"")])]])
 ];
}
export async function exportWorkbook(sheets:unknown[],sample:boolean){
 const {writeWorkbook}=await (await fileTools()).excel();
 await writeWorkbook("TiedChain_"+(sample?"Sample_":"")+"Invoice_Check.xlsx",sheets);
}
