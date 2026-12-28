// Secondary, always-visible controls supplement the browser's native video bar.
const video=document.querySelector('#discover video');
const controls=document.querySelector('.video-controls');
if(video&&controls){
  const start=controls.querySelector('[data-video-start]');
  const toggle=controls.querySelector('[data-video-toggle]');
  const end=controls.querySelector('[data-video-end]');
  const status=document.querySelector('.video-error');
  const seek=controls.querySelector('[data-video-seek]');
  const time=controls.querySelector('[data-video-time]');
  const fmt=seconds=>{const whole=Math.floor(seconds||0);return `${Math.floor(whole/60)}:${String(whole%60).padStart(2,'0')}`;};
  let dragging=false;
  const syncTime=()=>{
    if(!Number.isFinite(video.duration)||video.duration<=0)return;
    seek.max=String(video.duration);
    if(!dragging)seek.value=String(video.currentTime);
    time.textContent=`${fmt(dragging?Number(seek.value):video.currentTime)} / ${fmt(video.duration)}`;
    seek.setAttribute('aria-valuetext',`${fmt(Number(seek.value))} of ${fmt(video.duration)}`);
  };
  const sync=()=>{
    const ready=Number.isFinite(video.duration)&&video.duration>0;
    start.disabled=end.disabled=seek.disabled=!ready;
    syncTime();
    toggle.textContent=video.paused||video.ended?'Play':'Pause';
  };
  const showError=()=>{
    status.textContent='The video could not be played. Try the direct video link below.';
    status.hidden=false;
  };
  toggle.addEventListener('click',()=>{
    if(!video.paused&&!video.ended){video.pause();return;}
    status.hidden=true;
    if(video.ended)video.currentTime=0;
    video.play().catch(error=>{if(error.name!=='AbortError')showError();sync();});
  });
  start.addEventListener('click',()=>{if(Number.isFinite(video.duration))video.currentTime=0;});
  end.addEventListener('click',()=>{
    if(Number.isFinite(video.duration)){video.pause();video.currentTime=video.duration;}
  });
  seek.addEventListener('pointerdown',()=>{dragging=true;});
  const commitSeek=()=>{
    const target=Number(seek.value);
    if(Number.isFinite(video.duration)&&Math.abs(video.currentTime-target)>.009)video.currentTime=target;
    dragging=false;syncTime();
  };
  // Dragging previews the timestamp; release commits one seek rather than
  // starting a new network request for every movement of the thumb.
  seek.addEventListener('input',()=>{if(dragging)syncTime();else commitSeek();});
  for(const name of ['pointerup','change','blur'])seek.addEventListener(name,commitSeek);
  seek.addEventListener('pointercancel',()=>{dragging=false;syncTime();});
  video.addEventListener('timeupdate',syncTime);
  for(const name of ['loadedmetadata','durationchange','play','pause','ended','emptied','seeked'])video.addEventListener(name,sync);
  video.addEventListener('error',showError);
  sync();
  controls.hidden=false;
}
