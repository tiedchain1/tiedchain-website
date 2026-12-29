
import {forecast,sampleForecast} from '../public/assets/forecast.mjs';
import {importStock,stockMapping,sampleStock,stockSummary,recovery} from '../public/assets/stock.mjs';
import {compareLists,sampleLists,quoteTotals,sampleQuote} from '../lib/trade.ts';
import {check} from '../lib/check.ts';

const titles={
 'demand-forecasting':'Demand forecasting',
 'stock-recovery':'Stock recovery',
 'invoice-analysis':'Invoice analysis',
 'supplier-price-comparison':'Supplier price comparison',
 'quotation-generator':'Quotation generator'
};
const descriptions={
 'demand-forecasting':'Compare forecasting models using 36 months of fictional sales. Change the forecast horizon to see how purchasing requirements change.',
 'stock-recovery':'Review sample inventory, then choose a discount to calculate potential proceeds and profit or loss if eligible stock sells.',
 'invoice-analysis':'Compare a fictional invoice against agreed prices, sequential discounts and promotional free cases.',
 'supplier-price-comparison':'Compare the real cost per delivered case after discounts and promotional free goods.',
 'quotation-generator':'Calculate a sample customer quotation with discounts and VAT.'
};
const invoiceSample={
 prices:[{code:'TC-240',name:'Lime sparkling water',group:'WATER',price:'12.00'},{code:'TC-251',name:'Cold brew coffee',group:'COFFEE',price:'18.00'}],
 terms:[{scope:'SKU',code:'TC-240',d1:'10',d2:'5',buy:'10',free:'1'},{scope:'SKU',code:'TC-251',d1:'5'}],
 invoice:[{code:'TC-240',paid:'20',free:'1',price:'12.50',d1:'10',d2:'5'},{code:'TC-251',paid:'10',free:'0',price:'18',d1:'3'}]
};
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-IE',{maximumFractionDigits:1});
const eur=n=>n==null?'—':Number(n).toLocaleString('en-IE',{style:'currency',currency:'EUR'});
const cents=n=>n==null?'—':eur(n/100);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(name,headers,rows)=>'<h3>'+esc(name)+'</h3><div class="demo-table" tabindex="0" role="region" aria-label="'+esc(name)+'"><table><thead><tr>'+headers.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const kpis=items=>'<div class="demo-kpis">'+items.map(([name,value])=>'<div class="example"><small>'+esc(name)+'</small><strong>'+esc(value)+'</strong></div>').join('')+'</div>';
const note=s=>'<p class="demo-note">'+esc(s)+'</p>';

export const demos={
 'demand-forecasting':{
  label:'Forecast horizon',choices:['1','3','6','12'],default:'3',suffix:' months',
  render(value){
   const h=Number(value),f=forecast(sampleForecast(),h);
   return kpis([['Products',f.length],['Forecast horizon',h+' months'],['Expected demand (cases)',fmt(f.reduce((n,x)=>n+x.best.demand,0))]])+
   table('Sample sales & forecast',['Product','Last month sales','On hand','Incoming','Reserved','Selected model','Demand (cases)','WAPE','Order estimate'],f.map(x=>[x.name,fmt(x.history.at(-1)),fmt(x.stock),fmt(x.incoming),fmt(x.reserved),x.best.name,fmt(x.best.demand),x.best.wape==null?'—':fmt(x.best.wape)+'%',fmt(x.order)]))+
   table('Monthly forecast',['Product',...Array.from({length:h},(_,i)=>'M+'+(i+1))],f.map(x=>[x.name,...x.best.predictions.map(fmt)]))+
   note('Forecasts use illustrative history, not actual market predictions. Order estimates use demand − stock − incoming + reservations. WAPE measures historical forecast error; a missing stock value prevents an order recommendation.');
  }},
 'stock-recovery':{
  label:'Discount scenario',choices:['0','5','10','15','20','25'],default:'15',suffix:'%',
  render(value){
   const report=importStock(sampleStock,0,stockMapping(sampleStock[0]));
   const items=report.items.map(x=>({...x,discount:x.exclusion?null:Math.min(Number(value),x.max)}));
   const summary=stockSummary(items);
   return kpis([['Inventory at cost',eur(summary.cost)],['Potential proceeds',eur(summary.revenue)],['Estimated profit / loss',eur(summary.profit)]])+
   table('Sample inventory and recovery scenario',['Product','Stock','Unit cost','List price','ABC','Applied discount','Potential proceeds','Profit / loss'],items.map(x=>[x.name,fmt(x.qty),eur(x.cost),eur(x.price),x.abc,x.discount==null?'—':fmt(x.discount)+'%',eur(recovery(x).revenue),eur(recovery(x).profit)]))+
   note('Assumes eligible inventory sells in full. Minimum selling prices cap discounts. Items without selling prices or eligible stock are excluded from proceeds; results are not guaranteed sales.');
  }},
 'invoice-analysis':{
  label:'Agreement gift priority',choices:['stack','sku','group'],default:'stack',labels:{stack:'Combine both offers',sku:'Prioritise SKU offers',group:'Prioritise group offers'},
  render(value){
   const terms=[...invoiceSample.terms,{scope:'GROUP',code:'WATER',buy:'20',free:'1'}];
   const r=check({...invoiceSample,terms},value);
   return kpis([['Expected invoice',cents(r.expectedTotal)],['Actual invoice',cents(r.billed)],['Potential overcharge',cents(r.over)],['Missing free cases',fmt(r.missing)]])+
   table('Agreement and invoiced lines',['SKU','Product','Billed cases','Agreed case price','Invoiced case price','Agreed discounts','Applied discounts','Expected net','Actual net','Difference','Review'],r.charges.map(x=>[x.code,x.name,x.paid,eur(x.list),eur(x.billedPrice),x.terms,x.applied,cents(x.expected),cents(x.actual),cents(x.diff),x.issues.join(', ')||'Matches']))+
   table('Promotional free goods',['Scope','Offer','Billed','Due','Credited','Missing'],r.gifts.map(x=>[x.scope,x.code,x.eligible,x.due,x.credited,x.missing]))+
   note('This is a fictional example using confirmed sample rows, not a document extraction test. Potential differences must be verified before an invoice is approved.');
  }},
 'supplier-price-comparison':{
  label:'Billed cases per product',choices:['10','12','20','30','50'],default:'20',suffix:' cases',
  render(value){
   const r=compareLists(sampleLists[0],sampleLists[1],{},value);
   return kpis([['Comparable products',r.matched],['Supplier A invoice',cents(r.costA)],['Supplier B invoice',cents(r.costB)]])+
   table('Sample supplier offers',['SKU','Product','A list price','A discounts','A free cases','A effective cost','B list price','B discounts','B free cases','B effective cost','Better delivered cost'],r.lines.map(x=>[x.code,x.name,eur(x.x?.price),x.x?.discount??'—',fmt(x.x?.free),cents(x.x?.unit),eur(x.y?.price),x.y?.discount??'—',fmt(x.y?.free),cents(x.y?.unit),x.reason||x.winner]))+
   note('Comparison uses equal billed quantities, matched pack sizes, and pre-tax prices before freight. Different pack sizes are excluded from the comparable totals.');
  }},
 'quotation-generator':{
  label:'Lime sparkling water — cases',choices:['10','20','30','50','100'],default:'20',suffix:' cases',
  render(value){
   const r=quoteTotals(sampleQuote.map((x,i)=>i===0?{...x,qty:value}:x));
   return kpis([['Net amount',cents(r.net)],['VAT',cents(r.tax)],['Quotation total',cents(r.total)]])+
   table('Sample quotation — Example Customer',['SKU','Product','Cases','Case price','Discount','VAT rate','Net amount','Tax'],r.lines.map(x=>[x.code,x.name,x.qty,eur(x.price),fmt(x.discount)+'%',fmt(x.vat)+'%',cents(x.cents),cents(x.vatCents)]))+
   note('Illustrative quotation only. VAT rates are fictional sample inputs, not tax advice.');
  }}
};

function start(){
 const requested=new URLSearchParams(location.search).get('tool');
 const key=Object.hasOwn(demos,requested)?requested:'demand-forecasting';
 const demo=demos[key];
 for(const tutorial of document.querySelectorAll('[data-demo-tutorial]'))tutorial.hidden=tutorial.dataset.demoTutorial!==key;
 document.title=titles[key]+' sample demo | TiedChain';
 document.getElementById('demo-title').textContent=titles[key]+' — sample demo';
 document.getElementById('demo-description').textContent=descriptions[key];
 document.getElementById('demo-tabs').innerHTML=Object.entries(titles).map(([id,title])=>'<a href="/demo?tool='+id+'"'+(id===key?' aria-current="page"':'')+'>'+esc(title)+'</a>').join('');
 const panel=document.getElementById('demo-control');
 panel.className='demo-control';
 const label=document.createElement('label');label.htmlFor='scenario';label.textContent=demo.label;
 const select=document.createElement('select');select.id='scenario';
 for(const value of demo.choices){
  const option=document.createElement('option');option.value=value;option.textContent=demo.labels?.[value]??value+(demo.suffix??'');select.append(option);
 }
 select.value=demo.default;panel.append(label,select);
 const result=document.getElementById('demo-result');
 const refresh=()=>{
  try{result.innerHTML=demo.render(select.value)}catch(e){result.textContent='The sample calculation could not be completed. Reload the page to try again.';console.error(e)}
 };
 select.addEventListener('change',refresh);refresh();
}
if(typeof document!=='undefined')start();
