"use strict";
// Coordinates in metres, attack to +x. The board mirrors x on opponent possessions.
const teamMotion = (()=>{
  const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
  const dot=(x,w)=>x.reduce((s,v,k)=>s+v*w[k],0);
  const spot=f=>Array.isArray(f.b)?f.b:f.p[f.b];
  const inside=([x,y])=>[clip(x,0,105),clip(y,0,68)];
  // Ball position to team shape. Same column order as tools/fit_team_shape.py.
  const basis=([x,y])=>{const z=(x-52.5)/52.5,w=(y-34)/34;return [1,z,z*z,w,w*w,Math.abs(w),z*w]};
  const shapeAt=(ball,attack)=>{const c=shapeWeights[attack?'attack':'defend'],f=basis(ball);
    return {m:[dot(f,c.cx),dot(f,c.cy)],sd:[dot(f,c.sx),dot(f,c.sy)]}};
  // Median distance covered at that range from the ball, measured on the tracking data.
  const paceAt=d=>{const b=shapeWeights.bands;let k=0;while(k<b.length&&d>=b[k])k++;return shapeWeights.pace[k]};
  // How one slot leaves the team shape as the ball moves, in units of team spread.
  // Same column order as slotFeatures() in tools/fit_team_shape.py.
  const slotShift=([rx,ry],ball,attack)=>{
    const c=shapeWeights.slot&&shapeWeights.slot[attack?'attack':'defend'];
    if(!c)return [0,0];
    const z=(ball[0]-52.5)/52.5,w=(ball[1]-34)/34,a=Math.abs(w);
    const f=[z*rx,z*ry,w*rx,w*ry,z*rx*ry,w*rx*ry,a*rx,a*ry,z*z*rx,z*z*ry,w*w*rx,w*w*ry];
    return [dot(f,c[0]),dot(f,c[1])]};
  const limit=(a,b,m)=>mix(a,b,Math.min(1,m/Math.max(.001,dist(a,b))));
  // Approach the reach smoothly. A hard wall puts every far player on the same speed.
  const ease=(a,b,m)=>{const g=dist(a,b);return g<.001?a:mix(a,b,m*Math.tanh(g/m)/g)};
  function velocity([x,y],[bx,by],end,dt,attack,keeper){
    // Same normalisation and column order as tools/fit_team_motion.py.
    const vx=clip((end[0]-bx)/dt,-20,20)/10,vy=clip((end[1]-by)/dt,-20,20)/10;
    const dx=clip((bx-x)/30,-1.5,1.5),dy=clip((by-y)/30,-1.5,1.5);
    const near=Math.exp(-Math.hypot(bx-x,by-y)/16),zone=(bx-60)/45,width=(y-34)/34;
    const weights=keeper?(attack?motionWeights.ownKeeper:motionWeights.otherKeeper)
                        :(attack?motionWeights.attack:motionWeights.defend);
    return [dot([1,zone,dx,near,near*dx,width**2,vx,vx*near,vx*zone,vx*dx,vy*dy,Math.abs(vy)],weights[0]),
            dot([(by-34)/34,width,dy*near,dy*dx,vy,vy*near,vy*dx,vy*zone,vx*dy,vx*width],weights[1])];
  }

  // Start each pass from the previous pose, never from the last pointer sample.
  // Pinned players and the intended receiver are hard constraints.
  // How the side without the ball defends. x is the ball's distance from the
  // attacking side's own goal line. heat: how hard the ball is pressed (0–1).
  // shift: the block's centre moves this far (negative = steps up toward the ball).
  // cut: passing lanes closed around the ball. Without a policy the fitted movement decides.
  const POLICY={
    high:{heat:x=>x<=65?1:x>=85?.4:1-.6*(x-65)/20,shift:x=>-Math.min(9,Math.max(0,70-x)*.45),tight:.85,cut:2,man:.9},
    mid:{heat:x=>x<30?0:x<42?(x-30)/12:x<=70?1:.6,shift:()=>0,tight:.92,cut:1,man:.7},
    low:{heat:x=>x<55?0:x<68?(x-55)/13:1,shift:x=>x<60?26:Math.max(0,26*(90-x)/30),tight:.9,cut:1,man:.45},
  };
  // Minimum-cost assignment of rows to columns (rows <= columns), Hungarian method.
  function match(rows,cols,cost){
    const n=rows.length,m=cols.length;if(!n||!m)return [];
    if(n>m){const r=match(rows.slice(0,m),cols,cost);return r}
    const a=[[0]],u=Array(n+1).fill(0),v=Array(m+1).fill(0),p=Array(m+1).fill(0),way=Array(m+1).fill(0);
    const C=(i,j)=>cost(rows[i-1],cols[j-1]);
    for(let i=1;i<=n;i++){
      p[0]=i;let j0=0;const minv=Array(m+1).fill(Infinity),used=Array(m+1).fill(false);
      do{used[j0]=true;const i0=p[j0];let delta=Infinity,j1=0;
        for(let j=1;j<=m;j++)if(!used[j]){const cur=C(i0,j)-u[i0]-v[j];
          if(cur<minv[j]){minv[j]=cur;way[j]=j0}if(minv[j]<delta){delta=minv[j];j1=j}}
        for(let j=0;j<=m;j++)if(used[j]){u[p[j]]+=delta;v[j]-=delta}else minv[j]-=delta;
        j0=j1}while(p[j0]!==0);
      do{const j1=way[j0];p[j0]=p[j1];j0=j1}while(j0);
    }
    const out=[];for(let j=1;j<=m;j++)if(p[j])out.push([p[j]-1,j-1]);return out;
  }
  // A restart read from where the ball rests: on the touchline a throw-in, at a corner
  // arc a corner kick. Neither has offside, and opponents must stand off the ball
  // (2 m at a throw-in, 9.15 m at a corner).
  function restart(f){
    if(!Number.isInteger(f.b))return null;
    const [x,y]=spot(f);
    if((x<=1||x>=104)&&(y<=1.5||y>=66.5))return 'corner';
    if(y<=.8||y>=67.2)return 'throw';
    return null;
  }
  function advance(prev,frame,defendingHome,base,press){
    const flip=([x,y])=>[defendingHome?105-x:x,y];
    const start=flip(spot(prev)),end=flip(spot(frame)),length=dist(start,end);
    const fixed=new Set(frame.fixed);
    if(Number.isInteger(frame.b))fixed.add(frame.b);
    const points=prev.p.map(flip),dt=frame.d;
    // Taken now, or just played (the first touch after it): no offside either way.
    const setPiece=restart(frame),noOffside=!!(setPiece||restart(prev)),standOff=setPiece==='corner'?9.15:setPiece==='throw'?2:0;
    // Tracking shows outfield players still cover about 1.5 m/s while the ball is
    // near enough to still, so a short ball move must not freeze the pitch.
    const flow=clip(.6+length/18,.6,1);
    const attacks=i=>(i<11)!==defendingHome;
    const depth=i=>attacks(i)?points[i][0]:105-points[i][0];
    const nearest=team=>points.map((_,i)=>i).filter(i=>attacks(i)===team&&i%11!==0)
      .sort((i,j)=>dist(points[i],end)-dist(points[j],end));
    const sides=[false,true].map(t=>points.map((_,i)=>i).filter(i=>attacks(i)===t&&i%11!==0));
    const spreadOf=(list,ix)=>{const m=[0,1].map(d=>ix.reduce((s,i)=>s+list[i][d],0)/ix.length);
      return {m,sd:[0,1].map(d=>Math.max(2,Math.sqrt(ix.reduce((s,i)=>s+(list[i][d]-m[d])**2,0)/ix.length)))}};
    // Each player's slot inside his own formation, normalised by that side's own
    // centre and spread so the learned response carries over to any formation.
    const seat=base&&(()=>{const b=base.map(flip),st=sides.map(ix=>spreadOf(b,ix)),r=[];
      sides.forEach((ix,t)=>ix.forEach(i=>{r[i]=[0,1].map(d=>(b[i][d]-st[t].m[d])/st[t].sd[d])}));
      return r})();
    // The slot response is a layer over the shared movement: taken off for the old
    // ball position here and put back for the new one at the end. It therefore always
    // equals the fitted offset, however many steps are chained.
    // (Not for keepers: they position from their own back line, below.)
    const lift=(i,ball)=>{if(!seat||!seat[i]||i%11===0)return [0,0];
      const o=slotShift(seat[i],ball,attacks(i)),sd=shapeAt(ball,attacks(i)).sd;return [o[0]*sd[0],o[1]*sd[1]]};
    const orig=points.map(q=>q.slice());
    points.forEach((q,i)=>{const o=lift(i,start);points[i]=[q[0]-o[0],q[1]-o[1]]});
    const support=nearest(true),defence=nearest(false);
    // Second-last defender (the keeper counts): the offside line, in this frame at the larger x.
    const lastLine=P=>points.map((_,i)=>i).filter(i=>!attacks(i)).map(i=>P[i][0]).sort((a,b)=>b-a)[1];
    const lineNow=lastLine(points);
    // The front of the attack: its three most advanced outfield players.
    const front=points.map((_,i)=>i).filter(i=>attacks(i)&&i%11!==0&&i!==frame.b)
      .sort((i,j)=>points[j][0]-points[i][0]).slice(0,3);
    // The attack's widest outfield player on each side, back line and ball carrier apart.
    const outfield=points.map((_,i)=>i).filter(i=>attacks(i)&&i%11!==0&&i!==frame.b);
    const ahead=outfield.slice().sort((i,j)=>points[i][0]-points[j][0]).slice(3);
    const wide=ahead.length?[ahead.reduce((a,b)=>points[a][1]<points[b][1]?a:b),ahead.reduce((a,b)=>points[a][1]>points[b][1]?a:b)]:[];
    // A cross on: the ball wide in the final third. The attack fills the box the way
    // teams are coached to: a near-post run, the penalty spot, a far-post run, one
    // waiting for the cut-back and one on the edge of the box for the second ball,
    // while the deepest three stay back as cover.
    const crossing=!setPiece&&end[0]>82&&Math.abs(end[1]-34)>13;
    const boxRole=new Map();
    if(crossing){
      const s=Math.sign(end[1]-34),near=34+s*5,far=34-s*7;
      const spots=[[99.5,near],[94.5,34-s*1],[98.5,far],[88,34+s*7],[83,34-s*2]];
      const free=ahead.filter(i=>!fixed.has(i)&&i!==frame.b);
      for(const [k,j] of match(free,spots,(i,q)=>dist(orig[i],q)))boxRole.set(free[k],spots[j]);
    }
    // Each outfield block as it stands, and where the fitted model puts it once the
    // ball arrives. Every player is drawn toward it, so none of them stands still.
    const here=sides.map(ix=>spreadOf(points,ix)),aim=[shapeAt(end,false),shapeAt(end,true)];
    const shape=(q,attack)=>{const a=here[+attack],b=aim[+attack];
      return [0,1].map(d=>b.m[d]+(q[d]-a.m[d])*clip(b.sd[d]/Math.max(2,a.sd[d]),.65,1.5))};
    const travel=[end[0]-start[0],end[1]-start[1]];
    // Pressing: the nearest player curves in from the inside to show the carrier
    // toward the touchline, the next ones step into the lanes to his nearest
    // team-mates (closer to the receiver, so the pass can be met), and the rest of
    // the block moves up or drops as one.
    const policy=press&&POLICY[press[defendingHome?0:1]];
    // At a corner every side marks in its box, whatever its pressing policy.
    const heat=setPiece==='corner'&&policy?1:policy?clip(policy.heat(end[0]),0,1):0;
    // With a policy the block keeps its shape on purpose, pressing or not.
    const commit=policy?Math.max(heat,.5):0;
    // Off the pressing zone a waiting block only shadows the ball from a distance.
    const hold=policy&&!heat?.35:1;
    if(policy){
      const d=aim[0];
      d.m=[d.m[0]+policy.shift(end[0]),d.m[1]+(end[1]-d.m[1])*.15*heat];
      // Compact mostly front to back; the block keeps enough width to cover the far side.
      d.sd=[d.sd[0]*policy.tight,d.sd[1]*(1-(1-policy.tight)*.4)];
    }
    const task=new Map();
    // The back line: the four deepest outfield defenders. It stays level and goal-side
    // of every attacker it is responsible for, so no forward is left behind it.
    const deep=sides[0].slice().sort((i,j)=>points[j][0]-points[i][0]).slice(0,4);
    // How far the attack's most advanced players are; a back line never steps in front of them.
    const leadOf=P=>Math.max(...sides[1].filter(i=>i!==frame.b).map(i=>P[i][0]));
    // (From a corner or throw-in there is no offside, so no line to hold against them.)
    const lineX=clip(Math.max(aim[0].m[0]+aim[0].sd[0]*1.1,noOffside?0:leadOf(orig)+1.5),0,100);
    if(policy&&heat>0){
      // Who marks whom. Pressing is man-oriented: one player on the ball, one on each
      // nearby option, the back line on the forwards with one spare. Solved as a
      // matching so no attacker draws two or three markers.
      const free=sides[0].filter(i=>!fixed.has(i));
      const targets=[];
      const carrier=Number.isInteger(frame.b)&&attacks(frame.b)?frame.b:null;
      const side=Math.sign(34-end[1])||1,n=Math.hypot(1,.9);
      // The presser comes from the inside, showing the carrier to the touchline.
      // At a restart the nearest man stands the required distance off, goal-side.
      const off=Math.max(1.8,standOff),gd=Math.hypot(105-end[0],34-end[1])||1;
      targets.push({to:standOff?[end[0]+(105-end[0])/gd*off,end[1]+(34-end[1])/gd*off]:[end[0]+1.8/n,end[1]+1.8*.9*side/n],kind:'ball',w:heat});
      for(const r of sides[1]){
        if(r===carrier)continue;
        const q=orig[r],gap=dist(q,end);
        // (From a corner or throw-in every attacker is simply marked goal-side.)
        if(!noOffside&&q[0]>=lineX-8){
          // A forward on the line: the back line holds level with him, goal-side.
          targets.push({to:[lineX,q[1]+(end[1]-q[1])*.12],kind:'line',r,w:heat});
          continue;
        }
        // Goal-side and a touch ball-side, tighter the nearer he is to the ball.
        const tight=setPiece==='corner'?1:clip(1.2+gap*.09,1.2,4.5),toGoal=[1,0],toBall=gap?[(end[0]-q[0])/gap,(end[1]-q[1])/gap]:[0,0];
        const dir=[toGoal[0]*.75+toBall[0]*.45,toGoal[1]*.75+toBall[1]*.45],m=Math.hypot(...dir)||1;
        // Far from the ball a marker only needs to be close enough to step in.
        // A press locks the near options; one further away is only shadowed, so a pass
        // stays on (the trap is sprung on it), as in real pressing.
        const w=setPiece==='corner'&&q[0]>83?1:heat*clip(1.35-gap/30,.25,1);
        targets.push({to:[q[0]+dir[0]/m*tight,q[1]+dir[1]/m*tight],kind:'mark',r,w});
      }
      // Back-line players with no forward to take hold their own channel on the line,
      // so the line keeps its width and the free one is the spare.
      const slotOf=i=>seat&&seat[i]?[0,1].map(d=>aim[0].m[d]+seat[i][d]*aim[0].sd[d]):points[i];
      if(crossing){
        // Against a cross: a midfielder blocks the cut-back and another holds the edge
        // of the box for the second ball, in front of the centre backs.
        const s=Math.sign(end[1]-34);
        targets.push({to:[88.5,34+s*5],kind:'screen',w:Math.max(heat,.8)},{to:[85,34-s*2],kind:'screen',w:Math.max(heat,.8)});
      }
      for(const i of deep)targets.push({to:setPiece==='corner'?[100,clip(slotOf(i)[1],27,41)]:[noOffside?Math.min(lineX,98.5):lineX,clip(slotOf(i)[1],6,62)],kind:'hold',own:i,w:heat});
      // A covering defender stands off the man his partner takes, not on top of him.
      for(const h of targets)if(h.kind==='hold')for(const l of targets)if(l.kind==='line'){
        const dy=h.to[1]-l.to[1];if(Math.abs(dy)<9)h.to[1]=clip(l.to[1]+(dy||(slotOf(h.own)[1]-l.to[1])||1)/Math.abs(dy||(slotOf(h.own)[1]-l.to[1])||1)*9,5,63);
      }
      const cost=(i,t)=>{
        const q=orig[i],back=deep.includes(i);
        // Roles follow the formation: each player is matched from his slot in the block
        // as much as from where he stands, so a striker presses and a midfielder marks.
        const slot=slotOf(i);
        // (The man on the ball is simply whoever is nearest: no time to keep roles.)
        let c=t.kind==='ball'?dist(q,t.to):.55*dist(slot,t.to)+.45*dist(q,t.to);
        if(t.kind==='hold')return t.own===i?c+12:1e3;
        // Defenders only leave the line for a man close to it; others never drop into it.
        if(back&&t.kind==='mark'&&t.to[0]<lineX-11)c+=60;
        if(back&&t.kind==='ball'&&t.to[0]<lineX-11)c+=60;
        if(!back&&t.kind==='line')c+=25;
        // Screens are midfielders' work, and they matter more than marking a man far away.
        if(t.kind==='screen')c+=back?40:-12;
        if(t.kind==='line')c-=15;
        // The furthest-out options matter least: dropping one of them is cheap.
        if(t.kind==='mark')c-=Math.max(0,30-dist(orig[t.r],end))*.4;
        if(t.kind==='ball')c-=30;
        return c;
      };
      for(const [k,j] of match(free,targets,cost)){
        const t=targets[j],i=free[k];
        // A zonal block blends the man-oriented spot with its own slot in the shape.
        const zone=shape(points[i],false),to=t.kind==='mark'?mix(zone,t.to,setPiece==='corner'?1:policy.man):t.to;
        task.set(i,{to,w:t.w,first:t.kind==='ball',out:t.kind==='mark'});
      }
    }
    // Allow a sprint, but keep the usual step near what players actually cover.
    const caps=points.map((q,i)=>dt*(i%11===0?Math.min(shapeWeights.reach[1],shapeWeights.keeperPace*2)
      :Math.min(shapeWeights.reach[0],paceAt(dist(q,end))*1.15)));
    for(const [i,job] of task)caps[i]=Math.max(caps[i],dt*(3.8+(job.first?2.8:1.6)*job.w));
    // A forward well short of the last line runs to it instead of drifting.
    for(const i of front)if(!fixed.has(i)&&end[0]<lineNow-6&&lineNow-points[i][0]>8)caps[i]=Math.max(caps[i],dt*4.5);
    // Runs into the box for a cross are made at a sprint; so is a screen dropping in front of the box.
    for(const [i,q] of boxRole)if(dist(orig[i],q)>6)caps[i]=Math.max(caps[i],dt*6.2);

    // Pressing players leave the slot layer: they move from where they really stand.
    const from=i=>task.has(i)?orig[i]:points[i];
    const constrain=(q,i)=>inside(limit(from(i),q,caps[i]));
    const result=points.map((q,i)=>{
      if(fixed.has(i))return flip(frame.p[i]);
      const attack=attacks(i),keeper=i%11===0;
      const v=velocity(q,start,end,dt,attack,keeper);
      // Beyond the training horizon reduce extrapolation. Blend with shape and spacing.
      const horizon=Math.min(dt,2+Math.max(0,dt-2)*.42);
      const model=q.map((x,k)=>x+v[k]*horizon);
      const near=Math.exp(-dist(q,end)/22);
      const line=clip(depth(i)/55,0,1);
      let goal=model.slice();
      if(keeper){
        // The goalkeeper sweeps behind his own back line: in tracking data his distance
        // from goal is about 0.42 x the line's height (4 m with the line at 15 m, 13 m at
        // 35 m, 21 m at 51 m), and he stays between the ball and the middle of the goal.
        // (At a set piece, and with the ball near goal, he stays on his line.)
        const own=attack?0:105,sign=attack?1:-1,range=Math.abs(end[0]-own);
        const mates=sides[attack?1:0].filter(j=>j%11!==0),line=Math.min(...mates.map(j=>Math.abs(orig[j][0]-own)));
        const out=setPiece?clip(range*.15,1.3,6):clip(Math.min(.42*line-2,range*.6),1.3,30);
        const guard=[own+sign*out,34+(end[1]-34)*clip(6/(range+10),.06,.4)];
        goal=mix(model,guard,.85);
      }else if(!attack){
        // Nearest defender closes the receiver, second provides cover on the goal side.
        const rank=defence.indexOf(i);
        const target=rank===0?[end[0]+1.7,end[1]+(34-end[1])*.045]:
          [end[0]+5,end[1]+(34-end[1])*.24];
        if(rank<2)goal=mix(goal,target,(rank===0?.72:.40)*hold*Math.exp(-dist(q,end)/24));
        else goal[1]+=(34-q[1])*.08*(1-near);
      }else if(i===support[0]&&!Number.isInteger(frame.b)){
        goal=mix(goal,end,.76*Math.exp(-dist(q,end)/25));
      }else{
        // Leave a passing angle behind the ball, with width on the far side.
        if(i===prev.b)goal[1]+=(q[1]<end[1]?-1:1)*1.6;
        if((q[1]-34)*(end[1]-34)<0)goal[1]=q[1]+(goal[1]-q[1])*.63;
        if(line>.68&&travel[0]>0)goal[0]+=Math.min(2,travel[0]*.16);
      }
      // The widest player on each side holds the touchline, so the attack keeps its width,
      // most of all just after winning the ball when the team is still compact.
      // In a crossing position the box roles come first.
      const role=attack&&boxRole.get(i);
      if(role){goal[0]+=(role[0]-goal[0])*.4;goal[1]+=(role[1]-goal[1])*.4}
      else if(attack&&wide.includes(i)){
        const lane=goal[1]<34?7:61,room=Math.abs(lane-goal[1]);
        if(room>4)goal[1]+=(lane-goal[1])*Math.min(.4,.1+room/60);
      }
      // Forwards pin the last line, just onside, so the attack keeps its depth.
      if(attack&&!noOffside&&front.includes(i)&&end[0]<lineNow-6){
        const pin=lineNow-1.5-front.indexOf(i)*2.5;
        if(goal[0]<pin)goal[0]+=(pin-goal[0])*.55;
      }
      const job=task.get(i);
      if(job){
        // A pressing run is a committed sprint, not the usual drift.
        goal=mix(orig[i].map((x,k)=>x+v[k]*horizon),job.to,job.w);
        return inside(ease(orig[i],goal,caps[i]));
      }
      if(!keeper)goal=mix(goal,shape(q,attack),(.35+(attack?0:.3*commit))*(1-near));
      // The rest of the block moves up, or drops, together at a run.
      return inside(ease(q,mix(q,goal,flow),caps[i]*(attack||keeper?1:1+.7*commit)));
    });
    // Resolve congestion without moving authored endpoints or exceeding reach.
    for(let pass=0;pass<4;pass++){
      for(let i=0;i<22;i++)for(let j=i+1;j<22;j++){
        if(fixed.has(i)&&fixed.has(j))continue;
        const a=result[i],b=result[j],gap=dist(a,b);
        const space=attacks(i)===attacks(j)?3.6:1.5;
        if(gap>=space)continue;
        const push=(space-gap)*flow/(fixed.has(i)||fixed.has(j)?1:2);
        const dx=gap?(a[0]-b[0])*push/gap:0,dy=gap?(a[1]-b[1])*push/gap:push;
        if(!fixed.has(i))result[i]=constrain([a[0]+dx,a[1]+dy],i);
        if(!fixed.has(j))result[j]=constrain([b[0]-dx,b[1]-dy],j);
      }
    }
    const final=result.map((q,i)=>{const o=fixed.has(i)||task.has(i)?[0,0]:lift(i,end);return inside([q[0]+o[0],q[1]+o[1]])});
    // At a restart opponents of the taker keep the required distance from the ball.
    if(standOff)for(const i of sides[0]){
      if(fixed.has(i))continue;
      const q=final[i],d=dist(q,end);
      if(d<standOff){const u=d>.01?[(q[0]-end[0])/d,(q[1]-end[1])/d]:[(105-end[0])/105,0];final[i]=inside([end[0]+u[0]*standOff,end[1]+u[1]*standOff])}
    }
    if(policy&&!noOffside){
      // Whatever the block does, its back line ends goal-side of the forwards it faces,
      // within a step of the others, never in front of them.
      const lead=leadOf(final)+1;
      // (A defender who has stepped out onto a man in front of the line is the exception.)
      for(const i of deep)if(!fixed.has(i)&&!task.get(i)?.out&&final[i][0]<lead)
        final[i]=inside(limit(orig[i],[Math.min(100,lead),final[i][1]],caps[i]*1.25));
    }
    // Getting open: a team-mate in passing range whose lane is blocked slides across,
    // away from the defender in it, to give the ball a line (within his reach).
    // Only the closest options work to get free; the rest hold their position.
    for(const i of support.slice(0,3)){
      if(fixed.has(i)||i===frame.b)continue;
      const q=final[i],gap=dist(q,end);
      if(gap<6||gap>25)continue;
      const ab=[q[0]-end[0],q[1]-end[1]];
      for(let j=0;j<22;j++){
        if(attacks(j))continue;
        const o=final[j],t=((o[0]-end[0])*ab[0]+(o[1]-end[1])*ab[1])/(gap*gap);
        if(t<=.05||t>=1)continue;
        const foot=[end[0]+ab[0]*t,end[1]+ab[1]*t],off=dist(o,foot);
        if(off>=2.5)continue;
        // Perpendicular to the lane, on the side away from the defender.
        let n=[-ab[1]/gap,ab[0]/gap];
        if((o[0]-foot[0])*n[0]+(o[1]-foot[1])*n[1]>0)n=n.map(x=>-x);
        const step=Math.min(3,(2.8-off)/Math.max(.2,t));
        final[i]=inside(limit(orig[i],[q[0]+n[0]*step,q[1]+n[1]*step],caps[i]*1.1));
        break;
      }
    }
    // Nobody the board moves ends a step offside: beyond the ball and the second-last
    // defender, he checks back to the line. Players placed by hand stay where they are.
    const offside=Math.max(lastLine(final),end[0]);
    for(let i=0;i<22;i++)if(!noOffside&&attacks(i)&&!fixed.has(i)&&i%11!==0&&final[i][0]>offside-.3&&final[i][0]>52.5)final[i][0]=Math.max(52.5,offside-.3);
    return final.map((q,i)=>fixed.has(i)?frame.p[i]:flip(q).map(x=>Math.round(x*100)/100));
  }

  // Learn only the missing segments. Anchor both ends of an interior gap and
  // protect recorded touches, shooter relinks and all measured positions.
  function fillMissing(p,ball,dt){
    const n=p.pos.length,span=Math.round(1.2/dt);
    const missing=p.est.slice();
    for(const e of p.kicks){
      const k=Math.round(e.t/dt);
      for(let j=Math.max(0,k-10);j<=Math.min(n-1,k+10);j++)missing[j]=false;
    }
    const at=j=>[ball[j][0],ball[j][2]];
    const rate=j=>{
      const a=clip(j-Math.round(span*.38),0,n-1-span),b=a+span;
      return velocity(p.pos[j],at(a),at(b),span*dt,p.team==='A',p.gk);
    };
    if(n<=span||!missing.some(Boolean))return false;
    let changed=false;
    for(let j=0;j<n;){
      if(!missing[j]){j++;continue}
      const lo=j;
      while(j<n&&missing[j])j++;
      const hi=j-1;
      if(hi-lo<8)continue;
      const a=Math.max(0,lo-1),b=Math.min(n-1,hi+1);
      const anchor=lo>0?a:hi<n-1?b:Math.floor((a+b)/2);
      const path=[];
      path[anchor]=p.pos[anchor];
      for(const sign of [-1,1]){
        for(let k=anchor+sign;k>=a&&k<=b;k+=sign){
          const v=rate(k);
          path[k]=path[k-sign].map((x,d)=>x+sign*dt*v[d]);
        }
      }
      for(let k=lo;k<=hi;k++){
        const q=path[k].slice();
        if(lo>0&&hi<n-1){
          for(let d=0;d<2;d++)q[d]+=(p.pos[b][d]-path[b][d])*(k-a)/(b-a);
        }
        // Keep the original formation prior in poorly observed zones.
        const weight=p.gk?.32:.56;
        p.pos[k]=inside(mix(p.pos[k],limit(p.pos[k],q,p.gk?3:8),weight));
        changed=true;
      }
    }
    return changed;
  }
  // Bring attackers the board placed (not the coach) back onside: beyond the ball and the
  // second-last defender in the opponent's half they check back to the line.
  function onside(frame,defendingHome){
    if(restart(frame))return frame.p.map(q=>q.slice());
    const flip=([x,y])=>[defendingHome?105-x:x,y],P=frame.p.map(flip),ball=flip(spot(frame));
    const fixed=new Set(frame.fixed||[]);if(Number.isInteger(frame.b))fixed.add(frame.b);
    const attacks=i=>(i<11)!==defendingHome;
    const line=Math.max(P.map((_,i)=>i).filter(i=>!attacks(i)).map(i=>P[i][0]).sort((a,b)=>b-a)[1],ball[0]);
    return P.map((q,i)=>attacks(i)&&!fixed.has(i)&&i%11!==0&&q[0]>line-.3&&q[0]>52.5?[Math.max(52.5,line-.3),q[1]]:q)
      .map(q=>flip(q).map(x=>Math.round(x*100)/100));
  }
  return {advance,fillMissing,spot,onside,restart};
})();
