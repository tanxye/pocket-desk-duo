// Keep AI suggestions from this exchange only. Missing suggestions are derived
// locally from the latest question and answer, without another inference call.
export function nextPrompts(options,user,answer,previous=[],blocks=[]) {
  const clean=s=>s.trim().replace(/\s+/g," ");
  const normalize=s=>clean(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ");
  const seen=new Set([user,...previous].map(normalize));
  const output=[];
  function add(value) {
    if(typeof value!=="string")return;
    const text=clean(value);
    if(text.length<5 || text.length>180 || /\bsk-[\w-]+/i.test(text) || seen.has(normalize(text)))return;
    seen.add(normalize(text));
    output.push(text);
  }
  if(Array.isArray(options))for(const option of options)add(option);
  if(output.length>=2)return output.slice(0,3);
  const excerpt=(s,n=65)=>{
    const text=clean(s).replace(/[*#`]/g,"").replace(/^[\d. -]+\s+/,"");
    return text.length>n ? text.slice(0,n).replace(/\s+\S*$/,"")+"…":text;
  };
  const topic=excerpt(user), reply=excerpt(answer.split(/\n|[.!?]\s/).find(s=>s.trim().length>10)||answer);
  const event=Array.isArray(blocks)?blocks.at(-1):null;
  if(typeof event?.title==="string") {
    add("What should I prepare for “"+excerpt(event.title)+"”?");
    add("Where does “"+excerpt(event.title)+"” fit in my plan?");
  }
  if(answer.trim().endsWith("?")) {
    add("Can you help me answer “"+reply+"”?");
  }
  add("Can you show me an example of “"+reply+"”?");
  add("What should I do first about “"+topic+"”?");
  add("What else could I try for “"+topic+"”?");
  return output.slice(0,3);
}
