"use strict";
// The board uses its own 105 × 68 m coordinates. Slot IDs stay fixed across number changes.
const $ = id => document.getElementById(id);
const DT = 1 / 30, resultTime = Infinity, ANA = null;
const S = {sel:10, t:0, head:0, pitch:0, hfov:1.6, follow:true, labels:true, ov:{}, mode:'std'};
const sc = {teamA:'Home', teamD:'Away', n:22, tShot:Infinity,
  kits:{A:['#24daad','#153b35','#ecfff9'],D:['#ff7447','#502435','#ff926a']}};
let P=[], ballS=[], N=1;
function updateNet() {} // No inferred shots or outcomes on a free-form board.
function ballShown(f) { return sample(ballS,f) }
function onModelReady() { buildFigures(); render() }
const standalone = !document.querySelector('script[src]');
const content = document.querySelector('meta[name="play-data"]').content;
const original = standalone && !content ? '<!doctype html>\n'+document.documentElement.outerHTML
  .replace(/<!-- prediction start -->[\s\S]*?<!-- prediction end -->/,'') : '';
const shared = content || location.hash.slice(1).replace(/^play=/,'');
const viewer = !!shared;
const forms = ['4-3-3','4-4-2','4-2-3-1','4-1-4-1','3-5-2','3-4-3','3-4-2-1','5-3-2','5-4-1'];
// Defending policies understood by team_motion.js. Older plays without one press high.
const policies = [['high','前からはめる'],['mid','ミドルブロック'],['low','引いて守る']];
const pressOf = a => a.press||['high','high'];
const clamp = (x,max) => Math.max(0,Math.min(max,x));
const point = (x,z) => [Math.round(clamp(x,105)*10)/10,Math.round(clamp(z,68)*10)/10];
const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1]);
const clone = a => JSON.parse(JSON.stringify(a));
const lerp2 = (a,b,u) => [L(a[0],b[0],u),L(a[1],b[1],u)];
const MAX = 24;
const seconds = [0.5,1,1.5,2,2.5,3,4,5,6,8,10];
function positions(form,team) {
  const lines = form.split('-').map(Number);
  const side = (x,z) => point(team?105-x:x,team?68-z:z);
  const p = [side(5,34)];
  lines.forEach((count,i)=>{
    const x=17+30*i/(lines.length-1), width=count===1?0:count===2?21:count===3?40:49;
    for(let j=0;j<count;j++) p.push(side(x,34+width*(j/Math.max(1,count-1)-.5)));
  });
  return p;
}
function blank(roster) {
  const numbers = [1,3,4,5,2,6,8,10,11,9,7];
  const {formations,nums,names}=roster?clone(roster):{
    formations:['4-3-3','4-4-2'],nums:numbers.concat(numbers),names:Array(11).fill('')};
  const p=formations.flatMap(positions);
  const press=roster?.press?[...roster.press]:['high','high'];
  return {v:1,linked:true,title:'新しい作戦',formations,press,nums,names,steps:[{p,b:[52.5,34],d:2,cues:{}}]};
}
function example() {
  const a=blank();
  a.title='右サイドを崩すワンツー';
  const f=a.steps[0];
  f.p=[[15,34],[39,10],[35,25],[36,40],[53,61],[54,22],[55,37],[65,48],[69,11],[76,33],[69,58],
       [101,34],[81,54],[83,41],[82,28],[79,14],[69,51],[68,39],[66,27],[64,15],[47,41],[46,29]];
  f.b=10;
  f.cues={10:[7,'10番と目を合わせ、足元にパス。出した瞬間に縦へ走り出そう。'],7:[10,'7番の体の向きを確認。相手の背後にパスを返せる角度を作ろう。']};
  const next=addTo(a);
  next(1,7,[[10,74,59],[7,67,48],[4,57,60],[9,78,35],[12,78,54],[16,70,49],[13,82,42]],
    {10:[12,'相手の3番が内側を向いたら、外から背後に抜けよう。'],7:[10,'7番の足元ではなく、走る先のスペースへ。'],9:[10,'7番が抜けたらニアへ動こう。']});
  next(2,10,[[10,88,56],[7,75,46],[4,64,57],[9,86,38],[12,85,53],[13,87,42],[14,86,34],[16,76,48],[8,78,20],[11,101,37]],
    {10:[9,'中央の9番を確認。相手とキーパーの間へ低いボールを送ろう。'],9:[10,'DFの前に出て、右から来るクロスに合わせよう。']});
  next(1.5,9,[[10,93,55],[9,95,38],[8,85,25],[7,83,43],[13,93,41],[12,92,52],[14,92,34],[11,100,36]],
    {10:[9,'パスの後も止まらず、こぼれ球に備えよう。'],9:[-2,'キーパーの立ち位置を確認しよう。']});
  return a;
}
function validate(a) {
  const list=(v,n)=>Array.isArray(v)&&v.length===n;
  const text=(v,n)=>typeof v==='string'&&v.length<=n;
  const pos=q=>list(q,2)&&q.every((x,i)=>Number.isFinite(x)&&x>=0&&x<=[105,68][i]);
  const slot=i=>Number.isInteger(i)&&i>=0&&i<22;
  const pose=f=>f&&list(f.p,22)&&f.p.every(pos)&&(slot(f.b)||pos(f.b));
  const valid=a?.v===1&&text(a.title,48)&&list(a.formations,2)&&a.formations.every(f=>forms.includes(f))
    &&list(a.nums,22)&&a.nums.every(n=>Number.isInteger(n)&&n>=1&&n<=99)
    &&[0,11].every(i=>new Set(a.nums.slice(i,i+11)).size===11)
    &&list(a.names,11)&&a.names.every(n=>text(n,20))
    &&(a.linked===undefined||typeof a.linked==='boolean')&&(!a.base||pose(a.base))
    &&(a.press===undefined||list(a.press,2)&&a.press.every(x=>policies.some(([k])=>k===x)))
    &&Array.isArray(a.steps)&&a.steps.length&&a.steps.length<=MAX&&a.steps.every(f=>
      pose(f)&&seconds.includes(f.d)&&(!f.fixed||Array.isArray(f.fixed)&&f.fixed.length<=22&&f.fixed.every(slot))
      &&f.cues&&Object.getPrototypeOf(f.cues)===Object.prototype
      &&Object.entries(f.cues).every(([i,c])=>slot(+i)&&String(+i)===i&&list(c,2)&&
        ((slot(c[0])&&c[0]!==+i)||[-1,-2,-3].includes(c[0])||pos(c[0]))&&text(c[1],120)));
  if(!valid) throw Error('作戦データを読み込めません。ファイルかリンクを確認してください。');
  return a;
}
const label=i=>(i<11?'味方 ':'相手 ')+board.nums[i]+'番'+(board.names[i]?' '+board.names[i]:'');
const cue=(step,i)=>board.steps[step].cues[i]||[-1,''];
const field=$('field'), ctx=field.getContext('2d');
let board, step=0, times=[], playing=false, last=0, undo=[], savedId=null, gesture=null;
let timer;
function notify(msg){
  clearTimeout(timer); $('toast').textContent=msg; $('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,3100);
}
function ballAt(k) {
  const {p,b}=board.steps[k];
  if(Array.isArray(b))return b;
  const q=p[b], next=board.steps[k+1], prev=board.steps[k-1];
  // Fix one contact point at each keyframe. A free pass never chases a moving receiver.
  let dir;
  if(next) dir=Array.isArray(next.b)?next.b:next.p[next.b];
  else if(prev&&prev.b!==b) dir=Array.isArray(prev.b)?prev.b:prev.p[prev.b];
  if(!dir||distance(q,dir)<.2)dir=[b<11?105:0,34];
  const yaw=Math.atan2(dir[1]-q[1],dir[0]-q[0]);
  return [q[0]+.55*Math.cos(yaw),q[1]+.55*Math.sin(yaw)];
}
function prepareGaze(p) {
  p.heading=[];p.glance=[];p.loft=[];
  let heading=0,down=0,k=0;
  for(let j=0;j<N;j++){
    if(k+1<times.length && j>=times[k+1]*30)k++;
    const q=p.pos[j], ball=ballS[j], target=cue(k,p.i)[0];
    const aim=Array.isArray(target)?target:target===-2?[105,34]:target===-3?[0,34]:target>=0?P[target].pos[j]:[ball[0],ball[2]];
    const r=distance(q,aim),near=target===-1?1-sm(.8,4,r):0;
    let yaw=Math.atan2(aim[1]-q[1],aim[0]-q[0]);
    if(r<.9&&j)yaw=heading;
    if(j===times[k]*30){
      // Look towards the next instruction before reaching its keyframe.
      // A direct seek and continuous playback must give the same view.
      const delta=ad(yaw,heading), window=Math.min(14,j,Math.ceil(Math.abs(delta)*7+Math.abs(near-down)*6));
      for(let m=1;m<=window;m++){
        const weight=sm(window,0,m);
        p.heading[j-m]+=delta*weight;
        p.glance[j-m]=L(p.glance[j-m],near,weight);
      }
      heading+=delta;down=near;
    }else{
      heading+=Math.max(-.12,Math.min(.12,ad(yaw,heading)*.19));
      down+=(near-down)*.23;
    }
    p.heading.push(heading);p.glance.push(down);p.loft.push(0);
  }
}
// Auto-generated endpoints are ordinary positions. A viewer always replays the
// saved coordinates, even if the model is unavailable or has since changed.
function identifyEdits(a){
  for(const [k,f] of a.steps.entries()){
    if(!f.fixed)f.fixed=k?f.p.flatMap((q,i)=>distance(q,a.steps[k-1].p[i])>.001?[i]:[]):[];
  }
}
function defendingHome(a,k){
  // A free ball keeps the direction of the last possession. On a turnover the
  // defending team contests this pass, then attacks on the next move.
  for(let j=k-1;j>=0;j--){
    const b=a.steps[j].b;
    if(Number.isInteger(b))return b>=11;
  }
  if(Number.isInteger(a.base?.b))return a.base.b>=11;
  const to=a.steps[k].b;
  return Number.isInteger(to)&&to>=11;
}
function coordinate(a,first=0,last=a.steps.length-1){
  identifyEdits(a);
  for(let k=first;k<=last;k++){
    const f=a.steps[k],prev=k?a.steps[k-1]:a.base;
    if(!prev)continue;
    if(a.linked){
      const home=defendingHome(a,k),base=a.formations.flatMap(positions),press=pressOf(a);
      f.p=teamMotion.advance(prev,f,home,base,press);
      // The start is a layout, not a run: the side without the ball takes its
      // defending shape at once (the press already on, or the block already set),
      // instead of covering only one step's distance from the formation.
      if(!k){
        const keep=[...new Set([...f.fixed,...Array.from({length:11},(_,i)=>home?i+11:i)])];
        for(let n=0;n<8;n++)f.p=teamMotion.advance({p:f.p,b:f.b,d:f.d},{...f,fixed:keep},home,base,press);
        f.p=teamMotion.onside(f,home);
      }
    }
    else f.p=f.p.map((q,i)=>f.fixed.includes(i)||i===f.b?q:prev.p[i].slice());
  }
}
$('linked').onclick=()=>change(()=>{
  board.linked=!board.linked;
  coordinate(board);
});
function compile(rebuild=false) {
  const frames=board.steps;
  times=[0];
  for(let k=1;k<frames.length;k++)times.push(times[k-1]+frames[k].d);
  N=Math.max(2,Math.round(times.at(-1)*30)+1);
  const contacts=frames.map((_,i)=>ballAt(i));
  P=board.nums.map((num,i)=>({i,num,name:board.names[i]||' ',team:i<11?'A':'D',gk:i%11===0,
    pos:[],est:Array(N).fill(false),kicks:[]}));
  ballS=[];
  const tangent=frames.map((_,j)=>P.map(p=>velocityAt(frames,j,p.i)));
  for(let k=0;k<frames.length;k++){
    const a=frames[k], b=frames[k+1]||a, count=frames.length===1?1:(times[k+1]-times[k])*30;
    if(frames.length>1&&a===b)break;
    // A pass is struck, not rolled for the whole step: the passer keeps the ball, then
    // plays it at a realistic pace (about 10 m/s for a short ball, 20 m/s for a long
    // one) so it arrives as the step ends. Long balls are lifted over the players.
    const travel=(()=>{
      if(a.b===b.b||frames.length===1)return null;
      const from=contacts[k],to=contacts[k+1]||contacts[k],len=distance(from,to),d=frames[k+1]?frames[k+1].d:0;
      const lofted=len>30,speed=Math.min(24,8+.3*len)*(lofted?.8:1);
      const flight=Number.isInteger(a.b)?Math.min(d,Math.max(.25,len/speed)):d;
      return {len,lofted,hold:d?1-flight/d:0,height:lofted?Math.min(11,2+(len-30)*.28):0};
    })();
    if(a.b!==b.b){
      if(Number.isInteger(a.b))P[a.b].kicks.push({k:'pass',t:times[k]+(travel?travel.hold*(times[k+1]-times[k]):0),f:'R',s:'push'});
      if(Number.isInteger(b.b))P[b.b].kicks.push({k:'recv',t:times[k+1],f:'R',skip:!!frames[k+2]&&frames[k+2].b!==b.b});
    }
    // Slightly different arrival timing for nearby players and delayed cover.
    const target=Array.isArray(b.b)?b.b:b.p[b.b];
    // Runners near full speed keep their timing: the stagger would push them past a sprint.
    const timing=P.map(p=>!board.linked||p.i===a.b||p.i===b.b||b.fixed?.includes(p.i)?0:
      Math.min(.15,Math.max(-.12,(distance(a.p[p.i],target)-12)/150))
      *Math.max(0,Math.min(1,(6-distance(a.p[p.i],b.p[p.i])/b.d)/3)));
    const dt=frames[k+1]?frames[k+1].d:0, held=Number.isInteger(a.b)&&a.b===b.b;
    // The carrier keeps the ball at the same offset from his feet while he dribbles.
    const offset=f=>{const c=f===a?contacts[k]:contacts[k+1]||contacts[k],q=f.p[a.b];return [c[0]-q[0],c[1]-q[1]]};
    const grip=held&&[offset(a),offset(b)];
    let kickAt=contacts[k];
    for(let j=k?1:0;j<=count;j++){
      const u=j/count, bump=16*u*u*(1-u)*(1-u);
      for(const p of P){
        // The bump has no slope at either end, so the stagger never breaks the
        // smooth hand-over from one step to the next.
        const progress=u-timing[p.i]*bump,va=tangent[k][p.i],vb=(tangent[k+1]||tangent[k])[p.i];
        // Standing at both ends: speed up, run, slow down. The plain cubic would peak
        // at 1.5 times the average speed; this caps it at 1.33.
        p.pos.push(va[0]||va[1]||vb[0]||vb[1]?hermite(a.p[p.i],b.p[p.i],va,vb,dt,progress):lerp2(a.p[p.i],b.p[p.i],ramp(progress)));
      }
      if(held){
        const c=P[a.b].pos.at(-1),o=lerp2(grip[0],grip[1],sm(0,1,u));
        ballS.push([c[0]+o[0],.11,c[1]+o[1]]);
      }else if(travel&&Number.isInteger(a.b)&&u<travel.hold){
        // Still at the passer's feet, moving with him until the moment he plays it.
        const c=P[a.b].pos.at(-1),o=offset(a);
        ballS.push([c[0]+o[0],.11,c[1]+o[1]]);
      }else{
        // In flight: from where it was struck to the receiver. Along the ground it
        // slows a little as it rolls; in the air it keeps its pace and follows an arc.
        const s0=travel?travel.hold:0,s=s0<1?(u-s0)/(1-s0):1;
        const start=travel&&Number.isInteger(a.b)&&s0>0?kickAt:contacts[k];
        const e=travel?.lofted?s:1-Math.pow(1-s,1.35);
        const [x,z]=lerp2(start,contacts[k+1]||contacts[k],e);
        ballS.push([x,.11+(travel?.height||0)*4*s*(1-s),z]);
      }
      if(travel&&Number.isInteger(a.b)&&u<travel.hold)kickAt=[ballS.at(-1)[0],ballS.at(-1)[2]];
    }
  }
  BSH=ballS;
  for(const p of P){prepareMovement(p);prepareGaze(p)}
  prepareSpin();
  if(rebuild&&R)buildFigures();
  $('seek').max=times.at(-1)||1;
  $('play').disabled=$('seek').disabled=frames.length===1;
}

// Velocity through keyframe j: zero at the start and end of the play, when a player
// turns back, or when either neighbouring step barely moves him. Otherwise the
// centred difference, capped so the curve never overshoots the keyframes.
function velocityAt(frames,j,i){
  const a=frames[j-1],b=frames[j+1],q=frames[j].p[i];
  if(!a||!b)return [0,0];
  const d1=[q[0]-a.p[i][0],q[1]-a.p[i][1]],d2=[b.p[i][0]-q[0],b.p[i][1]-q[1]];
  const n1=Math.hypot(...d1),n2=Math.hypot(...d2);
  if(n1<.3||n2<.3||d1[0]*d2[0]+d1[1]*d2[1]<=0)return [0,0];
  const span=frames[j].d+b.d,v=[(d1[0]+d2[0])/span,(d1[1]+d2[1])/span];
  const cap=1.5*Math.min(n1/frames[j].d,n2/b.d),m=Math.hypot(...v);
  return m>cap?v.map(x=>x*cap/m):v;
}
function ramp(u,r=.25){
  const top=1/(1-r);
  return u<r?top*u*u/(2*r):u>1-r?1-top*(1-u)*(1-u)/(2*r):top*(u-r/2);
}
function hermite(a,b,va,vb,dt,s){
  const s2=s*s,s3=s2*s,h00=2*s3-3*s2+1,h10=s3-2*s2+s,h01=3*s2-2*s3,h11=s3-s2;
  return [0,1].map(d=>h00*a[d]+h10*dt*va[d]+h01*b[d]+h11*dt*vb[d]);
}
// Average speed over step k above this asks more than a sprinter can give.
const SPRINT=8;
function fastest(k){
  if(!k)return null;
  const a=board.steps[k-1],b=board.steps[k];
  let best=null;
  b.p.forEach((q,i)=>{const v=distance(a.p[i],q)/b.d;if(v>SPRINT&&(!best||v>best.v))best={i,v}});
  return best;
}

// Board coordinates include a 4 m margin around the touchlines.
function drawField(f) {
  const g=ctx, w=field.clientWidth,h=field.clientHeight, dpr=Math.min(devicePixelRatio||1,3);
  if(!w||!h)return;
  if(field.width!==Math.round(w*dpr)||field.height!==Math.round(h*dpr)){
    field.width=Math.round(w*dpr);field.height=Math.round(h*dpr);
  }
  const s=w/113, r=Math.max(9.5,Math.min(16,w*.023));
  const px=([x,y])=>[(x+4)*s,(y+4)*s];
  g.setTransform(dpr,0,0,dpr,0,0);
  const {line,circle}=grass(g,w,h,s);
  const players=P.map(p=>sample(p.pos,f)), yaw=S.yaw;
  // On screen, icons that would sit on top of each other (a tight marker on his man)
  // are eased apart so both numbers stay readable. Positions on the pitch are unchanged.
  const shown=players.map(px);
  for(let it=0;it<4;it++)for(let i=0;i<22;i++)for(let j=i+1;j<22;j++){
    const a=shown[i],b=shown[j],dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy),want=r*1.45;
    if(d>=want)continue;
    const ux=d>.01?dx/d:1,uy=d>.01?dy/d:0,push=(want-d)/2;
    a[0]-=ux*push;a[1]-=uy*push;b[0]+=ux*push;b[1]+=uy*push;
  }
  // Never more than a little way from where the player really is.
  players.forEach((q,i)=>{const t=px(q),dx=shown[i][0]-t[0],dy=shown[i][1]-t[1],d=Math.hypot(dx,dy),cap=r*.5;
    if(d>cap)shown[i]=[t[0]+dx/d*cap,t[1]+dy/d*cap]});
  const me=shown[S.sel];
  const cone=g.createRadialGradient(...me,0,...me,28*s);
  cone.addColorStop(0,'#fff89d66');cone.addColorStop(1,'#fff89d00');
  g.fillStyle=cone;g.beginPath();g.moveTo(...me);g.arc(...me,28*s,yaw-S.hfov/2,yaw+S.hfov/2);g.fill();
  function arrow(start,end,color,pad){
    const [x,z]=px(start),[a,b]=px(end),len=Math.hypot(a-x,b-z)-pad;
    if(len<5)return;
    g.save();g.translate(x,z);g.rotate(Math.atan2(b-z,a-x));
    g.strokeStyle=g.fillStyle=color;g.lineWidth=1.8;g.setLineDash([4,4]);line([0,0],[len,0]);
    g.beginPath();g.moveTo(len+1,0);g.lineTo(len-6,-4);g.lineTo(len-6,4);g.fill();g.restore();
  }
  const prev=board.steps[step-1], current=board.steps[step];
  const still=Math.abs(S.t-times[step])<.01;
  // A short fading trail behind each runner while the play moves.
  if(!still){
    g.save();g.lineCap='round';g.setLineDash([]);
    for(const p of P){
      let back=px(sample(p.pos,f));
      for(let k=3;k<=48;k+=3){
        const q=px(sample(p.pos,Math.max(0,f-k)));
        if(Math.hypot(q[0]-back[0],q[1]-back[1])>.6){
          g.strokeStyle=(p.i<11?'rgba(83,235,187,':'rgba(255,150,110,')+(.7*(1-k/51)).toFixed(3)+')';
          g.lineWidth=Math.max(2,r*.5*(1-k/60));g.beginPath();g.moveTo(...back);g.lineTo(...q);g.stroke();
        }
        back=q;
      }
    }
    g.restore();
  }
  if(!playing&&!viewer&&still&&prev){
    current.p.forEach((q,i)=>arrow(prev.p[i],q,distance(prev.p[i],q)/current.d>SPRINT?'#ff5d5d':i<11?'#94ffe0bb':'#ffc6a6a0',r+3));
    if(prev.b!==current.b)arrow(ballAt(step-1),ballAt(step),'#fff6a5',r+3);
  }
  function marker(q,i){
    const [x,y]=shown[i],chosen=i===S.sel;
    g.lineWidth=2;
    if(chosen)circle([x,y],r+4,'#153528','#fff09b');
    g.lineWidth=1.5;
    circle([x,y],r,i<11?'#53ebbb':'#ff966e','#112d25');
    g.textAlign='center';g.textBaseline='middle';
    g.font='800 '+Math.round(r*1.05)+'px system-ui';g.fillStyle='#091b16';
    g.fillText(board.nums[i],x,y);
    if(board.names[i]&&(w>500||chosen)){
      const name=Array.from(board.names[i]).slice(0,5).join('');
      g.font='650 11px system-ui';g.fillStyle='white';g.strokeStyle='#0c2e25';g.lineWidth=3;
      const ny=y>h-r-17?y-r-11:y+r+11,nx=Math.max(30,Math.min(w-30,x));
      g.strokeText(name,nx,ny);g.fillText(name,nx,ny);
    }
  }
  // Who has the ball right now: the holder at a step, the dribbler between two steps
  // with the same holder, nobody while a pass or a loose ball travels.
  const nxt=board.steps[step+1];
  const holder=Number.isInteger(current.b)&&(still||!nxt||nxt.b===current.b)?current.b:null;
  if(holder!==null&&!(gesture?.moved&&gesture.slot===-1)){
    // A halo in the holder's team colour, under the markers.
    const [x,y]=shown[holder],mine=holder<11;
    g.save();g.shadowColor=mine?'#53ebbb':'#ff966e';g.shadowBlur=16;g.lineWidth=3.2;
    circle([x,y],r+6.5,mine?'#53ebbb33':'#ff966e33',mine?'#c9fff0':'#ffd9c9');g.restore();
  }
  players.forEach((q,i)=>{if(i!==S.sel)marker(q,i)});
  marker(players[S.sel],S.sel);
  const target=cue(step,S.sel)[0];
  if(Array.isArray(target)){
    const [x,y]=px(target);
    g.lineWidth=2;circle([x,y],9,'#0a141166','#ffe77e');
    circle([x,y],3,'#ffe77e');
  }
  const br=Math.max(7,r*.68);
  // Interpolate the icon between its offset contact points too. This keeps
  // the ball draggable on top of a player without a jump at either end.
  function icon(frame,at=frame.p[frame.b]){
    if(Array.isArray(frame.b))return px(frame.b);
    const [x,y]=px(at);
    return [x+(r+br*.6)*(x>w-3*r?-1:1),y+(y<2*r?1:-1)*r*.84];
  }
  const next=board.steps[step+1], u=next?(S.t-times[step])/next.d:0;
  let q=next?lerp2(icon(current),icon(next),u):icon(current);
  if(next&&Number.isInteger(current.b)&&current.b===next.b){
    // While dribbling the icon rides with the carrier as he curves.
    const carrier=shown[current.b],a=icon(current),b=icon(next),pa=px(current.p[current.b]),pb=px(next.p[current.b]);
    const o=lerp2([a[0]-pa[0],a[1]-pa[1]],[b[0]-pb[0],b[1]-pb[1]],sm(0,1,u));
    q=[carrier[0]+o[0],carrier[1]+o[1]];
  }
  // A ball at rest with its holder moves with the holder's icon.
  if(still&&Number.isInteger(current.b)){const t=px(players[current.b]);q=[q[0]+shown[current.b][0]-t[0],q[1]+shown[current.b][1]-t[1]]}
  hit={q,players:shown,r,br,s};
  const drag=gesture?.moved&&gesture.slot===-1?gesture:null;
  if(drag){
    // Dragging the ball: it is drawn where it will be dropped, larger and lifted clear
    // of the finger, with a line back to where it came from and the receiver ringed.
    const to=Number.isInteger(current.b)?current.b:null;
    g.save();g.setLineDash([5,5]);g.lineWidth=2;g.strokeStyle='#fff6a5';
    line(drag.from,drag.drop);g.restore();
    circle(drag.from,br*.55,'#ffffff55');
    if(to!==null){
      // The receiver comes to the front, above a marker standing on him.
      const [x,y]=shown[to];
      g.save();g.lineWidth=3;g.shadowColor='#fff6a5';g.shadowBlur=14;
      circle([x,y],r+7,'#fff6a522','#fff6a5');g.restore();
      marker(players[to],to);
      g.font='800 12px system-ui';g.textAlign='center';g.textBaseline='middle';
      const label='パス → '+board.nums[to],ly=y-r-19<12?y+r+19:y-r-19,lx=Math.max(36,Math.min(w-36,x));
      g.fillStyle='#fff6a5';g.strokeStyle='#0c2e25';g.lineWidth=4;g.strokeText(label,lx,ly);g.fillText(label,lx,ly);
    }
    if(drag.lift){
      // A short stem from the finger shows which point the ball follows.
      g.save();g.strokeStyle='#ffffffaa';g.lineWidth=1.5;line(drag.finger,[drag.drop[0],drag.drop[1]+br*.8]);g.restore();
    }
  }
  // Over a receiver the ball snaps beside him, so his number stays readable.
  const bq=drag?(Number.isInteger(current.b)?icon(current):drag.drop):q,bb=drag?br*1.45:br;
  g.save();
  if(drag){g.shadowColor='#000a';g.shadowBlur=10;g.shadowOffsetY=4}
  g.lineWidth=drag?2.4:1.6;
  circle(bq,bb,'white',drag?'#ffe24d':'#12251d');g.restore();
  circle(bq,bb*.4,'#142822');
  for(let j=0;j<5;j++){
    const a=j*2*Math.PI/5;
    circle([bq[0]+.82*bb*Math.cos(a),bq[1]+.82*bb*Math.sin(a)],bb*.19,'#142822');
  }
  possession(g,w,h,s,[...shown,bq],r,drag?(Number.isInteger(current.b)?current.b:null):holder,drag?null:nxt&&!still&&nxt.b!==current.b?[current.b,nxt.b]:null);
}
// The pill at the top of the pitch says in words who has the ball, and for which side.
function possession(g,w,h,s,icons,r,holder,pass){
  const who=i=>(i<11?'自チーム ':'相手 ')+board.nums[i]+'番'+(board.names[i]?' '+Array.from(board.names[i]).slice(0,6).join(''):'');
  let text,color;
  if(holder!==null){text='ボール：'+who(holder);color=holder<11?'#53ebbb':'#ff966e'}
  else if(pass&&Number.isInteger(pass[0])&&Number.isInteger(pass[1]))
    {text='パス中：'+who(pass[0])+' → '+(pass[0]<11===pass[1]<11?'':(pass[1]<11?'自チーム ':'相手 '))+board.nums[pass[1]]+'番';color='#fff6a5'}
  else{text='ボール：どちらも持っていない';color='#d8e6e0'}
  const size=Math.max(11,Math.min(14,w*.026));
  g.save();g.font='750 '+size+'px system-ui';
  const tw=g.measureText(text).width,pw=tw+size*2.4,ph=size*2,x=w/2-pw/2;
  // Top edge by default; the bottom edge when a player or the ball is under the top spot.
  const covers=y=>icons.some(([a,b])=>a>x-r&&a<x+pw+r&&b>y-r&&b<y+ph+r);
  let y=s+3;if(covers(y)&&!covers(h-s-3-ph))y=h-s-3-ph;
  g.fillStyle='#0b231ccc';g.strokeStyle=color;g.lineWidth=1.5;
  g.beginPath();g.roundRect(x,y,pw,ph,ph/2);g.fill();g.stroke();
  g.fillStyle=color;g.beginPath();g.arc(x+size*.95,y+ph/2,size*.38,0,7);g.fill();
  g.fillStyle='white';g.textAlign='left';g.textBaseline='middle';g.fillText(text,x+size*1.6,y+ph/2+.5);
  g.restore();
  field.setAttribute('aria-description',text);
}
let hit;
function render(){
  const f=clamp(S.t*30,N-1);
  S.yaw=gaze(P[S.sel],f).yaw;
  if(R&&c3.clientWidth)draw3D(f);
  drawField(f);
  $('time').value=S.t.toFixed(1)+' / '+times.at(-1).toFixed(1)+'秒';
  $('seek').value=S.t;
}
function options(el,entries,value){
  el.replaceChildren(...entries.map(([v,t])=>new Option(t,v)));
  el.value=value;
}
let picking=false;
function syncCue(){
  picking=false;
  field.style.cursor='';
  if(viewer)$('fieldTip').textContent='選手をタップして目線を切り替え';
  const [target,note]=cue(step,S.sel);
  $('target').value=Array.isArray(target)?-5:target;
  $('focusLabel').textContent='視線　'+$('target').selectedOptions[0].text;
  $('cue').value=note;
  $('cueHeading').textContent=board.nums[S.sel]+'番への指示';
  $('message').textContent=note||'全体の動きと自分の位置を確認しよう。';
  $('seconds').value=board.steps[step].d;
  $('seconds').disabled=step===0;
  $('remove').disabled=step===0;
  $('add').disabled=board.steps.length>=MAX;
  for(const [k,row] of Array.from($('frames').children).entries()){
    row.classList.toggle('current',k===step);
    row.querySelector('.jump').setAttribute('aria-current',k===step);
  }
  const active=$('frames').children[step],strip=$('frames');
  if(active){
    for(const axis of ['Left','Top']){
      const size=axis==='Left'?'Width':'Height', start=active['offset'+axis];
      const end=start+active['offset'+size]-strip['client'+size];
      strip['scroll'+axis]=Math.max(end,Math.min(start,strip['scroll'+axis]));
    }
  }
  updateTip();
}
function updateTip(){
  const last=step===board.steps.length-1;
  const preview=document.body.classList.contains('preview');
  if(!viewer&&!picking)$('fieldTip').textContent=step===0?'選手とボールを最初の位置にドラッグ':'動き '+step+'　選手やボールを移動先にドラッグ';
  $('add').hidden=preview;
  $('tip').textContent=preview?'背番号を選んで、見る場所や動き方を伝えましょう。':
    step===0&&last?'最初の位置を決めたら「動きを追加」を押します。':
    !last?'場面を選んで配置を直せます。動きを追加すると、この場面の次に入ります。':
    changedPlayers(step)||ballMoved(step)?'▶ で全員の動きを確認できます。':
    '次の位置に選手を動かします。パスはボールを味方に重ねます。';
  if(board.linked&&!preview&&last){
    if(!step)$('tip').textContent='最初の位置を決めて「動きを追加」。次はボールを動かすだけで両チームが連動します。';
    else if(!ballMoved(step))$('tip').textContent='ボールを動かすと全員が連動します。パスは味方に重ねます。';
    else $('tip').textContent='連動した選手もドラッグで調整できます。▶ で動きを確認しましょう。';
  }
  if(!preview&&board.steps.length>=MAX)$('tip').textContent='動きはここまでです。▶ で確認しましょう。';
  const rush=!viewer&&!preview&&fastest(step);
  if(rush){
    $('tip').textContent=(rush.i<11?'':'相手')+board.nums[rush.i]+'番が秒速'+rush.v.toFixed(0)+
      'mで走る配置です（一流選手の全力でも約10m）。この動きの時間を延ばすか、距離を縮めましょう。';
    // One tap: the shortest step time in which that run is a hard but real sprint.
    const run=distance(board.steps[step-1].p[rush.i],board.steps[step].p[rush.i]);
    const fit=seconds.find(n=>n>board.steps[step].d&&run/n<=7)||seconds.at(-1);
    if(fit>board.steps[step].d){
      const fix=document.createElement('button');
      fix.className='tipFix';fix.textContent='時間を'+fit+'秒に延ばす';
      fix.onclick=()=>change(()=>{board.steps[step].d=fit;if(board.linked)coordinate(board,step)});
      $('tip').append(' ',fix);
    }
  }
  $('tip').classList.toggle('warn',!!rush);
  if(step)$('frames').children[step].querySelector('small').textContent=stepDescription(step);
}
function changedPlayers(k){
  return board.steps[k].p.filter((q,i)=>distance(q,board.steps[k-1].p[i])>.01).length;
}
function ballMoved(k){
  const prev=board.steps[k-1].b,next=board.steps[k].b;
  return Array.isArray(prev)&&Array.isArray(next)?distance(prev,next)>.01:prev!==next;
}
function stepDescription(k){
  if(!k)return '最初の配置';
  const count=changedPlayers(k),from=board.steps[k-1].b,to=board.steps[k].b;
  const number=i=>(i<11?'':'相手')+board.nums[i]+'番';
  const text=ballMoved(k)&&Number.isInteger(from)&&Number.isInteger(to)?number(from)+' → '+number(to):
    count?count+'人が移動':ballMoved(k)?'ボールを移動':'移動先を決める';
  return fastest(k)&&!viewer?text+'　⚠ 速すぎ':text;
}
function installSteps(){
  $('frames').replaceChildren(...board.steps.map((f,k)=>{
    const row=element('div','frame');
    const jump=element('button','jump');
    const name=k?'動き '+k:'スタート';
    const info=element('span','');
    info.append(element('b','',name),element('small','',stepDescription(k)));
    jump.append(element('i','',k?String(k):'⚑'),info);
    jump.onclick=()=>{stop();seek(times[k])};
    row.append(jump);
    if(k&&!viewer)row.append(more(name,()=>{
      stop();seek(times[k]);$('stepTitle').textContent=name;show('stepOptions');
    }));
    return row;
  }));
}
function choose(i){
  S.sel=i; S.head=S.pitch=0;
  $('player').value=i;
  options($('target'),[[-1,'ボール'],[-4,'ピッチで地点を指定'],[-5,'指定した地点'],[-2,'相手ゴール'],[-3,'自陣ゴール'],
    ...P.filter(p=>p.i!==i).map(p=>[p.i,label(p.i)])],-1);
  $('target').options[2].hidden=true;
  syncCue();render();
}
function seek(t){
  S.t=clamp(t,times.at(-1));
  const k=times.findLastIndex(time=>time<=S.t);
  if(k!==step){step=k;syncCue()}
  render();
}
function stop(){
  playing=false;
  cancelAnimationFrame(timerFrame);
  $('play').textContent='▶';$('play').setAttribute('aria-label','再生');
}
let timerFrame;
function tick(now){
  if(!playing)return;
  const t=S.t+(now-last)/1000*Number($('speed').value);
  last=now;
  if(t>=times.at(-1))stop();
  seek(t);
  if(playing)timerFrame=requestAnimationFrame(tick);
}
$('play').onclick=()=>{
  if(playing){stop();render();return}
  if(S.t>=times.at(-1))seek(0);
  playing=true;last=performance.now();timerFrame=requestAnimationFrame(tick);
  $('play').textContent='Ⅱ';$('play').setAttribute('aria-label','一時停止');
};
$('start').onclick=()=>{stop();seek(0)};
$('seek').oninput=e=>{stop();seek(+e.target.value)};
$('player').onchange=e=>choose(+e.target.value);
$('center').onclick=()=>{S.head=S.pitch=0;render()};
$('expand').onclick=()=>{
  const full=document.body.classList.toggle('large');
  $('expand').setAttribute('aria-label',full?'全体に戻る':'選手目線を拡大');
  $('expand').setAttribute('aria-pressed',full);
  $('expand').querySelector('svg path').setAttribute('d',full?'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6');
  window.scrollTo(0,0);
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.body.classList.contains('large')&&!document.querySelector('dialog[open]'))$('expand').click();
});
c3.onpointerdown=e=>{
  if(!e.isPrimary)return;
  c3.setPointerCapture(e.pointerId);
  const {head,pitch}=S;
  c3.onpointermove=m=>{
    if(m.pointerId!==e.pointerId)return;
    S.head=head+(m.clientX-e.clientX)*3.6/c3.clientWidth;
    S.pitch=Math.max(-1.2,Math.min(.85,pitch+(m.clientY-e.clientY)*2/c3.clientHeight));render();
  };
};
c3.onlostpointercapture=()=>c3.onpointermove=null;

const draftKey='pe-board:draft', libraryKey='pe-board:saved';
function read(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}
}
function write(key,data){
  try{localStorage.setItem(key,JSON.stringify(data));return true}
  catch{return false}
}
let saveFailed=false;
const newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9);
function draft(){
  if(viewer)return;
  const items=read(libraryKey,{});
  savedId??=newId();
  items[savedId]={...board,updated:Date.now()};
  saveFailed=!write(libraryKey,items);
  $('status').classList.toggle('error',saveFailed);
  $('status').textContent=saveFailed?'保存できません。共有からファイル保存をお試しください。':'✓ 自動保存済み';
}
function canLeave(){
  if(!saveFailed)return true;
  draft();
  return !saveFailed||confirm('この端末に保存できないため、変更が失われます。一覧に戻りますか？');
}
function snapshot(){return {board:clone(board),step,sel:S.sel}}
function remember(state=snapshot()){
  undo.push(state);
  if(undo.length>40)undo.shift();
  $('undo').disabled=false;
}
function refresh(rebuild=false){
  stop();
  compile(rebuild);
  S.t=times[step];
  document.title=(board.title||'作戦ボード')+' | Player Eye';
  $('title').value=board.title;$('teamTitle').textContent=board.title.trim()||'無題の作戦';
  $('linked').setAttribute('aria-checked',!!board.linked);
  $('home').textContent='自 '+board.formations[0];
  $('away').textContent='相手 '+board.formations[1];
  options($('player'),P.map(p=>[p.i,label(p.i)]),S.sel);
  installSteps();
  $('undo').disabled=undo.length===0;
  choose(S.sel);
}
function openBoard(a,id=null,i=10,k=0){
  board=clone(validate(a));delete board.updated;
  savedId=id;saveFailed=false;
  document.body.classList.remove('listing','preview','large');
  $('toPitch').setAttribute('aria-pressed',true);
  $('toEye').setAttribute('aria-pressed',false);
  $('status').classList.remove('error');
  $('status').textContent=id?'✓ 保存済み':'編集すると自動保存';
  step=board.steps[k]?k:0;S.sel=board.nums[i]?i:10;
  undo=[];refresh(true);
  if(viewer)ensure3D();
  window.scrollTo(0,0);
}
let engineStarted=false;
function ensure3D(){
  if(!engineStarted){
    engineStarted=true;
    if(window.THREE)init3D();
    if(R){
      prepareSpin();buildFigures();loadGLB();$('loading').hidden=true;
    }else $('loading').textContent='3Dを読み込めません。WebGLと通信環境をご確認ください。';
  }
  size3D();render();
}
function switchView(preview){
  document.body.classList.toggle('preview',preview);
  $('toPitch').setAttribute('aria-pressed',!preview);
  $('toEye').setAttribute('aria-pressed',preview);
  syncCue();
  if(preview)ensure3D();else render();
}
$('toEye').onclick=()=>switchView(true);
$('toPitch').onclick=()=>switchView(false);
function change(fn,rebuild=false){
  if(viewer)return;
  remember();fn();refresh(rebuild);draft();
}
$('undo').onclick=()=>{
  if(!undo.length)return;
  const state=undo.pop();
  board=state.board;step=state.step;S.sel=state.sel;
  refresh(true);draft();
};
function editText(input,update){
  let started=false;
  input.onfocus=()=>{stop();started=false};
  input.oninput=()=>{
    if(!started){remember();started=true}
    update(input.value);draft();
  };
}
editText($('title'),value=>{board.title=value;document.title=(value||'作戦ボード')+' | Player Eye'});
$('title').addEventListener('focus',()=>{if(/^新しい作戦( [0-9]+)?$/.test(board.title))$('title').select()});
editText($('cue'),value=>board.steps[step].cues[S.sel]=[cue(step,S.sel)[0],value]);
$('target').onchange=e=>{
  if(+e.target.value===-4){
    stop();
    if(document.body.classList.contains('large'))$('expand').click();
    switchView(false);picking=true;field.style.cursor='crosshair';
    $('fieldTip').textContent='見る場所をピッチ上でタップしてください';
    field.scrollIntoView({block:'nearest'});
    notify('ピッチ上で見る場所をタップ');
  }else change(()=>board.steps[step].cues[S.sel]=[+e.target.value,cue(step,S.sel)[1]]);
};
$('seconds').onchange=e=>{$('stepOptions').close();change(()=>{board.steps[step].d=+e.target.value;if(board.linked)coordinate(board,step)})};
$('add').onclick=()=>change(()=>{
  const next=clone(board.steps[step]);
  next.cues={};next.fixed=[];
  board.steps.splice(++step,0,next);
  if(board.linked)coordinate(board,step);
});
$('remove').onclick=()=>{$('stepOptions').close();change(()=>{board.steps.splice(step--,1);if(board.linked)coordinate(board,step+1)})};
function local(e){
  const rect=field.getBoundingClientRect();
  return [e.clientX-rect.left,e.clientY-rect.top];
}
field.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||!hit)return;
  const at=local(e), d=hit.players.map(q=>distance(q,at)),closest=Math.min(...d);
  if(picking&&!viewer){
    const target=point(at[0]/hit.s-4,at[1]/hit.s-4);
    change(()=>board.steps[step].cues[S.sel]=[target,cue(step,S.sel)[1]]);
    switchView(true);notify('視線の目標を設定しました');
    return;
  }
  const ball=!viewer&&distance(hit.q,at)<Math.max(13,hit.br+4)&&distance(hit.q,at)<closest;
  if(!ball&&closest>Math.max(17,hit.r+4))return;
  const slot=ball?-1:d.indexOf(closest);
  if(!ball)choose(slot);
  if(viewer)return;
  stop();
  field.setPointerCapture(e.pointerId);
  // On a touch screen the finger covers the ball, so the ball rides above it.
  const lift=slot===-1&&e.pointerType!=='mouse'?Math.max(34,hit.br*3.2):0;
  gesture={at,slot,before:snapshot(),moved:false,lift,from:hit.q,grab:[hit.q[0]-at[0],hit.q[1]-at[1]]};
  if(slot===-1)field.style.cursor='grabbing';
};
// Touch screens can send 120 moves a second; recompute the team at most once per frame.
field.onpointermove=e=>{
  if(!gesture||!e.isPrimary)return;
  gesture.pending=local(e);
  if(!gesture.raf)gesture.raf=requestAnimationFrame(()=>{if(gesture){gesture.raf=0;dragTo()}});
};
function dragTo(){
  if(!gesture?.pending)return;
  const {at,slot,before}=gesture, q=gesture.pending;gesture.pending=null;
  if(!gesture.moved&&distance(at,q)<3)return;
  if(!gesture.moved){
    identifyEdits(board);
    if(!step&&!board.base)board.base=clone({p:board.steps[0].p,b:board.steps[0].b});
    gesture.moved=true;
  }
  const frame=board.steps[step],originalPose=before.board.steps[step];
  // A receiver must not flee the pointer as its teammates react.
  frame.p=originalPose.p.map(p=>p.slice());
  if(slot===-1){
    // The drop point: where the ball is drawn, not the fingertip under it.
    const k=Math.min(1,distance(at,q)/12);
    gesture.finger=q;
    gesture.drop=[q[0]+gesture.grab[0]*(1-k),q[1]+gesture.grab[1]*(1-k)-gesture.lift*k];
    const pos=point(gesture.drop[0]/hit.s-4,gesture.drop[1]/hit.s-4);
    // A pass goes to a team-mate in reach before an opponent marking him tightly;
    // an opponent takes it only when no team-mate of the passer is under the ball.
    const passer=originalPose.b,reach=(hit.r+3)/hit.s;
    const ds=frame.p.map(p=>distance(pos,p)),near=ds.map((d,i)=>[d,i]).filter(([d])=>d<reach).sort((a,b)=>a[0]-b[0]);
    const mate=Number.isInteger(passer)?near.find(([,i])=>(i<11)===(passer<11)):null;
    frame.b=mate?mate[1]:near.length?near[0][1]:pos;
  }else{
    if(!frame.fixed.includes(slot))frame.fixed.push(slot);
    const [x,y]=originalPose.p[slot];
    frame.p[slot]=point(x+(q[0]-at[0])/hit.s,y+(q[1]-at[1])/hit.s);
  }
  if(board.linked)coordinate(board,step,step);
  // Edit the selected pose only. Rebuild the 30 Hz tracks once on release.
  S.t=times[step];
  const f=Math.round(S.t*30), [x,z]=ballAt(step);
  ballS[f]=[x,.11,z];
  for(const p of P)p.pos[f]=frame.p[p.i];
  drawField(f);
}
field.onlostpointercapture=()=>{
  field.style.cursor='';
  // Clear the gesture first so the redraw shows the ball back in its normal place.
  // Apply the last move that was still waiting for a frame.
  if(gesture?.raf){cancelAnimationFrame(gesture.raf);gesture.raf=0}
  dragTo();
  const done=gesture;gesture=null;
  if(done?.moved){
    remember(done.before);
    if(board.linked)coordinate(board,step+1);
    compile();installSteps();syncCue();render();draft();
  }
};
function show(id){stop();$(id).showModal()}
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close();
$('help').onclick=()=>show('guide');
function roster(){
  $('numbers').open=false;
  for(let i=0;i<2;i++)options($('formation'+i),forms.map(f=>[f,f]),board.formations[i]);
  for(let i=0;i<2;i++)options($('press'+i),policies,pressOf(board)[i]);
  $('rows').replaceChildren();
  for(let i=0;i<11;i++){
    const row=document.createElement('div');row.className='rosterRow';
    for(const slot of [i,null,i+11]){
      const input=document.createElement('input');
      if(slot===null){
        input.id='name'+i;input.maxLength=20;input.value=board.names[i];input.placeholder=i?'選手名':'GK';
        input.setAttribute('aria-label',(i+1)+'人目の名前');
      }else{
        input.id='num'+slot;input.type='number';input.required=true;input.min=1;input.max=99;
        input.inputMode='numeric';input.value=board.nums[slot];
        input.setAttribute('aria-label',(slot<11?'自チーム':'相手')+(i+1)+'人目の背番号');
      }
      row.append(input);
    }
    $('rows').append(row);
  }
  $('rosterError').textContent='';
  show('roster');
}
$('setup').onclick=roster;
$('members').addEventListener('invalid',()=>$('numbers').open=true,true);
$('members').onsubmit=e=>{
  e.preventDefault();
  const nums=board.nums.map((_,i)=>Number($('num'+i).value)),names=board.names.map((_,i)=>$('name'+i).value.trim());
  const formations=[0,1].map(i=>$('formation'+i).value);
  const press=[0,1].map(i=>$('press'+i).value);
  for(const start of [0,11]){
    if(new Set(nums.slice(start,start+11)).size!==11){
      $('numbers').open=true;
      $('rosterError').textContent=(start?'相手':'自チーム')+'の背番号が重複しています。';return;
    }
  }
  change(()=>{
    const reset=formations.some((form,i)=>form!==board.formations[i]);
    const repress=press.some((x,i)=>x!==pressOf(board)[i]);
    formations.forEach((form,team)=>{
      if(form===board.formations[team])return;
      positions(form,team).forEach(([x,y],i)=>{
        const j=team*11+i,[x0,y0]=board.steps[0].p[j];
        for(const frame of board.steps){
          const [a,b]=frame.p[j];frame.p[j]=point(x+a-x0,y+b-y0);
        }
      });
    });
    Object.assign(board,{nums,names,formations,press});
    if(reset){
      delete board.base;
      if(board.linked)coordinate(board,1);
    }else if(repress&&board.linked)coordinate(board,1);
  },true);
  $('roster').close();
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file)return;
  try{
    if(file.size>500000)throw Error();
    const data=validate(JSON.parse(await file.text()));
    openBoard(data);draft();
  }catch{alert('ファイルを読み込めません。「作戦データを保存」で作ったJSONを選んでください。')}
};

// Only the selected play travels with the link. No training data or local library is sent.
function base64(bytes){
  let str='';
  for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(str).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
}
async function encode(data,compress){
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  if(compress&&window.CompressionStream){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return 'z'+base64(new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  return 'j'+base64(bytes);
}
async function decode(code){
  if(!/^[zj][A-Za-z0-9_-]+$/.test(code)||code.length>680000)throw Error();
  const bytes=Uint8Array.from(atob(code.slice(1).replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  let stream=new Blob([bytes]).stream();
  if(code[0]==='z')stream=stream.pipeThrough(new DecompressionStream('deflate'));
  const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let str='',length=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    length+=value.length;
    if(length>500000){await reader.cancel();throw Error()}
    str+=decoder.decode(value,{stream:true});
  }
  return validate(JSON.parse(str+decoder.decode()));
}
function download(data,ext){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type:ext==='json'?'application/json':'text/html;charset=utf-8'}));
  a.download='PlayerEye_'+(board.title||'作戦').replace(/[\\/:*?"<>|]/g,'_')+'.'+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
// Sharing. A play leaves this device only encrypted with the team passphrase
// (PBKDF2-SHA256 → AES-256-GCM, WebCrypto). The link carries the ciphertext in the
// #fragment, which browsers never send to a server; LINE, a forwarded message or a
// screenshot shows only unreadable text. The passphrase travels separately.
const SEAL=2, ROUNDS=600000;
const passKey='pe-board:team-pass', passesKey='pe-board:passes', baseKey='pe-board:viewer-url';
const human=t=>new Date(t).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const say=(note,extra)=>Object.assign(Error(note),{note,...extra});
// Case, spaces, hyphens and full-width forms do not matter when typing it on a phone.
const normPass=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s-]/g,'');
function makePass(){
  const abc='abcdefghjkmnpqrstuvwxyz23456789',out=[];
  while(out.length<8){const b=crypto.getRandomValues(new Uint8Array(16));
    for(const x of b)if(x<248&&out.length<8)out.push(abc[x%31])}
  return out.slice(0,4).join('')+'-'+out.slice(4).join('');
}
async function keyFor(pass,salt){
  const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ROUNDS,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const unb64=code=>Uint8Array.from(atob(code.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
async function squeeze(bytes,way){
  const stream=new Blob([bytes]).stream().pipeThrough(way==='in'?new CompressionStream('deflate'):new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function seal(data,pass){
  if(!crypto.subtle)throw say('このブラウザでは暗号化できません。最新のブラウザで開いてください。');
  let body=new TextEncoder().encode(JSON.stringify(data)),flag=0;
  if(window.CompressionStream){body=await squeeze(body,'in');flag=1}
  const plain=new Uint8Array(body.length+1);plain[0]=flag;plain.set(body,1);
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new Uint8Array([SEAL])},await keyFor(pass,salt),plain));
  const out=new Uint8Array(29+ct.length);out[0]=SEAL;out.set(salt,1);out.set(iv,17);out.set(ct,29);
  return 'e'+base64(out);
}
async function unseal(code,pass){
  if(!crypto.subtle)throw say('このブラウザでは開けません。最新のブラウザで開いてください。');
  if(!/^e[A-Za-z0-9_-]+$/.test(code)||code.length>700000)throw say('リンクが途中で切れています。送り主に確認してください。');
  const all=unb64(code.slice(1));
  if(all[0]!==SEAL||all.length<46)throw say('このリンクは新しい版の作戦ボードで作られています。');
  const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:all.subarray(17,29),additionalData:new Uint8Array([SEAL])},
    await keyFor(pass,all.subarray(1,17)),all.subarray(29)));
  let body=plain.subarray(1);
  if(plain[0]===1)body=await squeeze(body,'out');
  if(body.length>500000)throw Error();
  // Past this point the passphrase was right: a failure here is a damaged or newer play.
  try{const out=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));return {exp:+out.exp||0,play:validate(out.play)}}
  catch{throw say('作戦の内容を読み取れません。作戦ボードを最新にして、作った人に送り直してもらってください。')}
}
// What the team receives: the play, with names only when the coach asks for them.
function forTeam(a,names){
  const b=clone(a);
  if(!names)b.names=b.names.map(()=>'');
  delete b.updated;
  return b;
}
const webPage=()=>/^https?:$/.test(location.protocol);
// The team's public copy of the board (GitHub Pages), where shared links open.
// The page built for that site marks itself; anywhere else, links point there.
const PUBLIC_SITE='https://shun0921.github.io/player-eye-board/';
const onPublicSite=()=>webPage()&&document.documentElement.hasAttribute('data-site');
const phone=()=>/iPhone|iPad|Android/i.test(navigator.userAgent)||navigator.maxTouchPoints>1&&/Mac/.test(navigator.platform);
let sealed=null;
function viewerUrl(){
  if(onPublicSite())return location.origin+location.pathname;
  const v=$('viewerBase').value.trim()||PUBLIC_SITE;
  try{const u=new URL(v);return /^https:$/.test(u.protocol)||['localhost','127.0.0.1'].includes(u.hostname)?u.origin+u.pathname:''}catch{return ''}
}
function checkPass(){
  const v=normPass($('pass').value);
  const short=v&&v.length<6, weak=!short&&(/^\d+$/.test(v)&&v.length<10||/^(.)\1+$/.test(v));
  $('passHint').textContent=short?'6文字以上にしてください。':weak?'推測されやすい合言葉です。「自動で作る」をおすすめします。':
    '選手はリンクを開くとき、この合言葉を入力します。チームで同じものを使い続けられます。';
  $('passHint').classList.toggle('bad',!!(short||weak));
  return v.length>=6;
}
async function sealNow(){
  const pass=normPass($('pass').value);
  if(!checkPass()){$('pass').focus();throw say('合言葉を6文字以上で入れてください。')}
  const days=+$('expiry').value,names=$('withNames').checked;
  const key=[pass,days,names,JSON.stringify(board)].join('|');
  if(sealed?.key===key&&(!sealed.exp||sealed.exp>Date.now()))return sealed;
  $('shareStatus').textContent='暗号化しています…';
  const exp=days?Date.now()+days*864e5:0;
  const code=await seal({exp,play:forTeam(board,names)},pass);
  write(passKey,$('pass').value.trim());
  $('shareStatus').textContent='';
  return sealed={key,code,exp};
}
$('pass').oninput=checkPass;
$('makePass').onclick=()=>{$('pass').value=makePass();checkPass()};
$('share').onclick=()=>{
  const web=onPublicSite();
  $('baseRow').hidden=true;
  if(!web)$('viewerBase').value=read(baseKey,'')||PUBLIC_SITE;
  $('pass').value=read(passKey,'')||'';
  $('sendBox').hidden=true;$('url').value='';$('shareStatus').textContent='';
  $('offlineShare').hidden=!original;
  $('line').hidden=!phone();$('send').hidden=!navigator.share;
  checkPass();
  show('sharing');
};
$('sealForm').onsubmit=async e=>{
  e.preventDefault();
  const base=viewerUrl();
  if(!base){$('shareStatus').textContent='作戦ボードを置いたサイトのURL（https://〜）を入れてください。';$('viewerBase').focus();return}
  $('seal').disabled=true;
  try{
    const {code,exp}=await sealNow();
    if(!onPublicSite()&&base!==PUBLIC_SITE)write(baseKey,base);
    const url=base+'#play='+code;
    const text='チームの作戦を共有します。背番号を選ぶと、自分の目線で動きを確認できます。\n'+url+
      '\n合言葉はコーチから聞いてください。'+(exp?'（'+human(exp)+'まで）':'');
    $('url').value=url;
    $('line').href='https://line.me/R/share?text='+encodeURIComponent(text);
    $('send').onclick=async()=>{
      try{await navigator.share({title:'Player Eye 作戦ボード',text:text.replace(url+'\n',''),url})}
      catch(err){if(err.name!=='AbortError')$('shareStatus').textContent='リンクをコピーして送ってください。'}
    };
    $('linkNote').textContent=(exp?human(exp)+'まで開けます。':'期限なしで開けます。')+
      ($('withNames').checked?'選手名を含みます。':'選手名は含みません（背番号だけ）。')+
      (['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname)?' このURLはこの端末専用です。チームで開けるサイトに置いてください。':'');
    $('sendBox').hidden=false;
  }catch(err){$('shareStatus').textContent=err.note||'リンクを作れませんでした。'}
  finally{$('seal').disabled=false}
};
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('url').value);$('shareStatus').textContent='リンクをコピーしました。合言葉は別に伝えてください。'}
  catch{$('url').select();$('shareStatus').textContent='選択したリンクをコピーしてください。'}
};
$('export').onclick=()=>download(JSON.stringify(board),'json');
$('download').onclick=async()=>{
  try{const {code}=await sealNow();
    download(original.replace('name="play-data" content=""','name="play-data" content="'+code+'"'),'html');
    $('shareStatus').textContent='保存しました。合言葉は別に伝えてください。'}
  catch(err){$('shareStatus').textContent=err.note||'保存できませんでした。'}
};
// Viewer: try the passphrases this device remembers, then ask.
function remembered(){return [...new Set([...(read(passesKey,[])||[]),normPass(read(passKey,''))].filter(Boolean))]}
function rememberPass(pass){write(passesKey,[pass,...remembered().filter(p=>p!==pass)].slice(0,5))}
async function openSealed(code){
  for(const pass of remembered()){try{return await unseal(code,pass)}catch(err){if(err.note)throw err}}
  return new Promise((done,fail)=>{
    const d=$('unlock');let misses=0;
    d.addEventListener('cancel',e=>e.preventDefault());
    $('unlockForm').onsubmit=async e=>{
      e.preventDefault();
      const pass=normPass($('unlockPass').value);
      if(pass.length<6){$('unlockError').textContent='合言葉は6文字以上です。';return}
      $('unlockGo').disabled=true;$('unlockError').textContent='確認しています…';
      try{
        const out=await unseal(code,pass);
        if($('remember').checked)rememberPass(pass);
        d.close();done(out);
      }catch(err){
        if(err.note){d.close();fail(err);return}
        misses++;
        $('unlockError').textContent='合言葉が違うか、リンクが途中で切れています。';
        // Slow down guessing at the keyboard. (The key derivation already costs each try.)
        if(misses>=5)await new Promise(r=>setTimeout(r,Math.min(30,misses*2)*1000));
      }finally{$('unlockGo').disabled=false}
    };
    d.showModal();$('unlockPass').focus();
  });
}
async function openShared(code){
  if(code[0]!=='e')return {exp:0,play:await decode(code)};      // links made before encryption
  const out=await openSealed(code);
  if(out.exp&&Date.now()>out.exp)throw say('このリンクは'+human(out.exp)+'で期限が切れました。作った人に新しいリンクをもらってください。');
  return out;
}
async function boot(){
  // Registered first, so a new link still opens after one that failed.
  window.addEventListener('hashchange',()=>location.reload());
  document.body.classList.toggle('reading',viewer);
  const opened=viewer?await openShared(shared):null, data=opened?.play;
  if(opened?.exp)$('validity').textContent='（'+human(opened.exp)+'まで閲覧できます）';
  if(viewer)document.querySelector('.brand').removeAttribute('href');
  options($('seconds'),seconds.map(n=>[n,n+'秒']),2);
  if(viewer)openBoard(data);
  else {migrateDraft();collection()}
  const observer=new ResizeObserver(()=>{
    if(!board||document.body.classList.contains('listing'))return;
    if(R&&c3.clientWidth)size3D();
    render();
  });
  observer.observe(c3);observer.observe(field);
}
function grass(g,w,h,s){
  function line(a,b){g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
  function circle(q,r,fill,stroke){
    g.beginPath();g.arc(...q,r,0,2*Math.PI);
    if(fill){g.fillStyle=fill;g.fill()}
    if(stroke){g.strokeStyle=stroke;g.stroke()}
  }
  g.fillStyle='#113f33';g.fillRect(0,0,w,h);
  g.save();g.scale(s,s);g.translate(4,4);
  for(let j=0;j<14;j++){g.fillStyle=j%2?'#17604b':'#185942';g.fillRect(7.5*j,0,7.51,68)}
  g.lineWidth=s===1 ? .5 : 1.2/s;
  g.strokeStyle='#b0e7d398';g.strokeRect(0,0,105,68);line([52.5,0],[52.5,68]);
  circle([52.5,34],9.15,null,g.strokeStyle);circle([52.5,34],.4,g.strokeStyle);
  for(const x of [0,105]){
    g.save();g.translate(x,0);g.scale(x?-1:1,1);
    g.strokeRect(0,13.84,16.5,40.32);g.strokeRect(0,24.84,5.5,18.32);g.strokeRect(-2,30.34,2,7.32);
    circle([11,34],.4,g.strokeStyle);
    g.beginPath();g.arc(11,34,9.15,-.925,.925);g.stroke();
    g.restore();
  }
  g.restore();
  return {line,circle};
}

function addTo(a){
  return function next(d,b,moves,cues) {
    const p=clone(a.steps.at(-1).p);
    for(const [i,x,z] of moves) p[i]=[x,z];
    a.steps.push({p,b,d,cues});
  }
}
function switchPlay(){
  const a=blank();
  a.title='逆サイドへ展開';
  const f=a.steps[0];
  f.b=10;
  f.p[10]=[53,59];f.p[7]=[44,46];f.p[5]=[39,24];f.p[8]=[48,9];
  f.p[16]=[58,56];f.p[17]=[59,43];f.p[18]=[62,29];f.p[19]=[64,15];
  f.cues={10:[7,'相手が寄ってきたら、一度中央に戻そう。']};
  const next=addTo(a);
  next(1.5,7,[[10,57,57],[7,46,47],[16,51,53],[17,53,42],[5,43,23]],{7:[5,'逆側の空きを見つけて、6番へつなごう。']});
  next(2,5,[[5,46,25],[6,41,33],[8,57,7],[19,59,19],[18,54,29]],{5:[8,'11番の前のスペースへ。']});
  next(2,8,[[8,69,9],[5,51,23],[9,57,29],[19,63,15],[15,82,12]],{8:[9,'中央の味方を確認しよう。']});
  return a;
}
function corner(){
  const a=blank();
  a.title='ニアに飛び込むコーナー';
  const f=a.steps[0];
  f.p=[[25,32],[56,18],[58,34],[65,45],[88,60],[79,33],[88,27],[90,42],[91,32],[93,37],[104,67],
    [104,35],[100,40],[97,35],[97,29],[93,26],[93,45],[92,39],[88,35],[82,22],[75,47],[54,28]];
  f.b=10;
  f.cues={10:[9,'9番が動き出したら、手前のポストへ。'],9:[10,'いったん離れてからニアに走り込もう。']};
  const next=addTo(a);
  next(1.5,10,[[9,92,40],[8,93,30],[7,91,47],[17,93,41],[6,92,32]],{9:[[100,38],'相手の前に入ろう。'],10:[9,'9番の走り込む先へ出そう。']});
  next(1.5,9,[[9,100,38],[8,100,29],[7,96,44],[17,98,40],[14,101,32],[11,103,36]],{9:[-2,'キーパーの位置を確認。']});
  return a;
}

function element(tag,className,text){
  const el=document.createElement(tag);
  el.className=className;
  if(text!=null)el.textContent=text;
  return el;
}
function more(name,action){
  const b=element('button','more','···');
  b.setAttribute('aria-label',name+'の操作');
  b.onclick=action;
  return b;
}
function thumbnail(a,large){
  const canvas=element('canvas','thumb');
  canvas.setAttribute('aria-hidden','true');
  const g=canvas.getContext('2d'),w=canvas.width=large?660:264,h=canvas.height=large?400:160;
  g.scale(w/113,h/76);
  const {circle}=grass(g,113,76,1);
  const frame=a.steps[0];
  const ball=f=>Array.isArray(f.b)?f.b:f.p[f.b];
  g.translate(4,4);
  g.lineWidth=.65;
  frame.p.forEach((p,i)=>circle(p,large?1.9:2.25,i<11?'#5ef6c0':'#ff996e','#10382a'));
  g.lineCap='round';g.strokeStyle='#ffe99c';g.lineWidth=1;g.setLineDash([2,1.6]);
  g.beginPath();g.moveTo(...ball(frame));
  for(const f of a.steps.slice(1))g.lineTo(...ball(f));
  g.stroke();g.setLineDash([]);
  if(a.steps.length>1)circle(ball(a.steps.at(-1)),1.5,'#ffe99c');
  circle(ball(frame),2.6,'white','#123328');circle(ball(frame),1,'#153b33');
  return canvas;
}
function duration(a){
  const count=a.steps.length-1;
  return count?count+'つの動き ・ '+a.steps.slice(1).reduce((sum,f)=>sum+f.d,0)+'秒':'開始位置のみ';
}
// Retain a previous draft as a distinct item when it differs from its saved version.
function migrateDraft(){
  const prior=read(draftKey,null);
  if(!prior)return;
  const items=read(libraryKey,{});
  let old;
  try{old=validate(prior.board)}catch{return}
  if(JSON.stringify(items[prior.savedId])!==JSON.stringify(old)){
    items['draft-'+(prior.savedId||'new')]={...old,title:('下書き　'+old.title).slice(0,48),updated:Date.now()};
    if(!write(libraryKey,items)){notify('下書きを一覧に移せません。空き容量を確認してください。');return}
  }
  try{localStorage.removeItem(draftKey)}catch{}
}
function entries(){
  return Object.entries(read(libraryKey,{})).filter(([,a])=>{
    try{validate(a);return true}catch{return false}
  }).reverse().sort(([,a],[,b])=>(b.updated||0)-(a.updated||0));
}
function collection(){
  stop();
  document.body.classList.remove('large','preview');
  document.body.classList.add('listing');
  document.title='作戦一覧 | Player Eye';
  const items=entries();
  $('empty').hidden=items.length>0;
  $('saved').replaceChildren();
  for(const [id,a] of items){
    const row=element('article','');
    const title=a.title.trim()||'無題の作戦';
    const open=element('button','openItem');
    const info=element('span','itemInfo');
    info.append(element('b','',title),element('small','','自チーム '+a.formations[0]+'　相手 '+a.formations[1]));
    const date=a.updated?new Date(a.updated).toLocaleDateString('ja-JP',{month:'long',day:'numeric'})+' 更新':'';
    open.append(thumbnail(a,false),info,element('span','duration',duration(a)),element('span','updated',date));
    open.onclick=()=>openBoard(a,id);
    row.append(open,more(title,()=>{
      $('itemTitle').textContent=title;
      $('duplicate').onclick=()=>{
        $('playOptions').close();
        openBoard({...a,title:title.slice(0,42)+' のコピー'});draft();
      };
      $('deletePlay').onclick=()=>{
        if(!confirm('「'+title+'」を削除しますか？'))return;
        const all=read(libraryKey,{});delete all[id];
        $('playOptions').close();
        if(write(libraryKey,all))collection();else notify('削除できませんでした');
      };
      show('playOptions');
    }));
    $('saved').append(row);
  }
  $('examples').replaceChildren();
  // In the open-play samples only our team's runs are planned; the opponents react
  // through the linked model, as they would in a play the coach makes. (The corner
  // keeps its hand-set marking.)
  const ownRuns=a=>{identifyEdits(a);for(const f of a.steps)f.fixed=f.fixed.filter(i=>i<11||i===f.b);return a};
  for(const a of [ownRuns(example()),ownRuns(switchPlay()),corner()]){
    coordinate(a);
    const b=element('button','example');
    b.append(thumbnail(a,true),element('b','',a.title),element('small','',duration(a)));
    b.onclick=()=>openBoard(a);
    $('examples').append(b);
  }
  window.scrollTo(0,0);
}
$('library').onclick=()=>{if(canLeave())collection()};
$('new').onclick=()=>{
  const items=entries();
  const a=blank(items[0]?.[1]);
  let n=1;
  while(items.some(([,v])=>v.title===a.title))a.title='新しい作戦 '+(++n);
  // Start from a build-up: the centre back has the ball and the opponents are already
  // in their pressing shape, so the first drag shows the linked movement right away.
  a.base=clone({p:a.steps[0].p,b:a.steps[0].b});
  a.steps[0].b=2;
  if(a.linked)coordinate(a,0);
  openBoard(a);
};

boot().catch(e=>{
  if(!e.note)console.error(e);
  const note=document.createElement('p');
  note.textContent=e.note||(viewer?'作戦を開けませんでした。リンクが途中で切れていないか、送り主に確認してください。':'作戦ボードを開けませんでした。再読み込みしてください。');
  note.className='failNote';
  document.querySelector('main').replaceChildren(note);
});
