// The catalogue describes scenarios. No card data, billing endpoint or renewal.
export const plans = [
  {id:'starter',name:'Starter',cents:990,subtitle:'For learning the buying process',features:['Demand forecasts','Stock recovery scenarios','Sample invoice checks']},
  {id:'professional',name:'Professional',cents:2990,subtitle:'For buyers and independent merchants',features:['Everything in Starter','Invoice checks with your own PDFs','Supplier price comparisons','Excel reports']},
  {id:'business',name:'Business',cents:5990,subtitle:'For wholesale sales and purchasing',features:['Everything in Professional','Customer quotations','Print-ready quotes with tax and terms','Supplier email drafts for invoice differences']}
];
export const events = {
  visits:'Signed-in visits', home:'Home views', invoice:'Invoice check opens', forecast:'Demand forecast opens', stock:'Stock recovery opens',
  compare:'Supplier comparison opens', quote:'Quotation builder opens', services:'AI services views',
  pdf:'PDFs read', sheet:'Spreadsheets read', invoice_result:'Invoices checked', forecast_result:'Forecasts created',
  stock_result:'Stock analyses', compare_result:'Comparisons completed', quote_result:'Quotes prepared', sample:'Sample results',
  export:'Excel exports requested', contact:'Contact form uses', mail:'Email app requests', pricing:'Plan views',
  checkout:'Plan reviews', activate:'Plan simulations confirmed', cancel:'Plan simulations cancelled'
};
export const dayKey = (date = new Date()) => new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Athens'}).format(date);

