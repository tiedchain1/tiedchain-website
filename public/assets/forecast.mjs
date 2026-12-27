import { amount, clean, keyFor, readProducts, sum } from './data.mjs';

const modelNames = ['Linear Regression','Seasonal Regression','Holt','Holt–Winters'];
const aliases = [
  ['cod','code','sku','productcode','itemcode'], ['description','productdescription','product','itemname'],
  ['stock','onhand','currentstock','stockquantity'], ['expectedsku','expected','incoming','expectedincoming'],
  ['reservedsku','reserved','reservations']
];

function monthsIn(row) {
  const relative = [];
  const dated = [];
  for (const [index,value] of row.entries()) {
    const text = value instanceof Date ? value.toISOString().slice(0,7) : clean(value);
    const offset = /^[-−]\s*(\d+)\s*(?:months?\s*sales)?$/i.exec(text);
    const date = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(text);
    if (offset) relative.push({ index, sequence:-Number(offset[1]) });
    else if (date) dated.push({ index, sequence:Number(date[1])*12+Number(date[2])-1, label:text });
  }
  const series = relative.length >= 12 ? relative : dated;
  return series.sort((a,b) => b.sequence-a.sequence);
}

export function importForecast(rows) {
  const header = rows.slice(0,20).findIndex(row => monthsIn(row).length >= 12);
  if (header < 0) throw new Error('No sales headers found. Add at least 12 monthly columns such as -1 MONTHS SALES or YYYY-MM.');
  let columns = monthsIn(rows[header]);
  if ((!columns[0].label && columns[0].sequence !== -1) ||
      columns.some((column,i) => column.sequence !== columns[0].sequence - i)) {
    throw new Error('Monthly sales headers must be consecutive and unique.');
  }
  columns = columns.slice(0,120);
  const keys = rows[header].map(keyFor);
  const positions = aliases.map(names => keys.findIndex(name => names.includes(name)));
  return readProducts(rows,header,15,(row,index) => {
    const [code,name,onHand,expected,reserved] = positions.map(col => row[col]);
    const cells = columns.map(column => row[column.index]);
    const length = cells.findLastIndex(value => clean(value)) + 1;
    const history = cells.slice(0,length).map(amount).reverse();
    if (length < 12 || history.some(value => value === null || Number.isNaN(value))) {
      throw new Error('Enter 12 consecutive months of nonnegative sales. Use zero for months with no sales.');
    }
    const [stock,incoming,held] = [onHand,expected,reserved].map(amount);
    if ([stock,incoming,held].some(Number.isNaN)) throw new Error('Stock, incoming and reserved must be nonnegative.');
    return { code:clean(code)||`Row ${index}`, name:clean(name)||`Product ${index-header-1}`,
      history, dates:columns[0].label ? columns.slice(0,length).reverse().map(column=>column.label) : null,
      stock, incoming:incoming??0, reserved:held??0 };
  });
}

// With one group this is ordinary linear regression. Twelve groups add calendar-month effects.
function regression(history,horizon,groups) {
  const bins = Array.from({length:groups},()=>({x:0,y:0,n:0}));
  history.forEach((value,i)=>{
    const bin=bins[i%groups]; bin.x+=i; bin.y+=value; bin.n++;
  });
  let spread=0;
  let covariance=0;
  history.forEach((value,i)=>{
    const bin=bins[i%groups];
    const centered=i-bin.x/bin.n;
    spread+=centered**2;
    covariance+=centered*(value-bin.y/bin.n);
  });
  const trend=covariance/spread;
  return Array.from({length:horizon},(_,index)=>{
    const month=history.length+index;
    const bin=bins[month%groups];
    return bin.y/bin.n+trend*(month-bin.x/bin.n);
  });
}

function holt(history,horizon,seasonal) {
  const length=history.length;
  const period=12;
  const priorSeason=history.slice(0,period);
  const second=history.slice(period,period*2);
  const mean=sum(priorSeason)/period;
  const initialTrend=seasonal ? sum(second.map((value,i)=>value-priorSeason[i]))/(second.length*period)
    : (history[3]-history[0])/3;
  const initialLevel=seasonal ? mean+5.5*initialTrend : history[0];
  const seasonality=seasonal ? priorSeason.map((value,i)=>value-mean-(i-5.5)*initialTrend) : [];
  const weights=[.2,.5,.8];
  let best;
  let bestLoss=Infinity;
  for (const alpha of weights) {
    for (const beta of weights) {
      for (const gamma of seasonal ? weights : [0]) {
        let level=initialLevel;
        let trend=initialTrend;
        const season=seasonality.slice();
        let loss=0;
        for (let index=seasonal ? period : 1; index<length; index++) {
          const key=index%period;
          const previous=level;
          const factor=season[key]??0;
          const expected=level+trend+factor;
          level=alpha*(history[index]-factor)+(1-alpha)*(previous+trend);
          trend=beta*(level-previous)+(1-beta)*trend;
          if (seasonal) season[key]=gamma*(history[index]-level)+(1-gamma)*factor;
          loss+=(Math.max(0,expected)-history[index])**2;
        }
        if (loss<bestLoss) { best={level,trend,season}; bestLoss=loss; }
      }
    }
  }
  return Array.from({length:horizon},(_,i)=>best.level+(i+1)*best.trend+(best.season[(length+i)%period]??0));
}

function predict(method,history,horizon) {
  const values=method<2 ? regression(history,horizon,method===0 ? 1 : 12) : holt(history,horizon,method===3);
  return values.map(value=>Math.max(0,value));
}

export function forecast(items,horizon) {
  if (!Number.isInteger(horizon)||horizon<1||horizon>12) throw new Error('Select a horizon from 1 to 12 months.');
  return items.map(item=>{
    const {history}=item;
    const seasonal=history.length>=24;
    const start=Math.max(seasonal?18:6,history.length-12);
    const actual=history.slice(start);
    const volume=sum(actual);
    const positive=actual.filter(value=>value>0).length;
    const comparisons=modelNames.map((name,method)=>{
      if ((method===1||method===3)&&!seasonal) return {name};
      const errors=actual.map((value,i)=>Math.abs(value-predict(method,history.slice(0,start+i),1)[0]));
      const predictions=predict(method,history,horizon);
      return {name,predictions,demand:sum(predictions),
        mae:sum(errors)/actual.length,wape:volume?100*sum(errors)/volume:null,
        mape:positive?100*sum(errors.map((error,i)=>actual[i]?error/actual[i]:0))/positive:null};
    });
    const best=comparisons.filter(method=>method.predictions).sort((a,b)=>(a.wape??0)-(b.wape??0)||a.mae-b.mae)[0];
    const order=item.stock===null ? null : Math.max(0,Math.ceil(best.demand-item.stock-item.incoming+item.reserved-1e-9));
    return {...item,best,comparisons,order,testMonths:actual.length};
  });
}

export function monthLabels(item,horizon) {
  const length=item.history.length;
  if (!item.dates) return [...Array.from({length},(_,i)=>`M−${length-i}`),
    ...Array.from({length:horizon},(_,i)=>`M+${i+1}`)];
  let [year,month]=item.dates.at(-1).split('-').map(Number);
  return [...item.dates,...Array.from({length:horizon},()=>{
    if (++month>12) { month=1; year++; }
    return `${year}-${String(month).padStart(2,'0')}`;
  })];
}

export function sampleForecast() {
  return [
    ['TC-101','Sparkling water',164,48,16,i=>72+1.6*i+23*Math.sin((i+2)*Math.PI/6)+[2,-3,5,0,4][i%5]],
    ['TC-104','Cold brew coffee',205,24,15,i=>38+2.8*i+[0,-6,8,2,-1,7,-4][i%7]],
    ['TC-112','Orange soda',278,18,19,i=>113+[4,-2,7,-7,1,-3][i%6]],
    ['TC-119','Ginger tonic',86,0,8,i=>112-.9*i+[3,12,-6,6,0,9,-5][i%7]],
    ['TC-135','Herbal iced tea',null,0,0,i=>93+32*Math.sin((i-3)*Math.PI/6)+[0,3,1,-4,5,-2,4][i%7]]
  ].map(([code,name,stock,incoming,reserved,generate])=>({
    code,name,stock,incoming,reserved,dates:null,history:Array.from({length:36},(_,i)=>Math.round(generate(i)))
  }));
}
