import {amount,clean,keyFor,readProducts,sum} from './data.mjs';

export const fields = [
  ['code','Product Code',['code','cod','sku','item code','product id','κωδικός','κωδ','κωδικός είδους']],
  ['name','Product Description',['description','product','item name','item description','περιγραφή','περιγραφή είδους','είδος']],
  ['qty','Stock Quantity',['quantity','qty','stock','stock qty','on hand','υπόλοιπο','ποσότητα','απόθεμα','υπολ κιβ']],
  ['cost','Unit Cost',['cost','purchase price','cost price','unit purchase cost','κόστος','τιμή κτήσης','τιμή αγοράς']],
  ['price','Selling Price',['price','list price','sales price','retail price','τιμή πώλησης','λιανική']],
  ['minimum','Minimum Selling Price',['min price','minimum price','lowest price','ελάχιστη τιμή']],
  ['expiry','Expiration Date',['expiry','expiry date','best before','ημερομηνία λήξης','λήξη']],
  ['entry','Stock Entry Date',['entry date','received date','date received','ημερομηνία εισαγωγής']]
];

export function stockMapping(headers) {
  const keys=headers.map(keyFor);
  const used=new Set();
  return fields.map(([,title,aliases])=>{
    let column=keys.findIndex((key,i)=>!used.has(i)&&key===keyFor(title));
    if (column===-1) {
      const alternatives=aliases.map(keyFor);
      column=keys.findIndex((key,i)=>!used.has(i)&&alternatives.includes(key));
    }
    if (column>=0) used.add(column);
    return column;
  });
}
export const missingFields = mapping => mapping.slice(0,4).some(value=>value<0);

export function stockHeader(rows) {
  const candidates=rows.slice(0,20).map((headers,index)=>({headers,index,mapping:stockMapping(headers)}))
    .filter(({headers})=>headers.filter(clean).length>=4);
  const result=candidates.find(({mapping})=>!missingFields(mapping))
    ?? candidates.sort((a,b)=>b.mapping.filter(x=>x>=0).length-a.mapping.filter(x=>x>=0).length)[0];
  if (!result) throw new Error('No inventory headers found. Add the four required columns or start with the template.');
  return result;
}

function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
function dateValue(value) {
  if (!clean(value)) return null;
  if (value instanceof Date && Number.isFinite(value.getTime())) return localDate(value);
  let text=clean(value);
  const european=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (european) text=`${european[3]}-${european[2].padStart(2,'0')}-${european[1].padStart(2,'0')}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    const date=new Date(`${text}T00:00:00Z`);
    if (Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===text) return text;
  }
  throw new Error('Enter dates as YYYY-MM-DD or DD/MM/YYYY.');
}

export function importStock(rows,header,mapping,today=localDate()) {
  if (missingFields(mapping)) throw new Error('Select columns for all four required fields.');
  const used=mapping.filter(col=>col>=0);
  if (new Set(used).size!==used.length) throw new Error('Select a different spreadsheet column for each field.');
  const report=readProducts(rows,header,100,row=>{
    const [code,name,quantity,unitCost,listPrice,minPrice,expiryDate,entryDate]=mapping.map(column=>row[column]);
    const [qty,cost,price,minimum]=[quantity,unitCost,listPrice,minPrice].map(amount);
    if (!clean(code)||!clean(name)) throw new Error('Add a product code and description.');
    if (qty===null||cost===null||[qty,cost,price,minimum].some(Number.isNaN)) throw new Error('Enter a nonnegative quantity and unit cost. Any selling prices must also be nonnegative.');
    if (price!==null&&minimum!==null&&minimum>price) throw new Error('The minimum price exceeds the list price.');
    return {code:clean(code),name:clean(name),qty,cost,price,minimum,expiry:dateValue(expiryDate),entry:dateValue(entryDate),value:qty*cost};
  });
  const items=report.items.sort((a,b)=>b.value-a.value);
  const total=sum(items.map(item=>item.value));
  let cumulative=0;
  for (const item of items) {
    const share=total&&item.value ? cumulative/total : 1;
    item.abc=share<.8?'A':share<.95?'B':'C';
    cumulative+=item.value;
    item.exclusion=item.expiry&&item.expiry<today ? 'Expired' : item.price===null ? 'No selling price' : '';
    item.max=item.exclusion||item.price===0?0:item.minimum===null?100:Math.max(0,100*(1-item.minimum/item.price));
    item.suggested=item.exclusion?null:Math.min({A:10,B:15,C:20}[item.abc],item.max);
    item.discount=item.suggested;
  }
  return report;
}

export function recovery(item) {
  if (item.exclusion) return { baseline:null, price:null, revenue:null, profit:null };
  const price=Math.max(item.minimum??0,item.price*(1-item.discount/100));
  return {price,baseline:item.price*item.qty,revenue:price*item.qty,profit:(price-item.cost)*item.qty};
}

export function stockSummary(items) {
  const group=['A','B','C'].map(abc=>{
    const members=items.filter(item=>item.abc===abc);
    return {abc,count:members.length,value:sum(members.map(item=>item.value))};
  });
  const eligible=items.filter(item=>!item.exclusion).map(recovery);
  const aggregate=field=>eligible.length?sum(eligible.map(item=>item[field])):null;
  return {group,cost:sum(group.map(item=>item.value)),covered:eligible.length,
    baseline:aggregate('baseline'),revenue:aggregate('revenue'),profit:aggregate('profit')};
}

export const sampleStock = [
  fields.map(([,title])=>title),
  ['TC-240','Sparkling water · lime',350,4.8,8.5,6.75],
  ['TC-251','Cold brew coffee',195,6.1,10.2,8.7],
  ['TC-268','Ginger tonic',130,5.2,7.75,6.4],
  ['TC-274','Herbal iced tea',80,5.9,6.1,4.9],
  ['TC-281','Orange soda',44,4.5,7.2],
  ['TC-306','Mineral water · glass',30,2.45]
];
