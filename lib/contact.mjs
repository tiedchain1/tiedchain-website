// Shared by the preview and the Worker. Only the server chooses the envelope.
export const contactAddress='tiedchain1@gmail.com';
const topics={
  general:'General enquiry',automation:'Business automation',assistants:'Custom AI assistants',
  training:'AI staff training',forecast:'Demand forecasting',stock:'Stock recovery',feedback:'Feedback and ideas'
};
export function contactDraft({topic,company,message},replyAddress){
  if(typeof topic!=='string'||!Object.hasOwn(topics,topic))return null;
  if(typeof company!=='string'||company.length>80||/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(company))return null;
  if(typeof message!=='string'||!message.trim()||message.length>700||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message))return null;
  if(typeof replyAddress!=='string'||!replyAddress.trim()||/[\r\n]/.test(replyAddress))return null;
  const firm=company.trim();
  const subject='TiedChain | '+topics[topic]+(firm?' | '+firm:'');
  const text=[
    'Hello Despoina,','',message.trim().replace(/\r\n?|\n/g,'\r\n'),'',
    ...(firm?['Company — '+firm]:[]),'Reply email — '+replyAddress.trim()
  ].join('\r\n');
  return {subject,text};
}
