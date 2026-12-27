import { clean, readRows, sum, writeWorkbook } from './data.mjs';
import { forecast, importForecast, monthLabels, sampleForecast } from './forecast.mjs';
import { fields, importStock, missingFields, recovery, sampleStock, stockHeader, stockMapping, stockSummary } from './stock.mjs';
import { lineChart } from './chart.mjs';

export function connectApp(root,tool,params,anchor,track){
const $ = id => root.querySelector('#'+id);
const number = new Intl.NumberFormat('en',{maximumFractionDigits:2});
const fmt = value => value == null ? '—' : number.format(value);
const pct = value => value == null ? '—' : `${fmt(value)}%`;
const settings = $('setting');

function node(tag,text,className) {
  const item=document.createElement(tag);
  if (text!=null) item.textContent=text;
  if (className) item.className=className;
  return item;
}

function table(labels,title) {
  const el=node('table');
  const head=node('thead');
  const line=node('tr');
  for (const label of labels) {
    const heading=node('th',label);
    heading.scope='col';
    line.append(heading);
  }
  head.append(line);
  const body=node('tbody');
  el.append(head,body);
  const wrap=node('div',null,'table-wrap');
  wrap.tabIndex=0;
  wrap.setAttribute('role','region');
  wrap.setAttribute('aria-label',title);
  wrap.append(el);
  return {el,body,wrap};
}

function row(values,className) {
  const line=node('tr',null,className);
  for (const value of values) {
    const cell=node('td');
    if (value instanceof Node) cell.append(value);
    else cell.textContent=value??'';
    line.append(cell);
  }
  return line;
}

function status(message,style='') {
  $('status').className=`status ${style}`;
  $('status').textContent=message;
}

function reportResult(report) {
  const messages=[`${report.items.length} product(s) analyzed.`];
  if (report.skipped) messages.push(`${report.skipped} row(s) skipped. ${report.examples.join(' ')}`);
  if (report.truncated) messages.push('The demo limit was reached. Additional rows were skipped.');
  status(messages.join(' '),report.skipped||report.truncated?'warn':'');
}

function setKpis(list) {
  $('kpis').replaceChildren(...list.map(([name,value,note,style])=>{
    const item=node('div');
    const data=node('dd',value,style);
    if (note) data.append(node('small',note));
    item.append(node('dt',name),data);
    return item;
  }));
}

function showResults(source) {
  $('source').textContent=source;
  $('results').hidden=false;
}

function download(id,run) {
  const button=$(id);
  button.addEventListener('click',async ()=>{
    button.disabled=true;
    try { await run(); if(id==='export')track('export'); }
    catch (error) { status(error.message||'The download could not be created.','error'); }
    finally {button.disabled=false;}
  });
}

function connectImport(read,sample,prepare) {
  const drop=$('drop');
  let generation=0;
  async function importFile(file) {
    if (!file) return;
    const run=++generation;
    $('filename').textContent=file.name;
    $('results').hidden=true;
    prepare?.();
    status('Reading spreadsheet…');
    try {
      const rows=await readRows(file);
      if (run===generation&&root.isConnected) {track('sheet');read(rows,file.name);root.dataset.unsaved='true';}
    } catch (error) {
      if (run===generation) status(error.message,'error');
    }
  }
  $('choose-upload').addEventListener('click',()=>$('file').click());
  $('file').addEventListener('change',event=>{
    const file=event.target.files[0];
    event.target.value='';
    importFile(file);
  });
  drop.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('over');});
  drop.addEventListener('dragleave',()=>drop.classList.remove('over'));
  drop.addEventListener('drop',event=>{
    event.preventDefault();
    drop.classList.remove('over');
    importFile(event.dataTransfer.files[0]);
  });
  $('sample').addEventListener('click',()=>{
    if(root.dataset.unsaved==='true'&&!window.confirm('Replace this spreadsheet with sample data?'))return;
    delete root.dataset.unsaved;
    generation++;
    $('filename').textContent='Drop your spreadsheet here';
    sample();
  });
}

function overview() {
  const [item]=forecast(sampleForecast().slice(0,1),6);
  if('ResizeObserver' in window)lineChart($('chart'),true)({
    actual:item.history.slice(-18),predicted:item.best.predictions,labels:monthLabels(item,6).slice(-24)
  });
  $('demo-demand').textContent=`${fmt(Math.round(item.best.demand))} units`;
  $('demo-order').textContent=`${fmt(item.order)} units`;
  const [lime]=importStock(sampleStock,0,stockMapping(sampleStock[0])).items;
  const euro=new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'});
  const slider=$('discount');
  function showDiscount() {
    lime.discount=slider.valueAsNumber;
    const outcome=recovery(lime);
    $('discount-value').textContent=pct(lime.discount);
    $('net-price').textContent=euro.format(outcome.price);
    $('demo-revenue').textContent=euro.format(outcome.revenue);
    $('demo-profit').textContent=euro.format(outcome.profit);
    $('stock-recovery-sample').href=`/stock-recovery?sample=1&discount=${lime.discount}#results`;
  }
  slider.addEventListener('input',showDiscount);
  showDiscount();
}

function forecastApp() {
  for (let month=1;month<=12;month++) settings.add(new Option(`${month} month${month===1?'':'s'}`,month));
  settings.value='6';
  $('result-title').textContent='Forecast results';
  $('result-content').innerHTML=`
    <section class="panel"><div class="between"><div><h3>Actual sales vs forecast</h3><p id="chart-detail"></p></div>
      <label class="control product-select"><span>Product</span><select id="products"></select></label></div>
      <div class="result-chart"><canvas id="chart" role="img"></canvas></div>
      <div class="legend"><span>Actual sales</span><span>Forecast</span></div>
      <details class="help"><summary>View monthly values</summary><div id="monthly"></div></details>
    </section>
    <section class="panel"><h3>Model comparison</h3><p id="model-detail"></p><div id="models"></div>
      <details class="help"><summary>How the models are scored</summary><p>Each model predicts the next month using only preceding months. Eligible models for a product use the same test months. The lowest weighted absolute percentage error (WAPE) wins. Mean absolute error (MAE) breaks ties or decides when all test sales are zero. Mean absolute percentage error (MAPE) excludes zero-sales test months. Seasonal models require at least 24 consecutive months of sales.</p></details>
    </section>
    <section class="panel"><h3>Product forecasts and orders</h3><p>Select a product to update the chart and model comparison.</p><div id="order-table"></div></section>`;
  const chart=lineChart($('chart'));
  const products=$('products');
  const modelTable=table(['Method','WAPE','MAPE','MAE','Forecast units','Selection'],'Model comparison');
  const orderTable=table(['Product','Best model','WAPE','Forecast units','Stock','Suggested order'],'Product forecasts');
  const monthly=table(['Month','Actual sales','Forecast'],'Monthly actual sales and forecast');
  $('models').append(modelTable.wrap);
  $('order-table').append(orderTable.wrap);
  $('monthly').append(monthly.wrap);
  let current=[];
  let results=[];
  let source='';

  function showProduct() {
    const item=results[Number(products.value)];
    if (!item) return;
    const horizon=Number(settings.value);
    const labels=monthLabels(item,horizon);
    const shown=Math.min(item.history.length,24);
    $('chart-detail').textContent=`${item.name} · ${shown} recent months shown · ${item.best.name}`;
    $('chart').setAttribute('aria-label',`Actual sales and ${horizon}-month forecast for ${item.name}`);
    chart({actual:item.history.slice(-shown),predicted:item.best.predictions,labels:labels.slice(-(shown+horizon))});
    $('model-detail').textContent=`${item.history.length} months of sales · ${item.testMonths} one-month predictions scored`;
    modelTable.body.replaceChildren(...item.comparisons.map(model=>row([
      model.name,pct(model.wape),pct(model.mape),fmt(model.mae),fmt(model.demand),
      model===item.best?'Best method':model.predictions?'Evaluated':'Needs 24 months'
    ],model===item.best?'best':'')));
    monthly.body.replaceChildren(...labels.map((label,i)=>row([
      label,fmt(item.history[i]),fmt(item.best.predictions[i-item.history.length])
    ])));
  }

  function render(selected=0) {
    const horizon=Number(settings.value);
    results=forecast(current,horizon);
    track(source==='Simulated sample data'?'sample':'forecast_result');
    const orders=results.filter(item=>item.order!==null);
    showResults(source);
    setKpis([
      ['Products analyzed',fmt(results.length)],
      ['Forecast horizon',`${horizon} ${horizon===1?'month':'months'}`],
      ['Forecast demand',fmt(sum(results.map(item=>item.best.demand))),'Units across all products'],
      ['Suggested orders',orders.length?fmt(sum(orders.map(item=>item.order))):'—',
        orders.length?`Stock provided for ${orders.length} of ${results.length}`:'Add stock to calculate orders']
    ]);
    products.replaceChildren(...results.map((item,i)=>new Option(`${item.name} · ${item.code}`,i)));
    products.value=String(selected);
    orderTable.body.replaceChildren(...results.map((item,i)=>{
      const label=node('div');
      const select=node('button',item.name,'product-link');
      select.type='button';
      select.addEventListener('click',()=>{products.value=String(i);showProduct();products.focus();});
      label.append(select,node('small',item.code));
      return row([label,item.best.name,pct(item.best.wape),fmt(item.best.demand),fmt(item.stock),fmt(item.order)]);
    }));
    showProduct();
  }

  connectImport((rows,filename)=>{
    const report=importForecast(rows);
    current=report.items;
    source=filename;
    render();
    reportResult(report);
  },()=>{
    current=sampleForecast();
    source='Simulated sample data';
    render();
    status('Sample loaded. Select a product to explore its forecast.');
  },()=>{current=[];results=[];});
  settings.addEventListener('change',()=>{if(current.length)render(Number(products.value)||0);});
  products.addEventListener('change',showProduct);

  download('template',()=>{
    const data=sampleForecast();
    const header=['COD','Description','STOCK','EXPECTED SKU','RESERVED SKU',
      ...data[0].history.map((_,i)=>`-${i+1} MONTHS SALES`)];
    const rows=data.map(item=>[item.code,item.name,item.stock,item.incoming,item.reserved,...item.history.slice().reverse()]);
    return writeWorkbook('TiedChain_Forecasting_Template.xlsx',[['Sales History',[header,...rows]]]);
  });

  download('export',()=>{
    const orders=[['Code','Product','Best method','WAPE (%)','Forecast units','Stock','Expected incoming','Reserved','Suggested order']];
    const models=[['Code','Product','Method','WAPE (%)','MAPE (%)','MAE','Forecast units','Test months','Selection']];
    const months=[['Code','Product','Month','Actual sales','Forecast']];
    for (const item of results) {
      const {code,name,best,history}=item;
      orders.push([code,name,best.name,best.wape,best.demand,item.stock,item.incoming,item.reserved,item.order]);
      models.push(...item.comparisons.map(m=>[code,name,m.name,m.wape,m.mape,m.mae,m.demand,
        m.predictions?item.testMonths:null,m===best?'Best method':m.predictions?'Evaluated':'Needs 24 months']));
      months.push(...monthLabels(item,best.predictions.length).map((label,i)=>[code,name,label,history[i],best.predictions[i-history.length]]));
    }
    return writeWorkbook('TiedChain_Forecast_Results.xlsx',[
      ['Forecast and Orders',orders],['Model Comparison',models],['Monthly Detail',months]
    ]);
  });
}

function stockApp() {
  for (const code of ['EUR','USD','GBP','CAD','AUD','NZD','CHF','JPY']) settings.add(new Option(code,code));
  $('result-title').textContent='Stock recovery results';
  $('result-content').innerHTML=`
    <div class="pair">
      <section class="panel"><h3>Inventory value by ABC class</h3><p>Ranks products by stock cost.</p><div class="donut-layout"><div id="donut" class="donut" role="img"><span>ABC</span></div><div class="abc-legend" id="abc-legend"></div></div><p>Class A starts below 80% of cumulative cost, B below 95%, and C covers the remainder.</p></section>
      <section class="panel"><h3>Discount scenario comparison</h3><p>List price vs scenario price for eligible stock.</p><div class="bars" id="scenarios"></div><p id="scenario-note"></p></section>
    </div>
    <section class="panel"><div class="between"><div><h3>Recovery by product</h3><p>Sorted by ABC class and stock value. Edit each final discount to compare scenarios.</p></div>
      <button id="reset" type="button" class="button secondary">Reset discounts</button></div><div id="recovery-table"></div>
      <p class="inline-note" id="discount-note" role="status"></p><p>Suggested discounts use 10% for A, 15% for B and 20% for C, subject to your minimum selling price.</p></section>
    <section class="panel"><h3>Highest stock values</h3><p>Products tying up the most inventory cost.</p><div id="top-stock" class="bars"></div></section>`;
  const resultsTable=table(['Product','ABC','Quantity','Unit cost','Stock value','List price','Min. price','Suggested',
    'Final discount (%)','New price','Recovery','Gross P/L'],'Recovery by product');
  resultsTable.el.className='stock-table';
  $('recovery-table').append(resultsTable.wrap);
  let currency;
  let current=[];
  let displayed=[];
  let pending;
  let source='';

  function formatCurrency() {
    currency=new Intl.NumberFormat('en',{style:'currency',currency:settings.value,currencyDisplay:'symbol'});
  }
  formatCurrency();
  const money=value=>value==null?'—':currency.format(Math.abs(value)<1e-8?0:value);
  const style=value=>value>1e-8?'good':value< -1e-8?'bad':'';
  const discountText=value=>String(Number(value.toFixed(5)));

  function bars(target,list) {
    const max=Math.max(1,...list.map(([,value])=>value??0));
    $(target).replaceChildren(...list.map(([name,value,scenario])=>{
      const block=node('div');
      const label=node('div',null,'bar-label');
      label.append(node('span',name),node('strong',money(value)));
      const bar=node('div',null,'bar');
      bar.setAttribute('aria-hidden','true');
      const progress=node('span',null,scenario?'scenario':'');
      progress.style.width=`${100*(value??0)/max}%`;
      bar.append(progress);
      block.append(label,bar);
      return block;
    }));
  }

  function displayABC(summary) {
    const colors=['#2464df','#058eb6','#a8bbd4'];
    const stops=[];
    const labels=[];
    let before=0;
    const legend=summary.group.map((group,i)=>{
      const share=summary.cost?100*group.value/summary.cost:0;
      if (share) stops.push(`${colors[i]} ${before}% ${before+share}%`);
      before+=share;
      const title=node('span');
      const key=node('i');
      key.style.background=colors[i];
      title.append(key,document.createTextNode(`${group.abc} · ${group.count}`));
      const label=`${money(group.value)} · ${pct(share)}`;
      labels.push(`Class ${group.abc}, ${group.count} products, ${label}`);
      const line=node('div');
      line.append(title,node('strong',label));
      return line;
    });
    $('donut').style.background=stops.length?`conic-gradient(${stops.join(', ')})`:'#e8eef5';
    $('donut').setAttribute('aria-label',labels.join('. '));
    $('abc-legend').replaceChildren(...legend);
  }

  function updateTotals() {
    const summary=stockSummary(current);
    const covered=`${summary.covered} of ${current.length} products eligible · ${settings.value}`;
    setKpis([
      ['Products analyzed',fmt(current.length)],
      ['Inventory cost',money(summary.cost),`All included products · ${settings.value}`],
      ['Potential revenue',money(summary.revenue),covered],
      ['Potential gross P/L',money(summary.profit),covered,style(summary.profit)]
    ]);
    bars('scenarios',[['Revenue at list price',summary.baseline],['Revenue after discounts',summary.revenue,true]]);
    $('scenario-note').textContent=summary.covered
      ? `Discounts reduce potential revenue by ${money(summary.baseline-summary.revenue)} relative to list price.`
      : 'Add selling prices for eligible products to compare recovery scenarios.';
    return summary;
  }

  function updateRow(item,tr,input,commit) {
    const outcome=recovery(item);
    const [price,revenue,profit]=Array.from(tr.cells).slice(-3);
    price.textContent=money(outcome.price);
    revenue.textContent=money(outcome.revenue);
    profit.textContent=money(outcome.profit);
    profit.className=style(outcome.profit);
    if (commit&&input) input.value=discountText(item.discount);
  }

  function render() {
    showResults(source);
    $('discount-note').textContent='';
    displayABC(updateTotals());
    bars('top-stock',current.slice(0,6).map(item=>[`${item.name} · ${item.code}`,item.value]));
    displayed=current.map(item=>{
      const label=node('div',item.name);
      label.append(node('small',item.code+(item.exclusion?` · ${item.exclusion}`:'')));
      const badge=node('span',item.abc,`abc ${item.abc.toLowerCase()}`);
      const input=item.discount===null?null:node('input');
      const tr=row([label,badge,fmt(item.qty),money(item.cost),money(item.value),money(item.price),money(item.minimum),
        pct(item.suggested),input??'—','','','']);
      if (input) {
        input.type='number'; input.min='0'; input.max='100'; input.step='any';
        input.setAttribute('aria-label',`Final discount (%) for ${item.name} (${item.code})`);
        function apply(commit) {
          const value=input.valueAsNumber;
          if (!Number.isFinite(value)||value<0||value>100) $('discount-note').textContent='Enter a percentage from 0 to 100.';
          else {
            item.discount=Math.min(value,item.max);
            if (value>item.max+0.00001) {
              input.dataset.limited='true';
              $('discount-note').textContent=`Applied ${discountText(item.discount)}% to respect the price limit for ${item.name}.`;
            } else if (!input.dataset.limited||!commit) {
              delete input.dataset.limited;
              $('discount-note').textContent='';
            }
            updateTotals();
          }
          updateRow(item,tr,input,commit);
        }
        input.addEventListener('input',()=>apply(false));
        input.addEventListener('change',()=>apply(true));
        input.addEventListener('blur',()=>{input.value=discountText(item.discount);});
      }
      updateRow(item,tr,input,true);
      return {tr,input};
    });
    resultsTable.body.replaceChildren(...displayed.map(({tr})=>tr));
  }

  function analyze(rows,index,mapping,filename) {
    const report=importStock(rows,index,mapping);
    track(filename==='Simulated sample data'?'sample':'stock_result');
    current=report.items;
    source=filename;
    render();
    reportResult(report);
  }

  function showMapping(sheet) {
    const mapping=$('mapping');
    const controls=fields.map(([,title],index)=>{
      const label=node('label',null,'control');
      const select=node('select');
      select.add(new Option(index<4?'Select a column':'Not provided',-1));
      sheet.headers.forEach((value,i)=>{if(clean(value))select.add(new Option(`${value} (column ${i+1})`,i));});
      select.value=String(sheet.mapping[index]);
      label.append(node('span',title+(index<4?' (required)':'')),select);
      return label;
    });
    $('map-grid').replaceChildren(...controls);
    mapping.hidden=false;
    mapping.open=missingFields(sheet.mapping);
  }

  connectImport((rows,filename)=>{
    const sheet=stockHeader(rows);
    pending={rows,sheet,filename};
    showMapping(sheet);
    if (missingFields(sheet.mapping)) status('Match the required inventory columns to continue.','warn');
    else analyze(rows,sheet.index,sheet.mapping,filename);
  },()=>{
    pending=null;
    $('mapping').hidden=true;
    analyze(sampleStock,0,stockMapping(sampleStock[0]),'Simulated sample data');
    status('Sample loaded. Change a final discount to see the effect on recovery.');
  },()=>{pending=null;current=[];$('mapping').hidden=true;});
  $('remap').addEventListener('click',()=>{
    if (!pending) return;
    const mapping=[...$('map-grid').querySelectorAll('select')].map(select=>Number(select.value));
    try {
      analyze(pending.rows,pending.sheet.index,mapping,pending.filename);
      $('mapping').open=false;
    } catch (error) {
      $('results').hidden=true;
      status(error.message,'error');
    }
  });
  settings.addEventListener('change',()=>{formatCurrency();if(!$('results').hidden)render();});
  $('reset').addEventListener('click',()=>{
    current.forEach((item,index)=>{
      item.discount=item.suggested;
      const {tr,input}=displayed[index];
      if (input) delete input.dataset.limited;
      updateRow(item,tr,input,true);
    });
    updateTotals();
    $('discount-note').textContent='Restored the suggested discounts.';
  });

  download('template',()=>writeWorkbook('TiedChain_Inventory_Template.xlsx',[['Inventory',sampleStock]]));
  download('export',()=>{
    const totals=stockSummary(current);
    const code=settings.value;
    const details=[[
      ...fields.map(([,title])=>title),'Currency','Stock Value','ABC','Suggested Discount (%)','Final Discount (%)',
      'New Selling Price','Potential Revenue','Gross Profit / Loss','Scenario Status'
    ],...current.map(item=>{
      const scenario=recovery(item);
      return [item.code,item.name,item.qty,item.cost,item.price,item.minimum,item.expiry,item.entry,code,item.value,item.abc,
        item.suggested,item.discount,scenario.price,scenario.revenue,scenario.profit,item.exclusion||'Eligible'];
    })];
    const summary=[['Metric','Value','Currency'],['Products analyzed',current.length],['Eligible products',totals.covered],
      ['Inventory cost',totals.cost,code],['Revenue at list price',totals.baseline,code],
      ['Revenue after discounts',totals.revenue,code],['Potential gross P/L',totals.profit,code],
      [],['ABC class','Products','Stock cost','Currency'],...totals.group.map(x=>[x.abc,x.count,x.value,code])];
    return writeWorkbook('TiedChain_Stock_Recovery_Results.xlsx',[['Recovery by Product',details],['Scenario Summary',summary]]);
  });
}


if (tool==='home') overview();
if (tool==='forecast') forecastApp();
if (tool==='stock') stockApp();


if ($('sample') && params.get('sample')==='1') {
  $('sample').click();
  if (tool==='stock' && params.has('discount')) {
    const value=Number(params.get('discount'));
    const input=root.querySelector('.stock-table tbody input');
    if (input && Number.isInteger(value) && value>=0 && value<=20) {
      input.value=value;
      input.dispatchEvent(new Event('input'));
      $('discount-note').textContent=`Sample started with ${value}% off lime sparkling water.`;
    }
  }
  if (anchor==='#results') {
    $('results').focus({preventScroll:true});
    $('results').scrollIntoView();
  }
}

}
