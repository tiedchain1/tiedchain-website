const nav=document.getElementById('primary-nav');
const toggle=document.querySelector('.menu-trigger');
const tools=document.querySelector('.tool-picker');
function setMenu(visible){
  nav.classList.toggle('is-open',visible);
  toggle.setAttribute('aria-expanded',String(visible));
  toggle.setAttribute('aria-label',visible?'Close menu':'Open menu');
  if (!visible) tools.open=false;
}
toggle.addEventListener('click',()=>setMenu(!nav.classList.contains('is-open')));
document.addEventListener('click',event=>{
  if(toggle.contains(event.target))return;
  if(!tools.contains(event.target))tools.open=false;
  if(!nav.contains(event.target)||event.target.closest('a'))setMenu(false);
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  if(tools.open){
    tools.open=false;
    tools.querySelector('summary').focus();
  } else if(nav.classList.contains('is-open')){
    setMenu(false);
    toggle.focus();
  }
});
document.addEventListener('focusin',event=>{
  if(!tools.contains(event.target))tools.open=false;
  if(!nav.contains(event.target)&&!toggle.contains(event.target))setMenu(false);
});
matchMedia('(max-width: 900px)').addEventListener('change',()=>setMenu(false));
function updateSection(){
  if(document.body.dataset.tool!=='home')return;
  const current=location.hash==='#founder'?'/#founder':'/';
  for (const link of nav.querySelectorAll(':scope > a')){
    if(link.getAttribute('href')===current)link.setAttribute('aria-current',current==='/'?'page':'location');
    else link.removeAttribute('aria-current');
  }
}
updateSection();
window.addEventListener('hashchange',updateSection);

// Existing bookmarks and shared links to the previous homepage.
if (document.body.dataset.tool==='home') {
  function scrollToLegacySection() {
    const hash=location.hash;
    if (['#platform','#solutions','#how-it-works'].includes(hash)) {
      document.getElementById('tools').scrollIntoView();
    } else if (hash==='#ai-business') {
      document.getElementById('services').scrollIntoView();
    }
  }
  window.addEventListener('hashchange',scrollToLegacySection);
  window.addEventListener('load',scrollToLegacySection);
}
