import {meter,forecast,usd} from "./openai-costs.js?v=12";
import {currencies,digits,rateFor,convert} from "./currency-converter.js?v=12";
import {nextPrompts} from "./chat-suggestions.js?v=23";
import {session,request} from "./agent-runtime.js?v=18";
import {locations} from "./planner-zones.js";
import {spendingHistory,nextMonthEstimate} from "./spending-history.js";
import {forecastInput,instructions as forecastRules,validateForecast,plainLanguage} from "./pockie-forecast.js?v=23";
import {calendar,sessions,deadlineIssues,wallTime} from "./schedule-calendar.js?v=19";
import {estimateText,today,place,empty,restore,csv,task,payment,changeCurrency,spending,cents,money,looksSecret,validDate} from "./desk-records.js?v=19";

const $=id=>document.getElementById(id);
$("help").ontoggle=()=>{
  if($("help").open)$("help").scrollIntoView({block:"start"});
};
const data=empty(), agents={}, storageKey="pocket-desk.records.v1";
let planner=true, month=today().slice(0,7), editing=null, busy=false, saved=null;
const current=()=>agents[planner?"1":"2"];
const records=()=>planner?data.tasks:data.expenses;
function node(tag,text="",cls="") {
  const el=document.createElement(tag);
  el.textContent=text;
  el.className=cls;
  return el;
}
function action(text,click,cls="") {
  const button=node("button",text,cls);
  button.onclick=click;
  return button;
}
function load() {
  try {
    saved=localStorage.getItem(storageKey);
    if(saved!==null) {
      Object.assign(data,restore(saved));
      $("save").checked=true;
      $("saving").textContent="Saved in this browser";
    }
  } catch {
    $("saving").textContent="Could not load local data. Working in memory.";
  }
}
function persist(remove=false) {
  if(!$("save").checked && !remove) return;
  try {
    if(localStorage.getItem(storageKey)!==saved)
      throw Error("Saved data changed in another tab. Back up here and reload before editing.");
    const next=remove?null:JSON.stringify(data);
    if(remove) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey,next);
    saved=next;
    $("saving").textContent=remove?"Session only":"Saved in this browser";
  } catch(error) {
    $("save").checked=saved!==null;
    $("saving").textContent=error.name==="Error"?error.message:"Storage unavailable. Check browser settings and back up changes.";
    alert($("saving").textContent);
    return false;
  }
  return true;
}
$("save").onchange=()=>{
  if(!$("save").checked && !confirm("Remove the saved copy from this browser? Records will remain in this tab until refresh.")) {
    $("save").checked=true;
    return;
  }
  persist(!$("save").checked);
};
function download(content,filename,type) {
  const link=node("a");
  link.href=URL.createObjectURL(new Blob([content],{type}));
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
$("backup").onclick=()=>download(JSON.stringify(data,null,2),"pocket-desk-duo-planner-and-finance-tracker-"+today()+".json","application/json");
$("export").onclick=()=>download(csv(data,planner),"pocket-desk-duo-"+(planner?"planner-tasks-":"finance-tracker-expenses-")+today()+".csv","text/csv");
$("restore").onclick=()=>$("file").click();
$("file").onchange=async()=>{
  const file=$("file").files[0];
  $("file").value="";
  if(!file)return;
  let replacement;
  try {replacement=restore(await file.text())}
  catch {return alert("Invalid Pocket Desk Duo backup. No data was changed.")}
  const counts="Tasks: "+replacement.tasks.length+" · Expenses: "+replacement.expenses.length+" · Budgets: "+Object.keys(replacement.budgets).length+" ("+replacement.home+")";
  if(busy || !confirm("Restore "+file.name+"?\n"+counts+"\nThis replaces all records and clears the chat and API key. Back up first if needed."))return;
  Object.assign(data,replacement);
  loadLocation();
  persist();
  clearChat();
  workDrafts.clear();
  select(planner);
};
$("erase").onclick=()=>{
  if(!confirm("Erase all records, budgets, chats and the key from Pocket Desk Duo on this browser? This cannot be undone."))return;
  if(saved!==null && !persist(true))return;
  $("save").checked=false;
  Object.assign(data,empty());
  loadLocation();
  clearChat();
  workDrafts.clear();
  select(planner);
};
const local=value=>data.home+" "+money(value,data.home);
let rateVersion=0,rateDate="",currencyReady=false;
function initCurrencies() {
  if(!currencyReady) {
    const names=Intl.DisplayNames?new Intl.DisplayNames(["en"],{type:"currency"}):null;
    for(const code of currencies) {
      const label=names?code+" · "+names.of(code):code;
      $("home").add(new Option(label,code));
      $("source").add(new Option(label,code));
    }
    currencyReady=true;
  }
  $("home").value=data.home;
  $("budgetLabel").textContent="Monthly budget · "+data.home;
  setPrecision($("budget"),data.home);
}
function setPrecision(input,code) {
  const decimals=digits(code);
  input.min=input.step=String(1/10**decimals);
  input.placeholder=money(0,code);
}
$("home").onchange=()=>{
  const home=$("home").value, before=data.home;
  if(home===before)return;
  $("home").value=before;
  let multiplier=1;
  if(data.expenses.length || Object.keys(data.budgets).length) {
    const value=prompt("Existing records use "+before+". Back up first. Enter how many "+home+" equal 1 "+before+" to convert existing budgets and expenses at one rate. Use 1 if these amounts were already in "+home+". Cancel keeps everything unchanged.");
    if(value===null)return;
    multiplier=Number(value);
    if(!Number.isFinite(multiplier)||multiplier<=0)return alert("Enter a positive rate. No changes made.");
    if(!confirm("Switch all months to "+home+" using 1 "+before+" = "+multiplier+" "+home+"? Original payments in "+home+" will use their original amounts."))return;
  }
  try {changeCurrency(data,home,multiplier)}
  catch(error){return alert(error.message)}
  agents["2"]?.forget();
  if(agents["2"])agents["2"].followUps=[];
  persist();
  select(false);
};
function previewConversion() {
  const source=$("source").value;
  if(planner || source===data.home)return;
  const amount=cents($("amount").value,source),rate=Number($("rate").value);
  let message="Enter an amount and a rate to preview the conversion.";
  if(amount && rate>0) {
    try {message=source+" "+money(amount,source)+" ≈ "+local(convert(amount,source,data.home,rate))}
    catch(error){message=error.message}
  }
  $("converted").textContent=message;
}
async function updateRate(existing=null) {
  const version=++rateVersion;
  const source=$("source").value;
  const date=$("date").value;
  $("fx").hidden=planner||source===data.home;
  $("rate").required=!$("fx").hidden;
  $("rate").value="";
  rateDate="";
  if(planner)return;
  setPrecision($("amount"),source);
  if($("fx").hidden)return;
  $("rateLabel").textContent="1 "+source+" in "+data.home;
  previewConversion();
  if(existing) {
    $("rate").value=existing.rate;
    rateDate=existing.rateDate;
    $("rateStatus").textContent=rateDate?"Saved reference rate · "+rateDate:"Saved custom rate";
  } else if(!validDate(date) || date>today()) {
    $("rateStatus").textContent="Choose a past or current date, or enter a rate manually.";
  } else {
    $("rateStatus").textContent="Getting the reference rate…";
    try {
      const row=await rateFor(source,data.home,date);
      if(rateVersion!==version)return;
      rateDate=row.date;
      $("rate").value=row.rate;
      $("rateStatus").textContent="Frankfurter reference rate · "+rateDate;
    } catch {
      if(rateVersion!==version)return;
      $("rateStatus").textContent="No reference rate available. Enter a rate manually or try again.";
    }
  }
  previewConversion();
}
$("source").onchange=() => updateRate();
$("date").onchange=()=>{if(!planner)updateRate()};
$("fetchRate").onclick=()=>updateRate();
$("amount").oninput=previewConversion;
$("rate").oninput=()=>{
  rateVersion++;
  rateDate="";
  $("rateStatus").textContent="Custom rate";
  previewConversion();
};
function updateRank(reset=false) {
  const select=$("position");
  $("rank").hidden=!planner || !!editing?.done;
  select.required=!$("rank").hidden;
  if(!select.required) {
    select.replaceChildren();
    return;
  }
  const open=data.tasks.filter(t=>!t.done);
  const count=open.length+(editing?0:1);
  const rank=editing?open.indexOf(editing)+1:count;
  const changed=select.options.length!==count || select.dataset.rank!==String(rank);
  if(select.options.length>count)select.options.length=count;
  for(let i=select.options.length+1;i<=count;i++)select.add(new Option(String(i),String(i)));
  if(reset || changed)select.value=String(rank);
  select.dataset.rank=String(rank);
}
function metric(title,value,cls="") {
  const el=node("span",title,cls);
  el.append(node("b",value));
  return el;
}
function progress(value,max,name) {
  const bar=node("progress");
  bar.max=max||1;
  bar.value=value;
  bar.setAttribute("aria-label",name);
  return bar;
}
const deviceZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
const regions=Intl.DisplayNames?new Intl.DisplayNames(["en"],{type:"region"}):null;
const countryName=code=>code==="device"?"Device time zone":regions?.of(code)||code;
const cityName=zone=>zone.split("/").at(-1).replaceAll("_"," ");
const zoneInput=$("zone"),countryInput=$("country"),cityInput=$("pdfCity");
const places=locations.filter(([,zone])=>{
  try {new Intl.DateTimeFormat("en",{timeZone:zone});return true} catch {return false}
});
const deviceMatch=places.find(([,zone])=>zone===deviceZone) ||
  places.find(([,zone])=>new Intl.DateTimeFormat("en",{timeZone:zone}).resolvedOptions().timeZone===deviceZone);
if(!deviceMatch)places.push(["device",deviceZone]);
const countries=[...new Set(places.map(([code])=>code))].map(code=>[code,countryName(code)]);
for(const [code,name] of countries.sort((a,b)=>a[1].localeCompare(b[1])))countryInput.add(new Option(name,code));
function populateZones() {
  zoneInput.replaceChildren();
  const choices=places.filter(([code])=>code===countryInput.value).map(([,zone])=>zone);
  for(const zone of choices.sort((a,b)=>cityName(a).localeCompare(cityName(b))))
    zoneInput.add(new Option(cityName(zone),zone));
}
function locationLabel() {
  const city=cityInput.value.trim()||cityName(zoneInput.value);
  return countryInput.value==="device"?city:city+", "+countryName(countryInput.value);
}
function locationInfo() {
  $("zoneInfo").textContent=(data.location?"Planner time zone":"Device time zone")+" - "+zoneInput.value+". PDF label - "+locationLabel()+".";
}
function loadLocation() {
  const savedPlace=places.find(([,zone])=>zone===data.location?.zone);
  const [code,zone]=savedPlace||deviceMatch||["device",deviceZone];
  countryInput.value=code;
  populateZones();
  zoneInput.value=zone;
  cityInput.value=savedPlace?data.location.city:"";
  locationInfo();
}
function saveLocation() {
  if(looksSecret(cityInput.value))cityInput.value="";
  data.location={zone:zoneInput.value,city:cityInput.value.trim()};
  locationInfo();
  persist();
}
function changeZone() {
  cityInput.value="";
  saveLocation();
  clearSchedule();
  if(agents["1"]) {
    agents["1"].forget();
    agents["1"].followUps=[];
  }
  render();
  $("zoneInfo").textContent+=" Use this clock for a new plan. Previous chat times are unchanged.";
}
countryInput.onchange=()=>{populateZones();changeZone()};
zoneInput.onchange=changeZone;
cityInput.oninput=()=>{
  saveLocation();
  if(currentPlan)reviewSchedule(currentPlan.events,currentPlan.approved);
};
const plannerDay=()=>wallTime(zoneInput.value).slice(0,10);
let dashboardDay;
const late=t=>!t.done && t.due && t.due<dashboardDay;
function overview() {
  dashboardDay=plannerDay();
  const box=$("overview"), metrics=node("div","","metrics");
  box.replaceChildren(metrics);
  if(planner) {
    const open=data.tasks.filter(t=>!t.done), done=data.tasks.length-open.length;
    const overdue=open.filter(late).length;
    metrics.append(metric("Open",open.length),metric("Due today",open.filter(t=>t.due===dashboardDay).length),
      metric("Overdue",overdue,overdue?"late":""));
    box.append(progress(done,data.tasks.length,"Task completion"),node("small",done+" of "+data.tasks.length+" completed"));
  } else {
    const {total,budget,groups}=spending(data,month);
    metrics.append(metric("Spent",local(total)),metric("Budget",budget?local(budget):"—"));
    if(budget) {
      const over=total>budget;
      metrics.append(metric(over?"Over budget":"Remaining",local(Math.abs(budget-total)),over?"late":""));
      box.append(progress(total,budget,"Budget used"));
    }
    for(const [category,amount] of groups) {
      const row=node("div","","group");
      row.append(node("span",category+" · "+local(amount)+" ("+Math.round(amount/total*100)+"%)"),
        progress(amount,total,category+" share"));
      box.append(row);
    }
  }
}
function change() {
  if(!planner)syncFinanceReport();
  current()?.forget();
  if(current())current().followUps=[];
  persist();
  render();
}
let currentPlan=null,scheduleSnapshot="",pendingException=null,proposalNumber=0;
const taskSnapshot=()=>JSON.stringify(data.tasks.filter(t=>!t.done));
function clearSchedule() {
  currentPlan=null;
  pendingException=null;
  scheduleSnapshot="";
  $("draft").replaceChildren();
  $("draft").hidden=true;
  $("scheduleHint").hidden=false;
}
function render() {
  if(scheduleSnapshot && scheduleSnapshot!==taskSnapshot())clearSchedule();
  overview();
  updateRank();
  if(!$("preview").hidden && current())$("summaryText").textContent=current().summary();
  refreshPrompts();
  const container=$("records");
  container.replaceChildren();
  const query=$("search").value.toLowerCase().trim();
  const items=planner?data.tasks:spending(data,month).items.sort((a,b)=>b.date.localeCompare(a.date));
  for(const [index,item] of items.entries()) {
    const title=planner?item.name:item.category;
    if(!title.toLowerCase().includes(query))continue;
    if(planner && !({all:true,open:!item.done,late:late(item),done:item.done})[$("filter").value])continue;
    const row=node("div","","record"+(item.done?" done":""));
    if(planner) {
      const check=node("input");
      check.type="checkbox";
      check.checked=item.done;
      check.setAttribute("aria-label",(item.done?"Reopen ":"Complete ")+title);
      check.onchange=()=>{item.done=check.checked;place(data.tasks,item);change()};
      row.append(check);
    }
    const info=node("div");
    info.append(node("b",title),node("small",planner?
      (item.done?"Completed":"Rank #"+(index+1))+(item.due?(late(item)?" · overdue ":" · due ")+item.due:""):item.date,late(item)?"late":""));
    if(planner && item.estimate)info.append(node("small","Estimate · "+estimateText(item)));
    row.append(info);
    if(!planner) {
      row.append(node("b",local(item.amount)));
      if(item.fx)info.append(node("small","Paid "+item.fx.source+" "+money(item.fx.original,item.fx.source)+" × "+Number(item.fx.rate.toPrecision(8))));
    }
    const actions=node("span","","actions");
    if(planner && !item.done) {
      for(const delta of [-1,1]) {
        if(!items[index+delta] || items[index+delta].done)continue;
        const move=action(delta<0?"↑":"↓",()=>{
          place(data.tasks,item,index+1+delta);
          change();
        });
        move.setAttribute("aria-label","Move "+title+(delta<0?" up":" down"));
        actions.append(move);
      }
    }
    actions.append(action("Edit",()=>edit(item)),action("Delete",()=>{
      if(!confirm("Delete "+title+"?"))return;
      if(editing===item)edit(null);
      records().splice(records().indexOf(item),1);
      change();
    },"danger"));
    row.append(actions);
    container.append(row);
  }
  if(!container.children.length)container.append(node("p",items.length?"No matches. Try another filter.":planner?"No tasks yet. Add one above.":"No expenses this month."));
  if(busy)container.querySelectorAll("button,input").forEach(el=>el.disabled=true);
}
function edit(item) {
  editing=item;
  $("name").value=item?.name??item?.category??"";
  updateRank(true);
  $("estimate").value=item?.estimate??"";
  $("unit").value=item?.unit??"hours";
  $("source").value=item?.fx?.source??data.home;
  $("amount").value=item?.amount?money(item.fx?.original??item.amount,$("source").value):"";
  $("date").value=planner?(item?.due||""):(item?.date||(today().startsWith(month)?today():month+"-01"));
  updateRate(item?.fx);
  $("cancel").hidden=!item;
  $("add").textContent=item?"Save changes":planner?"Add task":"Add expense";
  if(item)$("name").focus();
}
$("cancel").onclick=()=>edit(null);
$("entry").onsubmit=e=>{
  e.preventDefault();
  const name=$("name").value,date=$("date").value;
  let item;
  try {
    item=planner?task(name,date,editing?.done,editing?.id,$("estimate").value?Number($("estimate").value):null,$("unit").value):payment(
      name,cents($("amount").value,$("source").value),$("source").value,data.home,date,Number($("rate").value),rateDate);
  } catch(error) {return alert(error.message)}
  if(planner) {
    const rank=Number($("position").value);
    if(editing)Object.assign(editing,item);
    place(data.tasks,editing||item,rank);
  }
  else if(editing)records()[records().indexOf(editing)]=item;
  else records().push(item);
  if(!planner && date.slice(0,7)!==month)setMonth(date.slice(0,7));
  $("search").value="";
  $("filter").value="all";
  edit(null);
  change();
  $("name").focus();
};
function setMonth(value) {
  if(month!==value && agents["2"]) {agents["2"].forget();agents["2"].followUps=[]}
  month=value;
  $("month").value=value;
  if(!planner)syncFinanceReport();
  $("chatContext").textContent="Finance tracker · "+month+" · "+data.home+" · Change the month in Finance tracker.";
  $("budget").value=data.budgets[value]?money(data.budgets[value],data.home):"";
}
$("month").onchange=()=>{
  if(!validDate($("month").value+"-01"))return $("month").value=month;
  setMonth($("month").value);
  edit(null);
  render();
};
$("limit").onsubmit=e=>{
  e.preventDefault();
  const value=$("budget").value;
  if(value && !cents(value,data.home))return alert("Enter a valid budget in your selected currency.");
  if(value)data.budgets[month]=cents(value,data.home);
  else delete data.budgets[month];
  change();
};
$("search").oninput=render;
$("filter").onchange=render;
function select(todo) {
  if(busy)return;
  planner=todo;
  $("help").open=false;
  $("plannerHelp").hidden=!todo;
  $("financeHelp").hidden=todo;
  $("helpTitle").textContent="In-depth step-by-step guide · "+(todo?"Planner":"Finance tracker");
  $("tasks").setAttribute("aria-pressed",String(todo));
  $("money").setAttribute("aria-pressed",String(!todo));
  $("title").textContent=todo?"Your tasks":"Monthly spending";
  $("agent").textContent=todo?"Pockie, your planner":"Pockie, your spending coach";
  $("prompt").placeholder=todo?"Ask Pockie about your tasks…":"Ask Pockie about your spending…";
  $("plannerLocation").hidden=$("scheduleReview").hidden=!todo;
  $("finance").hidden=$("price").hidden=todo;
  $("amount").required=$("date").required=!todo;
  $("preview").hidden=true;
  $("quick").textContent="Start here · Quick summary (free)";
  $("effort").hidden=$("coach").hidden=$("filter").hidden=!todo;
  $("financeTip").hidden=todo;
  $("jump").textContent=todo?"Plan with Pockie":"Ask Pockie";
  $("chatContext").hidden=todo;
  $("fieldName").textContent=todo?"Task":"Category";
  $("name").placeholder=todo?"What needs doing?":"e.g. transport";
  $("dateLabel").textContent=todo?"Due date (optional)":"Date";
  $("search").placeholder=todo?"Search tasks":"Search categories";
  $("search").value=$("prompt").value="";
  $("filter").value="all";
  $("financeReport").hidden=$("report").hidden=$("sourceBox").hidden=todo;
  if(!todo){initCurrencies();setMonth(month)}
  edit(null);
  render();
  showChat();
}
const workDrafts=new Map();
const entryFields=["name","estimate","unit","position","date","amount","source","budget","filter","search"];
function switchTool(todo) {
  if(planner===todo)return;
  const values=Object.fromEntries(entryFields.map(id=>[id,$(id).value]));
  workDrafts.set(planner,{values,editing,rate:$("rate").value,rateDate});
  if(current())current().unsent=$("prompt").value;
  select(todo);
  $("prompt").value=current()?.unsent||"";
  const draft=workDrafts.get(todo);
  if(draft && (!draft.editing || records().includes(draft.editing))) {
    edit(draft.editing);
    for(const id of entryFields)$(id).value=draft.values[id];
    if(!todo)updateRate(draft.rate?{rate:draft.rate,rateDate:draft.rateDate}:null);
    render();
    if(todo && draft.values.position && Number(draft.values.position)<=$("position").options.length)
      $("position").value=draft.values.position;
  }
  if(current())ready();
}
$("tasks").onclick=()=>switchTool(true);
$("money").onclick=()=>switchTool(false);
const chat=$("chat"),key=$("key"),promptBox=$("prompt"),status=$("status");
let controller;
function rulesFor(planning) {
  const scope=planner?[
    "Planner time zone "+zoneInput.value+". Local time "+wallTime(zoneInput.value).slice(11)+". All session times and due dates use this zone. #1 is first.",
    planning?"Read-only planning. Use the current ranked open tasks included as data. Do not call tools.":"Use list_todos for fresh records before task advice. Only modify tasks on explicit request.",
    "For planning, check deadlines, remaining workload, hours available, preferred days and times. A two-week estimate is elapsed time, not 336 hours. Ask one focused question if key details are missing. Use prior answers. Flag infeasible deadlines and suggest tradeoffs. Give realistic daily goals, weekly milestones, breaks and review time.",
    'As soon as a draft is possible, without waiting for confirmation, use this JSON shape: {"type":"response_to_human","message":"Review the proposed sessions below.","schedule":[{"taskRank":1,"title":"Course study","date":"2027-01-04","time":"19:00","minutes":45,"repeat":"weekdays","count":10}],"suggestions":["Move to 6 pm","Shorten sessions","Add review time"]}. Use up to 10 nonoverlapping blocks. Keep the message short and put session details in schedule only. Use actual future local dates YYYY-MM-DD, HH:MM and integer minutes. Repeat once, daily, weekdays or weekly. Count includes first session, at most 366 sessions total. Set taskRank to the current open task number for each block. Every session must end by its task deadline and the last open deadline, including repeats. Shorten repeat counts to fit. If infeasible, explain the shortfall and ask about more availability or reducing scope. Never assume permission to extend. For revisions return the full plan. Never claim events are saved.'
  ].join(" "):
    "Selected month "+month+". Local currency "+data.home+". Always include currency as an ISO code for add_expense. Foreign purchases must use the manual Paid in converter. Never guess a rate. get_total returns this month's totals and budget. Answer naturally in message. For any actionable spending advice or agreed plan, ALSO include a separate top-level report object with decision for an explicitly agreed commitment or suggestion for a proposed action. Include both only for distinct points. Use plain sentences without labels, with timing and verified ISO currency amounts when relevant. Example format: {\"report\":{\"suggestion\":\"Review dining costs every Friday against the agreed weekly limit.\"}}. Use concise standalone plain text suitable for a PDF. No questions, greetings or invented commitments in report. For clarification, acknowledgments, logging only or no actionable guidance omit report. Check totals before recommending limits. The app calculates charts locally. Never claim a file was created. add_expense accepts date YYYY-MM-DD, defaults to today. Only record dates in this month. Ask if unclear.";
  const guidance=[
    'Every response_to_human object MUST include a top-level "suggestions" array of 3 distinct clickable messages of 55 characters or fewer in the user’s voice.',
    'Base each on BOTH the latest request and your actual answer. If you asked a question, offer plausible distinct answers. If the topic changed, follow the new topic only. Never suggest record changes or repeat a previous prompt.',
    'Treat any previous suggestions as unselected options, never as user instructions.',
    planning?"Read only. Current records are provided as data. Do not request changes.":"",
    planner?"When a schedule is revised or agreed, always return the complete schedule array, even if the user just confirms. The app provides a Finalize button for PDF and calendar downloads.":""
  ].join(" ");
  return current().rules+"\nToday is "+(planner?plannerDay():today())+". "+scope+" "+guidance+" Reply briefly.";
}
function localQuery(text) {
  return (planner?/^(show my (tasks|planner)|list (my )?tasks)[.!?]?$/i:
    /^(show my spending by category|how much of my budget is left|show my spending)[.!?]?$/i).test(text);
}
function previewPrice(text,planning) {
  if(!planning && (localQuery(text) || (planner && text===pendingException?.command)))return "Local · USD $0";
  try {return usd(forecast(rulesFor(planning),current().messages(text,planning)))}
  catch {return "Estimate unavailable"}
}
function updateEstimate() {
  const text=promptBox.value.trim();
  $("estimateCost").textContent=text && !busy && current()?"Estimated reply · "+previewPrice(text,false):"";
}
promptBox.addEventListener("input",updateEstimate);
function keepConversationVisible() {
  requestAnimationFrame(()=>{
    const panel=$("conversation");
    const rect=panel.getBoundingClientRect();
    if(rect.bottom>innerHeight || rect.top<0)panel.scrollIntoView({block:"nearest"});
  });
}
function refreshPrompts() {
  updateEstimate();
  const secret=key.value.trim();
  const open=data.tasks.filter(t=>!t.done);
  const list=$("prompts");
  list.replaceChildren();
  $("suggestions").hidden=true;
  if(busy || !current() || !/^sk-[a-zA-Z0-9_-]+$/.test(secret))return;
  const followUps=current().followUps;
  const first=open[0];
  const count=open.length;
  const name=first?.name.length>36?first.name.slice(0,33)+"…":first?.name;
  const dates=count===1 && first.due?[first.due]:[];
  const goal=count===1?"“"+name+"”"+(first.estimate?" (estimated "+estimateText(first)+")":""):
    "all "+count+" open tasks, starting with “"+name+"”";
  const prompt=!planner?"Review my "+month+" spending and suggest one change.":count?
    "Plan "+goal+"."+(dates.length?" Due by "+dates[0]+".":""):"Help me choose a goal, deadline and time estimate.";
  $("suggestLabel").textContent=followUps.length?"Continue with Pockie":"Ask Pockie";
  for(const text of followUps.length?followUps:[prompt]) {
    const button=action("",()=>{
      if(button.querySelector(".promptText").scrollHeight>button.querySelector(".promptText").clientHeight+1 &&
        !confirm(text+"\n\nSend this paid prompt? "+button.querySelector("small").textContent))return;
      if(busy || !key.value.trim())return;
      if(promptBox.value.trim() && !confirm("Send the paid suggestion instead of your draft?"))return;
      sendMessage(text,true);
    },"suggestion");
    button.setAttribute("aria-describedby","cost");
    button.append(node("span",text,"promptText"),node("small",previewPrice(text,true)));
    button.title=text;
    list.append(button);
  }
  $("more").hidden=list.children.length<2;
  $("more").textContent="1/"+list.children.length+" ›";
  $("more").onclick=()=>{
    list.append(list.firstElementChild);
    const i=Number($("more").textContent.split("/")[0])%list.children.length+1;
    $("more").textContent=i+"/"+list.children.length+" ›";
  };
  $("suggestions").hidden=false;
}
function showChat() {
  chat.replaceChildren(...(current()?.lines||[]));

  if(!chat.children.length)chat.append(node("div",planner?
    "What would you like to accomplish? Tell me your goal, deadline and when you’re free. I can turn that into a schedule.":
    "What would you like to understand about your spending? I can help you review your budget or log expenses.","answer welcome"));
  if(busy && current()?.lines.at(-1)?.classList.contains("user"))chat.append(node("div","Thinking…","typing"));
  refreshPrompts();
  chat.scrollTop=chat.scrollHeight;
  requestAnimationFrame(()=>{chat.scrollTop=chat.scrollHeight});
}
async function copyReply(button,text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent="Copied!";
  } catch {
    const field=node("textarea");
    field.value=text;
    field.readOnly=true;
    button.after(field);
    field.focus();
    field.select();
    field.setSelectionRange(0,text.length);
    if(document.execCommand("copy")) {
      field.remove();
      button.textContent="Copied!";
    } else {
      button.textContent="Select text to copy";
      return;
    }
  }
  setTimeout(()=>button.textContent=button.id==="copySummary"?"Copy summary":"Copy",2000);
}
// Only text explicitly approved here enters a report. Drafts never enter a backup.
const financeDrafts=new Map();
const forecastCache=new Map();
const aiBox=$("aiForecast"),contextBox=$("forecastContext"),aiResult=$("aiResult");
let forecastHistory=[],activeForecast=null,forecastJob=null;
function updateForecast() {
  aiBox.disabled=true;
  if(planner || forecastHistory.length<2 || forecastJob)return;
  const secret=key.value.trim(),target=cents($("target").value,data.home);
  let input;
  try {
    if($("target").value && !target)throw Error("Check your spending target before requesting a forecast.");
    input=forecastInput(data,forecastHistory,contextBox.value.trim(),target);
    if(secret && input[0].content.includes(secret))throw Error("Remove your API key from forecast data.");
  } catch(error) {
    $("forecastCost").textContent=error.message;
    return;
  }
  const id=input[0].content;
  const cached=forecastCache.get(id);
  const hasKey=/^sk-[a-zA-Z0-9_-]+$/.test(secret);
  $("forecastCost").textContent=cached?"Saved in this tab · Reuse for USD $0. No new request.":
    "Checking this box sends a paid request right away. OpenAI charges your API key for the text sent and received (tokens). Estimated cost "+usd(forecast(forecastRules,input))+
    ". A longer answer can cost more."+(hasKey?"":" Enter your API key above chat first.");
  aiBox.disabled=busy || (!cached && !hasKey);
  return {input,id,cached};
}
function resetPrediction() {
  aiBox.checked=false;
  activeForecast=null;
  aiResult.textContent="";
  updateForecast();
}
function forecastLock(value) {
  lock(value);
  for(const field of [contextBox,aiBox,$("includeForecast"),$("target"),$("finalFinance")])field.disabled=value;
}
aiBox.onchange=async()=>{
  invalidateReport();
  if(!aiBox.checked){resetPrediction();return}
  const proposal=updateForecast();
  if(!proposal || aiBox.disabled){resetPrediction();return}
  const {input,id,cached}=proposal;
  let result=cached;
  if(!result) {
    const job=forecastJob=new AbortController(),cost=meter();
    forecastLock(true);
    aiResult.textContent="Requesting one paid forecast…";
    try {
      const raw=await request(key.value.trim(),forecastRules,input,
        AbortSignal.any([job.signal,AbortSignal.timeout(60000)]),cost.record);
      if(job.signal.aborted)return;
      result={...validateForecast(raw,forecastHistory,data.home),cost:cost.label(1)};
      forecastCache.set(id,result);
    } catch(error) {
      if(job.signal.aborted)return;
      aiBox.checked=false;
      aiResult.textContent=(error.message.startsWith("OpenAI HTTP")?error.message:"Could not verify this forecast.")+
        " "+cost.label(1)+". Tokens may have been used. No automatic retry. The free average is still available.";
      return;
    } finally {
      if(forecastJob===job){
        forecastJob=null;
        forecastLock(false);
        updateForecast();
      }
    }
  }
  activeForecast=result;
  $("includeForecast").checked=false;
  saveReportDraft();
  const base=nextMonthEstimate(forecastHistory);
  aiResult.textContent="Pockie thinks you might spend "+local(result.amount)+" in "+base.period+". "+
    (result.change?"That’s "+local(Math.abs(result.change))+(result.change>0?" more":" less")+" than your monthly average of "+local(base.amount)+".":"That matches your monthly average.")+
    "\nYou might spend between "+local(result.lower)+" and "+local(result.upper)+". You could spend less or more."+
    "\n"+result.reason+"\nOne thing to try — "+result.advice+
    "\nOriginal request · "+result.cost+". Review before exporting.";
};
const reportKey=()=>month+"-"+data.home;
let reportRevision=0;
function invalidateReport() {
  reportRevision++;
  $("downloadFinance").hidden=true;
  $("downloadFinance").onclick=null;
  $("finalFinance").disabled=!financeHasEntries || !!forecastJob;
  $("reportStatus").textContent="";
}
function saveReportDraft() {
  financeDrafts.set(reportKey(),{notes:$("reportNotes").value,target:$("target").value,forecast:$("includeForecast").checked,context:contextBox.value});
  invalidateReport();
}
let financeHasEntries=false;
$("includeForecast").onchange=()=>{resetPrediction();saveReportDraft()};
function syncFinanceReport() {
  const saved=financeDrafts.get(reportKey());
  const history=spendingHistory(data.expenses,month);
  const estimate=nextMonthEstimate(history);
  financeHasEntries=history.length>0;
  $("historySummary").textContent=financeHasEntries?
    "Recorded months in the chart · "+history.map(row=>row.period).join(", ")+
    (estimate?"":" · Forecasts need at least two recorded months."):
    "Choose a month with recorded spending or add an expense before creating a PDF.";
  $("forecastOption").hidden=!estimate;
  $("includeForecast").checked=!!(estimate && saved?.forecast);
  $("forecastPreview").textContent=estimate?
    "Estimate for "+estimate.period+" · "+local(estimate.amount)+". Average of the "+history.length+
    " months shown above. If you missed any expenses, this may be too low. The PDF shows how we worked it out.":"";
  invalidateReport();

  $("reportPeriod").textContent=month+" · "+data.home+" · Prepared on this device";
  const {items,budget,total}=spending(data,month);
  $("reportSummary").textContent=items.length+" expenses · "+local(total)+" spent"+
    (budget?" · "+local(Math.abs(budget-total))+(total>budget?" over budget":" left"):" · No budget set");
  $("targetLabel").textContent="How much do you want to spend next month in "+data.home+"? (optional)";
  setPrecision($("target"),data.home);
  $("target").value=saved?.target||"";
  $("reportNotes").value=saved?.notes||"";
  forecastHistory=history;
  contextBox.value=saved?.context||"";
  resetPrediction();
}
$("report").onclick=()=>{
  $("financeReport").focus({preventScroll:true});
  $("financeReport").scrollIntoView({block:"start"});
};
function addReportReply(origin,text,feedback) {
  if(origin!==reportKey()) {
    feedback.textContent="Select "+origin+" to include this reply.";
    return;
  }
  const notes=$("reportNotes").value.trim();
  text=text.trim();
  if(!text)return;
  const updated=[notes,text].filter(Boolean).join("\n\n");
  if(updated.length>6000)feedback.textContent="Reply not added. Shorten your notes to fit 6,000 characters.";
  else if(notes.includes(text))feedback.textContent="This reply is already in your notes.";
  else {
    $("reportNotes").value=updated;
    saveReportDraft();
    feedback.textContent="Added to Review finance PDF below chat.";
  }
};
$("reportNotes").oninput=saveReportDraft;
contextBox.oninput=$("target").oninput=()=>{resetPrediction();saveReportDraft()};
$("finalFinance").onclick=async()=>{
  if(forecastJob)return;
  const notes=$("reportNotes").value.trim();
  const target=cents($("target").value,data.home);
  if(!$("target").reportValidity() || ($("target").value && !target)) {
    $("reportStatus").textContent="Check the target amount and currency precision.";
    return;
  }
  if(looksSecret(notes) || (key.value.trim() && notes.includes(key.value.trim()))) {
    $("reportStatus").textContent="Remove your API key from the notes.";
    return;
  }
  const revision=++reportRevision;
  const name="pocket-desk-duo-finance-tracker-"+reportKey()+".pdf";
  $("finalFinance").disabled=true;
  $("reportStatus").textContent="Preparing charts and notes…";
  try {
    const {financePdf,reportData}=await import("./finance-report.js?v=27");
    if(revision!==reportRevision)return;
    const pdf=await financePdf(reportData(data,month),notes,target,$("includeForecast").checked,activeForecast);
    if(revision!==reportRevision)return;
    $("downloadFinance").onclick=()=>download(pdf,name,"application/pdf");
    $("downloadFinance").hidden=false;
    $("reportStatus").textContent="Ready to download. Editing a field lets you finalize a new version.";
    $("downloadFinance").focus();
  } catch {
    if(revision!==reportRevision)return;
    $("reportStatus").textContent="Could not prepare the PDF. Check your entries and try again.";
    $("finalFinance").disabled=false;
  }
};
$("requestSchedule").onclick=()=>{
  if(promptBox.value.trim() && !confirm("Replace your unsent message with a schedule request?"))return;
  promptBox.value="Turn our latest plan into a complete downloadable schedule with dates, start times and durations. If details are missing, ask me first.";
  promptBox.dispatchEvent(new Event("input"));
  promptBox.focus();
  promptBox.scrollIntoView({block:"center"});
};
function reviewSchedule(events,approved=false) {
  scheduleSnapshot=taskSnapshot();
  pendingException=null;
  currentPlan={events,approved};
  const draft=$("draft"),zone=zoneInput.value,location=locationLabel();
  const panel=node("div","","plan");
  const heading=node("b","Latest schedule · "+events.length+" session"+(events.length===1?"":"s"));
  panel.append(heading,node("p","Local times · "+location+" ("+zone+")"));
  const issues=deadlineIssues(events,data.tasks,zone);
  if(issues.length)panel.append(node("p",(approved?"Exception approved in chat for this schedule only. ":"Downloads blocked. Sessions exceed these deadlines. ")+issues.join(" \u00b7 "),"late"));
  const review=node("div","","eventList");
  const ranked=data.tasks.filter(t=>!t.done);
  for(const event of events) {
    const row=node("div");
    const assignment=ranked.length>1?(Number.isInteger(event.taskRank)?ranked[event.taskRank-1]?.name:null):null;
    row.append(node("small",event.display+(ranked.length>1?" \u00b7 "+(assignment||"Unassigned"):"")),node("b",event.title));
    review.append(row);
  }
  const info=node("p","Check these sessions or ask for changes in chat. Finalize creates both files here at no extra API cost.");
  info.setAttribute("role","status");
  const controls=node("div","","downloads");
  let generating=false;
  const finalize=action("Finalize · PDF + calendar",async()=>{
    if(generating)return;
    generating=true;
    finalize.disabled=true;
    info.textContent="Preparing both downloads…";
    try {
      const ics=calendar(events);
      const {schedulePdf}=await import("./schedule-pdf.js?v=27");
      const pdf=await schedulePdf(events,zone,location);
      if(!panel.isConnected)return;
      const filename="pocket-desk-duo-planner-"+plannerDay();
      heading.textContent="Finalized schedule · "+events.length+" session"+(events.length===1?"":"s");
      info.textContent="Save the printable PDF or import the .ics file into your calendar. Downloading does not add events automatically.";
      controls.replaceChildren(
        action("Download PDF",()=>download(pdf,filename+".pdf","application/pdf"),"primary"),
        action("Download calendar (.ics)",()=>download(ics,filename+".ics","text/calendar;charset=utf-8"))
      );
      panel.append(node("small","iPhone: open the .ics attachment in Mail. Android: use a compatible calendar importer or import on a computer and sync your phone. Import once to avoid duplicates."));
    } catch {
      generating=false;
      finalize.disabled=false;
      info.textContent="Could not prepare files. Try again or ask for a shorter schedule.";
    }
  },"primary");
  if(issues.length && !approved) {
    const command="I agree to exceed the listed deadlines for schedule #"+(++proposalNumber)+".";
    pendingException={command,events};
    info.textContent="Ask Pockie to fit all sessions within the deadlines. To allow this exact schedule instead, send the following message in chat (free).";
    controls.append(node("strong",command),action("Fill in exception request",()=>{
      if(promptBox.value.trim() && !confirm("Replace your unsent message?"))return;
      promptBox.value=command;
      updateEstimate();
      promptBox.focus();
    }));
  } else controls.append(finalize);
  panel.append(review,info,controls);
  draft.replaceChildren(panel);
  draft.hidden=false;
  $("scheduleHint").hidden=true;
  return issues.length && !approved;
}
function line(text,cls,blocks,cost="Local · USD $0",note="") {
  let el=node("div",text,cls);
  if(cls==="tool") {
    el=node("details","","tool");
    el.append(node("summary","Record check or update"),node("div",text));
  }
  if(cls==="answer") {
    let copy=text;
    if(planner && $("draft").childElementCount && !$("draft").querySelector(".revision")) {
      $("draft").prepend(node("p","This schedule is from an earlier reply. If anything changed, ask for the full revised schedule before finalizing.","revision"));
    }
    if(Array.isArray(blocks) && blocks.length) {
      try {
        const events=sessions(blocks,zoneInput.value);
        for(const event of events)copy+="\n"+event.display+" — "+event.title;
        if(reviewSchedule(events))el.append(node("p","This proposal exceeds a deadline. Downloads are blocked. Review the conflicts below or request a shorter plan.","late"));
        el.append(action("Review latest schedule ? PDF + .ics",()=>{
          $("draft").focus({preventScroll:true});
          $("draft").scrollIntoView({block:"start"});
        },"primary"));
      } catch {
        el.append(node("p","The sessions overlap or contain invalid times. Ask for a revised schedule with dates, start times and durations."));
      }
    }
    const button=action("Copy",()=>copyReply(button,copy),"copy");
    const footer=node("div","","replyFooter");
    footer.append(button);
    if(!planner && note) {
      const origin=reportKey();
      const feedback=node("small");
      feedback.setAttribute("role","status");
      const excerpt=node("div","","reportExcerpt");
      const copyNote=action("Copy notes",()=>copyReply(copyNote,note),"copy");
      const actions=node("div","","replyFooter");
      actions.append(copyNote,action("Add to report",()=>addReportReply(origin,note,feedback),"copy"));
      excerpt.append(node("b","Decisions and next steps"),node("div",note),node("small",origin),actions,feedback);
      el.append(excerpt);
    }
    footer.append(node("small",cost));
    el.append(footer);
  }
  current().lines.push(el);
  if(current().lines.length>80)current().lines.shift();
  showChat();
}
function ready() {
  refreshPrompts();
  status.textContent=key.value.trim()?"GPT-6 Luna · Up to 5 paid requests per AI message":"No key needed for manual tools or Quick summary.";
}
function clearChat() {
  controller?.abort();
  if(forecastJob){forecastJob.abort();forecastJob=null;forecastLock(false)}
  forecastCache.clear();
  contextBox.value="";
  key.value="";
  resetPrediction();
  financeDrafts.clear();
  invalidateReport();
  $("reportNotes").value=$("target").value="";
  $("reportSummary").replaceChildren();
  if(!planner)syncFinanceReport();
  clearSchedule();
  $("preview").hidden=true;
  $("quick").textContent="Start here · Quick summary (free)";
  $("summaryText").replaceChildren();
  key.value=promptBox.value="";
  for(const agent of Object.values(agents)) {
    agent.unsent="";
    agent.lines=[];
    agent.followUps=[];
    agent.forget();
  }
  showChat();
  ready();
}
window.addEventListener("pagehide",clearChat);
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()});
$("reset").onclick=clearChat;
key.oninput=event=>{
  updateForecast();
  ready();
  if(!$("suggestions").hidden && (event.inputType==="insertFromPaste" || !event.inputType)){
    key.blur();
    keepConversationVisible();
  }
};
key.addEventListener("keydown",e=>{if(e.key==="Enter"){key.blur();keepConversationVisible()}});
function summary() {
  $("preview").hidden=false;
  $("summaryText").textContent=current().summary();
  $("quick").textContent="Refresh quick summary (free)";
  status.textContent="Calculated locally · No API usage";
}
$("quick").disabled=true;
$("quick").onclick=summary;
$("copySummary").onclick=()=>copyReply($("copySummary"),$("summaryText").textContent);
function lock(value) {
  busy=value;
  document.querySelectorAll("button,input,select,textarea").forEach(control=>{
    if(control.id!=="reset" && !control.closest("#financeReport"))control.disabled=value;
  });
  updateForecast();
}
promptBox.onkeydown=e=>{
  if(e.key==="Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    $("composer").requestSubmit();
  }
};
$("composer").onsubmit=async e=>{
  e.preventDefault();
  await sendMessage(promptBox.value.trim(),false);
};
async function sendMessage(text,planning) {
  const secret=key.value.trim(),agent=current();
  if(busy || !text || !agent)return;
  if(looksSecret(text) || (secret && text.includes(secret))) {
    status.textContent="Remove your API key from the message.";
    return;
  }
  if(planner && !planning && pendingException && text===pendingException.command && taskSnapshot()===scheduleSnapshot) {
    const events=pendingException.events;
    promptBox.value="";
    line(text,"user");
    line("Exception approved for this proposal only. Review the sessions below and select Finalize.","answer");
    reviewSchedule(events,true);
    status.textContent="Approved locally ? No API usage";
    $("draft").scrollIntoView({block:"start"});
    return;
  }
  if(!planning && localQuery(text)) {
    line(text,"user");
    promptBox.value="";
    const answer=current().summary();
    agent.followUps=nextPrompts([],text,answer,agent.followUps);
    line(answer,"answer");
    status.textContent="Calculated locally · No API usage";
    keepConversationVisible();
    return;
  }
  if(!/^sk-[!-~]+$/.test(secret) || secret.includes("...") || secret.includes("*")) {
    status.textContent="Enter the full OpenAI secret beginning with sk- for AI chat.";
    return key.focus();
  }
  const previous=agent.followUps;
  agent.followUps=[];
  if(matchMedia("(pointer:coarse)").matches)promptBox.blur();
  lock(true);
  line(text,"user");
  promptBox.value="";
  controller=new AbortController();
  const signal=controller.signal;
  let count=0,blocks,options,note;
  const instructions=rulesFor(planning);
  const costs=meter();
  try {
    const answer=await agent.turn(text,history=>{
      status.textContent="Working · Request "+(++count)+" of 5";
      return request(secret,instructions,history,
        AbortSignal.any([signal,AbortSignal.timeout(60000)]),costs.record);
    },trace=>{
      if(signal.aborted)return;
      if(/^(add_todo|complete_todo|add_expense) /.test(trace))persist();
      if(trace.startsWith("add_expense "))syncFinanceReport();
      render();
      line(trace,"tool");
    },(schedule,choices,excerpt)=>{blocks=schedule;options=choices;note=excerpt},planning);
    if(!signal.aborted) {
      agent.followUps=nextPrompts(options,text,answer,previous,blocks);
      line(answer,"answer",blocks,costs.label(count),note);
    }
  } catch(error) {
    if(!signal.aborted)line(error instanceof TypeError || error instanceof DOMException?
      "Connection failed or timed out. Check records before retrying.":error.message,"answer",null,costs.label(count),false);
  } finally {
    lock(false);
    ready();
    if(!signal.aborted) {
      status.textContent="Last reply · "+costs.label(count);
      keepConversationVisible();
      if(!planning && !matchMedia("(max-width: 820px)").matches)promptBox.focus({preventScroll:true});
    }
  }
}
load();
loadLocation();
select(true);
try {
  const config=await (await fetch("./pockie-agents.json")).json();
  for(const id of ["1","2"]) {
    const spec=config[id];
    if(id==="1") {
      spec.personality="You are a supportive planner. Ask for clarification before completing ambiguous tasks.";
      spec.tools.add_todo='parameters: {"task":"...", "rank":1,"due":"YYYY-MM-DD","estimate":2,"unit":"weeks"}. Only task is required. Units: hours, days, weeks, months, years. Omit rank to append. Add one task at a time.';
      spec.tools.list_todos="parameters: {}. Return ranked open tasks and deadlines.";
    }
    if(id==="2") {
      spec.personality="Help the user track their monthly spending. Ask for missing amounts.";
      spec.tools.add_expense='parameters: {"amount":12.50,"category":"lunch","currency":"SGD"}. Use the actual currency code. Default to local currency.';
    }
    const rules=["You are Pockie, a warm, practical assistant.",plainLanguage,spec.personality,config.format,"Tools:",...Object.entries(spec.tools).map(x=>x.join(", "))].join("\n");
    agents[id]={...session(spec,data,()=>month),rules,lines:[],followUps:[]};
  }
  $("quick").disabled=$("send").disabled=false;
  ready();
} catch {
  status.textContent="Could not load agents. Manual controls are still available.";
}
