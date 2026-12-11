import * as T from './three.module.js';
const $=s=>document.querySelector(s), view=$('#view'), map=$('#map'), ctx=map.getContext('2d');
const coarse=matchMedia('(pointer:coarse)').matches;
const point=(x,z,tx,tz,label)=>({x,z,tx,tz,label});
const academicPoints=[[-7,38.9,43.108,38.076,"第一教学楼","一教","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[-3,-30.825,28.05,-27.62,"第二教学楼","二教","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[49.25,-102.65,73.921,-92.245,"第三教学楼","三教","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[93.03,-146.85,132.239,-151.038,"第四教学楼","四教","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[92.21,-274.69,99.732,-292.43,"信息学院","","https://xxxy.shou.edu.cn/2023/0708/c18025a320215/page.psp"],[32.58,-307.72,27.799,-325.811,"爱恩学院","","https://ien.shou.edu.cn/_t1954/2013/1113/c2150a139517/page.htm"],[-33.55,-276.66,-22.453,-262.66,"工程学院","","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[-114.67,-223.22,-114.3,-236.464,"食品学院","","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"],[-148.5,-216.81,-165.202,-236.432,"水产与生命学院","","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm"]];
const facilities=[[-8,160,30.1,152.7,"第一餐厅","一餐","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm","一餐在室外网球场东侧；漫游落点在求志路、餐厅西侧。"],[-110,192,-100.2,161.2,"第二餐厅","二餐","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm","二餐在室外网球场西侧；漫游落点在锦程路。"],[-98,-360,-79.2,-356.8,"第三餐厅","三餐","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm","三餐靠近研究生公寓；漫游落点在餐厅西侧步道。"],[160,138,161.2,104.0,"大学生活动中心","大活","https://hqc.shou.edu.cn/2024/0822/c9765a333088/page.htm","总平图标注为学生活动中心；漫游落点在建筑南侧室外步道。"]];
const LANDMARK_SECTIONS=['校园地标','教学楼','学院楼','生活设施'];
const academicLandmark=(x,z,tx,tz,label,short,source,i)=>({...point(x,z,tx,tz,label),mx:tx,mz:tz,section:i<4?1:2,short,source});
const starts=[
 point(296.52,-417.76,271,-391,'一号门'),point(195,-320,179,-301,'校训墙 · 校友之家'),
 point(-55,-44,-59,-94,'图书馆'),point(-105,-78,-120,-79,'鹅岛'),
 point(-232,-115,-230,-133,'听涛桥'),point(-311,-241,-270,-281,'学生宿舍'),
 ...academicPoints.map((r,i)=>academicLandmark(...r,i)),
 ...facilities.map(([x,z,tx,tz,label])=>({...point(x,z,tx,tz,label),mx:tx,mz:tz,section:3}))
];
let plan, blocks=[], water=[], roads=[], scene, camera, renderer, x=0,y=2,z=0,yaw=0,pitch=0,dirDirty=true,last=0, raf=0, current=0, drag=null, mapReady=false;
let guideRoute=null, activePoi=0, lastFocus=null, photoURL=null, toastTimer=0, liveLights=null, envId='day';
const lakeSpot=starts[3], lakeTarget=new T.Vector3(-119,.68,-79), lakeTime={value:0}, lakeWet={value:0};
let birdGroup, rainFx, watching=false, previousLook=null, rainBase='day', renderClock=0, lakeWasNear=false;
let stamps={};try{stamps=JSON.parse(localStorage.getItem('shou-lake-stamps-v1')||'{}')||{};}catch{}
const uiOpen=()=>['atlas','photoModal','fieldModal'].some(k=>!$('#'+k).hidden);
const lakeNear=()=>!!plan&&Math.hypot(x-lakeSpot.x,z-lakeSpot.z)<24;
const atlasCV=$('#bigMap'), atlasCtx=atlasCV.getContext('2d'), atlasBG=document.createElement('canvas');atlasBG.width=atlasCV.width;atlasBG.height=atlasCV.height;
const keys=new Set(), held=new Map(), mapBg=document.createElement('canvas');mapBg.width=map.width;mapBg.height=map.height;
const clamps=(v,a,b)=>Math.max(a,Math.min(b,v));
const bridges=[[-230,-133,1.47,30,9.8,2.75],[-86.3,-18.8,1.52,24.4,5.5,3.95],[-86,-157,Math.PI/2,22,7,0],[187,-254,.46,22,7,0],[127,-256,.71,22,7,0],[29,-187,.67,17,7,0]];
const plazaWalk=[
 [10,-194,.74],[21,-189,.74],[34,-182,.74],[45,-178,.74],[50,-175.25,.615]
];
const plazaWalkEdges=plazaWalk.map(([x,z],i)=>{
 const prev=plazaWalk[Math.max(i-1,0)],next=plazaWalk[Math.min(i+1,plazaWalk.length-1)];
 const xDir=next[0]-prev[0],zDir=next[1]-prev[1],n=Math.hypot(xDir,zDir)||1;
 return [[x-zDir/n*1.5,z+xDir/n*1.5],[x+zDir/n*1.5,z-xDir/n*1.5]];
});
const plazaWalkSurfaces=plazaWalk.slice(1).map((b,i)=>{
 const a=plazaWalk[i],from=plazaWalkEdges[i],to=plazaWalkEdges[i+1],q=[from[0],from[1],to[1],to[0]];
 return {q,b:bounds(q),from,to,a,end:b};
});
function plazaWalkAt(x,z){
 for(const p of plazaWalkSurfaces){
  if(!inPoly(p,x,z))continue;
  const [ax,az,h0]=p.a,[bx,bz,h1]=p.end,dx=bx-ax,dz=bz-az;
  const f=clamps(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz),0,1);
  return h0+(h1-h0)*f;
 }
 return null;
}
function sportsApproachAt(x,z){
 const ax=252.52,az=-67.24,bx=356.46,bz=38.33,dx=bx-ax,dz=bz-az;
 const len=Math.hypot(dx,dz),u=((x-ax)*dx+(z-az)*dz)/len,v=(-(x-ax)*dz+(z-az)*dx)/len;
 // Actual elevated paved surface on the northeast approach to the east sports field.
 return u>=-.16&&u<=25&&Math.abs(v)<3.93?.586:null;
}
function bridgeAt(x,z){
 const sport=sportsApproachAt(x,z);if(sport!==null)return sport;
 const h=plazaWalkAt(x,z);if(h!==null)return h;
 for(const [bx,bz,a,l,w,h] of bridges){const cx=x-bx,cz=z-bz,u=cx*Math.cos(a)+cz*Math.sin(a),v=-cx*Math.sin(a)+cz*Math.cos(a);if(Math.abs(u)<l/2+.52&&Math.abs(v)<w/2-.32)return .72+h*Math.max(0,1-(Math.abs(u)/(l/2))**1.68);}
 return null;
}
function bounds(q){return q.reduce(([a,b,c,d],[x,z])=>[Math.min(a,x),Math.min(b,z),Math.max(c,x),Math.max(d,z)],[Infinity,Infinity,-Infinity,-Infinity]);}
function inPoly(p,x,z){const [a,b,c,d]=p.b;if(x<a||x>c||z<b||z>d)return false;
 let inside=false;for(let i=0,j=p.q.length-1;i<p.q.length;j=i++){
  const [a,b]=p.q[i],[c,d]=p.q[j];if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
 }return inside;
}
// Ground clearances from the rendered Blender gate and raised passage, not their roof outlines.
const gateSolids=[[[257.1835,-401.6904],[259.9727,-404.6158],[263.1041,-401.63],[260.3148,-398.7047]],[[279.2045,-380.6936],[281.9938,-383.619],[285.1252,-380.6333],[282.3359,-377.7079]],[[268.2876,-395.3212],[269.1659,-396.2423],[276.3237,-389.4175],[275.4453,-388.4963]],[[268.4031,-395.0684],[268.8778,-395.5663],[275.6622,-389.0976],[275.1874,-388.5997]],[[275.1334,-388.5056],[275.1601,-388.5336],[279.4049,-384.4862],[279.3782,-384.4582]],[[280.5926,-385.1273],[280.8122,-385.3576],[281.0674,-385.1143],[280.8477,-384.884]],[[279.9516,-384.4551],[280.1712,-384.6854],[280.4264,-384.4421],[280.2068,-384.2118]],[[264.0669,-399.0574],[264.0936,-399.0854],[268.3384,-395.038],[268.3117,-395.01]],[[264.4222,-400.5455],[264.6418,-400.7758],[264.897,-400.5325],[264.6774,-400.3022]],[[263.7813,-399.8733],[264.0009,-400.1036],[264.2561,-399.8603],[264.0365,-399.63]],[[279.89039,-385.49381],[280.69331,-384.72824],[277.72599,-381.61617],[276.92307,-382.38174]],[[281.63938,-383.82617],[282.44229,-383.0606],[279.47497,-379.94853],[278.67206,-380.7141]],[[265.07693,-399.61826],[264.27401,-400.38383],[261.30669,-397.27176],[262.10961,-396.50619]],[[263.32794,-401.2859],[262.52503,-402.05147],[259.55771,-398.9394],[260.36062,-398.17383]],[[282.13528,-384.45843],[282.00458,-384.58306],[281.04316,-383.57475],[281.17387,-383.45012]],[[281.43196,-385.12905],[281.30125,-385.25367],[280.33984,-384.24536],[280.47054,-384.12073]],[[264.76992,-401.01609],[264.63921,-401.14072],[263.6778,-400.13241],[263.80851,-400.00778]],[[264.06659,-401.68671],[263.93588,-401.81133],[262.97447,-400.80302],[263.10518,-400.67839]]].map(q=>({q,b:bounds(q)}));
const linkSolids=[[[51.905,-292.915],[52.515,-292.915],[52.515,-292.225],[51.905,-292.225]],[[51.905,-301.845],[52.515,-301.845],[52.515,-301.155],[51.905,-301.155]],[[54.875,-292.915],[55.485,-292.915],[55.485,-292.225],[54.875,-292.225]],[[54.875,-301.845],[55.485,-301.845],[55.485,-301.155],[54.875,-301.155]],[[62.295,-292.915],[62.905,-292.915],[62.905,-292.225],[62.295,-292.225]],[[62.295,-301.845],[62.905,-301.845],[62.905,-301.155],[62.295,-301.155]],[[64.165,-292.915],[64.775,-292.915],[64.775,-292.225],[64.165,-292.225]],[[64.165,-301.845],[64.775,-301.845],[64.775,-301.155],[64.165,-301.155]],[[54.805,-292.225],[55.135,-292.225],[55.135,-291.735],[54.805,-291.735]],[[62.715,-292.225],[63.045,-292.225],[63.045,-291.735],[62.715,-291.735]],[[54.805,-301.195],[55.135,-301.195],[55.135,-300.705],[54.805,-300.705]],[[62.715,-301.195],[63.045,-301.195],[63.045,-300.705],[62.715,-300.705]],[[52.035,-304.66],[52.405,-304.66],[52.405,-292.94],[52.035,-292.94]],[[64.315,-304.66],[64.685,-304.66],[64.685,-292.94],[64.315,-292.94]],[[49.32,-291.845],[52.14,-291.845],[52.14,-288.555],[49.32,-288.555]],[[64.585,-291.555],[67.995,-291.555],[67.995,-288.265],[64.585,-288.265]]].map(q=>({q,b:bounds(q)}));
function nearSolid(p,x,z,r=.18){
 const [a,b,c,d]=p.b;if(x<a-r||x>c+r||z<b-r||z>d+r)return false;
 if(inPoly(p,x,z))return true;
 for(let i=0,j=p.q.length-1;i<p.q.length;j=i++)if(distanceSegment(x,z,p.q[j],p.q[i])<r)return true;
 return false;
}
const corridorOpen=(x,z)=>x>51.95&&x<64.76&&z>-307.1&&z<-289;
function segmentOpen(x,z,tx,tz){
 const n=Math.ceil(Math.hypot(tx-x,tz-z)/.48);
 for(let k=1;k<=n;k++)if(!valid(x+(tx-x)*k/n,z+(tz-z)*k/n))return false;
 return true;
}
function valid(x,z){
 const [a,b,c,d]=plan.r;if(x<a-57||x>c+53||z<b-53||z>d+48)return false;
 if(gateSolids.some(p=>nearSolid(p,x,z))||linkSolids.some(p=>nearSolid(p,x,z)))return false;
 if(!corridorOpen(x,z)&&blocks.some(p=>inPoly(p,x,z)))return false;
 return bridgeAt(x,z)!==null||!water.some(p=>inPoly(p,x,z));
}
function go(i,waypoint=starts[i]){
 if(!plan)return;
 setWatch(false,false);clearRoute(false); const p=waypoint;x=p.x;z=p.z; current=i;
 if(!valid(x,z)){
  outer:for(let r=2;r<40;r+=2)for(let a=0;a<Math.PI*2;a+=.35){const px=x+r*Math.cos(a),pz=z+r*Math.sin(a);if(valid(px,pz)){x=px;z=pz; break outer;}}
 }
 y=(bridgeAt(x,z)??groundAt(x,z))+1.66;
 yaw=Math.atan2(p.tx-x,-(p.tz-z));pitch=i===0&&p===starts[0]?.065:0;
 $('#places').hidden=true;$('#gotoToggle').setAttribute('aria-expanded','false');mark();
}
function forecourtHeight(v){return .31+(.6505-.31)*clamps((v+58)/23,0,1);}
function groundAt(x,z){
 const X=x-271,Z=z+391,gx=(X*Math.cos(2.38)-Z*Math.sin(2.38))/.86,gz=(-X*Math.sin(2.38)-Z*Math.cos(2.38))/.86;
 if(Math.abs(Math.abs(gx)-13.95)<.70&&gz>-17&&gz<11)return .675;
 if(Math.abs(gx)<18&&gz>-58&&gz<=6)return forecourtHeight(gz);
 let height=.04;
 if(roads.some(p=>{
  if(x<p.b[0]-p.w||x>p.b[2]+p.w||z<p.b[1]-p.w||z>p.b[3]+p.w)return false;
  for(let i=1;i<p.q.length;i++){let [a,b]=p.q[i-1], [c,d]=p.q[i], xx=c-a,zz=d-b, f=clamps(((x-a)*xx+(z-b)*zz)/(xx*xx+zz*zz||1),0,1);if((x-a-xx*f)**2+(z-b-zz*f)**2<p.w*p.w)return true;}
  return false;
 }))height=.55;
 if(plan.trackShapes.some(p=>inPoly(p,x,z)))height=.67;
 const gu=((x-358)-(z+43))*Math.SQRT1_2,gv=(-(x-358)-(z+43))*Math.SQRT1_2;
 if(gu>-35.9&&gu<-8.4&&gv>8.12&&gv<34.5)height=Math.max(height,.655);
 if(gu>-17.2&&gu<-8.45&&gv>34.43&&gv<41.47)height=Math.max(height,.63);
 // Theatre plaza and shallow steps are kept traversable at their actual rendered height.
 const hx=x-193.5,hz=z+190,wing=Math.sqrt(1-.975**2),u=hx*wing-hz*.975,v=hx*.975+hz*wing;
 if(Math.abs(u)<7.2&&v>=23.15&&v<=47.8)height=Math.max(height,.712-.146*clamps((v-38.45)/9.35,0,1));
 if(Math.abs(u)<11.16&&v+.039*u*u>=18.5&&v+.039*u*u<=25.15){
  height=Math.max(height,.73);
  for(let j=5;j>=0;j--)if(Math.abs(u)<=9.02+.32*j&&v+.039*u*u<=20.38+.51*j)height=Math.max(height,1.18-.074*j);
 }
 return height;
}
function removeStrayTrunks(f32,ix,label){
 if(label!=='树干')return ix;
 const c=Math.cos(2.38),k=Math.sin(2.38),indices=new ix.constructor(ix.length);
 let j=0;
 for(let i=0;i<ix.length;i+=3){
  const a=ix[i]*3,b=ix[i+1]*3,d=ix[i+2]*3;
  const x=(f32[a]+f32[b]+f32[d])/3-179,z=(f32[a+2]+f32[b+2]+f32[d+2])/3+301.5;
  const u=x*c-z*k,v=-x*k-z*c;
  if((u/7.65)**2+((v+5.7)/3.74)**2<1.12)continue;
  indices[j++]=ix[i];indices[j++]=ix[i+1];indices[j++]=ix[i+2];
 }
 return indices.subarray(0,j);
}
const collegeFacadeMaterials=Object.freeze({
 '信息学院 · 褐灰色砌砖':'建筑深灰砖',
 '爱恩学院深灰棕外墙':'建筑深灰砖',
 '实景连廊 · 灰褐色砖':'建筑深灰砖',
 '实景连廊 · 浅灰米色层带':'米白窗套与雨棚石材',
 '实景连廊 · 深棕窗梃':'排水管和深色窗框',
 '实景连廊 · 深灰檐面':'蓝灰屋面',
 '信息学院 · 深灰坡面':'蓝灰屋面',
 '信息学院 · 深挑檐底面':'米白窗套与雨棚石材',
 '信息学院 · 浅石饰边和连窗顶层':'米白窗套与雨棚石材',
 '信息学院 · 暖米色石材':'米白窗套与雨棚石材',
 '信息学院 · 条纹勒脚':'米白窗套与雨棚石材',
 '衔接 · 浅色混凝土石框':'米白窗套与雨棚石材'
});
function decode(buf){
 const dv=new DataView(buf), len=dv.getUint32(0,true), {mesh,plan:p}=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,len)));
 let addr=4+len; const mats=new Map(), materialValues=new Map(mesh.map(group=>[group[6],group[5]]));
 function material(m,label){
  // Match the two adjacent college façades to the same campus materials.
  const shared=collegeFacadeMaterials[label];
  if(shared&&materialValues.has(shared))return material(materialValues.get(shared),shared);
  if(mats.has(label))return mats.get(label);
  const water=/水面|外河/.test(label), glaze=/玻璃|反射窗|钢窗/.test(label), grass=/草[坪地壤绿]|叶簇|树种|花[坛色]/.test(label), asphalt=/沥青|市政道路|跑道/.test(label), stone=/石[材板边柱]|[砌小灰]砖|混凝土|浅石面|步道|硬质场地|爱恩学院深灰棕外墙|剧场.*广场/.test(label), brick=/砌砖|小砖|灰砖|青灰砖|爱恩学院深灰棕外墙/.test(label);
  const mat=new T.MeshStandardMaterial({color:new T.Color(m[0],m[1],m[2]),roughness:water?.22:glaze?.28:asphalt?.87:Math.max(.47,m[3]),metalness:glaze?.25:Math.min(water?.25:.14,m[4]),side:T.DoubleSide});
  if(water||grass||asphalt||stone||glaze){
   const kind=water?'water':grass?'grass':asphalt?'asphalt':glaze?'glass':brick?'brick':/步道|广场|硬质/.test(label)?'pavers':'stone';
   mat.customProgramCacheKey=()=>kind;
   mat.onBeforeCompile=sh=>{
    sh.vertexShader='varying vec3 placePos; varying vec3 placeN;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n placePos=position; placeN=normal;');
    const lib="varying vec3 placePos; varying vec3 placeN;\n float campusHash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453123);}\n float campusNoise(vec2 p){vec2 k=floor(p);vec2 f=fract(p);f=f*f*(3.-2.*f);return mix(mix(campusHash(k),campusHash(k+vec2(1,0)),f.x),mix(campusHash(k+vec2(0,1)),campusHash(k+vec2(1,1)),f.x),f.y);}\n";
    let x='';const diffuse='#include <color_fragment>';
    if(kind==='water'){
     sh.uniforms.lakeTime=lakeTime;sh.uniforms.lakeWet=lakeWet;
     sh.fragmentShader='uniform float lakeTime; uniform float lakeWet;\n'+sh.fragmentShader;
     x='vec2 r=placePos.xz; float nearLake=1.-smoothstep(44.,125.,distance(r,vec2(-119.,-79.))); float w=sin(r.x*2.9+sin(r.y*1.27+lakeTime*nearLake))*sin(r.y*3.05+r.x*.61-lakeTime*.8*nearLake); float wb=campusNoise(r*.14); vec2 g=r*2.45; vec2 origin=vec2(campusHash(floor(g)),campusHash(floor(g)+13.3))*.38+.31;float phase=fract(lakeTime*.77+campusHash(floor(g)+.57)); float ring=1.-smoothstep(.018,.069,abs(length(fract(g)-origin)-phase*.41)); diffuseColor.rgb*= .88+wb*.25+w*(.045+nearLake*.035); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.75+vec3(.015,.045,.049)+vec3(ring*(1.-phase)*.098),lakeWet*nearLake);';
    }
    else if(kind==='grass')x='vec2 r=placePos.xz; float a=campusNoise(r*.63)-.5; float b=campusNoise(r*13.)-.5; diffuseColor.rgb*=1.0+a*.28+b*.11;';
    else if(kind==='asphalt')x='vec2 r=placePos.xz; float a=campusNoise(r*.68)-.5;float b=campusNoise(r*19.)-.5;diffuseColor.rgb*=.96+a*.16+b*.15;';
    else if(kind==='glass')x='vec3 nn=normalize(placeN);vec2 r=vec2(abs(nn.x)>abs(nn.z)?placePos.z:placePos.x,placePos.y);diffuseColor.rgb*=.84+campusNoise(vec2(r.x*.25,r.y*.53))*.22;';
    else {
     const scale=kind==='brick'?'vec2(2.2,4.8)':kind==='pavers'?'vec2(1.8,1.8)':'vec2(.76,1.12)';
     x='vec3 nn=abs(normalize(placeN));vec2 r=nn.y>.72?placePos.xz:vec2(nn.x>nn.z?placePos.z:placePos.x,placePos.y);vec2 pl=r*'+scale+'; '+(kind==='brick'?'pl.x+=mod(floor(pl.y),2.)*.5;':'')+'vec2 tileUV=abs(fract(pl)-.5);float edge=.5-max(tileUV.x,tileUV.y);float joints=1.-smoothstep(.012,.038,edge);float grain=(campusNoise(r*15.)-.5)*.11;float tileTint=(campusHash(floor(pl))-.5)*.13;float stoneMottle=(campusNoise(r*1.9)-.5)*.13;diffuseColor.rgb*=1.+tileTint+grain+stoneMottle-joints*.16;';
    }
    sh.fragmentShader=lib+sh.fragmentShader.replace(diffuse,diffuse+'\n'+x);
   };
  }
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
  g.setAttribute('normal',new T.BufferAttribute(n8,3,true));g.setIndex(new T.BufferAttribute(removeStrayTrunks(f32,ix,label),1));g.computeBoundingSphere();
  const m=new T.Mesh(g,material(mat,label));m.name=label;scene.add(m);
 }
 if(addr!==buf.byteLength)throw Error('模型校验失败');
 plan=p;plan.r=bounds(p.bounds);
 const pack=q=>({q,b:bounds(q)});
 blocks=p.build.map(pack);water=p.water.map(pack);
 roads=p.roads.map(([w,q])=>({...pack(q),w:w*.5+.35}));
 plan.trackShapes=p.track.map(pack);drawMap(true);prepareAtlas();
}
const mp=(x,z)=>{
 const [l,u,r,b]=plan.r,s=Math.min((map.width-30)/(r-l),(map.height-24)/(b-u));
 return [map.width/2+(x-(l+r)/2)*s,map.height/2+(z-(u+b)/2)*s,s];
};
function drawMap(init=false){
 if(!plan)return;if($('#mapArea').hidden){if(!$('#atlas').hidden)paintAtlas();return;}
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
  for(const p of starts){const [a,b]=mp(p.mx??p.x,p.mz??p.z); c.fillStyle='#eac88a';c.beginPath();c.arc(a,b,2,0,Math.PI*2);c.fill();}
  mapReady=true;
 }
 ctx.clearRect(0,0,map.width,map.height);ctx.drawImage(mapBg,0,0);drawRouteOn(ctx,(a,b)=>mp(a,b),2.6);
 let [a,b]=mp(x,z);ctx.save();ctx.translate(a,b);ctx.rotate(yaw);ctx.fillStyle='#79ddff';ctx.strokeStyle='#112b2b';ctx.lineWidth=2.2;
 ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,5);ctx.lineTo(0,3);ctx.lineTo(-5,5);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore(); if(!$('#atlas').hidden)paintAtlas();
}
function addPlazaLanding(){
 const p=plazaWalkSurfaces.at(-1),vertices=[...p.from.map(([x,z])=>[x,p.a[2]+.007,z]),...p.to.map(([x,z])=>[x,p.end[2]+.007,z])];
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices.flat(),3));g.setIndex([0,1,2,1,3,2]);g.computeVertexNormals();
 const m=new T.Mesh(g,new T.MeshStandardMaterial({color:0xc7c0aa,roughness:.9,side:T.DoubleSide}));m.name='中央圆广场 · 水上步道接岸';scene.add(m);
}
function addGateForecourt(){
 const c=Math.cos(2.38),s=Math.sin(2.38);
 function span(tag,a,b,v0,v1,mat,dy=0){
  const verts=[],idx=[];
  const n=Math.ceil((v1-v0)/.9);
  for(let i=0;i<=n;i++){
   const v=v0+(v1-v0)*i/n,h=forecourtHeight(v)+dy;
   for(const u of [a,b])verts.push(271+.86*(u*c-v*s),h,-391-.86*(u*s+v*c));
   if(i<n){const k=2*i;idx.push(k,k+1,k+2,k+1,k+3,k+2);}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setIndex(idx);g.computeVertexNormals();const deck=new T.Mesh(g,mat);deck.name=tag;scene.add(deck);
 }
 const asphalt=scene.children.find(o=>o.name==='一号门 · 沥青')?.material??new T.MeshStandardMaterial({color:0x4d4e50,roughness:.87,side:T.DoubleSide});
 const strip=scene.children.find(o=>o.name==='一号门 · 导流黄漆')?.material??new T.MeshStandardMaterial({color:0xc6a950,roughness:.76,side:T.DoubleSide});
 span('一号门门前铺装顺接',-18,18,-58,-33.08,asphalt);
 span('一号门门前中心线接缝',-.06,.06,-47,-32.97,strip,.012);
}
function addGateWalks(){
 const c=Math.cos(2.38),s=Math.sin(2.38),xyz=[];
 function vertex(u,v){xyz.push(271+.86*(u*c-v*s),.675,-391-.86*(u*s+v*c));}
 for(const mid of [-13.95,13.95]){
  const a=mid-.70,b=mid+.70;
  for(let v=-17;v<11;v+=.75){
   // Model approximation of the separate gray paving, not copied signage or temporary barriers.
   vertex(a,v);vertex(a,v+.717);vertex(b,v+.717);
   vertex(a,v);vertex(b,v+.717);vertex(b,v);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.computeVertexNormals();
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:0x9d9d8b,roughness:.91,side:T.DoubleSide}));mesh.name='一号门两侧人行铺装';scene.add(mesh);
}
function addGateReaders(){
 const steel=new T.MeshStandardMaterial({color:0x8b9799,roughness:.44,metalness:.38});
 const dark=new T.MeshStandardMaterial({color:0x233037,roughness:.71});
 const display=new T.MeshStandardMaterial({color:0x2d515a,emissive:0x16373a,emissiveIntensity:.28,roughness:.43});
 const open=new T.MeshBasicMaterial({color:0x66cda6});
 const glass=new T.MeshStandardMaterial({color:0x99bdba,transparent:true,opacity:.48,roughness:.19,depthWrite:false});
 const c=Math.cos(2.38),s=Math.sin(2.38),group=new T.Group();
 function box(u,z,h,w,d,y,m){
  z-=3.04; // Align the turnstile housing with the original opening plane, not deep inside.
  const part=new T.Mesh(new T.BoxGeometry(.86*w,y,.86*d),m);
  part.position.set(271+.86*(u*c-z*s),h,-391-.86*(u*s+z*c));part.rotation.y=2.38;group.add(part);
 }
 for(const mid of [-13.95,13.95]){
  for(const offset of [-.565,.565]){
   const u=mid+offset;
   box(u,.42,1.085,.21,1.61,.82,steel);
   box(u,.42,1.516,.21,1.64,.044,dark);
   box(u,-.393,1.39,.19,.02,.035,open);
   // Glass wings are parked alongside each housing, not across the pedestrian gap.
   box(u-Math.sign(offset)*.093,1.08,1.235,.04,.66,.51,glass);
  }
  for(const [off,v,front] of [[.565,-.18,-1],[-.565,.97,1]]){
   const u=mid+off;
   box(u,v,1.705,.066,.07,.37,steel);
   box(u,v,1.998,.22,.095,.313,dark);
   box(u,v+front*.055,1.994,.175,.017,.245,display);
   box(u,v+front*.064,1.902,.09,.008,.013,open);
  }
 }
 group.name='人行闸机静态展示 · 开启';scene.add(group);
}
function initLake(){
 const cream=new T.MeshStandardMaterial({color:0xfffbec,roughness:.76}), wing=new T.MeshStandardMaterial({color:0xe9e5d7,roughness:.86});
 const dark=new T.MeshStandardMaterial({color:0x312821,roughness:.61}), orange=new T.MeshStandardMaterial({color:0xf39b3f,roughness:.59});
 const ball=new T.SphereGeometry(1,12,8);
 const trailGeo=new T.RingGeometry(.55,.585,32,1,.15,Math.PI*1.7);trailGeo.rotateX(-Math.PI/2);
 birdGroup=new T.Group();scene.add(birdGroup);
 for(let i=0;i<3;i++){
  const b=new T.Group();
  const shape=(m,px,py,pz,sx,sy,sz,a=0)=>{const o=new T.Mesh(ball,m);o.position.set(px,py,pz);o.scale.set(sx,sy,sz);o.rotation.x=a;b.add(o);return o;};
  shape(cream,0,.13,-.04,.265,.20,.49);shape(wing,-.17,.23,-.09,.12,.11,.36);shape(wing,.17,.23,-.09,.12,.11,.36);
  shape(cream,0,.17,-.47,.123,.075,.18);shape(cream,0,.42,.29,.10,.315,.115,-.28);shape(cream,0,.68,.42,.131,.131,.175);
  shape(orange,0,.63,.58,.091,.045,.114);shape(dark,-.103,.70,.48,.023,.023,.023);shape(dark,.103,.70,.48,.023,.023,.023);
  const wake=new T.Mesh(trailGeo,new T.MeshBasicMaterial({color:0xd5eddf,transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide}));
  wake.position.set(0,.004,-.32);wake.scale.set(1.32,1,.86);b.add(wake);birdGroup.add(b);
 }
 const n=coarse?125:240,coords=new Float32Array(n*6);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(coords,3).setUsage(T.DynamicDrawUsage));
 rainFx=new T.LineSegments(g,new T.LineBasicMaterial({color:0xc5dfeb,transparent:true,opacity:.45,depthWrite:false}));rainFx.frustumCulled=false;rainFx.visible=false;
 rainFx.userData.seed=Array.from({length:n},(_,i)=>[(i*73%241)/241,(i*131%251)/251,(i*181%257)/257,7+(i%13)*.29]);scene.add(rainFx);
}
function lakeMotion(t){
 lakeTime.value=t;const near=Math.hypot(x+119,z+79)<170;
 birdGroup.visible=near;
 if(near)birdGroup.children.forEach((b,i)=>{
  const a=t*.19+i*2.04,rx=1.75+i*.32,rz=4.55+i*.28;
  b.position.set(-119.2+rx*Math.cos(a),.149+.025*Math.sin(t*2.4+i),-79+rz*Math.sin(a));b.rotation.y=Math.atan2(-rx*Math.sin(a),rz*Math.cos(a));
 });
 rainFx.visible=envId==='rain';if(!rainFx.visible)return;
 const attr=rainFx.geometry.attributes.position;
 rainFx.userData.seed.forEach(([a,b,c,v],i)=>{const j=i*6,h=((b*17-(t*v)%17+17)%17)-1,
  px=x+(a-.5)*25+(17-h)*.17,zp=z+(c-.5)*25;attr.array.set([px,y+h,zp,px-.13,y+h+.60,zp-.06],j);
 });attr.needsUpdate=true;
}
function lakeUI(){
 const nearby=lakeNear()&&!uiOpen();
 $('#lakeHint').hidden=!nearby||watching;
 $('#lakeControls').hidden=!nearby||!watching;
 if(nearby&&!lakeWasNear&&guideRoute?.i===3){clearRoute(false);toast('到了明湖观察点');}
 lakeWasNear=nearby;
}
function setWatch(on,restore=true){
 if(on&&(!lakeNear()||uiOpen()))return;
 if(on){
  if(watching)return;
  previousLook=[yaw,pitch];watching=true;keys.clear();held.clear();
  if(document.pointerLockElement===view)document.exitPointerLock();
 }else{
  if(!watching)return;watching=false;
  if(restore&&previousLook)[yaw,pitch]=previousLook;
  previousLook=null;
 }
 lakeUI();mark();
}
function fitLens(dt){
 const base=view.clientWidth<view.clientHeight?65:57;
 let dest=base;
 if(watching){
  const nextYaw=Math.atan2(lakeTarget.x-x,-(lakeTarget.z-z)), delta=Math.atan2(Math.sin(nextYaw-yaw),Math.cos(nextYaw-yaw));
  const nextPitch=Math.atan2(lakeTarget.y-y,Math.hypot(lakeTarget.x-x,lakeTarget.z-z));
  dest=clamps(9+Math.hypot(lakeTarget.x-x,lakeTarget.z-z)*.55,14,29);
  if(Math.abs(delta)>.001||Math.abs(nextPitch-pitch)>.001){yaw+=delta*Math.min(1,dt*8);pitch+=(nextPitch-pitch)*Math.min(1,dt*8);dirDirty=true;}
 }
 if(Math.abs(camera.fov-dest)>.13){camera.fov+=(dest-camera.fov)*Math.min(1,dt*8);camera.updateProjectionMatrix();dirDirty=true;return true;}return false;
}
function fieldStamps(){
 $('#sunStamp').textContent='☀ 晴日 · '+(stamps.day?'已留影':'未留影');
 $('#rainStamp').textContent='☂ 雨天 · '+(stamps.rain?'已留影':'未留影');
 $('#sunStamp').classList.toggle('earned',!!stamps.day);$('#rainStamp').classList.toggle('earned',!!stamps.rain);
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
  if(watching)setWatch(false,false);
  const length=Math.hypot(f,s), v=(fast?18:6.3)*dt/length, dx=(f*Math.sin(yaw)+s*Math.cos(yaw))*v,dz=(-f*Math.cos(yaw)+s*Math.sin(yaw))*v;
  if(valid(x+dx,z))x+=dx;
  if(valid(x,z+dz))z+=dz;
  dirDirty=true;
 }
 const target=(bridgeAt(x,z)??groundAt(x,z))+1.66,d=target-y;if(Math.abs(d)>.006){y+=d*Math.min(1,dt*11);dirDirty=true;}
 const mapChange=dirDirty;
 const anim=envId==='rain'||Math.hypot(x+119,z+79)<120;
 const focusChanging=fitLens(dt);
 if(anim&&t-renderClock>37){renderClock=t;dirDirty=true;}
 if(dirDirty){lakeMotion(t*.001);updateRouteHud();lakeUI();camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.rotation.set(pitch,-yaw,0);renderer.render(scene,camera);if(mapChange||focusChanging)drawMap();dirDirty=false;}
 if(!raf&&(f||s||Math.abs(d)>.006||anim||focusChanging))raf=requestAnimationFrame(draw);
}
function turn(dx,dy){if(watching)setWatch(false,false);yaw+=dx*.0044;pitch=clamps(pitch-dy*.0041,-1.38,1.38);mark();}
view.addEventListener('pointerdown',e=>{if(e.button!==0||document.pointerLockElement===view)return;view.focus({preventScroll:true});view.setPointerCapture(e.pointerId);drag=[e.pointerId,e.clientX,e.clientY];});
view.addEventListener('pointermove',e=>{if(drag?.[0]!==e.pointerId)return;turn(e.clientX-drag[1],e.clientY-drag[2]);drag=[e.pointerId,e.clientX,e.clientY];});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(ev,e=>{if(drag?.[0]===e.pointerId)drag=null;});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===view)turn(e.movementX,e.movementY);});
$('#lock').onclick=()=>{try{if(document.pointerLockElement===view)document.exitPointerLock();else view.requestPointerLock()?.catch(()=>{});}catch{}};
document.addEventListener('pointerlockchange',()=>{$('#lock').setAttribute('aria-pressed',String(document.pointerLockElement===view));});
const keyMap={w:'w',a:'a',s:'s',d:'d',shift:'shift',arrowup:'w',arrowleft:'a',arrowdown:'s',arrowright:'d'};
addEventListener('keydown',e=>{const k=keyMap[e.key.toLowerCase()];if(!k||e.metaKey||e.ctrlKey||e.altKey||uiOpen())return;e.preventDefault();keys.add(k);mark();});
addEventListener('keyup',e=>{const k=keyMap[e.key.toLowerCase()];if(k)keys.delete(k);});
addEventListener('blur',()=>{keys.clear();held.clear();drag=null;});
document.querySelectorAll('[data-key]').forEach(b=>{
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.set(e.pointerId,b.dataset.key);mark();};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>held.delete(e.pointerId));
});
function toggle(id,menu){const el=$(menu),v=el.hidden;el.hidden=!v;$(id).setAttribute('aria-expanded',String(v));return v;}
$('#toggleMap').onclick=()=>{const v=toggle('#toggleMap','#mapArea');$('#toggleMap').textContent=v?'−':'+';$('#toggleMap').setAttribute('aria-label',v?'收起地图':'展开地图');if(v)drawMap();};
$('#gotoToggle').onclick=()=>toggle('#gotoToggle','#places');
$('#home').onclick=()=>go(0);
function placeGroup(host,section){
 const wrap=document.createElement('section');wrap.className='poiGroup';
 const title=document.createElement('h3');title.textContent=LANDMARK_SECTIONS[section];wrap.append(title);
 const buttons=document.createElement('div');buttons.className='poiButtons';wrap.append(buttons);host.append(wrap);return buttons;
}
const shortcutGroups=LANDMARK_SECTIONS.slice(0,3).map((_,i)=>placeGroup($('#places'),i));
starts.forEach((p,i)=>{
 const parent=shortcutGroups[p.section??0];if(!parent)return;const b=document.createElement('button');b.textContent=p.label;b.onclick=()=>go(i);parent.append(b);
});
const POI=[
 ['从新华东路之外的镜头不同，这里从海大一号门正面进校园。','https://dag.shou.edu.cn/2024/0626/c18254a332180/page.htm'],
 ['校训墙刻有“勤朴忠实”，后方是校友之家。','https://www.shou.edu.cn/2024/0919/c147a333558/page.htm'],
 ['图文信息中心是校园的地标。建议先看图书馆，再沿湖边向鹅岛走。','https://www.shou.edu.cn/2008/1005/c147a30791/page.psp'],
 ['鹅岛在图书馆附近。导航终点是湖岸观察点，不用过水。','https://www.shou.edu.cn/2011/1029/c147a24614/page.htm'],
 ['从侧面看听涛桥的桥拱，或沿桥头继续走。','https://dag.shou.edu.cn/2024/0709/c18254a332422/page.htm'],
 ['校园西侧的学生宿舍区；只漫游公共室外空间。',''],
 ...academicPoints.map((r,i)=>[i<4?r[5]+'的位置按学校总平图校准。直接前往会停在室外步道。':'学院附近的室外落点，不进入建筑内部。',r[6]]),
 ...facilities.map(r=>[r[7],r[6]])
];
POI[0][0]='一号门的车道有栏杆。面朝校园，行人走两侧门楼的有顶通道，从门楼下原有的人行通道穿过。漫游从校门正前方开始。步行进校请走车栏右侧的人行通道。闸机设在通道入口，场景里保持开启，不调用摄像头。';
let grid=null;
const modes=[
 {id:'day',label:'晴日',sky:0xb8d0dc,sun:0xffe8c6,amb:0xe9f2ff,ground:0x758774,power:2.3,hemi:1.36,fill:.22,near:[200,122],far:[500,312],ex:1.08,pos:[-240,330,210]},
 {id:'cloud',label:'阴天',sky:0xb7c4ca,sun:0xe0ebf0,amb:0xd5e5f1,ground:0x718276,power:.95,hemi:2.0,fill:.40,near:[123,95],far:[405,265],ex:1.06,pos:[-245,315,225]},
 {id:'dusk',label:'傍晚',sky:0xbbaabb,sun:0xffb377,amb:0xb9cdf1,ground:0x77747d,power:2.57,hemi:.91,fill:.37,near:[168,106],far:[470,280],ex:1.08,pos:[-305,99,-130]},
 {id:'rain',label:'雨天',sky:0x7f99a8,sun:0xc4d4df,amb:0xc8deef,ground:0x5a716b,power:.35,hemi:1.65,fill:.3,near:[65,55],far:[210,170],ex:1.01,pos:[-245,315,225]},
 {id:'night',label:'蓝调夜色',sky:0x3a526e,sun:0xacbff8,amb:0xa3bdf0,ground:0x384f58,power:.19,hemi:.65,fill:.21,near:[103,76],far:[340,213],ex:1.02,pos:[165,210,-149]}
];
function lighting(id){
 let m=modes.find(s=>s.id===id);if(!m||!liveLights)return;
 if(envId!=='rain')rainBase=envId;
 envId=id;lakeWet.value=Number(id==='rain');
 $('#lakeWeather').textContent=id==='rain'?'切到晴天':'切到雨天';
 $('#lakeWeather').setAttribute('aria-pressed',String(id==='rain'));
 $('#lakeCaption').textContent=id==='rain'?'雨滴落在湖面上':'湖面上有白鹅';
 const {hemi,sun,fill}=liveLights;
 scene.background.setHex(m.sky);scene.fog.color.setHex(m.sky);scene.fog.near=m.near[coarse?1:0];scene.fog.far=m.far[coarse?1:0];
 hemi.color.setHex(m.amb);hemi.groundColor.setHex(m.ground);hemi.intensity=m.hemi;sun.color.setHex(m.sun);sun.intensity=m.power;sun.position.set(...m.pos);fill.intensity=m.fill;renderer.toneMappingExposure=m.ex;
 document.querySelectorAll('#environment button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.env===id)));mark();
}
function toast(t){const el=$('#toast');el.textContent=t;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.hidden=true;},2550);}
function show(id){
 if(!plan)return false;
 if(document.pointerLockElement===view)document.exitPointerLock();
 lastFocus=document.activeElement;keys.clear();held.clear();$('#'+id).hidden=false;lakeUI();
 if(id==='atlas'){$('#openAtlas').setAttribute('aria-expanded','true');paintAtlas();}
 $('#'+id+' [data-dismiss]').focus();return true;
}
function close(id){
 const q=$('#'+id);if(q.hidden)return false;
 q.hidden=true;lakeUI();if(id==='atlas')$('#openAtlas').setAttribute('aria-expanded','false');lastFocus?.focus?.();return true;
}
function atlasPos(x,z){
 const [a,b,c,d]=plan.r,scale=Math.min((atlasCV.width-110)/(c-a),(atlasCV.height-90)/(d-b));
 return [atlasCV.width*.5+(x-(a+c)*.5)*scale,atlasCV.height*.5+(z-(b+d)*.5)*scale,scale];
}
function drawRouteOn(c,fit,width){
 if(!guideRoute?.points?.length)return;
 c.beginPath(); const now=fit(x,z);c.moveTo(now[0],now[1]);
 for(let i=guideRoute.step;i<guideRoute.points.length;i++){const [a,b]=fit(...guideRoute.points[i]);c.lineTo(a,b);}
 c.lineJoin='round';c.lineCap='round';c.strokeStyle='#033c36';c.lineWidth=width+2.5;c.stroke();c.strokeStyle='#59d3a8';c.lineWidth=width;c.stroke();
}
function prepareAtlas(){
 const c=atlasBG.getContext('2d');c.fillStyle='#f0f3e5';c.fillRect(0,0,atlasBG.width,atlasBG.height);
 const poly=(q,col,stroke,w=1)=>{c.beginPath();q.forEach(([x,z],i)=>{const [a,b]=atlasPos(x,z);c[i?'lineTo':'moveTo'](a,b);});if(col){c.closePath();c.fillStyle=col;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke();}};
 poly(plan.bounds,'#d4e0c5','#aac39f',2);
 for(const r of plan.water)poly(r,'#9cbec2');
 for(const r of plan.track)poly(r,'#bd8e77');
 for(const [w,p] of plan.roads)poly(p,null,'#fcf9eb',Math.max(1.3,w*.55));
 for(const r of plan.build)poly(r,'#a7afa2','#8e9c91',.55);
 c.fillStyle='#476356';c.font='600 15px sans-serif';c.fillText('▲ 北',atlasCV.width-64,33);
 paintAtlas();
}
function paintAtlas(){
 if(!plan||$('#atlas').hidden)return;const c=atlasCtx;c.drawImage(atlasBG,0,0);drawRouteOn(c,atlasPos,4.8);
 const [a,b]=atlasPos(x,z);c.save();c.translate(a,b);c.rotate(yaw);c.fillStyle='#087da5';c.strokeStyle='#fff';c.lineWidth=2.4;c.beginPath();c.moveTo(0,-13);c.lineTo(8,7);c.lineTo(0,3);c.lineTo(-8,7);c.closePath();c.fill();c.stroke();c.restore();
 for(let i=0;i<starts.length;i++){let p=starts[i],xy=atlasPos(p.mx??p.x,p.mz??p.z),is=i===activePoi;c.strokeStyle='#fcfff1';c.fillStyle=is?'#254f3c':p.section===1?'#375e80':p.section===2?'#795e43':p.section===3?'#795389':'#528169';c.lineWidth=is?2.8:1.5;c.beginPath();c.arc(xy[0],xy[1],is?13:9,0,Math.PI*2);c.fill();c.stroke();c.fillStyle='white';c.font='bold 11px sans-serif';c.textAlign='center';c.fillText(String(i+1),xy[0],xy[1]+4);}
 c.textAlign='left';
}
function poi(i){
 activePoi=i; const p=starts[i];$('#poiTitle').textContent=p.label;$('#poiDescription').textContent=POI[i][0];
 const a=$('#poiSource');a.hidden=!POI[i][1];if(!a.hidden)a.href=POI[i][1];
 document.querySelectorAll('#atlasPlaces button').forEach(b=>{const yes=Number(b.dataset.poi)===i;b.classList.toggle('selected',yes);b.setAttribute('aria-pressed',String(yes));});paintAtlas();
}
function initGrid(){
 const step=4.4,[a,b,c,d]=plan.r,x0=a-32,z0=b-28,w=Math.ceil((c-x0+28)/step),h=Math.ceil((d-z0+29)/step);
 const cell=new Int8Array(w*h),ways=new Float32Array(w*h);
 function xy(i){return [x0+(i%w)*step,z0+Math.floor(i/w)*step];}
 function test(i){
  if(i<0||i>=cell.length)return false;if(cell[i])return cell[i]===1;
  cell[i]=valid(...xy(i))?1:-1;return cell[i]===1;
 }
 function nearest(x,z){let a=Math.round((x-x0)/step),b=Math.round((z-z0)/step),best=-1,ds=Infinity;
  for(let rz=-6;rz<=6;rz++)for(let rx=-6;rx<=6;rx++){let u=a+rx,v=b+rz;if(u<0||u>=w||v<0||v>=h)continue;let i=v*w+u;if(!test(i))continue;let q=xy(i),dd=(q[0]-x)**2+(q[1]-z)**2;if(dd<ds){ds=dd;best=i;}}
  return best;
 }
 function cost(i){if(ways[i]===0){let p=xy(i);ways[i]=bridgeAt(...p)!==null||groundAt(...p)>.4?1:2.3;}return ways[i];}
 return {step,w,h,test,nearest,xy,cost};
}
function planRoute(sx,sz,tx,tz){
 if(!grid)grid=initGrid();const g=grid,{w,h,step}=g,start=g.nearest(sx,sz),end=g.nearest(tx,tz);
 if(start<0||end<0)return null; if(start===end)return [[tx,tz]];
 const cost=new Float64Array(w*h);cost.fill(Infinity);const parent=new Int32Array(w*h);parent.fill(-1);cost[start]=0;const heap=[];
 function push(p){let i=heap.length;heap.push(p);while(i&&heap[(i-1)>>1][0]>p[0]){const j=(i-1)>>1;heap[i]=heap[j];i=j;}heap[i]=p;}
 function pop(){const top=heap[0],p=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let c=i*2+1;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[c][0]>=p[0])break;heap[i]=heap[c];i=c;}heap[i]=p;}return top;}
 const ep=g.xy(end),heur=i=>{let [x,z]=g.xy(i);return Math.hypot(x-ep[0],z-ep[1]);};
 push([heur(start),start,0]);const offsets=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
 while(heap.length){
  let [,i,old]=pop();if(old!==cost[i])continue;if(i===end)break;
  let u=i%w,v=Math.floor(i/w);
  for(const [a,b]of offsets){const x=u+a,z=v+b;if(x<0||z<0||x>=w||z>=h)continue;
   const j=z*w+x;if(!g.test(j))continue;
   if(a&&b&&(!g.test(v*w+x)||!g.test(z*w+u)))continue;
   const [l,p]=g.xy(i),[m,q]=g.xy(j);const detailed=(u,v)=>u>47&&u<70&&v>-314&&v<-280||u>248&&u<295&&v>-412&&v<-371;
   if(detailed(l,p)||detailed(m,q)){if(!segmentOpen(l,p,m,q))continue;}
   else if(!valid((l+m)/2,(p+q)/2))continue;
   const c=old+step*(a&&b?Math.SQRT2:1)*(g.cost(i)*.35+g.cost(j)*.65);
   if(c<cost[j]){cost[j]=c;parent[j]=i;push([c+heur(j),j,c]);}
  }
 }
 if(parent[end]<0)return null;
 let p=[];for(let j=end;j>=0;j=parent[j])p.push(g.xy(j));p=p.reverse();
 const compact=[p[0]];for(let i=1;i<p.length-1;i++){const u=p[i-1],v=p[i],w=p[i+1];if(Math.abs((v[0]-u[0])*(w[1]-v[1])-(v[1]-u[1])*(w[0]-v[0]))>.01)compact.push(v);}
 compact.push(p[p.length-1]);return compact;
}
function distanceSegment(x,z,a,b){
 const dx=b[0]-a[0],dz=b[1]-a[1],u=clamps(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);return Math.hypot(x-a[0]-u*dx,z-a[1]-u*dz);
}
function clearRoute(t=true){
 if(!guideRoute)return;guideRoute=null;$('#routeHud').hidden=true;if(t)toast('已结束步行导航');mark();
}
function navTo(i){
 const p=starts[i];const path=planRoute(x,z,p.x,p.z);
 if(!path){toast('没找到连通的步行路线，可以直接前往。');return;}
 if(Math.hypot(p.x-x,p.z-z)<7){toast('你已在 '+p.label+' 附近');return;}
 guideRoute={points:path,step:0,i,sx:x,sz:z,rebuildAt:0};
 $('#routeHud').hidden=false;$('#routeName').textContent='去 '+p.label;close('atlas');mark();
}
function updateRouteHud(){
 const r=guideRoute;if(!r)return;const last=r.points.at(-1);
 if(Math.hypot(x-last[0],z-last[1])<6){const name=starts[r.i].label;clearRoute(false);toast('已到达 '+name+' 附近');return;}
 let p=r.points;for(let j=r.step;j<Math.min(p.length-1,r.step+7);j++)if(Math.hypot(x-p[j][0],z-p[j][1])<6.4)r.step=j+1;
 const t=performance.now(),d=distanceSegment(x,z,r.step?p[r.step-1]:[r.sx,r.sz],p[r.step]);
 if(d>24&&t-r.rebuildAt>1800){r.rebuildAt=t;const e=starts[r.i],np=planRoute(x,z,e.x,e.z);if(np){r.points=p=np;r.step=0;r.sx=x;r.sz=z;}}
 let dis=Math.hypot(x-p[r.step][0],z-p[r.step][1]);for(let j=r.step+1;j<p.length;j++)dis+=Math.hypot(p[j][0]-p[j-1][0],p[j][1]-p[j-1][1]);
 const approx=dis*1.4526;$('#routeDistance').textContent='约 '+(approx>=1000?(approx/1000).toFixed(1)+' 公里':Math.round(approx/5)*5+' 米')+' · 看小地图';
}
function capture(lake=false){
 if(!camera||!plan||(lake&&(!watching||!lakeNear())))return;
 const condition=envId, label=modes.find(m=>m.id===condition)?.label??'晴日';
 const tag=lake?'明湖 · 鹅岛观察':'上海海洋大学 · 临港留影';
 renderer.render(scene,camera);
 const pic=document.createElement('canvas'),h=Math.round(Math.min(1370,view.width)*view.height/view.width),w=Math.min(1370,view.width),margin=Math.round(w*.038);
 pic.width=w+margin*2;pic.height=h+margin*2+Math.round(w*.085);const c=pic.getContext('2d');c.fillStyle='#f7f5e8';c.fillRect(0,0,pic.width,pic.height);
 c.drawImage(view,margin,margin,w,h);
 c.fillStyle='#224938';c.font='600 '+Math.max(15,Math.round(w*.03))+'px sans-serif';c.fillText(tag,margin,h+margin+Math.round(w*.053));
 c.fillStyle='#5d7867';c.font=Math.max(11,Math.round(w*.014))+'px sans-serif';c.textAlign='right';c.fillText(label+' / 上海海洋大学',w+margin,h+margin+Math.round(w*.052));
 pic.toBlob(out=>{if(!out){toast('未能留影');return;}if(photoURL)URL.revokeObjectURL(photoURL);photoURL=URL.createObjectURL(out);$('#photoPreview').src=photoURL;$('#savePhoto').href=photoURL;
  if(lake&&(condition==='day'||condition==='rain')){
   stamps[condition]=true;try{localStorage.setItem('shou-lake-stamps-v1',JSON.stringify(stamps));}catch{}fieldStamps();
  }
  $('#photoTitle').textContent=lake?'明湖观察明信片':'海大留影';
  $('#photoNote').textContent=lake?'自由漫游里的明湖留影。照片不上传，可下载保存。':'这是漫游场景截图，仅保存在当前设备。';
  $('#savePhoto').download=lake?'上海海洋大学-明湖观鹅-'+label+'.jpg':'上海海洋大学-临港留影.jpg';
  show('photoModal');},'image/jpeg',.91);
}
$('#openAtlas').onclick=()=>{if(show('atlas'))poi(activePoi);};map.addEventListener('click',()=>$('#openAtlas').click());
$('#envToggle').onclick=()=>toggle('#envToggle','#environment');
for(const m of modes){const b=document.createElement('button');b.textContent=m.label;b.dataset.env=m.id;b.setAttribute('aria-pressed',String(m.id==='day'));b.onclick=()=>{lighting(m.id);toggle('#envToggle','#environment');};$('#environment').append(b);}
const atlasGroups=LANDMARK_SECTIONS.map((_,i)=>placeGroup($('#atlasPlaces'),i));
for(let i=0;i<starts.length;i++){
 const p=starts[i],b=document.createElement('button');b.dataset.poi=i;b.textContent=(i+1)+' '+p.label;b.onclick=()=>poi(i);atlasGroups[p.section??0].append(b);
}
atlasCV.onclick=e=>{
 if(!plan)return;const area=atlasCV.getBoundingClientRect(),a=(e.clientX-area.left)*atlasCV.width/area.width,b=(e.clientY-area.top)*atlasCV.height/area.height;let j=-1,best=27;
 starts.forEach((p,i)=>{const [x,z]=atlasPos(p.mx??p.x,p.mz??p.z);const d=Math.hypot(a-x,b-z);if(d<best){best=d;j=i;}});if(j>=0)poi(j);
};
$('#navPoi').onclick=()=>navTo(activePoi);$('#jumpPoi').onclick=()=>{go(activePoi);close('atlas');};$('#routeCancel').onclick=()=>clearRoute();$('#photo').onclick=()=>capture();
$('#fieldGuide').onclick=()=>{fieldStamps();show('fieldModal');};
$('#fieldNav').onclick=()=>{close('fieldModal');if(lakeNear()){setWatch(true);return;}navTo(3);};
$('#fieldJump').onclick=()=>{close('fieldModal');go(3);};
$('#observeLake').onclick=()=>setWatch(true);
$('#stopLake').onclick=()=>setWatch(false);
$('#lakeWeather').onclick=()=>lighting(envId==='rain'?'day':'rain');
$('#lakePhoto').onclick=()=>capture(true);
addEventListener('keydown',e=>{if(e.key.toLowerCase()==='e'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&lakeNear()&&!uiOpen()){e.preventDefault();setWatch(!watching);}});
document.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>close(b.dataset.dismiss));
addEventListener('keydown',e=>{if(e.key==='Escape'){if(close('photoModal')||close('fieldModal')||close('atlas'))e.preventDefault();else if(watching)setWatch(false);}});
function resize(){
 if(!renderer)return;
 const w=view.clientWidth||1,h=view.clientHeight||1;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?65:57;camera.updateProjectionMatrix();mark();
}
try{
 renderer=new T.WebGLRenderer({canvas:view,antialias:!coarse,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(coarse?1.1:1.6,devicePixelRatio||1));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
 scene=new T.Scene();const sky=new T.Color('#b1ccd1');scene.background=sky;scene.fog=new T.Fog(sky,coarse?120:197,coarse?285:450);
 camera=new T.PerspectiveCamera(57,1,.13,coarse?325:530);
 const hemi=new T.HemisphereLight(0xe7f3ff,0x6d7770,1.72);scene.add(hemi);
 const sun=new T.DirectionalLight(0xffe8c5,2.45);sun.position.set(-240,330,210);scene.add(sun);
 const fill=new T.DirectionalLight(0xc1e0e9,.32);fill.position.set(120,75,-220);scene.add(fill);liveLights={hemi,sun,fill}; lighting('day');
 if(!('DecompressionStream' in self))throw Error('BROWSER');
 const response=await fetch('./campus.mesh.gz?v=19');
 if(!response.ok||!response.body)throw Error('MODEL');
 $('#loadText').textContent='正在构建全校三维场景…';
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 decode(bytes);addPlazaLanding();addGateForecourt();addGateWalks();addGateReaders();initLake();fieldStamps();go(0);resize();new ResizeObserver(resize).observe(view);
 $('#status').hidden=true;view.dataset.ready='true';
}catch(err){
 console.error('Campus viewer:',err);$('#loadText').textContent='暂时无法加载三维漫游';$('#loadHelp').textContent='请使用新版 Chrome、Edge 或 Safari 打开网页，并确认开启了硬件加速。';
}
