import * as T from './three.module.js';
const $=s=>document.querySelector(s), view=$('#view'), map=$('#map'), ctx=map.getContext('2d');
const coarse=matchMedia('(pointer:coarse)').matches;
const point=(x,z,tx,tz,label)=>({x,z,tx,tz,label});
const starts=[
 point(296.52,-417.76,271,-391,'一号门'),point(195,-320,179,-301,'校训墙 · 校友之家'),
 point(-55,-44,-59,-94,'图书馆'),point(-157,-57,-124,-100,'公镠岛 · 鹅岛'),
 point(-232,-115,-230,-133,'听涛桥'),point(-311,-241,-270,-281,'学生宿舍')
];
let plan, blocks=[], water=[], roads=[], scene, camera, renderer, x=0,y=2,z=0,yaw=0,pitch=0,dirDirty=true,last=0, raf=0, current=0, drag=null, mapReady=false;
const keys=new Set(), held=new Map(), mapBg=document.createElement('canvas');mapBg.width=map.width;mapBg.height=map.height;
const clamps=(v,a,b)=>Math.max(a,Math.min(b,v));
const bridges=[[-230,-133,1.47,30,9.8,2.75],[-86.3,-18.8,1.52,24.4,5.5,3.95],[-86,-157,Math.PI/2,22,7,0],[187,-254,.46,22,7,0],[249,-64,.62,22,7,0],[127,-256,.71,22,7,0],[29,-187,.67,17,7,0]];
function bridgeAt(x,z){
 for(const [bx,bz,a,l,w,h] of bridges){const cx=x-bx,cz=z-bz,u=cx*Math.cos(a)+cz*Math.sin(a),v=-cx*Math.sin(a)+cz*Math.cos(a);if(Math.abs(u)<l/2+.52&&Math.abs(v)<w/2-.32)return .72+h*Math.max(0,1-(Math.abs(u)/(l/2))**1.68);}
 return null;
}
function bounds(q){return q.reduce(([a,b,c,d],[x,z])=>[Math.min(a,x),Math.min(b,z),Math.max(c,x),Math.max(d,z)],[Infinity,Infinity,-Infinity,-Infinity]);}
function inPoly(p,x,z){const [a,b,c,d]=p.b;if(x<a||x>c||z<b||z>d)return false;
 let inside=false;for(let i=0,j=p.q.length-1;i<p.q.length;j=i++){
  const [a,b]=p.q[i],[c,d]=p.q[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
 }return inside;
}
function valid(x,z){
 const [a,b,c,d]=plan.r;if(x<a-57||x>c+53||z<b-53||z>d+48)return false;
 if(blocks.some(p=>inPoly(p,x,z)))return false;
 return bridgeAt(x,z)!==null||!water.some(p=>inPoly(p,x,z));
}
function go(i){
 if(!plan)return;
 const p=starts[i];x=p.x;z=p.z; current=i;
 if(!valid(x,z)){
  outer:for(let r=2;r<40;r+=2)for(let a=0;a<Math.PI*2;a+=.35){const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);if(valid(px,pz)){x=px;z=pz; break outer;}}
 }
 y=(bridgeAt(x,z)??groundAt(x,z))+1.66;
 yaw=Math.atan2(p.tx-x,-(p.tz-z));pitch=i===0?.065:0;
 $('#places').hidden=true;$('#gotoToggle').setAttribute('aria-expanded','false');mark();
}
function groundAt(x,z){
 let height=.04;
 if(roads.some(p=>{
  if(x<p.b[0]-p.w||x>p.b[2]+p.w||z<p.b[1]-p.w||z>p.b[3]+p.w)return false;
  for(let i=1;i<p.q.length;i++){let [a,b]=p.q[i-1], [c,d]=p.q[i], xx=c-a,zz=d-b, f=clamps(((x-a)*xx+(z-b)*zz)/(xx*xx+zz*zz||1),0,1);if((x-a-xx*f)**2+(z-b-zz*f)**2<p.w*p.w)return true;}
  return false;
 }))height=.55;
 if(plan.trackShapes.some(p=>inPoly(p,x,z)))height=.67;
 return height;
}
function decode(buf){
 const dv=new DataView(buf), len=dv.getUint32(0,true), {mesh,plan:p}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)));
 let addr=4+len; const mats=new Map();
 function material(m,label){
  if(mats.has(label))return mats.get(label);
  const water=/水面|外河/.test(label);
  const mat=new T.MeshStandardMaterial({color:new T.Color(m[0],m[1],m[2]),roughness:Math.max(water?.21:.39,m[3]),metalness:Math.min(water?.25:.24,m[4]),side:T.DoubleSide});
  if(water){mat.onBeforeCompile=s=>{s.vertexShader='varying vec3 originalPosition;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n originalPosition = position;');s.fragmentShader='varying vec3 originalPosition;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n float rip = sin(originalPosition.x * 3.2 + sin(originalPosition.z * 2.1)) * sin(originalPosition.z * 3.5 + originalPosition.x * 0.77);\n diffuseColor.rgb *= 0.99 + .07*rip;');};}
  mats.set(label,mat);return mat;
 }
 for(const [nv,ni,short,base,span,mat,label] of mesh){
  const f32=new Float32Array(3*nv);
  for(let i=0;i<f32.length;i++){let j=i%3;f32[i]=base[j]+dv.getUint16(addr+i*2,true)*span[j]/65535;}
  addr+=f32.length*2;
  const n8=new Int8Array(buf.slice(addr,addr+f32.length));addr+=f32.length;
  const ix=short?new Uint16Array(buf.slice(addr,addr+ni*2)):new Uint32Array(buf.slice(addr,addr+ni*4));addr+=ix.byteLength;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(f32,3));
  g.setAttribute('normal',new T.BufferAttribute(n8,3,true));g.setIndex(new T.BufferAttribute(ix,1));g.computeBoundingSphere();
  const m=new T.Mesh(g,material(mat,label));scene.add(m);
 }
 if(addr!==buf.byteLength)throw Error('模型校验失败');
 plan=p;plan.r=bounds(p.bounds);
 const pack=q=>({q,b:bounds(q)});
 blocks=p.build.map(pack);water=p.water.map(pack);
 roads=p.roads.map(([w,q])=>({...pack(q),w:w*.5+.35}));
 plan.trackShapes=p.track.map(pack);drawMap(true);
}
const mp=(x,z)=>{
 const [l,u,r,b]=plan.r,s=Math.min((map.width-30)/(r-l),(map.height-24)/(b-u));
 return [map.width/2+(x-(l+r)/2)*s,map.height/2+(z-(u+b)/2)*s,s];
};
function drawMap(init=false){
 if(!plan||$('#mapArea').hidden)return;
 if(init||!mapReady){
  const c=mapBg.getContext('2d');
  c.fillStyle='#193635';c.fillRect(0,0,map.width,map.height);
  const shape=(q,col,stroke,w=1)=>{
   c.beginPath();q.forEach(([x,z],i)=>{const [a,b]=mp(x,z);c[i?'lineTo':'moveTo'](a,b);});
   if(col){c.closePath();c.fillStyle=col;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}
  };
  shape(plan.bounds,'#275047','#578070');for(const q of plan.water)shape(q,'#397a8d');for(const q of plan.track)shape(q,'#886451');
  for(const [w,q] of plan.roads)shape(q,null,'#829284',Math.min(3,w*.14));
  for(const q of plan.build)shape(q,'#c0b7a0');
  for(const p of starts){const [a,b]=mp(p.x,p.z); c.fillStyle='#eac88a';c.beginPath();c.arc(a,b,2,0,Math.PI*2);c.fill();}
  mapReady=true;
 }
 ctx.clearRect(0,0,map.width,map.height);ctx.drawImage(mapBg,0,0);
 let [a,b]=mp(x,z);ctx.save();ctx.translate(a,b);ctx.rotate(yaw);ctx.fillStyle='#79ddff';ctx.strokeStyle='#112b2b';ctx.lineWidth=2.2;
 ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,5);ctx.lineTo(0,3);ctx.lineTo(-5,5);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
}
function mark(){dirDirty=true;if(!raf&&plan)raf=requestAnimationFrame(draw);}
function move(){
 const all=new Set([...keys,...held.values()]);
 const f=(all.has('w')?1:0)-(all.has('s')?1:0),s=(all.has('d')?1:0)-(all.has('a')?1:0);
 return [f,s,all.has('shift')];
}
function draw(t){
 raf=0;const dt=Math.min(.05,(t-last)/1e3);last=t;
 let [f,s,fast]=move();
 if(f||s){
  const length=Math.hypot(f,s), v=(fast?18:6.3)*dt/length, dx=(f*Math.sin(yaw)+s*Math.cos(yaw))*v,dz=(-f*Math.cos(yaw)+s*Math.sin(yaw))*v;
  if(valid(x+dx,z))x+=dx;
  if(valid(x,z+dz))z+=dz;
  dirDirty=true;
 }
 const target=(bridgeAt(x,z)??groundAt(x,z))+1.66,d=target-y;if(Math.abs(d)>.006){y+=d*Math.min(1,dt*11);dirDirty=true;}
 if(dirDirty){camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.rotation.set(pitch,-yaw,0);renderer.render(scene,camera);drawMap();dirDirty=false;}
 if(f||s||Math.abs(d)>.006)raf=requestAnimationFrame(draw);
}
function turn(dx,dy){yaw+=dx*.0044;pitch=clamps(pitch-dy*.0041,-1.38,1.38);mark();}
view.addEventListener('pointerdown',e=>{if(e.button!==0||document.pointerLockElement===view)return;view.focus({preventScroll:true});view.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY];});
view.addEventListener('pointermove',e=>{if(drag?.[0]!==e.pointerId)return;turn(e.clientX-drag[1],e.clientY-drag[2]);drag=[e.pointerId,e.clientX,e.clientY];});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(ev,e=>{if(drag?.[0]===e.pointerId)drag=null;});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===view)turn(e.movementX,e.movementY);});
$('#lock').onclick=()=>{try{if(document.pointerLockElement===view)document.exitPointerLock();else view.requestPointerLock()?.catch(()=>{});}catch{}};
document.addEventListener('pointerlockchange',()=>{$('#lock').setAttribute('aria-pressed',String(document.pointerLockElement===view));});
const keyMap={w:'w',a:'a',s:'s',d:'d',shift:'shift',arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
addEventListener('keydown',e=>{const k=keyMap[e.key.toLowerCase()];if(!k||e.metaKey||e.ctrlKey||e.altKey)return;e.preventDefault();keys.add(k);mark();});
addEventListener('keyup',e=>{const k=keyMap[e.key.toLowerCase()];if(k)keys.delete(k);});
addEventListener('blur',()=>{keys.clear();held.clear();drag=null;});
document.querySelectorAll('[data-key]').forEach(b=>{
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.key);mark();};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>held.delete(e.pointerId));
});
function toggle(id,menu){const el=$(menu),v=el.hidden;el.hidden=!v;$(id).setAttribute('aria-expanded',String(v));return v;}
$('#toggleMap').onclick=()=>{const v=toggle('#toggleMap','#mapArea');$('#toggleMap').textContent=v?'−':'+';$('#toggleMap').setAttribute('aria-label',v?'收起地图':'展开地图');if(v)drawMap();};
$('#gotoToggle').onclick=()=>toggle('#gotoToggle','#places');
$('#about').onclick=()=>toggle('#about','#notice');
$('#home').onclick=()=>go(0);
starts.forEach((p,i)=>{const b=document.createElement('button');b.textContent=p.label;b.onclick=()=>go(i);$('#places').append(b);});
function resize(){
 if(!renderer)return;
 const w=view.clientWidth||1,h=view.clientHeight||1;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?65:57;camera.updateProjectionMatrix();mark();
}
try{
 renderer=new T.WebGLRenderer({canvas:view,antialias:!coarse,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(coarse?1.1:1.6,devicePixelRatio||1));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 scene=new T.Scene();const sky=new T.Color('#b1ccd1');scene.background=sky;scene.fog=new T.Fog(sky,coarse?120:197,coarse?285:450);
 camera=new T.PerspectiveCamera(57,1,.13,coarse?325:530);
 scene.add(new T.HemisphereLight(0xe7f3ff,0x6d7770,1.72));
 const sun=new T.DirectionalLight(0xffe8c5,2.45);sun.position.set(-240,330,210);scene.add(sun);
 const fill=new T.DirectionalLight(0xc1e0e9,.32);fill.position.set(120,75,-220);scene.add(fill);
 if(!('DecompressionStream' in self))throw Error('BROWSER');
 const response=await fetch('./campus.mesh.gz');
 if(!response.ok||!response.body)throw Error('MODEL');
 $('#loadText').textContent='正在构建全校三维场景…';
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 decode(bytes);go(0);resize();new ResizeObserver(resize).observe(view);
 $('#status').hidden=true;view.dataset.ready='true';
}catch(err){
 console.error('Campus viewer:',err);$('#loadText').textContent='暂时无法加载三维漫游';$('#loadHelp').textContent='请使用新版 Chrome、Edge 或 Safari 打开网页，并确认开启了硬件加速。';
}
