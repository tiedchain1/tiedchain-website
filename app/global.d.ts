declare module '*.html' {const text:string;export default text}
interface Window {
  openWorkspace:(visitor:import('./api').Visitor)=>void;
  google?:{accounts:{id:{
    initialize:(opts:{client_id:string;nonce:string;callback:(response:{credential:string})=>void;auto_select:boolean})=>void;
    renderButton:(parent:HTMLElement,options:Record<string,unknown>)=>void;
  }}};
}
