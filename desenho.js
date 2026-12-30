"use strict";
/* ---------- layout ---------- */
function layout(){
  const W=innerWidth,H=innerHeight,m=clamp(Math.min(W,H)*.03,8,40),w=W/H>1.02;
  if(w!==wide){              // screen was turned: turn the game with it
    wide=w;const f=p=>p&&({...p,x:p.y,y:p.x});
    if(cells.length&&state!=="ready"){
      cells=cells.map(f);prevTail=f(prevTail);food=f(food);pending=f(pending);gold=f(gold);slip=f(slip);texts=[];sparks=[];flash=null;queue=queue.map(f);dir=f(dir);bits=[];
      if(state==="play")setPause(true);
    }
    cols=w?11:9;rows=w?9:11;
    if(state==="ready")reset();
  }
  card.className=w?"wide":"tall";
  C=w?Math.min((H-2*m)/10.75,(W-2*m)/18.200):Math.min((W-2*m)/10.75,(H-2*m)/18.9);
  C=Math.max(12,C);
  document.documentElement.style.setProperty("--c",C+"px");
  const bw=(cols+2*PAD)*C,bh=(rows+2*PAD)*C;
  board.style.width=bw+"px";board.style.height=bh+"px";
  card.style.width=(w?18.200:10.75)*C+"px";
  card.style.height=w?"auto":Math.min(H-2*m,21*C)+"px";
  dpr=Math.min(window.devicePixelRatio||1,2);
  for(const k of [cv,layer,dots,fx]){k.width=Math.round(bw*dpr);k.height=Math.round(bh*dpr)}
  drawDots();ui();
}
const U=()=>C*dpr;
function toCells(c){c.setTransform(U(),0,0,U(),(PAD+.5)*U(),(PAD+.5)*U())}
function drawDots(){
  dg.setTransform(1,0,0,1,0,0);dg.clearRect(0,0,dots.width,dots.height);toCells(dg);
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const r=.105,q=dg.createLinearGradient(x-r,y-r,x+r,y+r);
    look().dot.forEach((c,i)=>q.addColorStop(i/2,c));
    dg.fillStyle=q;dg.beginPath();dg.arc(x,y,r,0,7);dg.fill();
  }
}

/* ---------- drawing the snake ---------- */
function centerLine(){
  const t=state==="ready"?1:clamp(acc,0,1),mix=(a,b)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  const P=[state==="ready"?cells[0]:mix(cells[1],cells[0])],n=cells.length;
  if(slip){const k=(1-t)/(1-slip.from);P[0].x+=slip.x*k;P[0].y+=slip.y*k}
  if(crash>0)P[0]={x:cells[0].x+dir.x*crash,y:cells[0].y+dir.y*crash},P.push(cells[0]);
  for(let i=1;i<n;i++)P.push(cells[i]);
  if(crash>0){const a=cells[n-1],b=cells[n-2];P[P.length-1]={x:a.x+(b.x-a.x)*crash,y:a.y+(b.y-a.y)*crash}}
  else if(prevTail)P.push(mix(prevTail,cells[n-1]));
  const Q=[P[0]];for(const p of P){const l=Q[Q.length-1];if(Math.hypot(p.x-l.x,p.y-l.y)>1e-3)Q.push(p)}
  const R=[Q[0]];                          // round every corner
  for(let i=1;i<Q.length-1;i++){
    const a=Q[i-1],b=Q[i],c=Q[i+1],la=Math.hypot(a.x-b.x,a.y-b.y),lc=Math.hypot(c.x-b.x,c.y-b.y);
    if(Math.abs((a.x-b.x)*(c.y-b.y)-(a.y-b.y)*(c.x-b.x))<1e-6){R.push(b);continue}
    const r=Math.min(.5,la,lc),p={x:b.x+(a.x-b.x)/la*r,y:b.y+(a.y-b.y)/la*r},q={x:b.x+(c.x-b.x)/lc*r,y:b.y+(c.y-b.y)/lc*r};
    for(let k=0;k<=8;k++){const u=k/8,v=1-u;R.push({x:v*v*p.x+2*v*u*b.x+u*u*q.x,y:v*v*p.y+2*v*u*b.y+u*u*q.y})}
  }
  if(Q.length>1)R.push(Q[Q.length-1]);
  const end=R[R.length-1],out=[{x:R[0].x,y:R[0].y,s:0}],gap=.09;let s=0,next=gap; // evenly spaced points
  for(let i=1;i<R.length;i++){
    const a=R[i-1],b=R[i],l=Math.hypot(b.x-a.x,b.y-a.y);if(l<1e-6)continue;
    while(next<=s+l){const u=(next-s)/l;out.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u,s:next});next+=gap}
    s+=l;
  }
  if(s-out[out.length-1].s>1e-6)out.push({x:end.x,y:end.y,s});   // exact tail tip, so it never trembles
  const L=s,tl=Math.min(L*.9,3.200);
  for(const p of out){
    let r=BODY+.095*(1-ease(clamp(p.s/.95,0,1)));
    r*=.3+.7*Math.pow(clamp((L-p.s)/tl,0,1),.75);
    for(const b of bulges){const d=(p.s-b.s)/.38;if(d>-3&&d<3)r+=.06*Math.exp(-d*d)*Math.min(1,(L-p.s)/1.5)}
    p.r=r;
  }
  return out;
}
const SH=[1,.95,.89,.81,.71,.6,.47,.32];
function drawSnake(){
  const P=centerLine();
  lg.setTransform(1,0,0,1,0,0);lg.globalCompositeOperation="source-over";lg.clearRect(0,0,layer.width,layer.height);toCells(lg);
  lg.lineCap=lg.lineJoin="round";
  for(let i=0;i<SH.length;i++){
    const k=SH[i],col=look().skin[i],o=-(1-k)*.13;
    lg.fillStyle=lg.strokeStyle=col;lg.beginPath();
    let run=null;const runs=[];
    for(const p of P){
      if(Math.abs(p.r-BODY)<.004){if(!run)runs.push(run=[]);run.push(p)}
      else{run=null;const x=p.x+o*p.r/BODY,y=p.y+o*p.r/BODY;lg.moveTo(x+p.r*k,y);lg.arc(x,y,p.r*k,0,6.2832)}
    }
    lg.fill();
    lg.lineWidth=BODY*2*k;
    for(const r of runs){lg.beginPath();lg.moveTo(r[0].x+o,r[0].y+o);for(const p of r)lg.lineTo(p.x+o+1e-4,p.y+o);lg.stroke()}
  }
  lg.globalCompositeOperation="source-atop";   // swallowed balls glow through the skin
  for(const b of bulges){
    const p=P[Math.min(P.length-1,Math.round(b.s/.09))],q=lg.createRadialGradient(p.x-.03,p.y-.03,0,p.x,p.y,.46);
    if(b.gold){q.addColorStop(0,"rgba(255,206,64,1)");q.addColorStop(.55,"rgba(246,186,40,.95)");q.addColorStop(.8,"rgba(248,204,100,.45)");q.addColorStop(1,"rgba(250,220,150,0)")}
    else{q.addColorStop(0,"rgba(246,112,54,1)");q.addColorStop(.55,"rgba(246,118,62,.95)");q.addColorStop(.8,"rgba(248,150,105,.45)");q.addColorStop(1,"rgba(250,180,145,0)")}
    lg.fillStyle=q;lg.beginPath();lg.arc(p.x,p.y,.46,0,7);lg.fill();
  }
  // face
  lg.globalCompositeOperation="source-over";
  const h=P[0],n=P[Math.min(P.length-1,5)],a=Math.atan2(h.y-n.y,h.x-n.x),fx=Math.cos(a),fy=Math.sin(a),dead=state==="over"&&!won;
  for(const sd of [-1,1]){
    const x=h.x+fx*.11-fy*.185*sd,y=h.y+fy*.11+fx*.185*sd;
    lg.fillStyle=lg.strokeStyle="#20242e";
    if(dead){
      lg.lineWidth=.045;lg.beginPath();const e=.065;
      lg.moveTo(x-e,y-e);lg.lineTo(x+e,y+e);lg.moveTo(x+e,y-e);lg.lineTo(x-e,y+e);lg.stroke();
    }else{
      const o=blink<0?.18:1;lg.beginPath();lg.ellipse(x,y,.09*o,.09,a,0,7);lg.fill();
      if(o===1){lg.fillStyle="#fff";lg.beginPath();lg.arc(x-.028,y-.03,.03,0,7);lg.fill()}
    }
  }
  const u=U();g.setTransform(1,0,0,1,0,0);
  g.shadowColor=look().glow;g.shadowBlur=u*.2;g.shadowOffsetX=g.shadowOffsetY=-u*.08;g.drawImage(layer,0,0);
  g.shadowColor=look().shade;g.shadowBlur=u*.28;g.shadowOffsetX=u*.11;g.shadowOffsetY=u*.15;g.drawImage(layer,0,0);
  g.shadowColor="transparent";g.shadowBlur=g.shadowOffsetX=g.shadowOffsetY=0;
}
const pop=age=>{const t=clamp(age/.32,0,1)-1;return 1+2.7*t*t*t+1.7*t*t};
function star(x,y,r,a){g.beginPath();for(let i=0;i<8;i++){const q=i%2?r*.3:r,b=a+i*Math.PI/4;g.lineTo(x+Math.cos(b)*q,y+Math.sin(b)*q)}g.closePath();g.fill()}
function drawGold(){
  const p=gold,hurry=p.left<5,k=pop(p.age)*clamp(p.left/.7,0,1)*(hurry?1+Math.sin(clock*16)*.06:1);
  drawBall(p,k,true);
  const l=look();g.lineCap="round";g.lineWidth=.06;
  g.globalAlpha=clamp(p.left/.7,0,1);
  g.strokeStyle=l.track;g.beginPath();g.arc(p.x,p.y,.47,0,7);g.stroke();
  g.strokeStyle=hurry?"#ee5a24":l.ring;g.beginPath();g.arc(p.x,p.y,.47,-Math.PI/2,-Math.PI/2+6.2832*clamp(p.left/p.life,0,1));g.stroke();
  g.globalAlpha=1;
}
function drawBall(p,k,gold){
  const r=.345*k*(1+Math.sin(clock*3.500)*.025);if(r<=0)return;
  const u=U();toCells(g);
  g.shadowColor=look().ball;g.shadowBlur=u*.24;g.shadowOffsetX=u*.09;g.shadowOffsetY=u*.13;
  const q=g.createRadialGradient(p.x-r*.4,p.y-r*.45,r*.05,p.x,p.y,r*1.05);
  if(gold){q.addColorStop(0,"#fff6c9");q.addColorStop(.4,"#f9cc3e");q.addColorStop(1,"#c98a0a")}
  else{q.addColorStop(0,"#ffab80");q.addColorStop(.4,"#f97e48");q.addColorStop(1,"#df571f")}
  g.fillStyle=q;g.beginPath();g.arc(p.x,p.y,r,0,7);g.fill();
  g.shadowColor="transparent";g.shadowBlur=g.shadowOffsetX=g.shadowOffsetY=0;
  if(gold){g.fillStyle="rgba(255,255,255,.95)";star(p.x,p.y,r*(.62+Math.sin(clock*4)*.1),clock*.7)}
}
function draw(){
  g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);g.drawImage(dots,0,0);
  if(pending)drawBall(pending,1,pending.gold);
  if(food&&!(pending&&!pending.gold))drawBall(food,pop(foodAge));
  if(gold)drawGold();
  drawSnake();toCells(g);
  for(const b of bits){g.globalAlpha=1-b.t/.5;g.fillStyle=b.gold?"#f2b827":"#f4703a";g.beginPath();g.arc(b.x,b.y,b.r,0,7);g.fill()}
  if(texts.length){
    const u=U();g.setTransform(1,0,0,1,0,0);g.textAlign="center";g.textBaseline="middle";g.lineJoin="round";
    g.font="700 "+u*.62+"px "+getComputedStyle(document.body).fontFamily;
    for(const t of texts){
      const x=(t.x+PAD+.5)*u,y=(t.y-ease(clamp(t.t/1.1,0,1))*.7+PAD+.5)*u;g.globalAlpha=clamp((1.1-t.t)/.35,0,1);
      g.strokeStyle=look().edge;g.lineWidth=u*.14;g.strokeText(t.s,x,y);g.fillStyle=look().plus;g.fillText(t.s,x,y);
    }
  }
  g.globalAlpha=1;
}
let fxUsed=false;
function drawSparks(){
  const on=(sparks.length||flash)&&!setOpen;if(!on&&!fxUsed)return;
  fg.setTransform(1,0,0,1,0,0);fg.clearRect(0,0,fx.width,fx.height);fxUsed=!!on;if(!on)return;
  toCells(fg);fg.lineCap="round";
  if(flash){
    const u=flash.t/.2,r=.35+u*.75,q=fg.createRadialGradient(flash.x,flash.y,0,flash.x,flash.y,r);
    q.addColorStop(0,"rgba(255,246,214,1)");q.addColorStop(.3,"rgba(255,190,80,.85)");q.addColorStop(1,"rgba(255,120,50,0)");
    fg.globalAlpha=1-u;fg.fillStyle=q;fg.beginPath();fg.arc(flash.x,flash.y,r,0,7);fg.fill();
  }
  const col=look().spark;
  for(const s of sparks){
    const u=s.t/s.life,l=Math.min(.05,s.t);
    fg.globalAlpha=Math.min(1,(1-u)*1.8);fg.strokeStyle=col[s.c];fg.lineWidth=s.w*(1-u*.6);
    fg.beginPath();fg.moveTo(s.x-s.vx*l,s.y-s.vy*l);fg.lineTo(s.x+1e-3,s.y);fg.stroke();
  }
  fg.globalAlpha=1;
}
let lastLabel="";
function label(){
  const s=`${setOpen?"config ":""}${state} nível ${level} pontos ${score} tamanho ${cells.length} cabeça ${cells[0].x},${cells[0].y} direção ${nameOf(dir)} bolinha ${food?food.x+","+food.y:"-"} dourada ${gold?gold.x+","+gold.y+" resta "+Math.ceil(gold.left):"-"} tabuleiro ${cols}x${rows}${night?" noite":""}${sparks.length?" faíscas":""}`;
  if(s!==lastLabel){lastLabel=s;cv.setAttribute("aria-label",s)}
}
let last=performance.now();
function frame(now){
  const dt=clamp((now-last)/1000,0,.1);last=now;
  update(dt);draw();drawSparks();label();requestAnimationFrame(frame);
}

/* ---------- controls ---------- */
const KEYS={ArrowUp:"up",KeyW:"up",ArrowDown:"down",KeyS:"down",ArrowLeft:"left",KeyA:"left",ArrowRight:"right",KeyD:"right"};
addEventListener("keydown",e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  const k=KEYS[e.code]||KEYS[e.key];
  if(k){
    e.preventDefault();if(e.repeat)return;
    if(setOpen){const a=Object.keys(LEVELS),i=a.indexOf(level)+(DIR[k].x);if(a[i])pickLevel(a[i])}
    else steer(DIR[k]);
    return;
  }
  if(e.repeat){if(e.code==="Space"||e.code==="Enter")e.preventDefault();return}
  if(e.code==="Space"||e.code==="Enter"){if(e.target.tagName==="BUTTON")return;e.preventDefault();main()}
  else if(e.code==="KeyP"||e.code==="Escape"){if(setOpen)closeSet();else if(state==="play"||state==="pause")setPause(state==="play")}
  else if(e.code==="KeyM")$("snd").click();
  else if(e.code==="KeyN")$("ngt").click();
});
$("go").onclick=e=>{e.currentTarget.blur();main()};
$("pause").onclick=e=>{e.currentTarget.blur();main()};
$("ok").onclick=e=>{e.currentTarget.blur();closeSet()};
$("gear").innerHTML=IC.gear;
$("gear").onclick=e=>{e.currentTarget.blur();wake();setOpen?closeSet():openSet()};
document.querySelectorAll("#levels button").forEach(b=>b.onclick=()=>{b.blur();pickLevel(b.dataset.l)});
$("snd").onclick=e=>{e.currentTarget.blur();sound=!sound;save("cobrinha.sound",sound);wake();if(sound)tone(520,620,.1,.08);ui()};
$("ngt").onclick=e=>{e.currentTarget.blur();night=!night;save("cobrinha.night",night);wake();tone(night?520:420,night?390:560,.12,.06);drawDots();ui()};

let dialDir=null,dialId=null;
function dialMove(e){
  const r=dial.getBoundingClientRect();let x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const l=Math.hypot(x,y),mx=C*.75,k=l>mx?mx/l:1;
  knob.style.transform=`translate(${x*k}px,${y*k}px)`;
  if(l<C*.32)return;
  const ax=Math.abs(x),ay=Math.abs(y);
  if(dialDir&&Math.max(ax,ay)<Math.min(ax,ay)*1.2)return;   // ignore wobbly diagonals
  const d=ax>ay?(x>0?"right":"left"):(y>0?"down":"up");
  if(d!==dialDir){dialDir=d;steer(DIR[d])}
}
dial.addEventListener("pointerdown",e=>{if(dragging||setOpen)return;dialId=e.pointerId;e.preventDefault();window.focus();try{dial.setPointerCapture(e.pointerId)}catch(_){}dragging=true;dialDir=null;knob.classList.add("drag");dialMove(e)});
dial.addEventListener("pointermove",e=>{if(dragging&&e.pointerId===dialId)dialMove(e)});
const drop=e=>{if(!dragging||e.pointerId!==dialId)return;dragging=false;knob.classList.remove("drag");ui()};
dial.addEventListener("pointerup",drop);dial.addEventListener("pointercancel",drop);dial.addEventListener("lostpointercapture",drop);

let sw=null;
addEventListener("pointerdown",e=>{
  if(sw||setOpen||e.target.closest&&e.target.closest("#dial,button"))return;
  sw={id:e.pointerId,x:e.clientX,y:e.clientY};
});
addEventListener("pointermove",e=>{
  if(!sw||e.pointerId!==sw.id)return;const x=e.clientX-sw.x,y=e.clientY-sw.y;
  if(Math.max(Math.abs(x),Math.abs(y))<18)return;
  sw={id:sw.id,x:e.clientX,y:e.clientY};steer(DIR[Math.abs(x)>Math.abs(y)?(x>0?"right":"left"):(y>0?"down":"up")]);
});
const lift=e=>{if(sw&&e.pointerId===sw.id)sw=null};
addEventListener("pointerup",lift);addEventListener("pointercancel",lift);
addEventListener("contextmenu",e=>e.preventDefault());
addEventListener("blur",()=>setPause(true));
document.addEventListener("visibilitychange",()=>{if(document.hidden)setPause(true)});
addEventListener("resize",layout);

wide=innerWidth/innerHeight>1.02;cols=wide?11:9;rows=wide?9:11;
reset();layout();showStart();ui();requestAnimationFrame(frame);
