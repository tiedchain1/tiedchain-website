// A single in-page player loads the public introduction once, then plays its
// local Blob. Seeking no longer depends on browser-specific HTTP range behavior.
function mountIntroPlayer(player){
  if(player.dataset.mounted)return;
  const video=player.querySelector('video');
  const panel=player.querySelector('[data-player-controls]');
  if(!video||!panel)return;
  player.dataset.mounted='true';
  const find=name=>panel.querySelector(`[data-${name}]`);
  const start=find('video-start'),back=find('video-back'),toggle=find('video-toggle'),forward=find('video-forward'),end=find('video-end');
  const seek=find('video-seek'),time=find('video-time'),mute=find('video-mute'),full=find('video-fullscreen'),retry=find('video-retry');
  const status=player.querySelector('[data-video-status]');
  const source=video.querySelector('source')?.getAttribute('src')||'/assets/discover-tiedchain.mp4?v=4';
  let phase='idle',objectURL='',wantPlay=false,dragging=false,controller=null;
  const fmt=value=>{const s=Math.floor(Math.max(0,value||0));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;};
  const duration=()=>Number.isFinite(video.duration)&&video.duration>0?video.duration:0;
  const usable=()=>['ready','streaming'].includes(phase)&&duration()>0;
  function message(text='') {status.textContent=text;status.hidden=!text;}
  function syncTime(){
    const total=duration();
    if(!total)return;
    if(Number(seek.max)!==total)seek.max=String(total);
    if(!dragging)seek.value=String(video.currentTime);
    const selected=dragging?Number(seek.value):video.currentTime;
    time.textContent=`${fmt(selected)} / ${fmt(total)}`;
    seek.setAttribute('aria-valuetext',`${fmt(selected)} of ${fmt(total)}`);
  }
  function sync(){
    const enabled=usable();
    for(const control of [start,back,forward,end,seek])control.disabled=!enabled;
    mute.disabled=phase==='loading'||phase==='idle';
    mute.textContent=video.muted?'Unmute':'Mute';
    full.disabled=!enabled;
    toggle.disabled=phase==='loading'&&wantPlay;
    toggle.textContent=phase==='loading'&&wantPlay?'Loading…':video.paused||video.ended?'Play':'Pause';
    retry.hidden=phase!=='streaming'&&phase!=='failed';
    syncTime();
  }
  function play(){
    if(video.ended)video.currentTime=0;
    wantPlay=false;
    video.play().catch(error=>{if(error.name==='NotAllowedError')message('Video ready. Press Play to start.');else if(error.name!=='AbortError')message('Unable to play the video. Press Reload video to try again.');sync();});
  }
  async function loadFull(){
    if(phase==='loading'||phase==='ready')return;
    phase='loading';video.pause();video.controls=false;
    // Remove the initial native fallback source so only one full download runs.
    video.removeAttribute('src');video.querySelectorAll('source').forEach(el=>el.remove());video.load();
    if(objectURL){URL.revokeObjectURL(objectURL);objectURL='';}
    message('Preparing video…');sync();
    controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),120000);
    try{
      const response=await fetch(source,{signal:controller.signal,cache:'no-store'});
      if(!response.ok||response.status!==200)throw Error('Video download failed');
      const total=Number(response.headers.get('Content-Length'))||0;
      let blob;
      if(response.body&&response.body.getReader){
        const reader=response.body.getReader(),chunks=[];let received=0,lastPct=-10;
        for(;;){const {done,value}=await reader.read();if(done)break;chunks.push(value);received+=value.byteLength;
          if(total){const pct=Math.min(100,Math.floor(received/total*100));if(pct>=lastPct+5){message(`Preparing video… ${pct}%`);lastPct=pct;}}}
        if(total&&received!==total)throw Error('Incomplete video download');
        blob=new Blob(chunks,{type:'video/mp4'});
      }else blob=await response.blob();
      if(!blob.size)throw Error('Empty video');
      objectURL=URL.createObjectURL(blob);
      video.src=objectURL;video.preload='auto';video.load();
      // Metadata from the completely local file enables all controls.
    }catch(error){
      phase='streaming';video.src=source;video.preload='metadata';video.controls=true;video.load();
      message('Full loading was interrupted. Streaming is available below, or press Reload video.');
    }finally{clearTimeout(timeout);controller=null;sync();}
  }
  video.addEventListener('loadedmetadata',()=>{
    if(objectURL&&video.currentSrc===objectURL){phase='ready';message('');}
    sync();
    if(wantPlay)play();
  });
  video.addEventListener('error',()=>{
    if(phase==='idle'||phase==='loading'&&!objectURL)return;
    phase='failed';wantPlay=false;message('The video could not be loaded. Press Reload video to try again.');sync();
  });
  toggle.addEventListener('click',()=>{
    if(phase==='idle'||phase==='failed'){wantPlay=true;void loadFull();return;}
    if(phase==='loading'){wantPlay=true;sync();return;}
    if(!video.paused&&!video.ended){wantPlay=false;video.pause();sync();return;}
    if(phase==='ready')message('');play();
  });
  const jump=value=>{if(usable()){video.currentTime=Math.max(0,Math.min(duration(),value));syncTime();}};
  start.addEventListener('click',()=>jump(0));
  back.addEventListener('click',()=>jump(video.currentTime-10));
  forward.addEventListener('click',()=>jump(video.currentTime+10));
  end.addEventListener('click',()=>{video.pause();jump(duration());sync();});
  seek.addEventListener('pointerdown',()=>{dragging=true;});
  function commitSeek(){const target=Number(seek.value);dragging=false;jump(target);}
  seek.addEventListener('input',()=>{if(dragging)syncTime();else commitSeek();});
  for(const event of ['pointerup','change','blur'])seek.addEventListener(event,commitSeek);
  seek.addEventListener('pointercancel',()=>{dragging=false;syncTime();});
  mute.addEventListener('click',()=>{video.muted=!video.muted;sync();});
  full.hidden=!(player.requestFullscreen||video.webkitEnterFullscreen);
  full.addEventListener('click',async()=>{
    try{if(document.fullscreenElement){await document.exitFullscreen();return;}if(player.requestFullscreen){await player.requestFullscreen();return;}if(video.webkitEnterFullscreen){video.webkitEnterFullscreen();}}catch{message('Fullscreen is not available in this browser.');}
  });
  document.addEventListener('fullscreenchange',()=>full.textContent=document.fullscreenElement?'Exit fullscreen':'Fullscreen');
  retry.addEventListener('click',()=>{wantPlay=false;void loadFull();});
  video.addEventListener('click',()=>{if(phase!=='streaming')toggle.click();});
  for(const name of ['durationchange','play','pause','ended','seeked','volumechange'])video.addEventListener(name,sync);
  video.addEventListener('timeupdate',syncTime);
  window.addEventListener('pagehide',e=>{if(!e.persisted){controller?.abort();if(objectURL)URL.revokeObjectURL(objectURL);}});
  // Native controls stay in the HTML as a no-JavaScript fallback. Once the
  // custom player mounts only its single timeline and real media actions show.
  video.controls=false;panel.hidden=false;sync();
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();void loadFull();}},{rootMargin:'500px'});observer.observe(player);
  }
}
function discoverPlayers(){const players=document.querySelectorAll('[data-intro-player]');players.forEach(mountIntroPlayer);return players.length>0;}
if(!discoverPlayers()&&location.pathname==='/'&&document.getElementById('root')){
  const observer=new MutationObserver(()=>{if(discoverPlayers())observer.disconnect();});
  observer.observe(document.getElementById('root'),{childList:true,subtree:true});
  setTimeout(()=>observer.disconnect(),30000);
}
