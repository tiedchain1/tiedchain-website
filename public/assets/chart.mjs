const numbers = new Intl.NumberFormat('en',{maximumFractionDigits:2});
const axis = new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:2});

export function lineChart(canvas, compact = false) {
  let ctx;
  try{ctx=canvas.getContext('2d')}catch{}
  if(!ctx){
    // Keep the figures readable when canvas drawing is unavailable.
    const summary=document.createElement('p');
    canvas.hidden=true;
    canvas.after(summary);
    return ({actual,predicted,labels})=>{
      const last=actual.length-1;
      summary.textContent='Last actual ('+labels[last]+') '+numbers.format(actual[last])+
        ' · Next forecast ('+labels[last+1]+') '+numbers.format(predicted[0]);
    };
  }
  let data;
  let active=-1;
  let pointerFrame=0;
  const left=compact?33:47;
  const rightInset=16;
  function paint() {
    if (!data) return;
    const {actual,predicted,labels}=data;
    const {width,height}=canvas.getBoundingClientRect();
    if (!width||!height) return;
    const ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(width*ratio);
    canvas.height=Math.round(height*ratio);
    ctx.scale(ratio,ratio);
    const all=[...actual,...predicted];
    const max=Math.max(...all,1);
    const power=10**Math.floor(Math.log10(max/4));
    const step=[1,2,2.5,5,10].find(n=>n*power>=max/4)*power;
    const right=width-rightInset;
    const top=14;
    const bottom=height-28;
    const x=i=>left+i*(right-left)/(all.length-1);
    const y=value=>bottom-(bottom-top)*value/(4*step);
    const cut=(x(actual.length-1)+x(actual.length))/2;
    ctx.fillStyle='#edf8fc';
    ctx.fillRect(cut,top,right-cut,bottom-top);
    ctx.font='12px "DM Sans",system-ui';
    ctx.textBaseline='middle';
    ctx.textAlign='right';
    for (let i=0;i<=4;i++) {
      const py=y(i*step);
      ctx.beginPath();
      ctx.strokeStyle='#dbe6f3';
      ctx.moveTo(left,py); ctx.lineTo(right,py); ctx.stroke();
      ctx.fillStyle='#4b637d';
      ctx.fillText(axis.format(i*step),left-5,py);
    }
    const ticks=Math.min(all.length-1,Math.max(2,Math.floor((right-left)/66)));
    ctx.textAlign='center';
    for (let i=0;i<=ticks;i++) {
      const index=Math.round(i*(all.length-1)/ticks);
      const text=labels[index];
      const half=ctx.measureText(text).width/2;
      ctx.fillText(text,Math.max(half+2,Math.min(width-half-2,x(index))),bottom+15);
    }
    function trace(color,start,values,dash,fill) {
      ctx.beginPath();
      values.forEach((value,i)=>i?ctx.lineTo(x(start+i),y(value)):ctx.moveTo(x(start),y(value)));
      ctx.strokeStyle=color; ctx.lineWidth=compact?2:2.5; ctx.lineJoin='round'; ctx.lineCap='round';
      ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
      if (!fill) return;
      ctx.lineTo(x(start+values.length-1),bottom);
      ctx.lineTo(x(start),bottom);
      const gradient=ctx.createLinearGradient(0,top,0,bottom);
      gradient.addColorStop(0,'#a8cdff90'); gradient.addColorStop(1,'#eaf2fe25');
      ctx.fillStyle=gradient; ctx.fill();
    }
    trace('#185bdd',0,actual,[],true);
    trace('#008bb4',actual.length-1,[actual.at(-1),...predicted],[5,5],false);
    if (active<0||all[active]==null) return;
    const px=x(active), py=y(all[active]);
    ctx.beginPath(); ctx.arc(px,py,4,0,Math.PI*2); ctx.fillStyle='#185bdd'; ctx.fill();
    const text=`${labels[active]} · ${numbers.format(all[active])}`;
    const w=ctx.measureText(text).width+14;
    const bx=Math.min(width-w-2,Math.max(2,px-w/2)), by=py>38?py-28:py+8;
    ctx.fillStyle='#102947'; ctx.fillRect(bx,by,w,20);
    ctx.fillStyle='white'; ctx.fillText(text,bx+w/2,by+10);
  }
  {
    canvas.addEventListener('pointermove',event=>{
      if (!data) return;
      const rect=canvas.getBoundingClientRect();
      const last=data.labels.length-1;
      active=Math.min(last,Math.max(0,Math.round((event.clientX-rect.left-left)*last/(rect.width-left-rightInset))));
      cancelAnimationFrame(pointerFrame);
      pointerFrame=requestAnimationFrame(paint);
    });
    canvas.addEventListener('pointerleave',()=>{active=-1; paint();});
  }
  if(typeof ResizeObserver==='undefined')return ()=>{};
  const observer=new ResizeObserver(()=>{if(!canvas.isConnected)observer.disconnect();else paint()});
  observer.observe(canvas);
  return value=>{data=value; active=-1; paint();};
}
