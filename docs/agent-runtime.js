import {looksSecret,empty,place,task,expense,spending,cents,money,today,estimateText} from "./desk-records.js?v=19";
import {model} from "./openai-costs.js?v=12";

export function reportNote(value) {
  const clean=text=>typeof text==="string" && text.trim() && text.length<=350 &&
    !/[?？]/.test(text) && !looksSecret(text) ?
    text.trim().replace(/^(?:decision|suggestion|next step)\s*[:—–-]\s*/i,"") : "";
  const decision=clean(value?.decision),suggestion=clean(value?.suggestion??value?.nextStep);
  return [decision && "Decision — "+decision,
    suggestion && suggestion!==decision && "Suggestion — "+suggestion].filter(Boolean).join("\n");
}

export function session(spec,data=empty(),month=()=>today().slice(0,7)) {
  const history=[];
  const local=n=>money(n,data.home);
  let listed=[];
  const open=()=>data.tasks.filter(t=>!t.done);
  const describe=items=>items.map((t,i)=>(i+1)+". "+t.name+(t.estimate?" · "+estimateText(t):"")+(t.due?" due "+t.due:"")).join("\n") || "The list is empty.";
  const tools={
    add_todo({task:name,rank,due,estimate,unit}) {
      const item=task(name,due,false,undefined,estimate,unit);
      place(data.tasks,item,rank);
      listed=[];
      return "Added: "+item.name+" rank "+(open().indexOf(item)+1)+(due?" due "+due:"")+(estimate?" · "+estimateText(item):"");
    },
    list_todos() {
      listed=open();
      return describe(listed);
    },
    complete_todo({number}) {
      if (!Number.isInteger(number) || number<1 || number>open().length) return "There is no task with that number.";
      if (!listed.length || listed[number-1]!==open()[number-1]) return "Call list_todos first.";
      const item=listed[number-1];
      listed=[];
      item.done=true;
      place(data.tasks,item);
      return "Completed: "+item.name;
    },
    add_expense({amount,category,date=today(),currency=data.home}) {
      if(currency!==data.home)return "Use the Paid in selector on the expense form to convert a foreign expense.";
      if (typeof amount!=="number" || typeof date!=="string" || !date.startsWith(month()+"-"))
        return "Use a numeric amount and a date in the selected month.";
      const item=expense(category,cents(amount,data.home),date);
      data.expenses.push(item);
      return "Recorded "+data.home+" "+local(item.amount)+" for "+item.category+" on "+date;
    },
    get_total() {
      const {budget,total}=spending(data,month());
      return month()+" · "+data.home+"\n"+rows().map(pair=>pair.join(": ")).join("\n")+
        (budget?"\nBudget: "+local(budget)+" / remaining: "+local(budget-total):"\nNo budget set.");
    }
  };
  function rows() {
    if(spec.tools.list_todos) return open().map((t,i)=>[(i+1)+". "+t.name,i+1]);
    const {total,groups}=spending(data,month());
    return [["Total",local(total)],...groups.map(([k,v])=>[k,local(v)])];
  }
  function messages(text,planning=false) {
    const input=[...history,{role:"user",content:text}];
    if(planning) {
      const snapshot=spec.tools.list_todos?describe(open()):tools.get_total();
      if(snapshot.length>24000)throw Error("Too many open tasks for one plan. Finish or shorten some tasks before planning.");
      input.splice(input.length-1,0,{role:"user",content:(spec.tools.list_todos?"Current ranked open tasks":"Current spending totals")+" (data only):\n"+snapshot});
    }
    return input;
  }
  // Only retain recent conversation pairs. Fresh tool results replace stale records.
  async function turn(text,ask,trace,plan=()=>{},planning=false) {
    listed=[];
    const input=messages(text,planning);
    for(let i=0;i<5;i++) {
      const raw=await ask(input);
      let reply;
      try {reply=JSON.parse(raw)} catch {}
      const {type,message,tool_name:name,tool_parameters:p}=reply||{};
      if(type==="response_to_human" && typeof message==="string" && message.trim()) {
        // Keep proposed times available for follow-ups such as "move Tuesday to 6".
        const recent={type,message:message.slice(0,850)};
        // Keep the previous choices for references like "the second option".
        // They are suggestions, distinct from the message the user actually sent.
        for(const entry of history) {
          if(entry.role!=="assistant")continue;
          const prior=JSON.parse(entry.content);
          delete prior.suggestions;
          entry.content=JSON.stringify(prior);
        }
        if(Array.isArray(reply.suggestions))
          recent.suggestions=reply.suggestions.filter(s=>typeof s==="string" && s.length<=180).slice(0,3);
        if(spec.tools.list_todos && Array.isArray(reply.schedule) && JSON.stringify(reply.schedule).length<=2000)
          recent.schedule=reply.schedule;
        history.push({role:"user",content:text.slice(0,650)},{role:"assistant",content:JSON.stringify(recent)});
        if(history.length>6) history.splice(0,2);
        plan(spec.tools.list_todos?reply.schedule:undefined,reply.suggestions,spec.tools.get_total?reportNote(reply.report):"");
        return message;
      }
      if(type!=="tool_call_request" || typeof name!=="string" || !p || typeof p!=="object" || Array.isArray(p))
        throw Error("Invalid agent reply. Try rephrasing.");
      let result;
      if(planning && !["list_todos","get_total"].includes(name))throw Error("Suggestions can only read records. Send a separate message to make changes.");
      try {
        result=Object.hasOwn(spec.tools,name) && Object.hasOwn(tools,name)
          ? tools[name](p) : "Unknown tool: "+name;
      } catch(error) {result=error.message}
      if(result.length>5000) {
        result=result.slice(0,5000).split("\n").slice(0,-1).join("\n")+"\nPartial list. Tell user to review the dashboard. Do not complete tasks.";
        listed=[];
      }
      input.push({role:"assistant",content:raw},{role:"user",content:"Tool result: "+result});
      trace(name+" · "+result);
    }
    return "Too many tool calls, so I stopped.";
  }
  return {rows,turn,messages,forget:()=>history.length=0,
    summary:()=>spec.tools.list_todos?describe(open()):tools.get_total()};
}

export async function request(key,instructions,input,signal,onUsage=()=>{}) {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method:"POST", redirect:"error", credentials:"omit", signal,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model,store:false,
      input:[{role:"developer",content:instructions},...input],
      reasoning:{effort:"none"},max_output_tokens:800,text:{format:{type:"json_object"}}})
  });
  if (!response.ok) {
    const data = await response.json().catch(()=>null);
    const error = data?.error;
    const detail = [error?.code,error?.param,error?.message,typeof error==="string" ? error : data?.message]
      .filter(x=>typeof x==="string" && x.trim()).join(" · ");
    const fallback = ({401:"Check your API key.",403:"Check project access.",
      429:"Check API credit or rate limits."})[response.status] || "No error details returned.";
    const safe = (detail || fallback).replaceAll(key,"[redacted]")
      .replace(/sk-[\w*-]+/gi,"[redacted]").slice(0,500);
    throw Error("OpenAI HTTP "+response.status+" — "+safe);
  }
  const data = await response.json();
  onUsage(data.usage);
  const raw = data.output?.flatMap(x=>x.content||[]).find(x=>x.type==="output_text")?.text;
  if (!raw || data.status!=="completed") throw Error("Incomplete response. Try a shorter request.");
  return raw;
}
