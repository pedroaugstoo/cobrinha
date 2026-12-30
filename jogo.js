"use strict";
const $=id=>document.getElementById(id);
const card=$("card"),board=$("board"),cv=$("cv"),g=cv.getContext("2d"),knob=$("knob"),dial=$("dial");
const fx=$("fx"),fg=fx.getContext("2d"),calm=matchMedia("(prefers-reduced-motion:reduce)").matches;   // sparks fly above the end screen
const layer=document.createElement("canvas"),lg=layer.getContext("2d");
const dots=document.createElement("canvas"),dg=dots.getContext("2d");
const DIR={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
const nameOf=d=>d.x?(d.x>0?"right":"left"):(d.y>0?"down":"up");
const touch=matchMedia("(pointer:coarse)").matches;
const PAD=.2, BODY=.34;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, ease=t=>t*t*(3-2*t);

/* ---------- saved things ---------- */
const load=(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
/* start, fastest: seconds per square; ramp: how much faster per ball */
const LEVELS={
  facil:{name:"fácil",start:.32,fastest:.2,ramp:.003,gold:2,key:"cobrinha.best.facil",text:"Bem devagar, para aprender com calma."},
  medio:{name:"médio",start:.235,fastest:.115,ramp:.004,gold:1.6,key:"cobrinha.best",text:"Começa tranquila e vai acelerando."},
  dificil:{name:"difícil",start:.155,fastest:.075,ramp:.004,gold:1.5,key:"cobrinha.best.dificil",text:"Rápida desde o começo. Segure firme!"}
};
let level=load("cobrinha.level","medio");if(!Object.keys(LEVELS).includes(level))level="medio";
const readBest=()=>Math.max(0,+load(LEVELS[level].key,0)||0);
let best=readBest(), sound=load("cobrinha.sound",true)!==false, night=load("cobrinha.night",false)===true;
const LOOK={
  day:{dot:["#a3aec6","#d3d9e6","#ffffff"],skin:["#aeb9d0","#c0c9db","#ced5e4","#dae0eb","#e5e9f1","#eef1f7","#f6f8fb","#fdfdff"],
    glow:"rgba(255,255,255,.9)",shade:"rgba(92,106,144,.62)",ball:"rgba(96,92,128,.55)",spark:["#f4703a","#e2561f","#f0a020","#ffbe3d"],ring:"#c48a0c",track:"rgba(150,120,40,.2)",plus:"#8a5a00",edge:"rgba(255,255,255,.95)"},
  night:{dot:["#11141b","#262b38","#465069"],skin:["#5a6580","#7a859f","#9aa4bb","#b5bed1","#ccd3e1","#dde2ed","#eaeef6","#f7f9fd"],
    glow:"rgba(120,136,178,.17)",shade:"rgba(0,0,0,.6)",ball:"rgba(0,0,0,.6)",spark:["#ff8a50","#ffb347","#ffd970","#fff3cf"],ring:"#ffd052",track:"rgba(255,208,82,.18)",plus:"#ffdc78",edge:"rgba(20,23,31,.9)"}
};
const look=()=>night?LOOK.night:LOOK.day;

/* ---------- sound ---------- */
let ac=null;
function wake(){try{ac=ac||new (window.AudioContext||window.webkitAudioContext)();if(ac.state!=="running")ac.resume().catch(()=>{})}catch(e){}}
function tone(f,to,len,vol,when=0,type="sine"){
  if(!ac||!sound)return;
  const t=ac.currentTime+when,o=ac.createOscillator(),v=ac.createGain();
  o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+len);
  v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(vol,t+.008);v.gain.exponentialRampToValueAtTime(.0001,t+len);
  o.connect(v).connect(ac.destination);o.start(t);o.stop(t+len+.02);
}
const sfx={
  turn(){tone(300,240,.05,.035)},
  eat(){const n=[0,2,4,7,9,12][eaten%6],f=440*Math.pow(2,n/12);tone(f,f*1.02,.2,.13);tone(f*2,f*2,.14,.045,.05)},
  shine(){tone(1319,1319,.16,.035);tone(1760,1760,.24,.03,.09)},
  gold(){[659,880,1109,1319,1760].forEach((f,i)=>tone(f,f,.2,.085,i*.06))},
  start(){tone(392,392,.14,.08);tone(587,587,.2,.08,.1)},
  over(){[2600,3400,2100,3000].forEach((f,i)=>tone(f,f*.5,.035,.03,i*.035,"triangle"));tone(330,300,.18,.1);tone(247,220,.22,.1,.14);tone(165,130,.38,.11,.3)},
  record(){[523,659,784,1047].forEach((f,i)=>tone(f,f,.24,.08,.55+i*.1))}
};

/* ---------- game ---------- */
let cols=9,rows=11,C=40,dpr=1,wide=false;
let state="ready",cells=[],dir=DIR.down,queue=[],prevTail=null,food=null,pending=null,score=0;
let sparks=[],flash=null;
let gold=null,goldIn=3,eaten=0,texts=[];   // gold: {x,y,left,life,age}, time counted in snake steps
const GOLD=50;
let acc=0,crash=0,hold=0,slip=null,bulges=[],bits=[],foodAge=0,deadAge=0,clock=0,blink=2,overShown=false;
// acc is how far the snake is between two squares, from 0 to 1
// crash: how far the head slid past its last free square, until it really touches something
// hold: a breath after a pause next to a wall; slip: smooths a turn made while sliding
const HEAD=BODY+.095, WALL=.5+PAD-HEAD;
const stepTime=()=>{const l=LEVELS[level];return Math.max(l.fastest,l.start-eaten*l.ramp)};
const heading=()=>({x:cells[0].x-cells[1].x,y:cells[0].y-cells[1].y});
const same=(a,b)=>a.x===b.x&&a.y===b.y, opp=(a,b)=>a.x===-b.x&&a.y===-b.y;

function reset(){
  if(wide){cells=[{x:4,y:4},{x:3,y:4},{x:2,y:4}];dir=DIR.right;food={x:8,y:4}}
  else{cells=[{x:4,y:4},{x:4,y:3},{x:4,y:2}];dir=DIR.down;food={x:4,y:8}}
  queue=[];prevTail=null;pending=null;score=0;acc=0;crash=0;hold=0;slip=null;bulges=[];bits=[];foodAge=0;deadAge=0;overShown=false;
  gold=null;goldIn=3;eaten=0;texts=[];sparks=[];flash=null;
  $("num").textContent="0";$("num").className="";
}
function blocked(p){
  if(p.x<0||p.y<0||p.x>=cols||p.y>=rows)return true;
  for(let i=0;i<cells.length-1;i++)if(same(cells[i],p))return true;
  return false;
}
const ahead=d=>({x:cells[0].x+d.x,y:cells[0].y+d.y});
function newFood(){
  const free=[];
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const p={x,y};if(!cells.some(c=>same(c,p))&&!(gold&&same(gold,p)))free.push(p)}
  if(!free.length&&gold){const p={x:gold.x,y:gold.y};gold=null;return p}   // last square left: the normal ball needs it
  return free.length?free[Math.random()*free.length|0]:null;
}
/* the golden ball picks tight spots (corners, walls, beside the body) that the snake can still reach and leave */
function placeGold(){
  const key=p=>p.y*cols+p.x,body=new Set(cells.slice(0,-1).map(key)),far=new Map([[key(cells[0]),0]]),q=[cells[0]],spots=[];
  while(q.length){
    const p=q.shift(),d=far.get(key(p));let walls=0;
    for(const v of Object.values(DIR)){
      const n={x:p.x+v.x,y:p.y+v.y};
      if(n.x<0||n.y<0||n.x>=cols||n.y>=rows||body.has(key(n))){walls++;continue}
      if(!far.has(key(n))){far.set(key(n),d+1);q.push(n)}
    }
    if(d>=4&&walls<=2&&!(food&&same(food,p))&&!cells.some(c=>same(c,p)))spots.push({x:p.x,y:p.y,d,hard:walls*2+d/(cols+rows)*1.5+Math.random()});
  }
  if(!spots.length)return false;
  spots.sort((a,b)=>b.hard-a.hard);
  const p=spots[Math.random()*Math.min(3,spots.length)|0],life=p.d*LEVELS[level].gold+8;
  gold={x:p.x,y:p.y,left:life,life,age:0};sfx.shine();return true;
}
function swallow(){
  const p=pending,rich=!!p.gold;pending=null;
  if(rich){score+=GOLD;goldIn=4;sfx.gold();texts.push({x:clamp(p.x,.4,cols-1.4),y:p.y<1.5?p.y+1.15:p.y-.35,t:0,s:"+"+GOLD})}
  else{score+=10;eaten++;foodAge=0;sfx.eat()}
  bulges.push({s:0,gold:rich});
  const n=$("num");n.textContent=score;n.className="";void n.offsetWidth;n.className=(rich?"gold":"pop")+(score>999?" big":"");
  if(!rich&&!gold&&food&&--goldIn<=0&&placeGold())goldIn=4;
  for(let i=0;i<(rich?18:9);i++){const a=Math.random()*6.28,v=1.2+Math.random()*2.4;bits.push({x:p.x,y:p.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:.05+Math.random()*.06,t:0,gold:rich})}
  if(!food)finish(true);
}
function tick(){
  if(pending)swallow();
  if(state!=="play")return;
  const h=heading();
  while(queue.length){const q=queue.shift();if(!opp(q,h)){dir=q;break}}
  const p=ahead(dir);
  if(blocked(p)){crash=1e-4;return}          // keeps sliding until the real contact
  cells.unshift(p);acc=0;slip=null;
  if(food&&same(food,p)){pending=food;prevTail=null;food=newFood()}
  else{
    prevTail=cells.pop();
    if(gold&&same(gold,p)){pending={x:p.x,y:p.y,gold:true};gold=null}   // a prize only: the snake does not grow
  }
}
function touching(){       // the drawn head against the wall or the drawn body
  const p=ahead(dir);
  if(p.x<0||p.y<0||p.x>=cols||p.y>=rows)return crash>=WALL;
  if(crash>=.45)return true;
  const P=centerLine(),h=P[0];
  return P.some(q=>q.s>1.5&&Math.hypot(q.x-h.x,q.y-h.y)<=q.r+h.r);
}
function burst(){          // sparks from the exact spot of the crash, flying back from it
  const P=centerLine(),h=P[0],p=ahead(dir);let nx=dir.x,ny=dir.y;
  if(p.x>=0&&p.y>=0&&p.x<cols&&p.y<rows){
    let m=9;for(const q of P)if(q.s>1.5){const l=Math.hypot(q.x-h.x,q.y-h.y);if(l-q.r<m){m=l-q.r;nx=(q.x-h.x)/l;ny=(q.y-h.y)/l}}
  }
  const x=h.x+nx*h.r,y=h.y+ny*h.r,back=Math.atan2(-ny,-nx);flash={x,y,t:0};
  for(let i=0;i<(calm?8:34);i++){
    const a=back+(Math.random()+Math.random()-1)*1.75,v=2.5+Math.random()*8.5;
    sparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t:0,life:.3+Math.random()*.45,w:.045+Math.random()*.055,c:i%4});
  }
}
function slide(way){       // way: in squares
  while(way>0){
    const w=Math.min(way,.025);way-=w;crash+=w;
    if(touching()){finish(false);burst();return}
  }
}
function update(dt){
  clock+=dt;foodAge+=dt;blink-=dt;if(blink<-.13)blink=1.8+Math.random()*3;
  for(const b of bits){b.t+=dt;b.x+=b.vx*dt;b.y+=b.vy*dt;b.vx*=1-3*dt;b.vy*=1-3*dt}
  bits=bits.filter(b=>b.t<.5);
  for(const s of sparks){s.t+=dt;s.x+=s.vx*dt;s.y+=s.vy*dt;const k=Math.exp(-3.2*dt);s.vx*=k;s.vy=s.vy*k+7*dt}
  sparks=sparks.filter(s=>s.t<s.life);if(flash&&(flash.t+=dt)>.2)flash=null;
  for(const t of texts)t.t+=dt;texts=texts.filter(t=>t.t<1.1);
  if(state==="over"){if(won)acc=Math.min(1,acc+dt/stepTime());deadAge+=dt;if(deadAge>(won?.75:.25)&&!overShown){overShown=true;showOver()}return}
  if(state!=="play")return;
  if(hold>0){hold-=dt;return}
  const st=stepTime();
  for(const b of bulges)b.s+=dt*.8/st;
  bulges=bulges.filter(b=>b.s<cells.length-1);
  if(crash>0){
    const h=heading(),q=queue.find(d=>!opp(d,h)&&!blocked(ahead(d)));
    if(q){                 // turned away before touching: go on from the same spot
      const l=crash,o=dir;queue=[q];crash=0;tick();
      if(state==="play"){acc=l;slip={x:(o.x-q.x)*l,y:(o.y-q.y)*l,from:l}}
    }else slide(dt/st);
    return;
  }
  acc+=dt/st;
  if(gold){gold.age+=dt;gold.left-=dt/st;if(gold.left<=0){gold=null;goldIn=4}}
  if(pending&&acc>.5)swallow();
  if(acc>=1&&state==="play"){const extra=acc-1;acc=1;tick();if(state==="play"){if(crash>0){if(!queue.length)slide(extra)}else acc=Math.min(extra,.5)}}
}
let won=false,isRecord=false;
function finish(win){
  if(state!=="play")return;
  state="over";won=win;deadAge=0;isRecord=score>best;
  if(isRecord){best=score;save(LEVELS[level].key,best);$("best").textContent=best}
  if(!win){sfx.over();card.classList.remove("shake");void card.offsetWidth;card.classList.add("shake")}
  if(isRecord||win)sfx.record();
  ui();
}
function start(d){
  wake();reset();state="play";sfx.start();
  if(d&&!opp(d,heading()))dir=d;
  acc=.999;prevTail=null;hide();ui();
}
function setPause(on){
  if(on&&state==="play"){state="pause";show("Pausado","Respire um pouco. Sua cobrinha espera.","Continuar")}
  else if(!on&&state==="pause"){state="play";if(crash>0||(acc>.3&&blocked(ahead(queue[0]||dir))))hold=.6;hide()}   // time to react when paused next to a wall
  ui();
}
function steer(d){
  if(setOpen)return;
  wake();
  if(state==="ready"){start(d);return}
  if(state==="pause")setPause(false);
  if(state!=="play")return;
  if(crash>0){               // about to crash: any way out counts, even after a wrong key
    if(opp(d,heading())||blocked(ahead(d)))return;
    queue=[];
  }else if(queue.length){
    const l=queue[queue.length-1],before=queue.length>1?queue[queue.length-2]:heading();
    if(same(d,l))return;
    if(opp(d,l)){if(opp(d,before))return;queue.pop()}   // changed your mind: the last key wins
    else if(queue.length>2)return;
  }else if(same(d,dir)||opp(d,heading()))return;
  queue.push(d);hold=0;sfx.turn();ui();
}
function main(){           // the big button, Space and Enter
  wake();
  if(setOpen){closeSet();return}
  if(state==="ready")start();
  else if(state==="over"){if(overShown)start()}
  else setPause(state==="play");
}

/* ---------- screens ---------- */
function show(t,p,b){$("ot").textContent=t;$("op").textContent=p;$("go").textContent=b;overOn=true;panels()}
function hide(){overOn=false;panels()}
let overOn=false,setOpen=false,levelBefore=level;
function panels(){$("over").classList.toggle("on",overOn&&!setOpen);$("set").classList.toggle("on",setOpen)}
function openSet(){setPause(true);setOpen=true;levelBefore=level;panels();ui()}
function closeSet(){
  setOpen=false;
  if(level!==levelBefore&&state!=="ready"){state="ready";reset();showStart()}   // a new level is a new game
  panels();ui();
}
function pickLevel(l){if(l===level)return;level=l;save("cobrinha.level",l);best=readBest();wake();tone(420,520,.08,.06);ui()}
function showStart(){show("Coma as bolinhas",(touch?"Deslize o dedo ou use o direcional.":"Use as setas do teclado ou o direcional.")+"\nNão bata nas bordas nem em você!\nA dourada vale 50, mas some logo.","Jogar")}
function showOver(){
  const pts=score+" pontos";
  if(won)show("Você venceu!","A cobrinha ocupou tudo: "+pts+"!","Jogar de novo");
  else show(isRecord?"Novo recorde!":"Fim de jogo",isRecord?"Você chegou a "+pts+".":"Você fez "+pts+".","Jogar de novo");
}
const IC={
  pause:'<svg viewBox="0 0 24 24" fill="#f4703a"><rect x="5" y="3" width="5" height="18" rx="2"/><rect x="14" y="3" width="5" height="18" rx="2"/></svg>',
  play:'<svg viewBox="0 0 24 24" fill="#f4703a"><path d="M7 4.6v14.8c0 1.2 1.3 1.9 2.3 1.3l11.300-7.400c.9-.6.9-2 0-2.600L9.300 3.300C8.300 2.700 7 3.400 7 4.600z"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="currentColor"><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(0 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(45 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(90 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(135 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(180 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(225 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(270 12 12)"/><rect x="10" y="1.5" width="4" height="6" rx="1.4" transform="rotate(315 12 12)"/><path fill-rule="evenodd" d="M12 4.800a7.200 7.200 0 1 0 0 14.400a7.200 7.200 0 0 0 0-14.400zM12 9a3 3 0 1 1 0 6a3 3 0 0 1 0-6z"/></svg>'
};
let dragging=false;
function ui(){
  const playing=state==="play";
  $("pause").innerHTML=playing?IC.pause:IC.play;$("pause").setAttribute("aria-label",playing?"Pausar":"Jogar");
  $("snd").setAttribute("aria-checked",sound);$("ngt").setAttribute("aria-checked",night);document.body.classList.toggle("night",night);$("gear").setAttribute("aria-expanded",setOpen);
  document.querySelectorAll("#levels button").forEach(b=>b.setAttribute("aria-checked",b.dataset.l===level));
  $("ld").textContent=LEVELS[level].text+(level!==levelBefore&&state!=="ready"?" Começa uma nova partida.":"");
  $("bl").textContent="Recorde no "+LEVELS[level].name;
  $("best").textContent=best;
  const d=playing?(queue[queue.length-1]||dir):null,n=d&&nameOf(d);
  document.querySelectorAll(".ar").forEach(a=>a.classList.toggle("on",a.dataset.d===n));
  if(!dragging)knob.style.transform=d?`translate(${d.x*C*.42}px,${d.y*C*.42}px)`:"none";
}
