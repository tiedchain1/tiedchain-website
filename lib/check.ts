export type Kind="prices"|"terms"|"invoice";
export type Row=Record<string,string>;
export type GiftMode="stack"|"sku"|"group";
export const kinds:Kind[]=["prices","terms","invoice"];
export const title:Record<Kind,string>={prices:"Price list",terms:"Commercial terms",invoice:"Supplier invoice"};
export const fields:Record<Kind,string[]>={
 prices:["code","name","group","price"],
 terms:["scope","code","d1","d2","d3","buy","free"],
 invoice:["code","paid","free","price","d1","d2","d3","net"]
};
export const labels:Row={code:"SKU",name:"Product",group:"Group",price:"Case price",scope:"Scope",d1:"Disc. 1 %",d2:"Disc. 2 %",d3:"Disc. 3 %",buy:"Buy",free:"Free",paid:"Billed",net:"Net line"};
export const modes:Record<GiftMode,string>={stack:"Combine both offers",sku:"Prioritise SKU offers",group:"Prioritise group offers"};
export const modeHelp:Record<GiftMode,string>={
 stack:"Both offers apply. We count free cases against the SKU first and the group second.",
 sku:"A SKU with its own offer is excluded from the group calculation.",
 group:"The group offer replaces individual offers for its members."
};
export const key=(x?:string)=>String(x??"").trim().normalize("NFC").toUpperCase();
export const blank=(v?:string)=>!String(v??"").trim()||/^[–—-]$/.test(String(v).trim());
export function parseNumber(v:string|undefined){
 if(blank(v))return null;
 let s=String(v).trim().replace(/^(EUR|USD|GBP|[€$£])\s*/i,"").replace(/\s*(EUR|USD|GBP|[€$£%])$/i,"").trim();
 if (/^\d{1,3}(?:[ \u00a0]\d{3})+([.,]\d+)?$/.test(s)) s=s.replace(/[ \u00a0]/g,"");
 if(/^\d{1,3}(?:\.\d{3})+,\d+$/.test(s))s=s.replace(/\./g,"");
 else if(/^\d{1,3}(?:,\d{3})+\.\d+$/.test(s))s=s.replace(/,/g,"");
 if (!/^\d{1,12}([,.]\d{1,4})?$/.test(s))return NaN;
 return Number(s.replace(",","."));
}
const percents=["d1","d2","d3"];
export function validate(kind:Kind,rows:Row[]):string{
 if(!rows.length)return "Add at least one row to confirm this document.";
 const seen=new Set<string>();
 for(const [i,row] of rows.entries()){
   const err=(s:string)=>"Row "+(i+1)+" · "+s;
   const code=key(row.code);
   if(!code||blank(code))return err("Enter the SKU or group code.");
   if(kind==="terms"&&!(["SKU","GROUP"].includes(key(row.scope))))return err("Choose SKU or Group.");
   const id=(kind==="terms"?key(row.scope):"")+":"+code;
   if(kind!=="invoice"&&seen.has(id))return err("Duplicate "+code+". Keep one entry for this agreement.");
   seen.add(id);
   for(const f of fields[kind]){
     if(["scope","code","name","group"].includes(f))continue;
     const n=parseNumber(row[f]);
     if(n===null)continue;
     const isCount=["paid","free","buy"].includes(f);
     if(!Number.isFinite(n)||(!percents.includes(f)&&row[f].includes("%"))||n>(percents.includes(f)?100:isCount?1000000:f==="net"?1e10:1e6)||isCount&&!Number.isInteger(n))
       return err("Check "+labels[f].toLowerCase()+(isCount?". Enter whole cases.":percents.includes(f)?". Enter 0 to 100.":". Enter a non-negative number with up to 4 decimal places."));
   }
   if(kind==="prices"&&!(Number(parseNumber(row.price))>0))return err("Enter a positive list price per case.");
   if(kind==="terms"){
     if(Boolean(parseNumber(row.buy))!==Boolean(parseNumber(row.free)))return err("Enter both Buy and Free or leave both empty.");
     if(percents.every(k=>blank(row[k]))&&!parseNumber(row.buy))return err("Enter a discount, a free case offer or an explicit 0% discount.");
   }
   if(kind==="invoice"){
     const paid=parseNumber(row.paid),free=parseNumber(row.free);
     if(paid===null)return err("Enter billed cases. Use 0 for a free-only line.");
     if(!paid&&!free)return err("Enter a billed or free quantity.");
     if(!paid&&parseNumber(row.net))return err("A free-only line cannot have a non-zero net total.");
     if(paid&&blank(row.price)&&blank(row.net))return err("Enter the net amount or the invoiced case price.");
   }
 }
 return "";
}
const num=(v?:string)=>parseNumber(v)??0;
const discounts=(r?:Row)=>percents.map(d=>num(r?.[d]));
export function netCents(price:number,paid:number,ds:number[]){
 // Prices and discount percentages retain four decimals. Round once per invoice line.
 let value=BigInt(Math.round(price*10000))*BigInt(paid);
 let scale=BigInt(100);
 for(const d of ds){value*=BigInt(1000000-Math.round(d*10000));scale*=BigInt(1000000)}
 return Number((value+scale/BigInt(2))/scale);
}
export function discountText(values:number[]) {
 const shown=values.filter(d=>d!==0);
 return shown.length?shown.map(d=>d+"%").join(" then "):"0%";
}
export type Charge={code:string;name:string;source:string;paid:number;free:number;list:number|null;billedPrice:number|null;terms:string;applied:string;expected:number|null;actual:number;diff:number|null;issues:string[];detail:string};
export type Offer={scope:string;code:string;eligible:number;buy:number;gift:number;due:number;credited:number;missing:number;extra:number;names:string};
export function check(input:Record<Kind,Row[]>,mode:GiftMode,tolerance=1){
 for(const kind of kinds){const error=validate(kind,input[kind]); if(error)throw new Error(title[kind]+" · "+error)}
 if(!Object.hasOwn(modes,mode)||!Number.isInteger(tolerance)||tolerance<0||tolerance>100)throw new Error("Check agreement settings.");
 const prices=new Map(input.prices.map(r=>[key(r.code),r]));
 const itemRules=new Map(input.terms.filter(r=>key(r.scope)==="SKU").map(r=>[key(r.code),r]));
 const groupRules=new Map(input.terms.filter(r=>key(r.scope)==="GROUP").map(r=>[key(r.code),r]));
 const totals=new Map<string,{paid:number;free:number;group:string}>();
 const charges:Charge[]=[];
 let billed=0,expectedTotal=0,over=0,under=0,unmatched=0,billedAll=0;
 for(const [index,line] of input.invoice.entries()){
   const code=key(line.code),product=prices.get(code),group=key(product?.group);
   const item=itemRules.get(code),family=group?groupRules.get(group):undefined;
   const paid=num(line.paid),free=num(line.free),source=(line._page?"p. "+line._page+" · ":"")+"row "+(index+1);
   const quantity=totals.get(code)??{paid:0,free:0,group};
   quantity.paid+=paid;quantity.free+=free;totals.set(code,quantity);
   const rule=item&&percents.some(d=>!blank(item[d]))?item:family;
   const ds=discounts(rule),applied=discounts(line);
   const list=product?num(product.price):null,billedPrice=parseNumber(line.price);
   const calculated=billedPrice===null?null:netCents(billedPrice,paid,applied);
   const actual=!blank(line.net)?netCents(num(line.net),1,[]):calculated??0;
   const expected=list===null?null:netCents(list,paid,ds);
   const diff=expected===null?null:actual-expected;
   const issues:string[]=[];
   const hasDisc=percents.some(d=>!blank(line[d]));
   if(!product){issues.push("No list price");unmatched++}
   if(paid&&expected!==null){
     if(billedPrice!==null&&billedPrice!==list)issues.push("Case price");
     if(hasDisc&&applied.some((d,i)=>d!==ds[i]))issues.push("Discount");
     if(calculated!==null&&!blank(line.net)&&Math.abs(actual-calculated)>tolerance&&(hasDisc||!ds.some(Boolean)))issues.push("Check line arithmetic");
     if(diff!==null&&Math.abs(diff)>tolerance){
       if(diff>0)over+=diff;else under-=diff;
       if(!issues.length)issues.push(diff>0?"Above agreement":"Below agreement");
     }
   }
   if(expected!==null){billed+=actual;expectedTotal+=expected}
   billedAll+=actual;
   const terms=discountText(ds);
   const detail=list===null?"Add the missing product to the price list.":paid===0?"Free cases only.":paid+" × "+list+ds.filter(Boolean).map(d=>" × (1 − "+d+"%)").join("")+" = "+((expected??0)/100).toFixed(2)+" · "+(rule?(rule===item?"SKU "+code:"Group "+group):"List price only");
   charges.push({code,name:product?.name||line.name||"",source,paid,free,list,billedPrice,terms,applied:hasDisc?discountText(applied):"Not stated",expected,actual,diff,issues,detail});
 }
 const gifts:Offer[]=[];
 const groups=new Map<string,{paid:number;free:number;members:string[]}>();
 const extraFree:{code:string;free:number}[]=[];
 const promotion=(rule:Row,paid:number,free:number,names:string,carry=false)=>{
   const buy=num(rule.buy),gift=num(rule.free),due=Math.floor(paid/buy)*gift;
   const credited=Math.min(free,due),extra=free-credited;
   gifts.push({scope:key(rule.scope)==="SKU"?"SKU":"Group",code:key(rule.code),eligible:paid,buy,gift,due,credited,missing:due-credited,extra:carry?0:extra,names});
   return extra;
 };
 for(const [code,t] of totals){
   const item=itemRules.get(code),group=groupRules.get(t.group);
   const skuGift=!!num(item?.buy),groupGift=!!num(group?.buy);
   const useSKU=skuGift&&!(mode==="group"&&groupGift);
   const useGroup=groupGift&&!(mode==="sku"&&skuGift);
   let free=t.free;
   if(item&&useSKU)free=promotion(item,t.paid,free,prices.get(code)?.name??code,useGroup);
   if(useGroup){
     const g=groups.get(t.group)??{paid:0,free:0,members:[]};
     g.paid+=t.paid;g.free+=free;g.members.push(code+" × "+t.paid);groups.set(t.group,g);
   }else if(!useSKU&&free&&prices.has(code))extraFree.push({code,free});
 }
 for(const [code,g] of groups)promotion(groupRules.get(code)!,g.paid,g.free,g.members.join(", "));
 const missing=gifts.reduce((n,g)=>n+g.missing,0);
 const extra=gifts.reduce((n,g)=>n+g.extra,0)+extraFree.reduce((n,g)=>n+g.free,0);
 const unmatchedRules=input.terms.filter(r=>key(r.scope)==="SKU"?!prices.has(key(r.code)):!input.prices.some(p=>key(p.group)===key(r.code)));
 return {charges,gifts,extraFree,unmatchedRules,over,under,billed,billedAll,expectedTotal,unmatched,missing,extra,tolerance,mode};
}
export type Report=ReturnType<typeof check>;

