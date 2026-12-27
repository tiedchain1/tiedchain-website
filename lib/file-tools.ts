type Loaders={pdf:()=>Promise<any>; excel:()=>Promise<{readRows:(file:File,prices?:boolean)=>Promise<unknown[][]>;writeWorkbook:(file:string,sheets:unknown[])=>Promise<void>}>};
declare global { interface Window {tiedchainFiles?:Loaders;tcEmbedded?:{pdfs:Record<string,string>;logo:string;photo:string}} }
let starting:Promise<Loaders>|undefined;
export function fileTools(){
 if(window.tiedchainFiles)return Promise.resolve(window.tiedchainFiles);
 if(!starting)starting=new Promise<Loaders>((resolve,reject)=>{
  const script=document.createElement("script");script.type="module";
  script.src="/assets/file-tools.mjs";
  const failed=()=>{script.remove();starting=undefined;reject(new Error("Could not load the document reader. Please try again."))};
  script.onload=()=>window.tiedchainFiles?resolve(window.tiedchainFiles):failed();
  script.onerror=failed;
  document.head.appendChild(script);
 });
 return starting;
}
