"use strict";
// Shared field, player animation and first-person renderer for training and tactics.
const ad=(a,b)=>{let d=a-b;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return d},sm=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
const mix2=(a,b,k)=>mix(a,b,k);
const hex=c=>[1,3,5].map(i=>parseInt(c.substr(i,2),16)),lum=c=>{const[r,g,b]=hex(c);return(.299*r+.587*g+.114*b)/255};
const mix=(c,d,k)=>{const a=hex(c),b=hex(d);return'#'+a.map((v,i)=>Math.round(v+(b[i]-v)*k).toString(16).padStart(2,'0')).join('')};
const kitOf=p=>p.gk?(p.team==='A'?['#E6C229','#1E1E1E','#E6C229']:['#19B5A5','#127E74','#19B5A5']):sc.kits[p.team];
const goalNets={};
function prepareMovement(p){
    p.yaw=[];p.spd=[];p.byaw=[];p.ph=[];p.lf=[];p.ls=[];p.cr=[];p.bank=[];p.acc=[];p.cy=[];p.h=.96+((p.i*37+sc.n)%10)*.009;
    let gx=1,gz=0,b=null,ph=0;
    for(let i=0;i<N;i++){
      const t=i*DT,[x,z]=p.pos[i],q=p.pos[Math.min(N-1,i+3)],r=p.pos[Math.max(0,i-3)];
      let vx=(q[0]-r[0])/(6*DT),vz=(q[1]-r[1])/(6*DT);const sp=Math.hypot(vx,vz);if(sp>.01){vx/=sp;vz/=sp}
      const bl=ballS[i];let bx=bl[0]-x,bz=bl[2]-z;const bd=Math.hypot(bx,bz)||1;bx/=bd;bz/=bd;
      const w=Math.min(1,sp/3),wb=p.gk?1:.8;let tx=bx*wb+vx*w*(1-wb),tz=bz*wb+vz*w*(1-wb);
      const k=p.kicks.find(e=>(e.k==='pass'||e.k==='shot')&&e.t-t>=-.05&&e.t-t<.9);
      if(k){let nx,nz;if(k.k==='shot'){nx=105-x;nz=34-z}else{const fb=ballS[Math.min(N-1,Math.round((k.t+.6)/DT))];nx=fb[0]-x;nz=fb[2]-z}
        const nd=Math.hypot(nx,nz)||1,kk=Math.max(.25,Math.min(1,1-((k.t-t)-.2)/.7));tx=tx*(1-kk)+nx/nd*kk;tz=tz*(1-kk)+nz/nd*kk}
      else if(bd<2&&!p.gk){tx=vx*w*.6+bx*.4;tz=vz*w*.6+bz*.4}
      const a=i?1-Math.exp(-DT/.22):1;gx+=(tx-gx)*a;gz+=(tz-gz)*a;const gy=Math.atan2(gz,gx);p.yaw.push(gy);
      // 体の向き: 守備はボールを見たまま半身で下がる。スプリント時だけ進行方向を向く
      const m=sp>.3?Math.atan2(vz,vx):gy,carry=p.team==='A'&&bd<1.6&&sp>1;let tgt;
      if(p.gk)tgt=gy;else if(carry)tgt=m;
      else{const thr=p.team==='D'?4.8:3.8,rel=ad(m,gy);
        const jk=sp<.8?gy+(p.team==='D'?ad(Math.atan2(34-z,105-x),gy)*.25:0):(Math.abs(rel)<1?gy+rel*.8:gy+Math.sign(rel)*Math.min(Math.abs(rel),2.6)*.3);
        tgt=jk+ad(m,jk)*sm(thr-1.2,thr,sp)}
      const ke=p.kicks.find(e=>(e.k==='pass'||e.k==='shot')&&e.f!=='H'&&Math.abs(t-e.t)<.35);
      if(ke){const i0=Math.round(ke.t/DT),b0=ballS[Math.min(N-1,i0)],b1=ballS[Math.min(N-1,i0+12)];if(Math.hypot(b1[0]-b0[0],b1[2]-b0[2])>1)tgt+=ad(Math.atan2(b1[2]-b0[2],b1[0]-b0[0]),tgt)*.7}
      if(b===null)b=tgt;else b+=Math.max(-7*DT,Math.min(7*DT,ad(tgt,b)*(1-Math.exp(-DT/.2))));
      p.byaw.push(b);
      const lf=sp*(vx*Math.cos(b)+vz*Math.sin(b)),ls=sp*(-vx*Math.sin(b)+vz*Math.cos(b));p.lf.push(lf);p.ls.push(ls);p.spd.push(sp);
      const cyv=(p.cy[i-1]||0)+((bd<1.6&&sp>1&&!p.gk?1:0)-(p.cy[i-1]||0))*.12;p.cy.push(cyv);
      // クリップの接地中に足が後ろへ動く距離から、1周期の移動量を合わせる。
      if(i){
        const prev=p.pos[i-1],forward=sm(.45,.92,sp>.3?lf/sp:1);
        const stride=(1.48+forward*(.27+1.36*sm(4.6,6.4,sp)))*p.h;
        ph+=Math.min(2.65*DT,Math.hypot(x-prev[0],z-prev[1])/stride)*2*Math.PI
      }
      p.ph.push(ph);
      p.cr.push(p.gk?.55:p.team==='D'?.1+.75*(1-sm(6,20,bd))*(1-sm(4.5,6.5,sp)):(carry?0:.12*(1-sm(2,5,sp))));
    }
    for(let i=0;i<N;i++){const a=Math.max(0,i-4),b=Math.min(N-1,i+4),d=(b-a)*DT;p.bank.push(Math.max(-.3,Math.min(.3,ad(p.byaw[b],p.byaw[a])/d*p.spd[i]*.03)));p.acc.push(Math.max(-.14,Math.min(.14,(p.spd[b]-p.spd[a])/d*.018)))}
    // 振りかぶりから振り抜きまで同じクリップを使う。途中で速度の境界をまたいでも切り替えない。
    for(const e of p.kicks)if(e.k==='shot'){
      const f=Math.min(N-1,e.t/DT),j=Math.floor(f);
      e.motion=p.spd[j]+(p.spd[Math.ceil(f)]-p.spd[j])*(f-j)>2.4?'shot_run':'shot'
    }
    // 走り方の配分（後ろ走り・横走り）は前後0.3秒でならして、動きの切り替わりが飛ばないようにする
    {const wB=[],wS=[];for(let i=0;i<N;i++){const sp=p.spd[i],lf=p.lf[i],ls=p.ls[i],fr=sp>.3?lf/sp:1;wB.push(sm(.25,.65,-fr));wS.push(Math.sign(ls)*sm(.9,1.5,Math.abs(ls)/Math.max(.4,Math.abs(lf)))*sm(1.2,2,sp))}
      const box=a=>a.map((_,i)=>{let t=0,n=0;for(let j=Math.max(0,i-4);j<=Math.min(N-1,i+4);j++){t+=a[j];n++}return t/n});p.wB=box(box(wB));p.wS=box(box(wS))}
}
/* ---------- 3D ---------- */
const c3=document.getElementById('c3d');let R=null,scene,cam,ballM,ballSh,G,shGeo,ringGeo,offLine,shMat,sun,PR=1,laneM=[],laneG=null;let fig=[];
function tex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.anisotropy=8;return t}
// 屋外の自然光。細かな芝は短い周期のテクスチャを重ね、遠景ではミップマップで消す。
function seeded(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function turfMaterial(){
  const random=seeded(718),unit=20;
  const field=tex(125*unit,88*unit,(g,w,h)=>{
    g.fillStyle='#497b3e';g.fillRect(0,0,w,h);
    g.save();g.translate(10*unit,10*unit);g.scale(unit,unit);
    for(let i=0;i<20;i++){
      g.fillStyle=i%2?'#4d8248':'#427442';
      g.fillRect(i*5.25,-3,5.26,74)
    }
    for(let i=0;i<3200;i++){
      g.fillStyle=i%2?'rgba(222,241,129,.018)':'rgba(11,53,21,.025)';
      g.fillRect(random()*114-4,random()*80-6,.06+random()*.52,random()*22)
    }
    for(let i=0;i<25000;i++){
      const x=random()*105,z=random()*68;
      g.fillStyle=i%2?'rgba(218,231,123,.05)':'rgba(13,47,20,.07)';
      g.fillRect(x,z,.05+random()*.37,.07+random()*.23)
    }
    for(const end of [0,105]){
      const wear=g.createRadialGradient(end,34,0,end,34,7);
      wear.addColorStop(0,'rgba(161,140,75,.46)');wear.addColorStop(1,'rgba(187,167,97,0)');
      g.fillStyle=wear;g.fillRect(end-7,27,14,14)
    }
    g.strokeStyle='rgba(245,247,231,.93)';g.fillStyle='#f4f5ec';g.lineWidth=.115;
    g.strokeRect(0,0,105,68);g.beginPath();g.moveTo(52.5,0);g.lineTo(52.5,68);g.stroke();g.beginPath();g.arc(52.5,34,9.15,0,7);g.stroke();
    for(let i=0;i<2;i++){
      g.strokeRect(0,13.84,16.5,40.32);g.strokeRect(0,24.84,5.5,18.32);
      g.beginPath();g.arc(11,34,9.15,-.927,.927);g.stroke();g.beginPath();g.arc(11,34,.16,0,7);g.fill();
      for(const z of [0,68]){g.beginPath();g.arc(0,z,1,z?-Math.PI/2:0,z?0:Math.PI/2);g.stroke()}
      g.translate(105,0);g.scale(-1,1)
    }
    // ゴール枠の影は選手と同じ方向で芝に焼き込む。
    g.strokeStyle='rgba(11,26,43,.31)';g.lineWidth=.12;
    for(const x of [0,105]){
      g.beginPath();g.moveTo(x,30.34);g.lineTo(x+1.22,31.39);
      g.lineTo(x+1.22,38.71);g.lineTo(x,37.66);g.stroke()
    }
    g.restore();
    const shade=g.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'rgba(7,24,35,.53)');shade.addColorStop(.16,'rgba(7,24,35,.37)');
    shade.addColorStop(.18,'rgba(7,24,35,0)');shade.addColorStop(.86,'rgba(7,24,35,0)');shade.addColorStop(1,'rgba(7,24,35,.42)');
    g.fillStyle=shade;g.fillRect(0,0,w,h)
  });
  const turf=tex(512,512,(g,w,h)=>{
    g.fillStyle='#838383';g.fillRect(0,0,w,h);
    for(let i=0;i<80000;i++){
      g.fillStyle=i%2?'rgba(239,248,204,.32)':'rgba(10,24,8,.37)';
      g.fillRect(random()*w,random()*h,1+random(),1+3*random())
    }
  });
  turf.wrapS=turf.wrapT=THREE.RepeatWrapping;
  const mat=new THREE.MeshLambertMaterial({map:field});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.turf={value:turf};
    shader.fragmentShader='uniform sampler2D turf;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 meters = vUv * vec2(125.,88.);
      float blades = texture2D(turf,meters*.34).g;
      float tufts = texture2D(turf,meters.yx*.083).r;
      diffuseColor.rgb *= .98 + .52*(blades-.5) + .35*(tufts-.5);
    `)
  };
  return mat
}
function stadium(){
  const rand=seeded(256);
  const crowd=tex(1536,384,(g,w,h)=>{
    g.fillStyle='#263445';g.fillRect(0,0,w,h);
    const clothes=['#ddd7bf','#c23031','#214476','#fff3da','#9b222e','#1c242f','#35507a','#52647a','#bcc5ca','#1d2b38'];
    for(let r=0;r<24;r++){
      const y=r*16;
      g.fillStyle='#14212e';g.fillRect(0,y+12,w,4);
      for(let j=0;j<128;j++){
        const x=j*12+rand()*3;
        if(j%64<3){g.fillStyle='#687280';g.fillRect(j*12,y,12,13);continue}
        if(rand()<.06)continue;
        const py=y+rand()*5;
        g.globalAlpha=.6+rand()*.4;
        g.fillStyle=clothes[Math.floor(rand()*clothes.length)];
        g.fillRect(x,py+5,10,10);
        g.fillStyle=rand()<.5?'#a8775d':'#e4b493';g.fillRect(x+3,py+1,5,5);
        g.fillStyle='#291e1d';g.fillRect(x+2,py,6,2);
        if(rand()<.05){g.fillStyle='#eee9cf';g.fillRect(x-2,py-1,14,2)}
      }
    }
    g.globalAlpha=1;
    const shade=g.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'rgba(3,10,19,.74)');shade.addColorStop(1,'rgba(15,22,30,.21)');
    g.fillStyle=shade;g.fillRect(0,0,w,h)
  });
  const panels=tex(1536,96,(g,w,h)=>{
    g.textBaseline='middle';g.textAlign='center';g.font='italic 900 42px system-ui';
    for(let i=0;i<4;i++){
      g.fillStyle=['#12243a','#137461','#e8efec','#18437c'][i];g.fillRect(i*384,0,384,h);
      g.fillStyle=i===2?'#123044':'#f6fffc';g.fillText(['PLAYER EYE','///  FOOTBALL','PLAYER EYE','PLAY THE GAME'][i],i*384+192,48,346)
    }
    g.fillStyle='rgba(3,12,23,.25)';for(let y=0;y<h;y+=4)g.fillRect(0,y,w,1)
  });
  const roof=tex(512,128,(g,w,h)=>{
    g.fillStyle='#223041';g.fillRect(0,0,w,h);
    for(let x=0;x<w;x+=32){g.fillStyle='#101a29';g.fillRect(x,0,6,h);g.fillStyle='#445467';g.fillRect(x+6,0,2,h)}
    for(let y=0;y<h;y+=42){g.fillStyle='#131b29';g.fillRect(0,y,w,4)}
  });
  const lights=tex(256,32,(g,w,h)=>{
    g.fillStyle='#283342';g.fillRect(0,0,w,h);
    for(let y=3;y<30;y+=13)for(let x=3;x<230;x+=12){
      g.fillStyle='#fffae4';g.shadowColor='#e0f1ff';g.shadowBlur=9;g.fillRect(x,y,8,9)
    }
  });
  // 隅まで連続したスタンド。各段の手前と奥で同じ座席数にする。
  function band(d1,y1,d2,y2,map,repeat,color='#ffffff'){
    const xyz=[],uv=[],faces=[];
    for(let i=0;i<=160;i++){
      const a=i*Math.PI/80,cs=Math.cos(a),sn=Math.sin(a);
      for(const [d,y] of [[d1,y1],[d2,y2]]){
        xyz.push(52.5+Math.sign(cs)*Math.abs(cs)**.5*(52.5+d),y,34+Math.sign(sn)*Math.abs(sn)**.5*(34+d));
        uv.push(0,y===y1&&d===d1?0:1)
      }
      const j=i*2;if(i)faces.push(j-2,j-1,j,j,j-1,j+1)
    }
    let distance=0;
    for(let i=1;i<=160;i++){
      const j=i*6;
      distance+=Math.hypot(xyz[j]-xyz[j-6],xyz[j+2]-xyz[j-4]);
      uv[4*i]=uv[4*i+2]=distance
    }
    for(let i=0;i<uv.length;i+=2)uv[i]*=repeat/distance;
    const geo=new THREE.BufferGeometry();
    geo.setIndex(faces);geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    if(map)map.wrapS=THREE.RepeatWrapping;
    scene.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({map,color,side:THREE.DoubleSide})))
  }
  band(10,0,10,1.05,panels,10);
  band(12,0,12,2.4,null,1,'#283442');
  band(12,2.4,28,12,crowd,9);
  band(25,10.1,25,13.5,null,1,'#182534');
  band(24.9,13,24.9,13.45,null,1,'#a9b6c2');
  band(25,13.5,43,26,crowd,10);
  band(43,26,44,30,null,1,'#101c28');
  band(44,30,10,28,roof,17);
  band(10,28,10,29.2,lights,64);
  band(10,29.2,10,29.6,null,1,'#bcc8ce')
}
// 正二十面体の頂点と面の中心を基準に、五角形12枚、六角形20枚のパネルを描く。
function ballLeather(){
  const geo=new THREE.IcosahedronGeometry(1),pos=geo.attributes.position,centers=[];
  const v=new THREE.Vector3(),mid=new THREE.Vector3();
  for(let i=0;i<pos.count;i+=3){
    mid.set(0,0,0);
    for(let j=0;j<3;j++){
      v.fromBufferAttribute(pos,i+j);
      if(!centers.some(c=>c.distanceToSquared(v)<.0001))centers.push(v.clone());
      mid.add(v)
    }
    centers.push(mid.normalize().multiplyScalar(1.026).clone())
  }
  geo.dispose();
  return tex(512,256,(g,w,h)=>{
    const img=g.createImageData(w,h),rand=seeded(55);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const phi=x/w*2*Math.PI,theta=y/h*Math.PI;
      v.set(-Math.cos(phi)*Math.sin(theta),Math.cos(theta),Math.sin(phi)*Math.sin(theta));
      let best=-1,next=-1,face;
      for(const c of centers){
        const d=v.dot(c);
        if(d>best){next=best;best=d;face=c}else if(d>next)next=d
      }
      const edge=best-next,pent=face.lengthSq()<1.02;
      const col=pent?(edge<.014?[27,72,103]:[16,31,50]):[235,238,234];
      const shade=(.93+.07*rand())*(.52+.48*sm(.001,.008,edge));
      const j=(y*w+x)*4;
      for(let k=0;k<3;k++)img.data[j+k]=shade*col[k];
      img.data[j+3]=255
    }
    g.putImageData(img,0,0)
  })
}
let rotations=[];
function prepareSpin(){
  rotations=[];
  if(!R)return;
  const axis=new THREE.Vector3(),q=new THREE.Quaternion(),delta=new THREE.Quaternion();
  let spin=0;
  for(let i=0;i<N;i++){
    if(i){
      const a=BSH[i-1],b=BSH[i],dx=b[0]-a[0],dz=b[2]-a[2];
      const air=sm(.16,.45,b[1]);
      const rate=Math.hypot(dx,dz)/.11;
      if(rate>.0001){
        axis.set(dz,0,-dx).normalize();
        spin=(1-air)*rate+air*Math.min(1.15,.97*spin+.03*rate);
        q.premultiply(delta.setFromAxisAngle(axis,spin))
      }
    }
    rotations.push(q.clone())
  }
}
// 骨格から芝に落ちる影を一つの描画にまとめる。足元は濃く、離れた部位は柔らかくする。
let shadeBatch;
function makeShadows(){
  const map=tex(96,96,(g,w,h)=>{
    const grad=g.createRadialGradient(48,48,0,48,48,48);
    grad.addColorStop(0,'#071421');grad.addColorStop(.35,'rgba(7,20,33,.77)');grad.addColorStop(1,'rgba(7,20,33,0)');
    g.fillStyle=grad;g.fillRect(0,0,w,h)
  });
  shMat=new THREE.MeshBasicMaterial({map,transparent:true,opacity:.29,depthWrite:false});
  const geometry=new THREE.PlaneGeometry(1,1);geometry.rotateX(-Math.PI/2);
  shadeBatch=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({map,transparent:true,opacity:.29,depthWrite:false}),400);
  shadeBatch.frustumCulled=false;shadeBatch.count=0;scene.add(shadeBatch)
}
function shadeRig(rig){
  const {legs,head,spine}=rig;
  const hips=legs[0].hip.parent;
  const chains=[[hips,spine,.33],[spine,head,.27],[head,head,.22]];
  for(const l of legs)chains.push([l.hip,l.knee,.18],[l.knee,l.foot,.14],[l.foot,l.toe,.12]);
  for(const side of ['Left','Right']){
    const arm=rig.find(side+'Arm'),elbow=rig.find(side+'ForeArm'),hand=rig.find(side+'Hand');
    chains.push([arm,elbow,.12],[elbow,hand,.105])
  }
  return chains
}
function castShades(){
  shadeBatch.count=0;
  if(!skinReady)return;
  const a=ik.axis,b=ik.bend,m=ik.inv;
  for(const o of fig){
    if(!o.g.visible||!o.rig||o.op<.6)continue;
    o.g.updateMatrixWorld(true);
    for(const [start,end,r] of o.rig.shadow){
      a.setFromMatrixPosition(start.matrixWorld);b.setFromMatrixPosition(end.matrixWorld);
      const ax=a.x+.5*a.y,az=a.z+.43*a.y,bx=b.x+.5*b.y,bz=b.z+.43*b.y;
      const width=2*r+.075*(a.y+b.y),length=width+Math.hypot(bx-ax,bz-az);
      m.makeRotationY(-Math.atan2(bz-az,bx-ax)).scale(ik.offset.set(length,1,width));
      m.setPosition((ax+bx)/2,.012,(az+bz)/2);
      shadeBatch.setMatrixAt(shadeBatch.count++,m)
    }
  }
  shadeBatch.instanceMatrix.needsUpdate=true
}
function init3D(){
  try{R=new THREE.WebGLRenderer({canvas:c3,antialias:true})}catch(e){R=null;return}
  PR=Math.min(1.5,devicePixelRatio||1);R.setPixelRatio(PR);
  scene=new THREE.Scene();scene.background=tex(4,256,(g,w,h)=>{const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#5E9BD6');gr.addColorStop(.55,'#A9CDEA');gr.addColorStop(1,'#DCEBF5');g.fillStyle=gr;g.fillRect(0,0,w,h)});scene.fog=new THREE.FogExp2('#b8cbd9',.005);
  cam=new THREE.PerspectiveCamera(60,1,.1,400);cam.rotation.order='YXZ';
  scene.add(new THREE.HemisphereLight('#f1f6ff','#ac946d',.58));
  sun=new THREE.DirectionalLight('#fff4dc',.78);
  scene.add(sun);scene.add(sun.target);
  const fill=new THREE.DirectionalLight('#d4eaff',.25);fill.position.set(28,12,16);scene.add(fill);
  const pitch=new THREE.Mesh(new THREE.PlaneGeometry(125,88),turfMaterial());
  pitch.rotation.x=-Math.PI/2;pitch.position.set(52.5,0,34);scene.add(pitch);
  stadium();
  for(const[fx,fz]of[[0,0],[105,0],[0,68],[105,68]]){const pole=new THREE.Mesh(new THREE.CylinderGeometry(.02,.02,1.5,6),new THREE.MeshBasicMaterial({color:'#F4F4F2'}));pole.position.set(fx,.75,fz);scene.add(pole);
    const fl=new THREE.Mesh(new THREE.PlaneGeometry(.4,.28),new THREE.MeshBasicMaterial({color:'#E53935',side:THREE.DoubleSide}));fl.position.set(fx+(fx?-.2:.2),1.36,fz);scene.add(fl)}
  const pm=new THREE.MeshLambertMaterial({color:'#fff'}),net=tex(128,128,(g,w,h)=>{g.strokeStyle='rgba(255,255,255,.86)';g.lineWidth=1.55;for(let i=0;i<=w;i+=16){g.beginPath();g.moveTo(i,0);g.lineTo(i,h);g.moveTo(0,i);g.lineTo(w,i);g.stroke()}});
  for(const gx of[0,105]){const d=gx?1:-1;
    for(const gz of[30.34,37.66]){const p=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,2.44,8),pm);p.position.set(gx,1.22,gz);scene.add(p)}
    const bar=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,7.32,8),pm);bar.rotation.x=Math.PI/2;bar.position.set(gx,2.44,34);scene.add(bar);
    const nmt=new THREE.MeshBasicMaterial({map:net,transparent:true,side:THREE.DoubleSide,depthWrite:false});
    const meshMap=(nx,ny)=>{const m=nmt.clone();m.map=net.clone();m.map.wrapS=m.map.wrapT=THREE.RepeatWrapping;m.map.repeat.set(nx,ny);m.map.needsUpdate=true;return m};
    const back=new THREE.Mesh(new THREE.PlaneGeometry(7.32,2.44,36,12),meshMap(6,2));if(gx)goalNets.back=back;back.rotation.y=Math.PI/2;back.position.set(gx+d*2,1.22,34);scene.add(back);
    for(const gz of[30.34,37.66]){const s=new THREE.Mesh(new THREE.PlaneGeometry(2,2.44,10,12),meshMap(1.6,2));if(gx)goalNets[gz<34?'left':'right']=s;s.position.set(gx+d,1.22,gz);scene.add(s)}
    const top=new THREE.Mesh(new THREE.PlaneGeometry(2,7.32),meshMap(1.6,6));top.rotation.x=Math.PI/2;top.position.set(gx+d,2.44,34);scene.add(top)}
  shGeo=new THREE.PlaneGeometry(1.6,1.6);makeShadows();ringGeo=new THREE.RingGeometry(.62,.8,28);laneG=new THREE.PlaneGeometry(1,1);laneG.translate(.5,0,0);
  // パスコースの帯: 進む向きが分かるよう矢印を並べた模様（芝に埋もれないよう縁を暗くする）
  const laneTx=tex(96,48,(c,w,h)=>{c.clearRect(0,0,w,h);const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.16,'rgba(10,20,16,.85)');g.addColorStop(.3,'#ffffff');g.addColorStop(.7,'#ffffff');g.addColorStop(.84,'rgba(10,20,16,.85)');g.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=g;c.fillRect(0,0,w,h);
    c.globalCompositeOperation='destination-out';c.beginPath();for(const x0 of[0,w]){c.moveTo(x0-12,0);c.lineTo(x0+10,h/2);c.lineTo(x0-12,h);c.lineTo(x0-2,h);c.lineTo(x0+20,h/2);c.lineTo(x0-2,0)}c.closePath();c.fill()});
  laneTx.wrapS=laneTx.wrapT=THREE.RepeatWrapping;
  for(let i=0;i<12;i++){const t2=laneTx.clone();t2.needsUpdate=true;
    const m=new THREE.Mesh(laneG,new THREE.MeshBasicMaterial({map:t2,color:'#3DDC97',transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));
    m.rotation.order='YXZ';m.rotation.x=-Math.PI/2;m.visible=false;m.renderOrder=2;scene.add(m);laneM.push(m)}offLine=new THREE.Mesh(new THREE.PlaneGeometry(.22,68),new THREE.MeshBasicMaterial({color:'#FFC53D',transparent:true,opacity:.7,depthWrite:false}));offLine.rotation.x=-Math.PI/2;offLine.visible=false;scene.add(offLine);
  const C=(rt,rb,h,n)=>new THREE.CylinderGeometry(rt,rb,h,n||12),Sp=(r,c,d)=>new THREE.SphereGeometry(r,16,12,0,7,c||0,d||Math.PI);
  G={torso:C(.2,.155,.44,16),pelvis:C(.155,.165,.2,14),sh:Sp(.062),neck:C(.048,.055,.09),head:Sp(.105),hair:Sp(.112,0,1.75),
    sleeve:C(.056,.05,.16),uarm:C(.042,.037,.15),farm:C(.036,.029,.26),hand:Sp(.04),thS:C(.092,.082,.22),thK:C(.074,.058,.22),knee:Sp(.058),
    shin:new THREE.LatheGeometry([[.036,-.4],[.04,-.34],[.05,-.25],[.062,-.14],[.06,-.06],[.052,0]].map(a=>new THREE.Vector2(a[0],a[1])),14),bootU:Sp(.06),sole:new THREE.BoxGeometry(.275,.026,.098),torsoL:new THREE.LatheGeometry([[.15,0],[.163,.05],[.168,.13],[.182,.23],[.198,.32],[.205,.385],[.186,.425],[.12,.452],[.06,.464]].map(a=>new THREE.Vector2(a[0],a[1])),22),num:new THREE.PlaneGeometry(.2,.2),eye:Sp(.013),ear:Sp(.03),nose:Sp(.018),brow:new THREE.BoxGeometry(.012,.01,.12),collar:C(.062,.07,.035,12)};
  ballM=new THREE.Mesh(new THREE.SphereGeometry(.11,36,24),new THREE.MeshPhongMaterial({map:ballLeather(),specular:0x28292a,shininess:30}));scene.add(ballM);
  ballSh=new THREE.Mesh(new THREE.PlaneGeometry(.42,.42),shMat.clone());ballSh.rotation.x=-Math.PI/2;scene.add(ballSh);
}
/* ===== 骨格モデル（Mixamo）パス ===== */
let GLB=null,CLIPMETA={},skinReady=false,MODELSCALE=0.46,FOOTY=0;const FACE=Math.PI/2;
// クリップごとの蹴り足と、ボールに当たる瞬間（素材を実測した値）
const CL={pass:{f:'L',c:.3,pre:.3,post:.3},push:{f:'R',c:.27,pre:.27,post:.2},shot:{f:'R',c:.82,pre:.6,post:.6},shot_run:{f:'R',c:.47,pre:.45,post:.6},
  trap:{f:'R',c:.55,pre:.35,post:.35},header:{c:1,pre:.5,post:.35,hop:.34},tackle:{f:'R',c:.67,pre:.4,post:.3,wm:.65}};
const GKC={gk_dive:{c:1.15,t0:.45},gk_block:{c:.95,t0:.3},gk_catch:{c:1,t0:.2}};
let GKD=null,UPL=[0,1,0],PM3=null,ROOT={},CONT={},PLANT={},NOCULL=false,NODRAW=false;
function prepClip(c){const U=UPL,key=c.name.replace('CLIP_',''),tr=c.tracks.map(t=>{if(/Hips\.position$/.test(t.name)){const v=t.values.slice(),rec=GKC[key]&&key!=='gk_catch'?{t:Array.from(t.times),x:[],z:[]}:null,w=new THREE.Vector3();
    for(let i=0;i<v.length;i+=3){const d=v[i]*U[0]+v[i+1]*U[1]+v[i+2]*U[2];
      if(rec&&PM3){w.set(v[i]-U[0]*d,v[i+1]-U[1]*d,v[i+2]-U[2]*d).applyMatrix3(PM3);rec.x.push(w.x);rec.z.push(w.z)}
      v[i]=U[0]*d;v[i+1]=U[1]*d;v[i+2]=U[2]*d}
    if(rec)ROOT[key]=rec;return new THREE.VectorKeyframeTrack(t.name,t.times.slice(),v)}return t});
  return new THREE.AnimationClip(c.name,c.duration,tr)}
function rootAt(r,t){const T=r.t;let k=0;while(k<T.length-2&&T[k+1]<t)k++;const u=Math.max(0,Math.min(1,(t-T[k])/((T[k+1]-T[k])||1)));return[r.x[k]+(r.x[k+1]-r.x[k])*u,r.z[k]+(r.z[k+1]-r.z[k])*u]}
function b64buf(b){const s=atob(b),n=s.length,u=new Uint8Array(n);for(let i=0;i<n;i++)u[i]=s.charCodeAt(i);return u.buffer}
function loadGLB(){if(!R||!THREE.GLTFLoader||!window.GLB_B64)return;try{new THREE.GLTFLoader().parse(b64buf(window.GLB_B64),'',g=>{GLB=g;CLIPMETA={};ROOT={};g.scene.updateMatrixWorld(true);
    g.scene.traverse(x=>{if(x.isBone&&/Hips$/.test(x.name)&&x.parent){const q=new THREE.Quaternion();x.parent.getWorldQuaternion(q);const u=new THREE.Vector3(0,1,0).applyQuaternion(q.invert?q.invert():q.inverse());UPL=[u.x,u.y,u.z];PM3=new THREE.Matrix3().setFromMatrix4(x.parent.matrixWorld)}});
    g.animations.forEach(c=>{const key=c.name.replace('CLIP_','');CLIPMETA[key]={clip:prepClip(c),dur:c.duration}});
    g.scene.traverse(x=>{if(x.isMesh&&x.material.map){
      const map=x.material.map;map.encoding=THREE.LinearEncoding;map.anisotropy=4;
      fabricMaps[x.material.name]=map;
      if(x.material.name==='Bottommat')fitShorts(x.geometry)
    }});
    measureModel();measureContacts();skinReady=true;if(sc)onModelReady()},e=>{skinReady=false})}catch(e){skinReady=false}}
function measureModel(){try{const tmp=THREE.SkeletonUtils.clone(GLB.scene),tm=new THREE.AnimationMixer(tmp),ia=tm.clipAction(CLIPMETA.idle.clip);ia.play();ia.setEffectiveWeight(1);ia.time=.5;tm.update(0);tmp.updateMatrixWorld(true);
  let head=-1e9,foot=1e9;const w=new THREE.Vector3();tmp.traverse(x=>{if(x.isBone){x.getWorldPosition(w);if(/Head/i.test(x.name))head=Math.max(head,w.y);if(/Foot|Toe/i.test(x.name))foot=Math.min(foot,w.y)}});
  if(head>foot){MODELSCALE=1.62/(head-foot);FOOTY=foot}
}catch(e){}}
// 各クリップで、ボールに当たる瞬間に蹴り足がどこにあるかを測る（モデル内の座標）
function measureContacts(){try{const tmp=THREE.SkeletonUtils.clone(GLB.scene),tm=new THREE.AnimationMixer(tmp),w=new THREE.Vector3();let L,R2;
  tmp.traverse(x=>{if(x.isBone){if(/LeftToeBase$/.test(x.name))L=x;if(/RightToeBase$/.test(x.name))R2=x}});if(!L||!R2)return;
  for(const k in CL){const d=CL[k];if(!CLIPMETA[k]||!d.f)continue;tm.stopAllAction();const a=tm.clipAction(CLIPMETA[k].clip);a.play();a.setEffectiveWeight(1);a.time=Math.min(CLIPMETA[k].dur-.01,d.c);tm.update(0);tmp.updateMatrixWorld(true);
    (d.f==='L'?L:R2).getWorldPosition(w);CONT[k]=[w.x,w.z];
    (d.f==='L'?R2:L).getWorldPosition(w);PLANT[k]=[w.x,w.z]}}catch(e){}}
const fabricMaps={};
const HAIRC=['#2B2320','#17120F','#3E2A1C','#5A4025','#1E1A18','#8A6A3A'],SKINC=['#C49A7A','#BD9070','#CBA283','#B68564'],BOOT=['#17181C','#F2F4F3','#17181C','#E64A19','#1E88E5','#17181C','#D4E157'];
function hashS(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
// 見た目の個人差（体格・髪・靴）。実在選手の外見を再現したものではなく、見分けやすくするための割り当て
function lookOf(p){const h=hashS((p.name||'x'+p.i)+'|'+(p.team==='A'?sc.teamA:sc.teamD)+'|'+(p.num??''));return{hair:HAIRC[h%6],skin:SKINC[(h>>>3)%4],boot:BOOT[(h>>>6)%7],bald:false,wf:.93+((h>>>13)%8)*.022}}
// Remy のバインド姿勢で膝まわりのゆとりを詰め、ソックスと裾の間を出す。
function fitShorts(geo){
  const v=geo.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=v.getX(i),y=v.getY(i),z=v.getZ(i);
    const u=sm(1.45,1.07,y),cx=Math.sign(x)*.212;
    v.setXYZ(i,x+(cx-x)*.31*u,y,z-(z+.03)*.35*u)
  }
  v.needsUpdate=true;geo.computeVertexNormals()
}
// スキニング前の座標を使い、生地の変形と一緒に胸番号と背番号も動かす。
function kitShader(shader,uniforms,paint){
  Object.assign(shader.uniforms,uniforms);
  shader.vertexShader='varying vec3 kitPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nkitPos=position;');
  shader.fragmentShader='varying vec3 kitPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\n'+paint)
}
function skinMats(p,lk){const [kit,sh,so]=kitOf(p),col={Topmat:kit,Bottommat:sh,Sockmat:so,Shoesmat:lk.boot,Bodymat:lk.skin,Hairmat:lk.hair,Eyelashmat:'#15100d'},set={};
  for(const k in col){
    const gloss=k==='Shoesmat'?.17:k==='Bodymat'?.055:.035;
    const color=new THREE.Color(col[k]);
    if(k==='Shoesmat')color.lerp(new THREE.Color(0xffffff),.25);
    set[k]=new THREE.MeshPhongMaterial({color,map:fabricMaps[k]||null,skinning:true,
      specular:new THREE.Color(gloss,gloss,gloss),shininess:k==='Shoesmat'?36:16});
  }
  set.Topmat.color.multiplyScalar(1.11);
  if(p.num!=null){
    const flip=set.Topmat.userData.flip={value:1},number={value:numberTex(p.num,kit)};
    set.Topmat.onBeforeCompile=shader=>{
      shader.fragmentShader='uniform sampler2D shirtNumber; uniform float flip;\n'+shader.fragmentShader;
      kitShader(shader,{shirtNumber:number,flip},`
        bool back = kitPos.z < 0.;
        vec2 printed = vec2(kitPos.x*flip*(back ? -1. : 1.),kitPos.y-2.65)/(back ? .63 : .34)+.5;
        if(all(greaterThan(printed,vec2(0.))) && all(lessThan(printed,vec2(1.)))){
          vec4 ink = texture2D(shirtNumber,printed);
          diffuseColor.rgb = mix(diffuseColor.rgb,ink.rgb,ink.a);
        }
      `)
    }
  }
  set.Bottommat.onBeforeCompile=shader=>{
    shader.fragmentShader='uniform vec3 kneeTint;\n'+shader.fragmentShader;
    kitShader(shader,{kneeTint:{value:new THREE.Color(lk.skin).multiplyScalar(.87)}},`
      float hem = smoothstep(1.292,1.306,kitPos.y);
      diffuseColor.rgb = mix(kneeTint,diffuseColor.rgb,hem);
      diffuseColor.rgb += .22*(1.-smoothstep(.009,.016,abs(kitPos.y-1.344)));
    `)
  }
  return set
}
const numTex={};
function numberTex(n,kit){const key=n+kit;if(numTex[key])return numTex[key];return numTex[key]=tex(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle=lum(kit)>.6?'#16233F':'#FFF6DC';c.textAlign='center';c.textBaseline='middle';c.font='800 '+(String(n).length>1?86:100)+'px system-ui,sans-serif';c.fillText(n,w/2,h/2+6,w-8)})}
// 同じ骨格・同じポーズの脚だけを一人称用に描画する。カメラ近くで腕や顔が切れないようにする。
const legMeshes=new WeakMap();
function legGeometry(mesh){
  const src=mesh.geometry;
  if(legMeshes.has(src))return legMeshes.get(src);
  const {skinWeight,skinIndex}=src.attributes;
  const lower=mesh.skeleton.bones.map(b=>/Leg|Foot|Toe/.test(b.name));
  const legVertex=i=>{
    let w=0;
    for(let k=0;k<4;k++)if(lower[skinIndex.array[i*4+k]])w+=skinWeight.array[i*4+k];
    return w>.45
  };
  const idx=src.index.array,triangles=[];
  for(let j=0;j<idx.length;j+=3){
    if(legVertex(idx[j])||legVertex(idx[j+1])||legVertex(idx[j+2]))
      triangles.push(idx[j],idx[j+1],idx[j+2])
  }
  const geo=new THREE.BufferGeometry();
  for(const [name,attribute] of Object.entries(src.attributes))geo.setAttribute(name,attribute);
  geo.setIndex(triangles);legMeshes.set(src,geo);return geo
}
function buildSkins(){
  for(const o of fig){scene.remove(o.g);if(o.sh)scene.remove(o.sh);if(o.ring){scene.remove(o.ring);o.ring.material.dispose()}if(o.mats)o.mats.forEach(m=>m.dispose());if(o.mixer)o.mixer.stopAllAction();o.g.traverse(x=>{if(x.isSkinnedMesh&&x.skeleton)x.skeleton.dispose()});if(o.lab){o.lab.material.map.dispose();o.lab.material.dispose()}}
  fig=[];
  for(const p of P){
    const g=THREE.SkeletonUtils.clone(GLB.scene),lk=lookOf(p),ms=skinMats(p,lk),ul=Object.values(ms);let bodyMesh=null;
    g.traverse(x=>{if(x.isMesh){x.frustumCulled=false;x.castShadow=false;const nm=x.material&&x.material.name;if(nm==='Bodymat'&&x.isSkinnedMesh)bodyMesh=x;if(ms[nm])x.material=ms[nm];if(nm==='Hairmat'&&lk.bald)x.visible=false}});
    const mix=new THREE.AnimationMixer(g),A={};
    for(const k in CLIPMETA){const a=mix.clipAction(CLIPMETA[k].clip);a._dur=CLIPMETA[k].dur;a.play();a.setEffectiveWeight(0);A[k]=a}
    const sh=new THREE.Mesh(shGeo,shMat);sh.rotation.x=-Math.PI/2;sh.position.y=.02;sh.scale.set(.98,.76,1);scene.add(sh);
    const ring=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color:'#3DDC97',transparent:true,opacity:.9,depthWrite:false,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.y=.03;ring.visible=false;scene.add(ring);
    const s1=MODELSCALE*p.h;let lab=null;
    if(p.name){const [kit]=kitOf(p);const lt=tex(320,96,(c,w,h)=>{c.font='700 44px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';const tx=sc.src==='trk'?p.name:(p.num!=null?p.num+' ':'')+p.name,tw=Math.min(w-8,c.measureText(tx).width+36);c.fillStyle='rgba(6,12,10,.72)';c.beginPath();const x0=(w-tw)/2;c.moveTo(x0+24,14);c.arcTo(x0+tw,14,x0+tw,82,24);c.arcTo(x0+tw,82,x0,82,24);c.arcTo(x0,82,x0,14,24);c.arcTo(x0,14,x0+tw,14,24);c.fill();c.fillStyle=mix2(kit,'#ffffff',.55);c.fillText(tx,w/2,50,w-30)});
      lab=new THREE.Sprite(new THREE.SpriteMaterial({map:lt,transparent:true,depthWrite:false}));lab.scale.set(2.2/(s1*lk.wf),.66/s1,1);lab.position.y=(1.98-FOOTY*MODELSCALE)/MODELSCALE+FOOTY;g.add(lab)}
    g.rotation.order='YXZ';g.scale.set(s1*lk.wf,s1,s1*lk.wf);scene.add(g);fig.push({g,sh,ring,skin:true,kit:ms,bodyMesh,rig:rigFor(bodyMesh),mixer:mix,A,mats:ul,lab,op:1,s1,wf:lk.wf});
  }
}
// モーションのつま先を基準に、支持脚は接地点、蹴り脚はボールへ近づける。
// 左右反転や体格差は腰の親座標に変換してから解く。前の描画フレームには依存しない。
function rigFor(body){
  const bones=body.skeleton.bones,find=name=>bones.find(b=>b.name.endsWith(name));
  const legs=['Left','Right'].map(side=>({
    hip:find(side+'UpLeg'),knee:find(side+'Leg'),foot:find(side+'Foot'),toe:find(side+'ToeBase')
  }));
  const head=find('Head'),spine=find('Spine2'),restore=[];
  for(const bone of [head,spine,...legs.flatMap(l=>[l.hip,l.knee,l.foot])])
    restore.push({bone,q:bone.quaternion.clone()});
  const rig={legs,head,spine,restore,find,posed:false};rig.shadow=shadeRig(rig);return rig
}
let ik;
function solveLeg(l,offset){
  const {hip,knee,foot}=l;
  const {inv,delta,axis,across,bend,rot,orientation}=ik;
  inv.copy(hip.parent.matrixWorld).invert();
  delta.setFromMatrixPosition(foot.matrixWorld).add(offset).applyMatrix4(inv).sub(hip.position);
  const a=knee.position.length(),b=foot.position.length();
  const d=Math.min(a+b-.001,Math.max(Math.abs(a-b)+.001,delta.length()));
  const along=(a*a+d*d-b*b)/(2*d);
  axis.copy(delta).normalize();
  across.copy(knee.position).applyQuaternion(hip.quaternion);
  bend.copy(across).addScaledVector(axis,-axis.dot(across));
  if(bend.lengthSq()<.0001)return;
  bend.setLength(Math.sqrt(Math.max(0,a*a-along*along))).addScaledVector(axis,along);
  orientation.copy(hip.quaternion).multiply(knee.quaternion).multiply(foot.quaternion);
  rot.setFromUnitVectors(across.normalize(),delta.copy(bend).normalize());
  hip.quaternion.premultiply(rot);
  // 足首の向きを維持し、膝の曲げ方向を元のモーションから引き継ぐ。
  delta.copy(axis).multiplyScalar(d).sub(bend).applyQuaternion(rot.copy(hip.quaternion).invert()).normalize();
  across.copy(foot.position).applyQuaternion(knee.quaternion).normalize();
  knee.quaternion.premultiply(rot.setFromUnitVectors(across,delta));
  foot.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert().multiply(orientation)
}
function refinePose(p,o,f,by,cycle,sp,W,one,mir,weight){
  if(!ik){
    ik={inv:new THREE.Matrix4(),rot:new THREE.Quaternion(),orientation:new THREE.Quaternion()};
    for(const k of ['delta','axis','across','bend','toe','offset'])ik[k]=new THREE.Vector3()
  }
  const rig=o.rig;
  for(const r of rig.restore)r.q.copy(r.bone.quaternion);
  rig.posed=true;
  if(p.gk&&one)return;
  // 走りながら先に顔、続いて肩をボールの方向へ向ける。
  const turn=Math.max(-1.2,Math.min(1.2,ad(yawAt(p,f),by)))*(mir?1:-1)*(1-weight);
  for(const [b,amount] of [[rig.spine,.22],[rig.head,.78]]){
    b.parent.updateWorldMatrix(true,false);
    ik.axis.set(0,1,0).transformDirection(ik.inv.copy(b.parent.matrixWorld).invert());
    b.quaternion.premultiply(ik.rot.setFromAxisAngle(ik.axis,turn*amount))
  }
  if(one?.name==='header'||one?.name==='cheer')return;
  for(const [j,l] of rig.legs.entries()){
    const toe=l.toe.getWorldPosition(ik.toe),offset=ik.offset.set(0,0,0);
    const stance=(1-sm(.02,.09,toe.y))*(1-weight);
    if(stance>0){
      // 反転後も同じ足で芝を押すよう、モーション別に接地の中心を合わせる。
      const phase=cycle-(j===0?.43:-.08)-.035*W.sprint;
      const diff=phase-Math.round(phase);
      const lock=stance*sm(.8,1.9,sp)*(1-sm(.13,.32,Math.abs(diff)));
      if(lock>.01){
        // 歩幅中心の時刻を移動距離から逆算し、接地中の足を同じ芝の位置に保つ。
        const center=(cycle-(mir?.5:0)-diff)*2*Math.PI;
        let a=Math.floor(f);
        while(a>0&&p.ph[a]>center)a--;
        while(a<N-2&&p.ph[a+1]<center)a++;
        const u=Math.max(0,Math.min(1,(center-p.ph[a])/((p.ph[a+1]-p.ph[a])||1)));
        const at=Math.min(N-1,a+u),q=sample(p.pos,at),yaw=yawAt(p,at,p.byaw);
        const side=(j===0?1:-1)*(mir?-1:1)*.072;
        const fore=j===0?.16*W.strafe_l-.09*W.strafe_r:.2*W.strafe_r+.075*W.back;
        const sin=Math.sin(yaw),cos=Math.cos(yaw);
        offset.set(q[0]+side*sin+fore*cos-toe.x,0,q[1]-side*cos+fore*sin-toe.z);
        offset.clampLength(0,.16).multiplyScalar(lock);
      }
      offset.y=Math.max(0,Math.min(.09,.035-toe.y))*stance
    }
    if(one?.event&&CL[one.name].f===(j?'R':'L')){
      const e=one.event,dt=Math.abs(f*DT-e.t);
      if(dt<.14){
        const h=ballShown(e.t/DT)[1];
        offset.y+=Math.max(-.32,Math.min(.4,h-.05-toe.y))*weight*(1-sm(.01,.14,dt))
      }
    }
    if(one?.event&&PLANT[one.name]&&CL[one.name].f!==(j?'R':'L')){
      // ボールに触れる直前から振り抜きまで、軸足をインパクト時の接地点に残す。
      const e=one.event,dt=Math.abs(f*DT-e.t);
      const hold=weight*(1-sm(.055,.18,dt))*(1-sm(.045,.12,toe.y));
      if(hold>.001){
        const at=e.t/DT,q=sample(p.pos,at),yaw=yawAt(p,at,p.byaw);
        const [x,z]=PLANT[one.name],s=o.s1*o.wf,side=mir?-x:x;
        const dx=q[0]+s*(side*Math.sin(yaw)+z*Math.cos(yaw))-toe.x;
        const dz=q[1]+s*(z*Math.sin(yaw)-side*Math.cos(yaw))-toe.z;
        offset.addScaledVector(ik.delta.set(dx,0,dz).clampLength(0,.17),hold);
        offset.y+=Math.max(0,.035-toe.y)*hold
      }
    }
    if(offset.lengthSq()>.000001)solveLeg(l,offset)
  }
}
function poseSkin(p,o,f,bs,goal,by,x,z,i,dn){
  const fi=Math.max(0,Math.min(N-1,Math.floor(f))),f2=Math.min(N-1,fi+1),uu=f-fi,LI=a=>a[fi]+(a[f2]-a[fi])*uu;
  const t=f*DT,sp=LI(p.spd),A=o.A,phc=LI(p.ph),m1=o.s1;
  let one=null,hop=0,mnear=0;
  for(const e of p.kicks){let name;if(e.k==='block')name='tackle';else if(e.k==='recv'){if(e.skip)continue;name='trap'}else if(e.f==='H')name='header';else if(e.k==='shot')name=e.motion;else name=e.s==='push'&&A.push?'push':(e.big&&A.shot?'shot':'pass');
    const d=CL[name];if(!A[name]||!d||e.nk)continue;const lt=t-e.t+d.c,s0=Math.max(0,d.c-d.pre),e1=Math.min(A[name]._dur-.02,d.c+d.post);
    if(d.f&&e.f&&e.f!=='H'&&e.f!==d.f)mnear=Math.max(mnear,sm(s0-.3,s0-.04,lt)*(1-sm(e1+.04,e1+.3,lt))); // 左右反転の前後は、左右非対称なドリブルの動きを先に抜いておく
    if(lt>=s0&&lt<e1){let w=(d.wm||1)*sm(s0,s0+.12,lt)*(1-sm(e1-.18,e1,lt));if(name==='trap'){
        const touch=1-sm(.015,.22,Math.abs(t-e.t));
        w*=1-sm(2.2,4,sp)*(1-.72*touch)
      } // 走りながら受けるときは足を止めない
      if(w>.001&&(!one||w>one.w)){one={name,event:e,lt,w,mir:!!(d.f&&e.f&&e.f!=='H'&&e.f!==d.f)};hop=d.hop?d.hop*Math.sin(Math.PI*Math.max(0,Math.min(1,(lt-d.c+.3)/.55))):0}}}
  if(p.gk&&p.team==='D'&&GKD){const cn=A[GKD.clip]?GKD.clip:'gk_dive',gc=GKC[cn];if(A[cn]){const tau=gc.c+(t-GKD.tArr);
    if(tau>=gc.t0){const tt=Math.min(A[cn]._dur-.02,tau);one={name:cn,lt:tt,w:sm(gc.t0,gc.t0+.15,tau),mir:cn!=='gk_catch'&&GKD.mir};by+=ad(GKD.by,by)*one.w;hop=0;
      const r=ROOT[cn];if(r){const a=rootAt(r,tt),b=rootAt(r,gc.t0),c=rootAt(r,gc.c),reach=Math.abs(c[0]-b[0])*m1||1,k=Math.max(.3,Math.min(1.7,(Math.abs(GKD.lat)-.3)/reach)); // 飛ぶ距離をシュートのコースに合わせる
        const la=(a[0]-b[0])*m1*k*(one.mir?-1:1),fw=(a[1]-b[1])*m1*.5;x+=la*Math.sin(by)+fw*Math.cos(by);z+=-la*Math.cos(by)+fw*Math.sin(by)}}}}
  if(goal&&!one&&p.i===sc.shooter&&A.cheer){const lt=t-resultTime-.12;if(lt>=0)one={name:'cheer',lt:lt<A.cheer._dur-.05?lt:1.2+((lt-1.2)%1.6),w:sm(0,.3,lt),mir:false}}
  const mir=!!(one&&one.mir),w1=one?one.w:0,W={sprint:0,back:0,strafe_l:0,strafe_r:0};let sprW=0;
  if(p.gk&&sp<.9)W.gk_idle=1;
  else{
    const jogW=Math.min(1,Math.max(0,(sp-.7)/1.1)),wS=LI(p.wS)*(mir?-1:1),wb=A.back?LI(p.wB):0,sn=wS>0?'strafe_r':'strafe_l',ws=A[sn]?Math.abs(wS):0,fw=jogW*(1-wb)*(1-ws);
    sprW=A.sprint?sm(4.6,6.4,sp):0;const drW=A.dribble?LI(p.cy)*sm(1,2,sp)*(1-.6*sprW)*(1-mnear):0;
    W.idle=1-jogW;W.back=jogW*wb;W[sn]=jogW*(1-wb)*ws;W.dribble=fw*drW;W.sprint=fw*(1-drW)*sprW;W.jog=fw*(1-drW)*(1-sprW);
  }
  const cyc=phc/(2*Math.PI)+(mir?.5:0); // 左右反転中は半歩ずらすと走りが連続して見える
  for(const k in A){const a=A[k];let w=(W[k]||0)*(1-w1);if(one&&k===one.name)w+=w1;a.setEffectiveWeight(w);if(w>0){const d=a._dur;let tt;
    if(one&&k===one.name)tt=one.lt;
      else if(k==='idle'||k==='gk_idle')tt=t%d;
      else{
        const phase=k==='dribble'?(cyc+.05)/2:cyc+(k==='strafe_r'?.62:k==='strafe_l'||k==='back'?.12:0);
        tt=(phase%1)*d
      }
      a.time=Math.max(0,tt)}}
  if(o.rig.posed)for(const r of o.rig.restore)r.bone.quaternion.copy(r.q);
  o.mixer.update(0);
  o.g.scale.set(mir?-m1*o.wf:m1*o.wf,m1,m1*o.wf);const flip=o.kit.Topmat.userData.flip;
  if(flip)flip.value=mir?-1:1;
  const lean=(1-w1)*(LI(p.acc)*.9+.05*sprW),bank=(1-w1)*LI(p.bank)*.55;
  o.g.position.set(x,-FOOTY*m1+hop,z);o.g.rotation.set(lean,FACE-by,bank);
  refinePose(p,o,f,by,cyc,sp,W,one,mir,w1);
  const est=p.est[i],op=dn<1.3?.3:est?.5:1;if(o.op!==op){o.op=op;for(const m of o.mats){m.transparent=op<1;m.opacity=op;m.needsUpdate=true}}
  o.g.visible=true;if(o.sh){o.sh.position.set(x,.02,z);o.sh.visible=!est}if(o.lab){
    o.lab.visible=S.labels&&dn>3;
    const scale=Math.min(1,dn/7);
    o.lab.scale.set((mir?-1:1)*2.2*scale/(m1*o.wf),.66*scale/m1,1)
  }
}
function buildFigures(){
  if(!R)return;
  if(skinReady&&GLB){buildSkins();return;}
  for(const o of fig){scene.remove(o.g);if(o.mats)o.mats.forEach(m=>{if(m.map)m.map.dispose();m.dispose()});if(o.lab){o.lab.material.map.dispose();o.lab.material.dispose()}}
  fig=[];
  for(const p of P){
    const g=new THREE.Group(),[kit,sh,so]=kitOf(p);
    const hv=(p.i*7+sc.n*3)%11,hairC=['#2B2320','#17120F','#3E2A1C','#5A4025','#1E1A18'][hv%5],boot=['#16181B','#F2F4F3','#16181B','#E64A19','#1E88E5','#16181B','#D4E157'][hv%7];
    const mats=[kit,sh,so,'#C49A7A',hairC,boot,'#1B1411','#A9805F','#101214'].map(c=>new THREE.MeshLambertMaterial({color:c,transparent:true,side:THREE.DoubleSide}));
    mats.push(new THREE.MeshLambertMaterial({transparent:true,side:THREE.DoubleSide,map:tex(512,128,(c,w,h)=>{c.fillStyle=kit;c.fillRect(0,0,w,h);c.fillStyle=mix(kit,'#000000',.24);for(const u of[0,.5,1])c.fillRect(u*w-13,0,26,h);c.fillStyle=mix(kit,'#ffffff',.2);c.fillRect(0,0,w,8);c.fillStyle=mix(kit,'#000000',.12);c.fillRect(0,h-6,w,6);
      if(p.num!=null){c.fillStyle=lum(kit)>.6?'#1C2B4A':'#FFF4D6';c.textAlign='center';c.textBaseline='middle';c.font='800 64px system-ui,sans-serif';c.fillText(p.num,.25*w,h*.52,112);c.font='800 24px system-ui,sans-serif';c.fillText(p.num,.75*w+24,h*.3)}})}));
    const add=(par,geo,m,x,y,z,sx,sy,sz)=>{const o=new THREE.Mesh(geo,mats[m]);o.position.set(x,y,z);if(sx)o.scale.set(sx,sy,sz);o.castShadow=true;par.add(o);return o};
    const grp=(par,x,y,z)=>{const o=new THREE.Group();o.position.set(x,y,z);par.add(o);return o};
    const body=grp(g,0,0,0),up=grp(body,0,.92,0);
    add(up,G.pelvis,1,0,.06,0,.78,1,1.12);add(up,G.torsoL,9,0,.15,0,.7,1,1.16);
    add(up,G.neck,3,0,.63,0);add(up,G.collar,1,0,.6,0);const head=grp(up,0,.75,0);add(head,G.head,3,0,0,0,1,1.16,.94);const hs=hv%3,hair=add(head,G.hair,4,-.006,.012+(hs===2?.012:0),0,1.02,(hs===1?1.08:hs===2?1.26:1.16),.97);hair.rotation.z=.32;
    for(const sd of[-1,1]){add(head,G.eye,6,.09,.022,sd*.038);add(head,G.ear,3,-.005,-.005,sd*.1,.5,1,.4)}add(head,G.nose,7,.103,-.012,0,1,1.4,.9);add(head,G.brow,4,.088,.05,0);
    const J={up,head,body};
    for(const sd of[-1,1]){const k=sd<0?'L':'R';
      add(up,G.sh,0,0,.555,sd*.215,1,.9,1);
      const s=grp(up,0,.55,sd*.24);add(s,G.sleeve,0,0,-.075,0);add(s,G.uarm,3,0,-.225,0);
      const e=grp(s,0,-.3,0);add(e,G.farm,3,0,-.13,0);add(e,G.hand,3,0,-.28,0,.8,1.1,.6);
      const h=grp(body,0,.92,sd*.095);add(h,G.thS,1,0,-.1,0);add(h,G.thK,3,0,-.31,0);
      const n=grp(h,0,-.42,0);add(n,G.knee,3,0,0,0);add(n,G.shin,2,0,0,0);const ft=grp(n,0,-.4,0);add(ft,G.bootU,5,.07,-.028,0,2.15,.92,.9);add(ft,G.sole,8,.072,-.07,0);J['f'+k]=ft;
      J['s'+k]=s;J['e'+k]=e;J['h'+k]=h;J['k'+k]=n}
    const s=new THREE.Mesh(shGeo,shMat);s.rotation.x=-Math.PI/2;s.position.y=.02;s.scale.set(1.15,.85,1);g.add(s);
    let lab=null;if(p.name){const lt=tex(320,96,(c,w,h)=>{c.font='700 44px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';const tx=sc.src==='trk'?p.name:(p.num!=null?p.num+' ':'')+p.name,tw=Math.min(w-8,c.measureText(tx).width+36);
        c.fillStyle='rgba(6,12,10,.72)';c.beginPath();const x0=(w-tw)/2;c.moveTo(x0+24,14);c.arcTo(x0+tw,14,x0+tw,82,24);c.arcTo(x0+tw,82,x0,82,24);c.arcTo(x0,82,x0,14,24);c.arcTo(x0,14,x0+tw,14,24);c.fill();
        c.fillStyle=mix(kit,'#ffffff',.55);c.fillText(tx,w/2,50,w-30)});
      lab=new THREE.Sprite(new THREE.SpriteMaterial({map:lt,transparent:true,depthWrite:false}));lab.scale.set(2.2,.66,1);lab.position.y=2.25;g.add(lab)}
    g.scale.setScalar(p.h);scene.add(g);fig.push({g,mats,lab,J});
  }
}
function gaze(p,f){
  if(!p.glance)prepareGaze(p);
  const j=Math.min(N-1,Math.floor(f)),u=f-j;
  const lerp=a=>a[j]+(a[Math.min(N-1,j+1)]-a[j])*u;
  const follow=S.follow?1-sm(.12,.85,Math.abs(S.head)):0,weight=follow*lerp(p.glance);
  return {weight,yaw:lerp(p.heading)+S.head,pitch:Math.max(-1.46,-.085-.64*weight+follow*lerp(p.loft)+S.pitch)}
}
function setCam(asp,weight=0){
  cam.aspect=asp;
  const hf=Math.min(1.75,2*Math.atan(Math.tan(1.22/2)*Math.max(1,asp/1.2)));
  const base=Math.min(1.3,Math.max(S.follow?1.15:0,2*Math.atan(Math.tan(hf/2)/asp)));
  const vf=base+(Math.max(base,1.6)-base)*weight;
  cam.fov=vf*180/Math.PI;cam.near=.12;cam.updateProjectionMatrix();
  return 2*Math.atan(Math.tan(vf/2)*asp)
}
function placeCamera(p,f,asp,view){
  const q=sample(p.pos,f),i=Math.max(0,Math.min(N-1,Math.floor(f))),j=Math.min(N-1,i+1);
  const lerp=a=>L(a[i],a[j],f-i),speed=Math.min(1,lerp(p.spd)/6.5);
  const hf=setCam(asp,view.weight);
  const bob=S.follow?.018*speed*Math.sin(2*lerp(p.ph)):0;
  cam.position.set(q[0],1.68*p.h+bob,q[1]);
  cam.rotation.set(view.pitch,-view.yaw-Math.PI/2,S.follow?lerp(p.bank)*.065:0);
  return hf
}
function renderEye(i,view){
  const o=fig[i],hidden=[],body=o.bodyMesh,geo=body?.geometry;
  const hide=x=>{if(x&&x.visible){x.visible=false;hidden.push(x)}};
  if(view.pitch>-.25||P[i].gk)hide(o.g);
  else{
    hide(o.lab);hide(o.ring);
    if(o.skin){hide(o.kit.Topmat);hide(o.kit.Hairmat);if(body)body.geometry=legGeometry(body)}
    else hide(o.J.up)
  }
  try{R.render(scene,cam)}finally{if(body)body.geometry=geo;for(const x of hidden)x.visible=true}
}
function size3D(){if(!R)return;const w=c3.clientWidth,h=c3.clientHeight;if(!w||!h)return;R.setSize(w,h,false);S.hfov=setCam((S.dual?w/2:w)/h)}
function sample(arr,f){const i=Math.max(0,Math.min(N-1,Math.floor(f))),u=f-i,a=arr[i],b=arr[Math.min(N-1,i+1)];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a.length>2?a[2]+(b[2]-a[2])*u:0]}
function yawAt(p,f,arr){arr=arr||p.yaw;const i=Math.max(0,Math.min(N-1,Math.floor(f))),u=f-i,a=arr[i],b=arr[Math.min(N-1,i+1)];let d=b-a;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return a+d*u}
const L=(a,b,u)=>a+(b-a)*Math.max(0,Math.min(1,u));
let BSH=[];
function inView(x,z,f,dual){const lim=S.hfov/2+.32;for(const [vi,yw] of dual?[[S.sel,S.yaw],[S.sel2,S.yaw2]]:[[S.sel,S.yaw]]){const q=sample(P[vi].pos,f),dx=x-q[0],dz=z-q[1],d=Math.hypot(dx,dz);if(d<4)return true;if(Math.abs(ad(Math.atan2(dz,dx),yw))<lim)return true}return false}
function draw3D(f){
  const me=P[S.sel],dual=S.dual&&S.sel2>=0&&S.sel2!==S.sel;if(dual)S.yaw2=gaze(P[S.sel2],f).yaw;
  if(!R)return;const mePos=sample(me.pos,f),t=f*DT,bs=ballShown(f),goal=sc.outcome==='goal';
  for(const p of P){const o=fig[p.i],[x,z]=sample(p.pos,f),i=Math.max(0,Math.min(N-1,Math.round(f))),est=p.est[i];
    const by=yawAt(p,f,p.byaw);
    if(o.skin){const dn=Math.hypot(x-mePos[0],z-mePos[1]);
      if(!NOCULL&&!inView(x,z,f,dual)){o.g.visible=false;o.sh.visible=false;o.ring.visible=false;continue} // 視野の外の選手は動かさない（軽量化）
      poseSkin(p,o,f,bs,goal,by,x,z,i,p.i===S.sel||(dual&&p.i===S.sel2)?9:dn);continue}
    o.g.position.set(x,0,z);o.g.rotation.y=-by;o.g.visible=true;
    const dn=Math.hypot(x-mePos[0],z-mePos[1]);
    if(o.g.visible){const J=o.J,fi=Math.min(N-1,Math.floor(f)),u=f-fi,f2=Math.min(N-1,fi+1),ph=p.ph[fi]+(p.ph[f2]-p.ph[fi])*u,sp=p.spd[i],a=Math.min(1,sp/6.5),fr=sp>.3?p.lf[i]/sp:1,sr=sp>.3?p.ls[i]/sp:0,c=p.cr[i],fw=Math.max(0,fr);
      let Af=.95*Math.pow(a,.8)*fr;if(fr<0)Af*=.6;const As=.5*Math.min(1,sp/3.5)*sr;
      let kw=0,kh=0,kk=0,ko=0,lean=0,arm=0,ks=1,jump=0,nod=0,up2=0,roll=0,slide=0,dy=0,elb=0,sag=0,hy=0,pt=0;const cy=p.cy[i];
      for(const e of p.kicks){const s=t-e.t;
        if(e.k==='block'){if(s>-.22&&s<.4){const b=Math.sin(Math.PI*(s+.22)/.62);if(b>kw){kw=b;kh=.95*b;kk=-.12*b;ko=.5;ks=e.f==='L'?-1:1;lean=-.12*b;arm=.5*b}}}
        else if(e.k==='recv'){if(!e.skip&&s>-.15&&s<.22){const b=Math.sin(Math.PI*(s+.15)/.37);if(b>kw){kw=b;kh=.5*b;kk=-.55*b;ko=.45;ks=e.f==='L'?-1:1}}}
        else if(e.f==='H'){if(s>-.38&&s<.34){const b=Math.sin(Math.PI*(s+.38)/.72);jump=Math.max(jump,.42*b);nod=s<0?L(0,.3,(s+.38)/.34):L(.3,-.5,s/.1)*L(1,0,(s-.12)/.2);arm=.7*b}}
        else if(e.s==='push'){if(s>-.24&&s<.24){kw=Math.min(1,(s+.24)/.07,(.24-s)/.08);ks=e.f==='L'?-1:1;ko=.12;hy=.85;   // インサイドキック: 足を外に開いて押し出す
          kh=s<-.06?L(0,-.42,(s+.24)/.18):s<.1?L(-.42,.62,(s+.06)/.16):L(.62,0,(s-.1)/.14);kk=s<-.06?L(0,-.55,(s+.24)/.18):L(-.55,-.1,(s+.06)/.14);lean=-.05;arm=.3*Math.sin(Math.PI*(s+.24)/.48)}}
        else if(s>-.36&&s<.36){const sh=e.k==='shot',m=sh?1:.86;kw=Math.min(1,(s+.36)/.08,(.36-s)/.1);ks=e.f==='L'?-1:1;ko=.1;pt=1;hy=-.12;
          kh=m*(s<-.1?L(0,-1.05,(s+.36)/.26):s<.13?L(-1.05,1.3,(s+.1)/.23):L(1.3,0,(s-.13)/.23));
          kk=m*(s<-.1?L(0,-1.5,(s+.36)/.26):L(-1.5,-.04,(s+.1)/.15));lean=m*(s<0?L(0,.1,(s+.36)/.3):-.16*Math.sin(Math.PI*Math.min(1,s/.36)));
          arm=m*.95*Math.sin(Math.PI*Math.max(0,Math.min(1,(s+.36)/.72)));if(sh&&s>0)jump=Math.max(jump,.09*Math.sin(Math.PI*s/.36))}}
      const aft=sm(0,.5,t-resultTime-.12);
      if(aft>0&&!p.gk){if(goal){if(p.i===sc.shooter)up2=aft;else if(p.team==='A')up2=.55*aft*(1-sm(18,34,Math.hypot(x-105,z-34)));else sag=aft}
        else if(p.i===sc.shooter){up2=.8*aft;elb=2.1*aft}}
      if(p.gk&&p.team==='D'&&t>sc.tShot+.05){const be=ballS[Math.min(N-1,Math.round((sc.tShot+.5)/DT))],lat=-(be[0]-x)*Math.sin(by)+(be[2]-z)*Math.cos(by),sd=Math.sign(lat)||1,m=Math.max(.3,Math.min(1,Math.abs(lat)/2.5)),q=sm(.05,.5,t-sc.tShot);
        roll=-sd*1.3*q*m;slide=sd*1.2*q*m;dy=.3*Math.sin(Math.PI*q)*m-.5*q*m;up2=Math.max(up2,q)}
      const c2=Math.min(1,c+.22*cy);arm=Math.max(arm,.22*cy);
      const drop=.88*(1-Math.cos(.45*c2))-.014*c*Math.sin(t*8+p.i),tw=-.18*a*Math.sin(ph)*fw;
      J.up.rotation.set(0,tw,-(.05+.2*a*fw+.22*c)+(fr<0?.06*a:0)+lean-Math.max(0,-nod)*.6+Math.max(0,nod)*.3-p.acc[i]-.1*sag);
      const bdist=Math.hypot(bs[0]-x,bs[2]-z);
      J.head.rotation.set(0,-Math.max(-1.25,Math.min(1.25,ad(yawAt(p,f),by)))-tw,-(bdist<9?Math.min(.6,Math.atan2(1.5,bdist))*.75:0)+.1*c+nod*.5-.45*sag);
      J.body.position.set(0,.035*a*Math.abs(Math.sin(ph))-drop+jump+dy,slide);J.body.rotation.x=roll+p.bank[i];
      for(const [k,q,sd] of[['L',ph,-1],['R',ph+Math.PI,1]]){const sn=Math.sin(q),cs=Math.cos(q),w=sd===ks?kw:0,pl=sd!==ks?kw*.25:0;
        J['h'+k].rotation.z=(Af*sn+.1*a*fw+.45*c2+pl*.3)*(1-w)+kh*w-jump*.6;J['h'+k].rotation.y=-sd*hy*w;
        J['f'+k].rotation.z=(-.55*a*Math.max(0,-sn)+.22*a*Math.max(0,sn))*(1-w)-.55*pt*w;
        J['h'+k].rotation.x=(sd*-(.05+.12*c)-As*sn)*(1-w)+(-sd*ko)*w;
        J['k'+k].rotation.z=(-(.15*a+1.25*a*Math.max(0,cs)*Math.max(.35,Math.abs(fr))+.9*c2+pl*.5))*(1-w)+kk*w-jump*1.6;
        const sw=-.85*Af*sn+(1-a)*.05;
        J['s'+k].rotation.set(sd*-(.1+.3*c+(p.gk?.3:0)+(sd!==ks?arm:arm*.3))*(1-up2*.6),0,sw*(1-up2)+2.75*up2);
        J['e'+k].rotation.z=(.25+1.1*a*Math.abs(fr)+.45*c)*(1-up2)+(.15+elb)*up2-.15*sag}}
    const op=dn<1.6?.22:(est?.32:1);if(o.op!==op){o.op=op;o.mats.forEach(m=>m.opacity=op)}
    if(o.lab)o.lab.visible=S.labels&&dn>4}
  for(const o of fig)if(o.ring)o.ring.visible=false;
  for(const m of laneM)m.visible=false;
  const laneOn=S.ov.lanes||(S.mode==='easy'&&$('sheet').classList.contains('on'));
  if(ANA&&ANA.car&&laneOn){let li=0;const c0=ANA.cur[ANA.car.i];
    for(const l of ANA.lanes){const o=fig[l.i];if(o.ring&&o.g.visible&&l.i!==S.sel){o.ring.position.set(o.g.position.x,.03,o.g.position.z);o.ring.material.color.set(l.open?'#3DDC97':'#FF6B6B');o.ring.material.opacity=l.open?.9:.45;o.ring.visible=true} // パスが通る味方の足元に輪を出す
      // 芝の上にパスコースの帯を描く（通る=緑、通らない=赤）
      if(li<laneM.length){const q=ANA.cur[l.i],dx=q[0]-c0[0],dz=q[1]-c0[1],len=Math.hypot(dx,dz);
        if(len>2.2){const m=laneM[li++],a=.9,bq=Math.min(1.1,len*.18),L=Math.max(.5,len-a-bq),wd=l.open?.8:.5;
          m.position.set(c0[0]+dx/len*a,.028,c0[1]+dz/len*a);m.rotation.y=-Math.atan2(dz,dx);
          m.scale.set(L,wd,1);m.material.map.repeat.set(Math.max(1,Math.round(L/(wd*1.9))),1);
          m.material.color.set(l.open?'#4AF0A8':'#FF5A5A');m.material.opacity=l.open?.92:.6;m.visible=true}}}}
  if(S.whatif&&laneOn===false){} 
  if(offLine){offLine.visible=!!(S.ov.lines&&ANA&&ANA.lineX!=null);if(offLine.visible)offLine.position.set(ANA.lineX,.025,34)}
  const frame=Math.min(N-1,Math.floor(f));
  ballM.quaternion.copy(rotations[frame]).slerp(rotations[Math.min(N-1,frame+1)],f-frame);
  ballM.position.set(bs[0],bs[1],bs[2]);
  ballSh.position.set(bs[0]+bs[1]*.5,.017,bs[2]+bs[1]*.43);
  ballSh.material.opacity=.72/(1+bs[1]*1.7);ballSh.scale.setScalar(1+.6*bs[1]);
  sun.target.position.set(bs[0],0,bs[2]);sun.position.set(bs[0]-30,60,bs[2]-26);
  if(NODRAW)return;
  castShades();
  updateNet(t);
  const W=c3.clientWidth,H=c3.clientHeight,views=dual?[S.sel,S.sel2]:[S.sel],vw=W/views.length;R.setScissorTest(dual);
  views.forEach((vi,k)=>{R.setViewport(k*vw,0,vw,H);R.setScissor(k*vw,0,vw,H);const view=gaze(P[vi],f);
    const hf=placeCamera(P[vi],f,vw/H,view);
    if(!k)S.hfov=hf;
    renderEye(vi,view)})
}

