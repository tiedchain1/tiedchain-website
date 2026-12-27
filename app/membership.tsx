import {useEffect,useState} from 'react';
import {Check,ArrowRight,ArrowLeft,ShieldCheck,CheckCircle2,BarChart3,FlaskConical} from 'lucide-react';
import {plans,events,dayKey,type Plan} from '../lib/catalog.mjs';
import {countRows,event,setPlan,type Count} from './metrics';
import type {Visitor} from './api';
import {money} from '../lib/trade';
const prices=money('EUR');
const find=(id?:Plan|null)=>plans.find(item=>item.id===id);
export function Membership({visitor,change,offline}:{visitor:Visitor;change:(p:Plan|null)=>void;offline:boolean}){
 const [chosen,select]=useState<Plan|null|undefined>(undefined),[message,status]=useState(''),[err,error]=useState(''),[busy,wait]=useState(false);
 const current=find(visitor.plan),next=find(chosen);
 function review(id:Plan|null|undefined){
  select(id);status('');error('');window.scrollTo(0,0);
  if(id)event('checkout');
 }
 async function confirm(){
  if(chosen===undefined||busy)return;
  wait(true);error('');
  try{
   await setPlan(visitor,chosen);change(chosen);select(undefined);
   status(next?next.name+' simulation active. No money was charged.':'Simulation cancelled. No future payments are scheduled.');
   window.scrollTo(0,0);
  }catch(e){error((e as Error).message)}finally{wait(false)}
 }
 return <main className="tc-shell audit commerce membership" id="main">
 <div className="tc-flex heading"><div><h1>{chosen===undefined?'Subscription plans':next?'Review your plan':'Cancel simulation?'}</h1>
 <p>Try a monthly subscription without entering payment details. All five tools remain available on every trial plan.</p></div></div>
 {message&&<div className="success" role="status"><CheckCircle2 size={20}/>{message}</div>}
 {chosen===undefined?<><div className="sim-state"><span><FlaskConical size={18}/>{current?'Current simulation · '+current.name:offline?'Private preview · No plan selected':'No plan selected'}</span>
 {current&&<button className="text-btn" onClick={()=>review(null)}>Cancel simulation</button>}</div>
 <div className="plan-list">{plans.map((p,i)=><section key={p.id} className={'tc-panel plan '+(p.id===current?.id?'selected':!current&&i===1?'accent':'')}>
 <h2>{p.name}</h2><p>{p.subtitle}</p>
 <div className="amount"><b>{prices.format(p.cents/100)}</b> / month</div>
 <ul>{p.features.map(text=><li key={text}><Check size={17}/>{text}</li>)}</ul>
 <button className={'tc-btn '+(i===1?'main-btn':'')} disabled={p===current} onClick={()=>review(p.id)}>{p===current?'Current simulation':(current?'Switch to ':'Try ')+p.name}{p!==current&&<ArrowRight size={17}/>}</button>
 </section>)}</div></>:<section className="tc-panel checkout">
 <div className="eyeline">Simulation only</div><h2>{next?next.name+' · Monthly':current?.name+' · End preview plan'}</h2>
 <p>{next?(current?'This selection will replace your current preview plan. No payment method is required.':'Try this plan for free. No payment method is required.'):'Your role and access to all preview tools will stay the same.'}</p>
 <dl><div><dt>Current plan</dt><dd>{current?.name||'None'}</dd></div>
 <div><dt>New plan</dt><dd>{next?.name||'None'}</dd></div>
 <div><dt>Illustrative monthly price</dt><dd>{prices.format((next?.cents??0)/100)}</dd></div>
 <div><dt>Due today</dt><dd>€0.00</dd></div></dl>
 {err&&<p role="alert" className="alert">{err}</p>}
 <div className="btns"><button className="tc-btn" disabled={busy} onClick={()=>review(undefined)}><ArrowLeft size={17}/>Back</button>
 <button className="tc-btn main-btn" disabled={busy} onClick={confirm}>{busy?'Saving…':next?'Confirm simulation':'Confirm cancellation'}</button></div>
 </section>}
 <div className="plan-note"><ShieldCheck size={18}/><span>Simulation only. No charges, automatic renewals or binding commitments. {offline?'This selection resets when you reload the file.':'Your trial selection is saved to your account.'}</span></div>
 </main>
}
export function Usage({offline}:{offline:boolean}){
 const [rows,load]=useState<Count[]>([]),[today,limit]=useState(true),[error,fail]=useState('');
 function refresh(){
  countRows().then(r=>{load(r);fail('')}).catch(()=>fail('Usage data is unavailable for this account.'));
 }
 useEffect(refresh,[]);
 const day=dayKey();
 const total=(key:string)=>rows.filter(r=>r.event===key&&(!today||r.day===day)).reduce((n,r)=>n+r.total,0);
 const sets=[['Workspace',['visits','home','invoice','forecast','stock','compare','quote','services']],['Work completed',['pdf','sheet','invoice_result','forecast_result','stock_result','compare_result','quote_result','sample','export']],['Commercial interest',['contact','mail','pricing','checkout','activate','cancel']]] as const;
 return <main className="tc-shell audit commerce" id="main">
 <div className="tc-flex heading"><div><h1>{offline?'Preview activity':'Site activity'}</h1><p>{offline?'This open file only. Reloading clears all counts.':'Daily totals across signed-in accounts.'} Dates use Athens time.</p></div>
 <div className="btns"><div className="segment"><button aria-pressed={today} onClick={()=>limit(true)}>Today</button><button aria-pressed={!today} onClick={()=>limit(false)}>{offline?'This session':'30 days'}</button></div><button className="tc-btn" onClick={refresh}>Refresh</button></div></div>
 {error?<p role="alert" className="alert">{error}</p>:<div className="plan-list usage">{sets.map(([title,keys])=><section className="tc-panel" key={title}><h2><BarChart3 size={19}/>{title}</h2><dl>{keys.map(k=><div key={k}><dt>{events[k]}</dt><dd>{total(k)}</dd></div>)}</dl></section>)}</div>}
 <p className="plan-note">These are action counts. A visit starts when a profile enters the workspace after sign-in. One person can have multiple visits. Sample results are separate from calculations using your own inputs. The counters contain no file contents, names, email addresses or IP addresses. Opening an email app does not confirm delivery. Plan changes are simulated.</p>
 </main>
}
