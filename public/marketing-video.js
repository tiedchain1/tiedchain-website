// Secondary, always-visible controls supplement the browser's native video bar.
const video=document.querySelector('#discover video');
const controls=document.querySelector('.video-controls');
if(video&&controls){
  const start=controls.querySelector('[data-video-start]');
  const toggle=controls.querySelector('[data-video-toggle]');
  const end=controls.querySelector('[data-video-end]');
  const status=document.querySelector('.video-error');
  const sync=()=>{
    const ready=Number.isFinite(video.duration)&&video.duration>0;
    start.disabled=end.disabled=!ready;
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
  for(const name of ['loadedmetadata','durationchange','play','pause','ended','emptied','seeked'])video.addEventListener(name,sync);
  video.addEventListener('error',showError);
  sync();
  controls.hidden=false;
}
