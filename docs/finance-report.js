import {printTheme} from "./pdf-theme.js?v=27";
import {spending,validDate,today} from "./desk-records.js?v=19";
import {money} from "./currency-converter.js?v=12";
import {pdfDocument} from "./pdf-pages.js";
import {spendingHistory,nextMonthEstimate} from "./spending-history.js";

// Amounts stay in the selected currency's minor units until rendering.
export function reportData(data,month,asOf=today()) {
  if(!validDate(month+"-01") || !validDate(asOf))throw Error("Invalid reporting period.");
  const {items,groups,budget,total}=spending(data,month);
  const [year,m]=month.split("-").map(Number);
  const days=new Date(Date.UTC(year,m,0)).getUTCDate();
  const running=Array(days).fill(0);
  for(const item of items)running[Number(item.date.slice(-2))-1]+=item.amount;
  for(let i=1;i<days;i++)running[i]+=running[i-1];
  const history=spendingHistory(data.expenses,month);
  const categories=groups.length<=6?groups:groups.slice(0,5).concat([
    ["Other ("+(groups.length-5)+" categories)",groups.slice(5).reduce((n,g)=>n+g[1],0)]
  ]);
  const current=month===asOf.slice(0,7);
  const future=month>asOf.slice(0,7);
  const elapsed=current?Number(asOf.slice(-2)):future?0:days;
  const futureEntries=items.some(e=>e.date>asOf);
  const left=days-elapsed;
  const available=budget && current && left && budget>=total && !futureEntries?
    Math.floor((budget-total)/left):null;
  return {home:data.home,month,asOf,days,elapsed,current,future,futureEntries,available,
    total,budget,history,categories,running,count:items.length,converted:items.filter(e=>e.fx).length};
}

export async function financePdf(report,notes="",target=0,includeForecast=false,ai=null) {
  const {month,asOf,home,budget,total,history,categories,running,days,count,available,elapsed}=report;
  if(!count)throw Error("Choose a month with recorded spending.");
  const baseline=includeForecast||ai?nextMonthEstimate(history):null;
  const forecast=ai?{period:baseline.period,amount:ai.amount}:baseline;
  const canvas=document.createElement("canvas");
  canvas.width=1240;canvas.height=1754;
  const c=canvas.getContext("2d");
  if(!c)throw Error("Canvas unavailable.");
  const currency=new Intl.NumberFormat("en-GB",{minimumFractionDigits:money(0,home).split(".")[1]?.length||0,maximumFractionDigits:4});
  const fmt=n=>currency.format(Number(money(n,home)));
  const period=(value,style="long")=>new Date(value+"-01T00:00:00Z").toLocaleDateString("en-GB",{timeZone:"UTC",month:style,year:style==="short"?"2-digit":"numeric"});
  const {ink,spot,deep,muted,stock,rule,shade,edge,body,rect,header:pageHeader,footer,headline}=await printTheme(c);
  const font=(size,bold=false)=>{c.font=(bold?"600 ":"400 ")+size+"px "+body};
  function text(value,x,y,size=26,color=ink,bold=false,max=1096,align="left"){
    font(size,bold);c.fillStyle=color;c.textAlign=align;c.fillText(String(value),x,y,max);
  }
  function right(value,x,y,size=26,color=ink,bold=false,max=300){
    text(value,x,y,size,color,bold,max,"right");
  }
  function stroke(points,color,width=3,dash=[]){
    c.beginPath();c.setLineDash(dash);c.strokeStyle=color;c.lineWidth=width;
    points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.stroke();c.setLineDash([]);
  }
  function wrap(value,width,size){
    font(size);
    const rows=[];
    for(const paragraph of value.split(/\r?\n/)){
      let line="";
      for(const term of paragraph.split(/(\s+)/)){
        if(line && c.measureText(line+term).width>width){rows.push(line.trim());line=""}
        for(const ch of term){
          if(c.measureText(line+ch).width>width){rows.push(line);line=""}
          line+=ch;
        }
      }
      rows.push(line.trim());
    }
    return rows;
  }
  const header=title=>pageHeader("Finance tracker",title,home+"   /   "+period(month));
  const pages=[];
  const lines=notes.trim()?wrap(notes.trim(),1070,29):[];
  const notePages=[lines.slice(0,13)];
  for(let i=13;i<lines.length;i+=32)notePages.push(lines.slice(i,i+32));
  async function finish(){
    footer("Pocket Desk Duo   /   "+asOf+"   /   "+home,pages.length+1,1+notePages.length+Number(!!forecast)+Number(!!ai));
    const image=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
    if(!image || image.type!=="image/jpeg")throw Error("Could not render PDF.");
    pages.push(image);
  }
  header("What you spent");
  const over=budget>0 && total>budget;
  rect(72,256,1096,158,stock);
  for(const x of [436,800])rect(x,278,2,114,rule);
  [["Total spent",fmt(total)],["Your spending limit",budget?fmt(budget):"Not set"],
   [over?"Over your limit":"Left to spend",budget?fmt(Math.abs(budget-total)):"—"]].forEach(([label,value],i)=>{
    const x=96+i*364;
    text(label,x,308,26,muted);
    text(value,x,375,47,i===2&&over?deep:ink,true,324);
  });
  if(budget){
    rect(72,449,1096,18,shade);
    rect(72,449,1096*Math.min(1,total/budget),18,over?deep:ink);
    text("You used "+(100*total/budget).toFixed(1)+"% of your limit",72,508,25,over?deep:ink,true,490);
  } else text("You did not set a limit this month.",72,508,25,muted);
  right(count+(count===1?" expense":" expenses")+(report.converted?" · "+report.converted+" in another currency":""),1168,508,24,muted,false,550);
  headline("Where the money went",72,595,43,740);
  right("Amount     /     % of total",1168,593,21,muted,true);
  if(!categories.length)text("No expenses recorded for "+period(month)+".",72,689,30,muted);
  categories.forEach(([label,amount],i)=>{
    const y=645+68*i;
    const name=wrap(label,316,26);
    text(name.length>1?name[0]+"…":label,72,y+22,26,ink,true,316);
    rect(410,y,428,23,shade);
    rect(410,y,428*amount/total,23,i===0?spot:edge);
    right(fmt(amount),1040,y+22,26,ink,true,186);
    right((100*amount/total).toFixed(1)+"%",1168,y+22,24,muted,false,110);
  });
  headline("How your spending added up",72,1112,43,1096);
  rect(72,1148,32,7,spot);
  text("Total spent so far",116,1160,23,muted);
  if(budget){
    stroke([[490,1152],[542,1152]],ink,5,[10,5]);
    text("If you split your limit equally across all days",554,1160,23,muted);
  }
  const max=Math.max(1,total,budget);
  const x=d=>230+d*920/days,y=n=>1490-n/max*266;
  for(const v of [0,Math.round(max/2),max].filter((v,i,a)=>a.indexOf(v)===i)){
    right(fmt(v),211,y(v)+7,21,muted,false,145);
    rect(230,y(v),920,2,rule);
  }
  if(budget)stroke([[x(0),y(0)],[x(days),y(budget)]],ink,5,[14,9]);
  const stop=report.futureEntries?days:elapsed;
  const path=[[x(0),y(0)]];
  for(let i=0;i<stop;i++)path.push([x(i+1),y(i?running[i-1]:0)],[x(i+1),y(running[i])]);
  if(count)stroke(path,spot,6);
  for(const n of [1,7,14,21,days])text(n,x(n),1535,23,muted,false,80,"center");
  text("Day",72,1535,22,muted);
  const detail=report.futureEntries?"Some costs have dates in the future. The chart includes them too.":
    report.current?"This shows what you spent up to today. The month is still going.":
    "This chart only includes expenses you added for this month.";
  text(detail,72,1602,24,muted);
  await finish();

  for(const [page,rows] of notePages.entries()){
    header(page?"Plan continued":"Looking ahead");
    if(!page){
      headline("Spending by month",72,295,43,430);
      if(forecast)right(period(forecast.period)+" estimate  ·  "+fmt(forecast.amount),1168,295,28,ink,true,675);
      const bars=forecast?[...history,forecast]:history;
      const peak=Math.max(...bars.map(row=>row.amount));
      const slot=1096/bars.length;
      const width=Math.min(155,slot*0.62);
      bars.forEach((row,i)=>{
        const center=72+(i+0.5)*slot,height=210*row.amount/peak;
        const color=row===forecast?spot:row.period===month?ink:edge;
        rect(center-width/2,604-height,width,height,color);
        text(fmt(row.amount),center,580-height,24,ink,true,slot-10,"center");
        text(period(row.period,"short"),center,644,24,muted,false,slot-8,"center");
        if(row===forecast)text("Estimate",center,673,19,ink,true,slot-8,"center");
      });
      rect(72,604,1096,2,ink);
      text(forecast?"The red bar shows what you might spend next month. Turn the page to see why.":
        "We only show months where you added expenses.",72,719,23,muted);
      rect(72,751,1096,182,stock);
      rect(72,751,8,182,spot);
      text(target?"Your spending goal for next month · "+fmt(target):"A closer look",96,803,30,ink,true);
      const sentence=target?(target===total?"Your goal is the same as what you spent this month.":
        "That’s "+fmt(Math.abs(target-total))+(target<total?" less":" more")+" than you spent this month."):
        available!==null?"From tomorrow, you have "+fmt(available)+" a day if you split what’s left equally.":
        over?"You spent "+fmt(total-budget)+" more than your limit.":
        "You spent the most on "+categories[0][0].slice(0,35)+" ("+home+" "+fmt(categories[0][1])+").";
      wrap(sentence,1034,28).slice(0,2).forEach((v,i)=>text(v,96,858+i*36,28,ink,false,1034));
    }
    const top=page?292:1015;
    headline("My decisions and next steps",72,top,43,1096);
    if(!rows.length){
      text("What is one thing you want to try next month?",72,top+62,26,muted);
      for(let i=1;i<=6;i++)rect(72,top+78+i*74,1096,2,rule);
    }
    rows.forEach((v,i)=>text(v,72,top+62+40*i,29,ink,false,1090));
    await finish();
  }
  if(forecast){
    header("Your average monthly spending");
    const sum=history.reduce((n,row)=>n+row.amount,0);
    const estimate=baseline.amount;
    const amount=n=>home+" "+fmt(n);
    const difference=n=>n===estimate?"Matches the average":
      fmt(Math.abs(n-estimate))+(n>estimate?" above":" below");
    rect(72,252,1096,178,stock);
    rect(72,252,9,178,spot);
    text(ai?"What you spent each month on average":"What you might spend in "+period(forecast.period),104,303,29,ink,true);
    text(amount(estimate),104,382,52,ink,true,540);
    right("Based on "+history.length+" months",1136,372,26,muted,false,465);
    headline("How much did you spend each month?",72,502,43,1096);
    text("Month",94,561,21,muted,true);
    right("You spent",700,561,21,muted,true);
    right("Compared with average",1146,561,21,muted,true,420);
    let rowY=580;
    for(const row of history){
      if(row.period===month)rect(72,rowY,1096,60,stock);
      text(period(row.period),94,rowY+40,26,ink,row.period===month,326);
      right(fmt(row.amount),700,rowY+40,26,ink,true,270);
      right(difference(row.amount),1146,rowY+40,25,muted,false,416);
      rowY+=60;
    }
    rect(72,rowY,1096,2,spot);
    text("Total",94,rowY+46,28,ink,true);
    right(fmt(sum),700,rowY+46,28,ink,true,270);
    text(amount(sum)+" divided by "+history.length+" months is about "+amount(estimate)+" a month.",94,rowY+107,32,deep,true,1050);
    let y=rowY+178;
    function paragraph(value){
      for(const line of wrap(value,1080,26)){
        text(line,72,y,26,ink,false,1080);
        y+=35;
      }
      y+=18;
    }
    headline("What does the average mean?",72,y,43,1096);
    y+=49;
    paragraph("Imagine sharing your total spending equally across the "+history.length+" months above. Each month would get about "+amount(estimate)+". That’s your monthly average.");
    paragraph("We skipped months with no expenses listed. If you missed a purchase or the month is still going, the average may be too low.");
    headline("What could change next month?",72,y,43,1096);
    y+=48;
    paragraph("If you spend about the same as usual, the average is a useful guide. You might spend less if you bought a gift last month, or more if you have a trip coming up.");
    if(target&&!ai)paragraph(estimate===target?"The average matches your spending goal.":
      "That’s "+amount(Math.abs(estimate-target))+(estimate>target?" more":" less")+" than your spending goal.");
    await finish();
  }
  if(ai){
    header("What you might spend next month");
    rect(72,255,1096,192,stock);
    rect(72,255,9,192,spot);
    text("Pockie’s estimate for "+period(forecast.period),104,313,29,ink,true);
    text(home+" "+fmt(ai.amount),104,400,55,ink,true,1000);
    const change=(ai.change<0?"− ":"+ ")+fmt(Math.abs(ai.change));
    text(ai.change?"Pockie started with your average and "+(ai.change>0?"added ":"took away ")+home+" "+fmt(Math.abs(ai.change))+".":"Pockie used your monthly average.",72,517,32,ink,true);
    text(fmt(baseline.amount)+"   "+change+"   =   "+fmt(ai.amount)+" "+home,72,583,37,deep,true);
    text("You might spend between "+home+" "+fmt(ai.lower)+" and "+home+" "+fmt(ai.upper)+".",72,664,32,ink,true);
    text("You could spend less or more. These numbers are only a guide.",72,710,25,muted);
    if(target)text(target===ai.amount?"The estimate matches your spending goal.":
      "Pockie’s estimate is "+home+" "+fmt(Math.abs(target-ai.amount))+(target<ai.amount?" above":" below")+" your goal of "+fmt(target)+".",72,773,27,ink,true);
    let y=855;
    for(const [label,body] of [["Why Pockie chose this amount",ai.reason],["One thing you can try",ai.advice]]){
      headline(label,72,y,40,1096);
      y+=48;
      const lines=wrap(body.replace(/\s+/g," "),1080,26);
      const step=Math.min(36,(label==="Suggested action"?210:320)/lines.length);
      for(const line of lines){
        text(line,72,y,Math.min(26,step*0.8),ink,false,1080);
        y+=step;
      }
      y+=44;
    }
    text("Pockie can make mistakes. Check for missing purchases and bills you still need to pay.",72,1595,23,muted);
    await finish();
  }
  canvas.width=canvas.height=0;
  return pdfDocument(pages);
}
