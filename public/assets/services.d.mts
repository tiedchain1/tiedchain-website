export function connectServices(root:HTMLElement,params:URLSearchParams,track:(k:string)=>void,offline:boolean,contact:{
  mode?:"preview"|"draft"|"send",email:string,
  send:(fields:{topic:string,company:string,message:string})=>Promise<{accepted?:boolean}>
}):void;
