import {validDate,looksSecret,eventId} from "./desk-records.js?v=19";

function stamp(date) {
  return date.toISOString().slice(0,19).replace(/[-:]/g,"")+"Z";
}
// A UTC date serves as a wall-clock counter. Resolve each occurrence separately
// so that local times stay fixed when the UTC offset changes.
const clocks=new Map();
export function wallTime(zone,instant=Date.now()) {
  if(!clocks.has(zone))clocks.set(zone,new Intl.DateTimeFormat("sv-SE",{
    timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  }));
  const parts=Object.fromEntries(clocks.get(zone).formatToParts(instant).map(p=>[p.type,p.value]));
  return parts.year+"-"+parts.month+"-"+parts.day+"T"+parts.hour+":"+parts.minute;
}
function resolveTime(wall,zone) {
  const wanted=wall.toISOString().slice(0,16);
  // Sample both sides of a possible clock transition. Prefer the earlier
  // occurrence of a repeated hour and reject nonexistent local times.
  const offsets=new Set();
  for(const delta of [-86400000,86400000]) {
    const probe=wall.getTime()+delta;
    offsets.add(Date.parse(wallTime(zone,probe)+":00Z")-probe);
  }
  for(const offset of offsets) {
    const instant=new Date(wall.getTime()-offset);
    if(wallTime(zone,instant)===wanted)return instant;
  }
  throw Error("Local time unavailable.");
}
export function sessions(blocks,zone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if(!Array.isArray(blocks) || !blocks.length || blocks.length>14)throw Error("Invalid schedule.");
  const events=[];
  for(const {title,date,time,minutes,taskRank,repeat='once',count=1} of blocks) {
    if(!['once','daily','weekdays','weekly'].includes(repeat) || !Number.isInteger(count) ||
      count<1 || count>366 || (repeat==='once' && count!==1) || events.length+count>366)
      throw Error("Invalid repeat count.");
    if(typeof title!=="string" || !title.trim() || title.length>200 || /[\x00-\x1f]/.test(title) ||
      looksSecret(title) || !validDate(date) || typeof time!=="string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) ||
      !Number.isInteger(minutes) || minutes<1 || minutes>1440)throw Error("Invalid calendar block.");
    const wall=new Date(date+"T"+time+":00Z");
    for(let i=0;i<count;i++) {
      if(i)wall.setUTCDate(wall.getUTCDate()+(repeat==="weekly"?7:1));
      while(repeat==="weekdays" && [0,6].includes(wall.getUTCDay()))wall.setUTCDate(wall.getUTCDate()+1);
      const start=resolveTime(wall,zone);
      const end=new Date(start.getTime()+minutes*60000);
      const day=wall.toISOString().slice(0,10);
      events.push({taskRank,title:title.trim(),id:eventId(),start:stamp(start),end:stamp(end),endTime:end.getTime(),minutes,
        display:day+" · "+time+" · "+minutes+" min"});
    }
  }
  events.sort((a,b)=>a.start.localeCompare(b.start));
  if(events.some((e,i)=>i && e.start<events[i-1].end))throw Error("Sessions overlap.");
  return events;
}
// Fold on Unicode character boundaries, counting the continuation space.
function fold(line) {
  const encoder=new TextEncoder();
  let width=0,out="";
  for(const char of line) {
    const size=encoder.encode(char).length;
    if(width+size>75){out+="\r\n ";width=1}
    out+=char;
    width+=size;
  }
  return out;
}
export function calendar(events) {
  if(!events.length)throw Error("No dated events.");
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Pocket Desk Duo//Planner//EN","CALSCALE:GREGORIAN"];
  const now=stamp(new Date());
  for(const event of events) {
    const title=event.title.replace(/[\\;,]/g,"\\$&").replace(/\r\n?|\n/g,"\\n");
    lines.push("BEGIN:VEVENT","UID:"+event.id+"@pocketdesk.local","DTSTAMP:"+now,
      "DTSTART:"+event.start,"DTEND:"+event.end,"SUMMARY:"+title,"END:VEVENT");
  }
  return [...lines,"END:VCALENDAR",""].map(fold).join("\r\n");
}

// Compare actual local end instants, including overnight and recurring sessions.
export function deadlineIssues(events,tasks,zone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const open=tasks.filter(t=>!t.done);
  const dates=open.map(t=>t.due).filter(Boolean).sort();
  if(!dates.length)return [];
  const issues=new Set();
  for(const event of events) {
    const task=open.length===1?open[0]:Number.isInteger(event.taskRank)?open[event.taskRank-1]:null;
    // Unassigned sessions must fit even the earliest possible deadline.
    const due=task?(task.due||dates.at(-1)):dates[0];
    if(wallTime(zone,event.endTime-1).slice(0,10)>due)
      issues.add((task?.name||"Unassigned session")+" \u00b7 "+due);
  }
  return [...issues];
}
