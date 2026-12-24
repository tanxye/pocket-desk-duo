import {printTheme} from "./pdf-theme.js?v=26";
import {pdfDocument} from "./pdf-pages.js";
// One A4 page at a time. Browser font rendering supports names in the user's
// language without sending private task text to a font or document service.
export async function schedulePdf(events,zone,location="") {
  const canvas=document.createElement("canvas");
  canvas.width=1240;
  canvas.height=1754;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Canvas unavailable.");
  const {ink,deep,muted,stock,rule,body,rect,header,footer}=await printTheme(ctx);
  const date=new Intl.DateTimeFormat("en-GB",{timeZone:zone,day:"numeric",month:"short",year:"numeric"});
  const day=new Intl.DateTimeFormat("en-GB",{timeZone:zone,weekday:"short",month:"short",day:"numeric"});
  const time=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  const start=e=>new Date(e.endTime-e.minutes*60000);
  const range=date.format(start(events[0]))+"   –   "+date.format(new Date(events.at(-1).endTime-1));
  const minutes=events.reduce((n,e)=>n+e.minutes,0);
  const total=(minutes>=60?Math.floor(minutes/60)+" hr ":"")+(minutes%60?minutes%60+" min":"");
  function text(value,x,y,size,color=ink,weight=400,width=1080) {
    ctx.fillStyle=color;
    ctx.font=weight+" "+size+"px "+body;
    ctx.fillText(value,x,y,width);
  }
  function wrap(value) {
    ctx.font="600 28px "+body;
    const lines=[];
    let line="";
    for(const word of value.split(/(\s+)/)) {
      if(ctx.measureText(line+word).width>510 && line.trim()) {
        lines.push(line.trim());
        line="";
      }
      for(const char of word) {
        if(ctx.measureText(line+char).width>510) {
          lines.push(line);
          line="";
        }
        line+=char;
      }
    }
    if(line.trim())lines.push(line.trim());
    return lines;
  }
  const pages=[[]];
  let y=416;
  for(const event of events) {
    const lines=wrap(event.title);
    const height=Math.max(100,lines.length*36+42);
    if(y+height>1630){pages.push([]);y=416}
    pages.at(-1).push({event,lines,height,y});
    y+=height;
  }
  const images=[];
  for(const [index,rows] of pages.entries()) {
    header("Planner","My schedule",range);
    rect(72,252,1096,84,stock);
    rect(72,252,8,84,deep);
    text(events.length+(events.length===1?" session":" sessions")+"    /    "+total,100,304,28,deep,600,520);
    if(location)text(location,640,288,25,ink,600,502);
    text(zone,640,location?316:304,location?21:25,muted,400,502);
    for(const [label,x] of [["Date",84],["Local time",310],["Activity",602],["Done",1072]])text(label,x,390,24,ink,600);
    rect(72,410,1096,4,ink);
    for(const [i,{event,lines,height,y}] of rows.entries()) {
      if(i%2===0)rect(72,y,1096,height,stock);
      rect(72,y+height-2,1096,2,rule);
      const from=start(event),to=new Date(event.endTime);
      text(day.format(from),86,y+44,26,ink,600,205);
      text(String(date.format(from).slice(-4)),86,y+76,22,muted);
      text(time.format(from)+" – "+time.format(to),310,y+44,27,deep,600,275);
      text(event.minutes+" min"+(date.format(from)!==date.format(to)?" · ends next day":""),310,y+76,21,muted,268);
      lines.forEach((line,k)=>text(line,602,y+44+36*k,28,ink,600,455));
      ctx.strokeStyle=ink;ctx.lineWidth=3;ctx.strokeRect(1090,y+31,30,30);
    }
    footer("Pocket Desk Duo   /   Planner",index+1,pages.length);
    const image=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.94));
    if(!image || image.type!=="image/jpeg")throw Error("Could not render PDF.");
    images.push(image);
  }
  canvas.width=canvas.height=0;
  return pdfDocument(images);
}
