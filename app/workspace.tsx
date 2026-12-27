import {createRoot} from "react-dom/client";
import {Portal} from "./portal";
import {configure} from "./metrics";
import type {Visitor} from "./api";
window.openWorkspace=(visitor:Visitor)=>{
 if(!visitor?.role)return location.replace('/');
 configure(visitor);
 createRoot(document.getElementById('root')!).render(<Portal initial={visitor}/>);
};
