import {events,dayKey,type Plan} from '../lib/catalog.mjs';
import {api,type Visitor} from './api';
export type Count={day:string,event:string,total:number};
const counters=new Map<string,Count>();
let offline=false,enabled=false;
const memory=new Map<string,Plan|null>();
export function configure(visitor:Visitor,portable=false){
 offline=portable;enabled=portable||!!visitor.metrics;
 if(portable)visitor.plan=memory.get(visitor.uid)??null;
}
export function event(name:string){
 if(!enabled||!Object.hasOwn(events,name))return;
 if(offline){
  // Optional preview counters must never stop the workspace from opening.
  let day:string;
  try{day=dayKey()}catch{return}
  const k=day+name;
  counters.set(k,{day,event:name,total:1+(counters.get(k)?.total??0)});
 }else{
  void fetch('/api/event',{method:'POST',headers:{'Content-Type':'application/json','X-TiedChain':'1'},keepalive:true,body:JSON.stringify({event:name})}).catch(()=>{});
 }
}
export async function countRows():Promise<Count[]>{
 return offline?[...counters.values()]:(await api('usage')).counts;
}
export async function setPlan(visitor:Visitor,plan:Plan|null){
 if(offline){memory.set(visitor.uid,plan);event(plan?'activate':'cancel');return}
 const ack=await api('plan',{uid:visitor.uid,plan});
 if(!ack.simulated||ack.chargedCents!==0||ack.plan!==plan)throw Error('The preview could not confirm the change.');
}
