import {BarChart3,LogOut,UserRound,Layers3,MessagesSquare,ChevronDown} from 'lucide-react';
import {Brand} from './brand';
import {logout,type Visitor} from './api';
import {plans} from '../lib/catalog.mjs';
import {useEffect,useRef} from 'react';
const links=[["/","Home","Home"],["/invoice-check","Invoice check","Invoices"],["/forecasting-demo","Demand forecast","Forecast"],["/stock-recovery","Stock recovery","Stock"],["/supplier-comparison","Compare suppliers","Compare"],["/quotation","Quotations","Quotes"],["/tutorials","Tutorials","Guides"],["/plans","Plans","Plans"]];
export type Preview={edit:()=>void;restart:()=>void};
export function Frame({visitor,path,children,preview}:{visitor:Visitor;path:string;children:React.ReactNode;preview?:Preview}) {
 const menu=useRef<HTMLDetailsElement>(null);
 const plan=plans.find(p=>p.id===visitor.plan);
 useEffect(()=>{
  if(menu.current)menu.current.open=false;
  const close=(e:MouseEvent|KeyboardEvent)=>{if(menu.current&&('key' in e?e.key==='Escape':!menu.current.contains(e.target as Node)))menu.current.open=false};
  document.addEventListener('click',close);document.addEventListener('keydown',close);
  return ()=>{document.removeEventListener('click',close);document.removeEventListener('keydown',close)};
 },[path]);
 return <><a href="#main" className="tc-skip">Skip to content</a><header className="tc-head"><div className="tc-shell top">
    <a className="brand-link" href="/" aria-label="TiedChain home"><Brand/></a>
    <nav aria-label="Workspace">{links.map(([href,t,small])=><a key={href} href={href} aria-current={path===href?"page":undefined}><span className="full-link">{t}</span><span className="short-link">{small}</span></a>)}</nav>
    <details className="acct" ref={menu}><summary><span className="avatar">{visitor.email.slice(0,1).toUpperCase()}</span>
     <span className="role-tag"><b id="role-name">{visitor.role==="student"?"Student":"Merchant"}</b><small>{plan?plan.name+' demo':preview?'Private preview':'Member'}</small></span><ChevronDown size={16}/></summary>
      <div className="account-pop"><small>{visitor.email}</small>
      {preview?<button type="button" id="edit-role" onClick={preview.edit}><UserRound size={17}/>Change role</button>:<a href="/account"><UserRound size={17}/>Manage account</a>}
      <a href="/plans"><Layers3 size={17}/>Manage simulation</a>
      {visitor.owner&&<a href="/usage"><BarChart3 size={17}/>{preview?'Preview activity':'Site activity'}</a>}
      <a href="/ai-solutions"><MessagesSquare size={17}/>AI services</a>
      <button type="button" id="again" onClick={preview?preview.restart:()=>void logout()}><LogOut size={17}/>{preview?'Restart preview':'Sign out'}</button>
      </div></details>
    </div></header>{children}
    <footer className="tc-shell end"><span>© TiedChain</span>
      {visitor.owner&&<a href="/usage">{preview?'Preview activity':'Site activity'}</a>}<a href="/tutorials">Video tutorials</a><a href="/ai-solutions">AI services</a><a href="/about">About the founder</a>{!preview&&<><a href="/privacy">Privacy Policy</a><a href="/terms">Terms of Service</a></>}<a href="mailto:tiedchain1@gmail.com">Feedback &amp; support</a></footer>
  </>
}
