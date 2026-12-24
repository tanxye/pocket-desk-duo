import {money,cents,validMinor,convert,digits} from "./currency-converter.js?v=12";
export {money,cents};
export function today() {
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
export const empty = () => ({version:3,location:null,home:"SGD",tasks:[],expenses:[],budgets:{}});
export const looksSecret = text => /\bsk-[a-z0-9_-]{10,}/i.test(text);
const label = s => typeof s==="string" && s.trim() && s.length<=200 &&
  !/[\x00-\x1f\x7f]/.test(s) && !looksSecret(s);
export function validDate(s) {
  return typeof s==="string" && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
}
export function eventId() {
  if(crypto.randomUUID)return crypto.randomUUID();
  // Local-network previews on phones may lack the secure-context UUID helper.
  const hex=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}
export function estimateText(t) {
  return t.estimate ? t.estimate+" "+(t.estimate===1?t.unit.slice(0,-1):t.unit) : "";
}
export function task(name,due="",done=false,id=eventId(),estimate=null,unit="hours") {
  if(!["hours","days","weeks","months","years"].includes(unit) ||
    (estimate!==null && (!Number.isFinite(estimate)||estimate<=0||estimate>100000)))
    throw Error("Choose a time unit and a positive estimate up to 100000.");
  if (!label(name) || (due!=="" && !validDate(due)) || typeof done!=="boolean" ||
      !/^[0-9a-f-]{36}$/i.test(id) || typeof id!=="string")
    throw Error("Check task and due date. Keep secret keys out of records.");
  return {name:name.trim(),due,done,id,estimate,unit};
}
// Open tasks are ordered by array position. Completed tasks have no active rank.
export function place(tasks,item,rank) {
  const rest=tasks.filter(t=>t!==item);
  const open=rest.filter(t=>!t.done);
  const done=rest.filter(t=>t.done);
  if(item.done)done.push(item);
  else {
    if(rank===undefined)rank=open.length+1;
    if(!Number.isInteger(rank)||rank<1||rank>open.length+1)throw Error("Rank must be between 1 and "+(open.length+1)+".");
    open.splice(rank-1,0,item);
  }
  tasks.splice(0,tasks.length,...open,...done);
}
export function expense(category,amount,date) {
  if (!label(category) || !validMinor(amount) || !validDate(date))
    throw Error("Check category, date and positive amount. Keep secret keys out of records.");
  return {category:category.trim().toLowerCase(),amount,date};
}
export function payment(category,original,source,home,date,rate=1,rateDate="") {
  const amount=source===home?original:convert(original,source,home,rate);
  const item=expense(category,amount,date);
  if(source!==home) {
    if(rateDate!=="" && (!validDate(rateDate)||rateDate>date))throw Error("Invalid rate date.");
    item.fx={original,source,rate,rateDate};
  }
  return item;
}
// Rebuild from allowed fields only, including when reading untrusted backup files.
export function restore(raw) {
  const data=JSON.parse(raw);
  if (![1,2,3].includes(data?.version) || !Array.isArray(data.tasks) || !Array.isArray(data.expenses) ||
      !data.budgets || typeof data.budgets!=="object" || Array.isArray(data.budgets)) throw Error("Invalid backup.");
  const out=empty();
  if(data.version===3) {
    if(typeof data.home!=="string")throw Error("Missing currency.");
    digits(data.home);
    out.home=data.home;
    if(data.location) {
      const {zone,city}=data.location;
      if(typeof zone!=="string" || zone.length>80 || typeof city!=="string" ||
        city.length>50 || (city && !label(city)))throw Error("Invalid planner location.");
      out.location={zone,city};
    }
  }
  if(data.version===1)data.tasks.sort((a,b)=>Number(b.priority==="high")-Number(a.priority==="high"));
  out.tasks=data.tasks.map(t=>task(t.name,t.due,t.done,t.id,t.estimate,t.unit)).sort((a,b)=>Number(a.done)-Number(b.done));
  if(new Set(out.tasks.map(t=>t.id)).size!==out.tasks.length)throw Error("Duplicate task IDs.");
  out.expenses=data.expenses.map(e=>{
    if(!e.fx)return expense(e.category,e.amount,e.date);
    const {original,source,rate,rateDate}=e.fx;
    const item=payment(e.category,original,source,out.home,e.date,rate,rateDate);
    if(!item.fx || item.amount!==e.amount)throw Error("Inconsistent currency conversion.");
    return item;
  });
  for(const [month,value] of Object.entries(data.budgets)) {
    if(!validDate(month+"-01") || !validMinor(value)) throw Error("Invalid budget.");
    out.budgets[month]=value;
  }
  return out;
}
export function spending(data,month) {
  const items=data.expenses.filter(e=>e.date.startsWith(month+"-"));
  const categories=new Map();
  let total=0;
  for(const {amount,category} of items) {
    total+=amount;
    categories.set(category,(categories.get(category)||0)+amount);
  }
  return {items,total,budget:data.budgets[month]||0,groups:[...categories].sort((a,b)=>b[1]-a[1])};
}
export function csv(data,planner) {
  const rows=planner?[["Task","Rank","Due","Estimated time","Completed"],...data.tasks.map((t,i)=>[t.name,t.done?"":i+1,t.due,estimateText(t),t.done])]:
    [["Date","Category","Amount","Local currency","Paid","Paid currency","Rate","Rate date"],...data.expenses.map(e=>[
      e.date,e.category,money(e.amount,data.home),data.home,money(e.fx?.original??e.amount,e.fx?.source??data.home),
      e.fx?.source??data.home,e.fx?.rate??1,e.fx?.rateDate??""])];
  return rows.map(row=>row.map(value=>{
    const s=String(value);
    return '"'+(/^[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
  }).join(",")).join("\r\n");
}

// A deliberate change of reporting currency uses one explicit multiplier for
// existing local balances. Preserve the original payment when it is available.
export function changeCurrency(data,home,multiplier) {
  const prior=data.home;
  digits(home);
  const expenses=data.expenses.map(e=>{
    const source=e.fx?.source??prior;
    const original=e.fx?.original??e.amount;
    return payment(e.category,original,source,home,e.date,(e.fx?.rate??1)*multiplier);
  });
  const budgets=Object.fromEntries(Object.entries(data.budgets).map(([key,amount])=>
    [key,convert(amount,prior,home,multiplier)]));
  Object.assign(data,{home,expenses,budgets});
}
