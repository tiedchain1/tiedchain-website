import {contactAddress,contactDraft} from '../../lib/contact.mjs';

export function connectServices(root,params,track,offline,contact={}){
  const $=id=>root.querySelector('#'+id);
  const buttons=[...root.querySelectorAll('.example-choices button')];
  const enquiry=$('request-form'),draft=$('draft'),action=$('send-contact');
  const message=$('message'),interest=$('interest'),email=$('email'),company=$('company');
  const fields=[message,email,company,interest];
  const mode=offline?'preview':(contact.mode||'draft');
  const live=mode==='send',preview=mode==='preview';
  const label=live?'Send message':preview?'Simulate send':'Prepare draft';
  let pending=false;
  $('send-label').textContent=label;
  $('send-hint').textContent=live?'Send directly to '+contactAddress+' from this page.':
    preview?'Preview only. No email will be sent. You can open a draft in your email app.':
    'Direct sending is off. Review the draft, then send it in your email app.';
  if(live){
    email.value=contact.email;
    email.readOnly=true;
  }
  function reset(){
    if(pending)return;
    action.disabled=false;
    $('send-label').textContent=label;
    for(const field of fields)field.removeAttribute('aria-invalid');
    $('contact-error').hidden=true;
    draft.hidden=true;
    $('copy-status').textContent='';
    $('draft-text').textContent='';
    $('mailto').href='mailto:'+contactAddress;
  }
  function chooseService(key){
    if(pending)return;
    reset();
    if(!buttons.some(button=>button.dataset.key===key))return;
    for(const button of buttons){
      const current=key===button.dataset.key;
      button.setAttribute('aria-pressed',String(current));
      $(button.dataset.key).hidden=!current;
    }
    interest.value=key;
  }
  for(const button of buttons){
    const {key}=button.dataset;
    button.addEventListener('click',()=>{
      chooseService(key);
      if(offline)return;
      const url=new URL(location.href);
      url.searchParams.set('service',key);
      url.hash='example';
      history.replaceState(null,'',url);
    });
    $(key).querySelector('.consult').addEventListener('click',()=>chooseService(key));
  }
  chooseService(params.get('service'));
  interest.addEventListener('change',()=>chooseService(interest.value));
  enquiry.addEventListener('input',reset);

  function invalid(field,text){
    field.setAttribute('aria-invalid','true');
    $('contact-error').textContent=text;
    $('contact-error').hidden=false;
    field.focus();
    $('contact-error').scrollIntoView?.({block:'nearest'});
  }
  function show(stage,title,detail,letter){
    draft.dataset.stage=stage;
    $('draft-title').textContent=title;
    $('delivery-detail').textContent=detail;
    $('manual-email').hidden=!letter;
    if(letter){
      $('draft-text').textContent=['To: '+contactAddress,'Subject: '+letter.subject,'',letter.text].join('\n');
      const query=new URLSearchParams({subject:letter.subject,body:letter.text});
      $('mailto').href='mailto:'+contactAddress+'?'+query.toString().replaceAll('+','%20');
    }
    draft.hidden=false;
    $('draft-title').focus({preventScroll:true});
    // Keep both the outcome and the follow-up actions in view on small screens.
    draft.scrollIntoView?.({block:draft.offsetHeight>window.innerHeight-48?'start':'nearest'});
  }
  function busy(value){
    pending=value;
    enquiry.setAttribute('aria-busy',String(value));
    for(const control of [...fields,...buttons,action])control.disabled=value;
    $('send-label').textContent=value?'Sending…':label;
  }
  async function submit(){
    if(pending||action.disabled)return;
    reset();
    const reply=live?contact.email:email.value.trim();
    if(!reply||!email.validity.valid)return invalid(email,'Enter a valid email address so we can reply.');
    if(!message.value.trim())return invalid(message,'Add a short message about your request.');
    const data={topic:interest.value,company:company.value.trim(),message:message.value.trim()};
    const letter=contactDraft(data,reply);
    if(!letter)return invalid(message,'Check the company name and use a message of up to 700 characters.');
    if(!live){
      show(preview?'preview':'draft',preview?'Simulation complete. No email was sent.':'Your draft is ready.',
        'To send it, open your email app and select Send. You can also copy the draft.',letter);
      track('contact');
      return;
    }
    busy(true);
    let issue='';
    try{
      const answer=await contact.send(data);
      if(answer?.accepted!==true)issue='The email service did not confirm the request. Check before sending again.';
    }catch(error){
      issue=error?.message||'Check your connection before trying again.';
    }finally{
      busy(false);
    }
    if(!root.isConnected)return;
    if(issue){
      show('failed','Sending was not confirmed',issue,letter);
      return;
    }
    action.disabled=true;
    $('send-label').textContent='Submitted';
    show('accepted','Message accepted for delivery','Replies from TiedChain will go to '+reply+'.');
    track('contact');
  }
  action.addEventListener('click',submit);
  $('mailto').addEventListener('click',()=>{
    $('copy-status').textContent='If your email app does not open, select Copy draft and paste it into a new email.';
  });
  $('copy').addEventListener('click',async()=>{
    try{
      await navigator.clipboard.writeText($('draft-text').textContent);
      $('copy-status').textContent='Draft copied. Paste it into your email app to send it.';
    }catch{
      const range=document.createRange(),selection=window.getSelection();
      range.selectNodeContents($('draft-text'));
      selection?.removeAllRanges();
      selection?.addRange(range);
      $('copy-status').textContent='Use your device’s Copy command to copy the selected draft.';
    }
  });
}
