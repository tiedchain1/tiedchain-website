const $=id=>document.getElementById(id);
const buttons=[...document.querySelectorAll('.example-choices button')];
const selected=new URLSearchParams(location.search).get('service');
const enquiry=$('request-form');
const draft=$('draft');
const message=$('message');
const interest=$('interest');
const destination=$('mailto').href.slice(7);
function resetDraft(){
  draft.hidden=true;
  $('copy-status').textContent='';
  $('draft-text').textContent='';
  $('mailto').href='mailto:'+destination;
}
function chooseService(key){
  if(!buttons.some(button=>button.dataset.key===key))return;
  for(const button of buttons){
    const current=key===button.dataset.key;
    button.setAttribute('aria-pressed',String(current));
    $(button.dataset.key).hidden=!current;
  }
  interest.value=key;
  resetDraft();
}
for(const button of buttons){
  const {key}=button.dataset;
  button.addEventListener('click',()=>{
    chooseService(key);
    const url=new URL(location.href);
    url.searchParams.set('service',key);
    url.hash='example';
    history.replaceState(null,'',url);
  });
  $(key).querySelector('.consult').addEventListener('click',()=>chooseService(key));
}
chooseService(selected);
interest.addEventListener('change',()=>chooseService(interest.value));
enquiry.addEventListener('input',()=>{
  message.setCustomValidity('');
  resetDraft();
});
enquiry.addEventListener('submit',event=>{
  event.preventDefault();
  if(!message.value.trim()){
    message.setCustomValidity('Please add a short description of your question.');
    message.reportValidity();
    return;
  }
  const company=$('company').value.trim();
  const topic=interest.selectedOptions[0].textContent;
  const subject='TiedChain | '+topic+(company?' | '+company:'');
  const body=[
    'Hello Despoina,','',message.value.trim(),'',
    ...(company?['Company — '+company]:[]),
    'Reply email — '+$('email').value.trim()
  ].join('\r\n');
  $('draft-text').textContent=[destination,subject,'',body].join('\n');
  $('mailto').href='mailto:'+destination+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  draft.hidden=false;
  $('draft-title').focus({preventScroll:true});
  draft.scrollIntoView({block:'nearest'});
});
$('copy').addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText($('draft-text').textContent);
    $('copy-status').textContent='Draft copied. Paste it into your email app to send it.';
  }catch{
    const range=document.createRange();
    range.selectNodeContents($('draft-text'));
    const selection=window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $('copy-status').textContent='Use your device’s Copy command to copy the selected draft.';
  }
});
