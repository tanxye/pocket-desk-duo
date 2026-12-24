// Use the same local typeface and CSS colours as the dashboard.
export async function printTheme(ctx) {
  const css=getComputedStyle(document.documentElement);
  const color=name=>css.getPropertyValue("--"+name).trim();
  const ink=color("ink"),spot=color("spot"),deep=color("deep"),muted=color("muted");
  const paper=color("paper"),stock=color("stock"),rule=color("rule");
  const body=getComputedStyle(document.body).fontFamily;
  const display=css.getPropertyValue("--display").trim();
  // Loading can still be in progress when the first download is requested.
  await document.fonts.load("400 80px Ultra").catch(()=>[]);
  function rect(x,y,w,h,fill){
    ctx.fillStyle=fill;
    ctx.fillRect(x,y,w,h);
  }
  function headline(value,x,y,size,width,fill=ink){
    ctx.font="400 "+size+"px "+display;
    const measured=ctx.measureText(value).width;
    if(measured>width)ctx.font="400 "+Math.floor(size*width/measured)+"px "+display;
    ctx.fillStyle=fill;
    ctx.textAlign="left";
    ctx.fillText(value,x,y,width);
    return ctx.measureText(value).width;
  }
  function header(section,title,detail){
    ctx.save();
    rect(0,0,1240,1754,paper);
    ctx.fillStyle=spot;
    ctx.beginPath();
    ctx.arc(97,59,25,0,2*Math.PI);
    ctx.fill();
    ctx.save();
    ctx.translate(97,59);
    for(let i=0;i<4;i++){
      rect(-16,-1.8,32,3.6,paper);
      ctx.rotate(Math.PI/4);
    }
    ctx.restore();
    headline("Pocket Desk Duo",137,69,35,270);
    ctx.font="600 25px "+body;
    ctx.fillStyle=muted;
    ctx.fillText("/   "+section,432,68,220);
    ctx.textAlign="right";
    ctx.fillText(detail,1168,68,500);
    const width=headline(title,72,176,84,935,deep);
    // Fade the screen into the margin without printing dots over the title.
    const start=Math.max(690,112+width);
    ctx.fillStyle=spot;
    ctx.beginPath();
    for(let x=1160;x>start;x-=16){
      const r=5*(x-start)/(1168-start);
      for(let y=111;y<=192;y+=16){
        ctx.moveTo(x+r,y);
        ctx.arc(x,y,r,0,2*Math.PI);
      }
    }
    ctx.fill();
    rect(72,216,1096,5,ink);
    ctx.restore();
  }
  function footer(label,index,count){
    ctx.save();
    rect(72,1644,1096,3,ink);
    ctx.font="500 23px "+body;
    ctx.fillStyle=muted;
    ctx.textAlign="left";
    ctx.fillText(label,72,1700,900);
    ctx.textAlign="right";
    ctx.fillStyle=deep;
    ctx.fillText(index+"  /  "+count,1168,1700,160);
    ctx.restore();
  }
  return {ink,spot,deep,muted,stock,rule,body,edge:color("edge"),shade:color("shade"),rect,header,footer,headline};
}
