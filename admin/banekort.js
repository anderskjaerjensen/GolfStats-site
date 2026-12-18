/* GolfStats Banekort-editor: ét samlet luftfoto, alle zoner som polygoner i kortkoordinater (lon/lat).
   Rettelser gemmes i tabellen banekort (Supabase) og kan hentes som .json til huludsnit/zonekort. Luftfoto ligger i privat bucket 'banekort'. */
(function(){
const BK=window.BK={};
const COURSES={'hornbæk golfklub':{name:'Hornbæk Golfklub',img:'hornbaek/luftfoto-2026.jpg',bb:[713627,6215954,714786,6217733],R:0.25,W:4636,H:7116,
  osm:'../tools/hornbaek/data/hornbaek-osm.geojson',seed:'../tools/hornbaek/osm_rettelser.json',
  holes:{"1":[-0.4928,-0.86238,3615.33714,0.8661,-0.49545,5514.5512],"2":[0.85038,0.76277,1243.73122,-0.76588,0.85463,4984.59838],"3":[0.74095,0.51069,958.9437,-0.51272,0.74465,3559.30092],"4":[0.33846,-0.33686,1856.73806,0.33861,0.3399,2426.62157],"5":[0.8383,0.59821,163.55123,-0.60067,0.8426,1401.56524],"6":[-0.40167,-0.31401,2428.76147,0.31534,-0.40377,1119.88665],"7":[0.00012,-0.90281,4007.1542,0.90716,-0.00031,596.31059],"8":[-0.05528,0.85519,2022.58748,-0.85933,-0.05513,2329.83685],"9":[0.16836,-0.8692,3906.38783,0.87344,0.16875,1084.23318],"10":[-0.10054,0.85182,2214.08849,-0.85594,-0.10062,2817.46953],"11":[0.56433,0.75271,627.49867,-0.75607,0.56741,1324.92719],"12":[-0.91199,-0.6684,3258.7001,0.67117,-0.91668,2351.07647],"13":[-0.78494,-0.50528,3993.41793,0.50731,-0.78891,3154.80159],"14":[0.29999,0.31905,2104.5669,-0.32041,0.30156,3180.24314],"15":[-0.96378,-0.21456,3364.48289,0.21511,-0.96839,4658.39777],"16":[-0.71442,-0.77812,4473.88178,0.78136,-0.71806,5482.90626],"17":[-0.47345,-0.27145,4005.06346,0.27247,-0.47574,6077.3406],"18":[0.62041,0.65214,1027.96477,-0.65485,0.62356,5036.96953]}}};
const COL={fairway:'#e5534b',green:'#3fd0d0',bunker:'#f2c94c',water:'#3b82f6',tee:'#c158dc'};
const NAME={fairway:'Fairway',green:'Green',bunker:'Bunker',water:'Vand',tee:'Tee'};
const KIND={fairway:'fairway',green:'green',bunker:'bunker',tee:'tee',water:'water',water_hazard:'water'};
/* --- ETRS89/UTM32 <-> lon/lat (Krüger, samme som geo.py) --- */
const A=6378137,F=1/298.257222101,K0=0.9996,E0=500000,L0=9*Math.PI/180,Nn=F/(2-F),_a=A/(1+Nn)*(1+Nn**2/4+Nn**4/64);
const _al=[Nn/2-2*Nn**2/3+5*Nn**3/16+41*Nn**4/180,13*Nn**2/48-3*Nn**3/5+557*Nn**4/1440,61*Nn**3/240-103*Nn**4/140,49561*Nn**4/161280];
const _be=[Nn/2-2*Nn**2/3+37*Nn**3/96-Nn**4/360,Nn**2/48+Nn**3/15-437*Nn**4/1440,17*Nn**3/480-37*Nn**4/840,4397*Nn**4/161280];
const _e=Math.sqrt(F*(2-F)),rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI;
const atanh=Math.atanh,sinh=Math.sinh,cosh=Math.cosh;
function ll2utm(lat,lon){const p=rad(lat),l=rad(lon)-L0,t=sinh(atanh(Math.sin(p))-_e*atanh(_e*Math.sin(p)));
  const xi=Math.atan2(t,Math.cos(l)),eta=atanh(Math.sin(l)/Math.sqrt(1+t*t));let E=eta,N=xi;
  _al.forEach((a,i)=>{const j=i+1;E+=a*Math.cos(2*j*xi)*sinh(2*j*eta);N+=a*Math.sin(2*j*xi)*cosh(2*j*eta)});return[E0+K0*_a*E,K0*_a*N]}
function utm2ll(E,N){const xi=N/(K0*_a),eta=(E-E0)/(K0*_a);let x1=xi,e1=eta;
  _be.forEach((b,i)=>{const j=i+1;x1-=b*Math.sin(2*j*xi)*cosh(2*j*eta);e1-=b*Math.cos(2*j*xi)*sinh(2*j*eta)});
  const chi=Math.asin(Math.sin(x1)/cosh(e1));let p=chi;
  for(let k=0;k<8;k++)p=Math.asin(Math.tanh(atanh(Math.sin(chi))+_e*atanh(_e*Math.sin(p))));
  return[deg(L0+Math.atan2(sinh(e1),Math.cos(x1))),deg(p)]}   /* [lon,lat] */
BK._ll2utm=ll2utm;BK._utm2ll=utm2ll;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let S=null;
const C=()=>COURSES[S.ck];
const ll2px=(lon,lat)=>{const c=C(),u=ll2utm(lat,lon);return[(u[0]-c.bb[0])/c.R,(c.bb[3]-u[1])/c.R]};
const px2ll=(x,y)=>{const c=C();return utm2ll(c.bb[0]+x*c.R,c.bb[3]-y*c.R)};
const uid=()=>'n'+Math.random().toString(36).slice(2,9);
/* ---------- data ---------- */
async function loadBase(){
  const c=C(),d=await (await fetch(c.osm)).json();S.base=[];
  d.features.forEach(f=>{const g=f.geometry,p=f.properties,k=KIND[p.golf||p.natural];
    if(g.type==='Polygon'&&k)S.base.push({id:f.id,t:k,p:g.coordinates[0].slice(0,-1).map(q=>ll2px(q[0],q[1])),osm:f.id,st:'osm'})});
}
async function seedShapes(){
  const c=C();let r={};try{r=await (await fetch(c.seed)).json()}catch(e){}
  const ex=new Set((r.fjern||[]).map(e=>e.osm));S.fjernet=[...ex];
  S.shapes=S.base.filter(b=>!ex.has(b.id)).map(b=>({...b,p:b.p.map(q=>q.slice())}));
  (r.tilfoej||[]).forEach(a=>S.shapes.push({id:'rettelse/'+a.id,t:a.type,p:a.polygon.slice(0,-1).map(q=>ll2px(q[0],q[1])),osm:null,st:a.godkendt?'ny':'kladde',note:a.note}));
}
function docOf(){
  return{v:1,kurs:S.ck,gemt:new Date().toISOString(),fjernet:S.fjernet.slice(),
    shapes:S.shapes.map(s=>({id:s.id,t:s.t,osm:s.osm||null,st:s.st,note:s.note||undefined,ll:s.p.map(q=>{const l=px2ll(q[0],q[1]);return[+l[0].toFixed(7),+l[1].toFixed(7)]})}))};
}
function applyDoc(d){
  S.fjernet=(d.fjernet||[]).slice();
  S.shapes=(d.shapes||[]).map(s=>({id:s.id,t:s.t,osm:s.osm||null,st:s.st||'rettet',note:s.note,p:s.ll.map(q=>ll2px(q[0],q[1]))}));
}
async function dbLoad(){
  try{const r=await S.rest('GET','banekort?course_key=eq.'+encodeURIComponent(S.ck)+'&select=doc,rev');
    if(r&&r[0]){S.rev=r[0].rev;applyDoc(r[0].doc);S.msg='Hentet gemte rettelser (udgave '+S.rev+').';return true}
  }catch(e){S.err='Tabellen banekort kunne ikke læses ('+(e.message||e)+'). Kør GolfStats-banekort.sql i Supabase. Du kan stadig rette og hente .json.'}
  return false;
}
async function dbSave(){
  const doc=docOf(),rev=(S.rev||0)+1;
  await S.rest('POST','banekort?on_conflict=course_key',[{course_key:S.ck,doc,rev,updated_at:new Date().toISOString()}],'resolution=merge-duplicates,return=minimal');
  S.rev=rev;S.dirty=0;S.msg='Gemt (udgave '+rev+').';
}
async function loadImage(){
  const c=C();S.img=null;
  try{const t=await S.token();const r=await fetch(S.SB_URL+'/storage/v1/object/authenticated/banekort/'+c.img,{headers:{apikey:S.SB_KEY,Authorization:'Bearer '+t}});
    if(!r.ok)throw new Error('status '+r.status);S.img=await createImageBitmap(await r.blob())}catch(e){S.noimg=true}
}
async function uploadImage(file){
  const c=C(),t=await S.token();
  const r=await fetch(S.SB_URL+'/storage/v1/object/banekort/'+c.img,{method:'POST',headers:{apikey:S.SB_KEY,Authorization:'Bearer '+t,'Content-Type':'image/jpeg','x-upsert':'true'},body:file});
  if(!r.ok){let j=null;try{j=await r.json()}catch(e){}throw new Error((j&&(j.message||j.error))||('Upload fejlede ('+r.status+')'))}
  S.img=await createImageBitmap(file);S.noimg=false;
}
/* ---------- geometri ---------- */
const area=p=>{let a=0;for(let i=0;i<p.length;i++){const q=p[(i+1)%p.length];a+=p[i][0]*q[1]-q[0]*p[i][1]}return Math.abs(a/2)};
function inside(p,x,y){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){if((p[i][1]>y)!=(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c}return c}
function segD(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;let t=l?((x-a[0])*dx+(y-a[1])*dy)/l:0;t=Math.max(0,Math.min(1,t));return[Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy),t]}
const toS=(x,y)=>[(x-S.v.x)*S.v.z,(y-S.v.y)*S.v.z],toI=(sx,sy)=>[sx/S.v.z+S.v.x,sy/S.v.z+S.v.y];
function hit(sx,sy){
  const[x,y]=toI(sx,sy),tol=8/S.v.z;
  if(S.sel){const s=S.shapes.find(q=>q.id===S.sel.id);if(s){let bi=-1,bd=tol*1.2;for(let i=0;i<s.p.length;i++){const d=Math.hypot(s.p[i][0]-x,s.p[i][1]-y);if(d<bd){bd=d;bi=i}}if(bi>=0)return{s,vi:bi}}}
  let best=null,ba=1e18;
  S.shapes.forEach(s=>{if(!S.layers.hide||!S.layers.hide[s.t]){if(inside(s.p,x,y)){const a=area(s.p);if(a<ba){ba=a;best=s}}}});
  if(best)return{s:best,vi:-1};
  let bd=tol;S.shapes.forEach(s=>{for(let i=0;i<s.p.length;i++){const d=segD(x,y,s.p[i],s.p[(i+1)%s.p.length])[0];if(d<bd){bd=d;best=s}}});
  return best?{s:best,vi:-1}:null;
}
/* ---------- fortryd ---------- */
const snap=()=>JSON.stringify({sh:S.shapes,fj:S.fjernet});
function push(){S.undo.push(snap());if(S.undo.length>60)S.undo.shift();S.redo=[];S.dirty++}
function restore(j){const o=JSON.parse(j);S.shapes=o.sh;S.fjernet=o.fj;if(S.sel&&!S.shapes.find(s=>s.id===S.sel.id))S.sel=null}
function undo(){if(!S.undo.length)return;S.redo.push(snap());restore(S.undo.pop());S.dirty=Math.max(0,S.dirty-1);ui();draw()}
function redo(){if(!S.redo.length)return;S.undo.push(snap());restore(S.redo.pop());S.dirty++;ui();draw()}
/* ---------- tegning ---------- */
function draw(){
  const cv=S.cv,ctx=cv.getContext('2d'),W=cv.width,H=cv.height;ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
  const z=S.v.z;ctx.setTransform(z,0,0,z,-S.v.x*z,-S.v.y*z);
  if(S.img&&S.layers.img){ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(S.img,0,0)}
  const path=(p)=>{ctx.beginPath();p.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.closePath()};
  if(S.layers.osm){ctx.setLineDash([6/z,5/z]);ctx.strokeStyle='rgba(255,255,255,.75)';ctx.lineWidth=1.5/z;S.base.forEach(b=>{path(b.p);ctx.stroke()});ctx.setLineDash([])}
  if(S.layers.zon)S.shapes.forEach(s=>{const sel=S.sel&&S.sel.id===s.id,k=s.st==='kladde';
    path(s.p);ctx.fillStyle=COL[s.t]+(sel?'45':'1c');ctx.fill();ctx.strokeStyle=COL[s.t];ctx.lineWidth=(sel?3:2)/z;ctx.setLineDash(k?[8/z,5/z]:[]);ctx.stroke();ctx.setLineDash([])});
  if(S.ghost){path(S.ghost.p);ctx.strokeStyle='#fff';ctx.lineWidth=3/z;ctx.setLineDash([4/z,4/z]);ctx.stroke();ctx.setLineDash([])}
  if(S.hv){const h=C().holes[S.hv];ctx.strokeStyle='rgba(255,255,255,.55)';ctx.lineWidth=2/z;ctx.setLineDash([14/z,8/z]);ctx.beginPath();
    [[0,0],[1536,0],[1536,2304],[0,2304]].forEach((q,i)=>{const x=h[0]*q[0]+h[1]*q[1]+h[2],y=h[3]*q[0]+h[4]*q[1]+h[5];i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.closePath();ctx.stroke();ctx.setLineDash([])}
  ctx.setTransform(1,0,0,1,0,0);
  const sel=S.sel&&S.shapes.find(s=>s.id===S.sel.id);
  if(sel&&S.tool==='move')sel.p.forEach((q,i)=>{const[x,y]=toS(q[0],q[1]);ctx.fillStyle=(S.sel.vi===i)?'#e9b44c':'#fff';ctx.strokeStyle='#111';ctx.lineWidth=1.5;ctx.fillRect(x-5,y-5,10,10);ctx.strokeRect(x-5,y-5,10,10)});
  if(S.tool==='new'&&S.draw.length){ctx.strokeStyle=COL[S.nt];ctx.lineWidth=2.5;ctx.beginPath();S.draw.forEach((q,i)=>{const[x,y]=toS(q[0],q[1]);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});
    if(S.mouse)ctx.lineTo(S.mouse[0],S.mouse[1]);ctx.stroke();S.draw.forEach(q=>{const[x,y]=toS(q[0],q[1]);ctx.fillStyle='#fff';ctx.fillRect(x-4,y-4,8,8)})}
}
function fit(x0,y0,x1,y1){const w=S.cv.width,h=S.cv.height,pad=1.12;S.v.z=Math.min(w/((x1-x0)*pad),h/((y1-y0)*pad));S.v.x=(x0+x1)/2-w/2/S.v.z;S.v.y=(y0+y1)/2-h/2/S.v.z;draw()}
function gotoHole(n){S.hv=n;if(!n){S.hv=0;fit(0,0,C().W,C().H);ui();return}
  const h=C().holes[n],xs=[],ys=[];[[0,0],[1536,0],[1536,2304],[0,2304]].forEach(q=>{xs.push(h[0]*q[0]+h[1]*q[1]+h[2]);ys.push(h[3]*q[0]+h[4]*q[1]+h[5])});
  fit(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys));ui()}
/* ---------- interaktion ---------- */
function pos(e){const r=S.cv.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top]}
function down(e){
  const[sx,sy]=pos(e);S.cv.setPointerCapture(e.pointerId);S.drag=null;
  if(e.button===1||e.button===2||S.space){S.drag={k:'pan',sx,sy,vx:S.v.x,vy:S.v.y};return}
  if(S.tool==='new'){
    const[x,y]=toI(sx,sy);
    if(S.draw.length>=3&&Math.hypot(...toS(S.draw[0][0],S.draw[0][1]).map((v,i)=>v-[sx,sy][i]))<10){finishNew();return}
    S.draw.push([x,y]);draw();return}
  const h=hit(sx,sy);
  if(h){const was=S.sel&&S.sel.id===h.s.id;S.sel={id:h.s.id,vi:h.vi};S.ghost=null;
    if(h.vi>=0){push();S.drag={k:'vert',s:h.s,vi:h.vi,moved:false};S.dirty--;}
    else if(was){S.drag={k:'shape',s:h.s,x0:toI(sx,sy),orig:h.s.p.map(q=>q.slice()),moved:false,pushed:false}}
    ui();draw();return}
  /* OSM-original spøgelse */
  if(S.layers.osm){const[x,y]=toI(sx,sy);const g=S.base.find(b=>inside(b.p,x,y)&&!S.shapes.find(s=>s.osm===b.id));if(g){S.ghost=g;S.sel=null;ui();draw();return}}
  S.sel=null;S.ghost=null;S.drag={k:'pan',sx,sy,vx:S.v.x,vy:S.v.y};ui();draw();
}
function move(e){
  const[sx,sy]=pos(e);S.mouse=[sx,sy];const d=S.drag;
  if(!d){if(S.tool==='new'&&S.draw.length)draw();return}
  if(d.k==='pan'){S.v.x=d.vx-(sx-d.sx)/S.v.z;S.v.y=d.vy-(sy-d.sy)/S.v.z;draw()}
  else if(d.k==='vert'){const[x,y]=toI(sx,sy);d.s.p[d.vi]=[x,y];d.moved=true;if(d.s.st==='osm')d.s.st='rettet';draw()}
  else if(d.k==='shape'){const[x,y]=toI(sx,sy);if(!d.pushed&&Math.hypot(x-d.x0[0],y-d.x0[1])*S.v.z>4){push();d.pushed=true}
    if(d.pushed){d.s.p=d.orig.map(q=>[q[0]+x-d.x0[0],q[1]+y-d.x0[1]]);if(d.s.st==='osm')d.s.st='rettet';d.moved=true;draw()}}
}
function up(e){const d=S.drag;S.drag=null;if(d&&d.k==='vert'){if(d.moved){S.dirty++}else{S.undo.pop();}ui()}else if(d&&d.k==='shape'&&d.moved)ui()}
function dbl(e){
  const[sx,sy]=pos(e);
  if(S.tool==='new'){if(S.draw.length>=3){S.draw.pop();finishNew()}return}
  const sel=S.sel&&S.shapes.find(s=>s.id===S.sel.id);if(!sel)return;const[x,y]=toI(sx,sy);let bd=10/S.v.z,bi=-1,bt=0;
  for(let i=0;i<sel.p.length;i++){const[d,t]=segD(x,y,sel.p[i],sel.p[(i+1)%sel.p.length]);if(d<bd){bd=d;bi=i;bt=t}}
  if(bi>=0){push();const a=sel.p[bi],b=sel.p[(bi+1)%sel.p.length];sel.p.splice(bi+1,0,[a[0]+(b[0]-a[0])*bt,a[1]+(b[1]-a[1])*bt]);S.sel.vi=bi+1;if(sel.st==='osm')sel.st='rettet';ui();draw()}
}
function wheel(e){e.preventDefault();const[sx,sy]=pos(e),[x,y]=toI(sx,sy),f=Math.exp(-e.deltaY*0.0015);S.v.z=Math.max(0.05,Math.min(8,S.v.z*f));S.v.x=x-sx/S.v.z;S.v.y=y-sy/S.v.z;draw()}
function finishNew(){
  if(S.draw.length<3){S.draw=[];return}push();const s={id:uid(),t:S.nt,p:S.draw.slice(),osm:null,st:'ny'};S.shapes.push(s);S.sel={id:s.id,vi:-1};S.draw=[];S.tool='move';ui();draw()}
function delVertex(){const s=S.sel&&S.shapes.find(q=>q.id===S.sel.id);if(!s||S.sel.vi<0||s.p.length<=3)return;push();s.p.splice(S.sel.vi,1);S.sel.vi=-1;if(s.st==='osm')s.st='rettet';ui();draw()}
function delShape(){const i=S.sel?S.shapes.findIndex(q=>q.id===S.sel.id):-1;if(i<0)return;push();const s=S.shapes[i];if(s.osm&&!S.fjernet.includes(s.osm))S.fjernet.push(s.osm);S.shapes.splice(i,1);S.sel=null;ui();draw()}
function restoreGhost(){const g=S.ghost;if(!g)return;push();S.fjernet=S.fjernet.filter(x=>x!==g.osm);S.shapes.push({...g,p:g.p.map(q=>q.slice()),st:'osm'});S.sel={id:g.id,vi:-1};S.ghost=null;ui();draw()}
function key(e){
  if(!S||e.target.tagName==='SELECT'||e.target.tagName==='INPUT')return;
  if(e.key===' '){S.space=true;e.preventDefault();return}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();if(S.tool==='new'&&S.draw.length){S.draw.pop();draw()}else if(S.sel&&S.sel.vi>=0)delVertex();else if(e.shiftKey)delShape()}
  else if(e.key==='Escape'){S.draw=[];S.tool='move';S.sel=null;S.ghost=null;ui();draw()}
  else if(e.key==='Enter'&&S.tool==='new')finishNew();
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
  else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save()}
}
const keyup=e=>{if(S&&e.key===' ')S.space=false};
/* ---------- brugerflade ---------- */
const CSS=`.bk{position:fixed;inset:0;z-index:60;background:#06110c;color:#f3efe4;display:flex;flex-direction:column;font:13px Inter,system-ui,sans-serif}
.bk .tp{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#0c2418;border-bottom:1px solid rgba(134,220,170,.16);flex-wrap:wrap}
.bk .md{flex:1;display:flex;min-height:0}.bk .tl{width:158px;padding:10px;background:#0c2418;border-right:1px solid rgba(134,220,170,.16);display:flex;flex-direction:column;gap:6px;overflow:auto}
.bk .rt{width:230px;padding:10px;background:#0c2418;border-left:1px solid rgba(134,220,170,.16);overflow:auto}
.bk .cw{flex:1;position:relative;min-width:0}.bk canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.bk button{font:inherit;color:inherit;background:#133524;border:1px solid rgba(134,220,170,.2);border-radius:8px;padding:7px 10px;cursor:pointer;text-align:left}
.bk button.on{background:#2f7d4f;border-color:#5fc78d;color:#fff}.bk button.pri{background:#2f7d4f;border-color:#5fc78d;font-weight:600;color:#fff}.bk button:disabled{opacity:.4;cursor:default}
.bk .lb{font-size:11px;opacity:.6;text-transform:uppercase;letter-spacing:.05em;margin:8px 0 2px}.bk .hn{display:flex;gap:4px;flex-wrap:wrap}.bk .hn button{padding:4px 8px;text-align:center}
.bk .sp{flex:1}.bk .st{padding:6px 12px;background:#0c2418;border-top:1px solid rgba(134,220,170,.16);font-size:12px;opacity:.85;min-height:30px}
.bk .dot{display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:6px}.bk .rw{display:flex;justify-content:space-between;margin:5px 0}
.bk .er{color:#e9b44c}.bk label{display:flex;gap:6px;align-items:center}`;
function ui(){
  if(!S)return;const R=S.root;
  const sel=S.sel&&S.shapes.find(s=>s.id===S.sel.id);
  const ch=S.shapes.filter(s=>s.st!=='osm').length+S.fjernet.length;
  R.querySelector('.tp').innerHTML=`<b>Banekort · ${esc(C().name)}</b>
   <label><input type=checkbox data-l=img ${S.layers.img?'checked':''}> Luftfoto 2026</label><label><input type=checkbox data-l=zon ${S.layers.zon?'checked':''}> Zoner</label><label><input type=checkbox data-l=osm ${S.layers.osm?'checked':''}> OSM original</label>
   <span class=sp></span><span>${S.dirty?S.dirty+' ændringer ikke gemt':'Alt gemt'} · ${ch} rettelser ift. OSM</span>
   <button data-a=undo ${S.undo.length?'':'disabled'}>Fortryd</button><button data-a=redo ${S.redo.length?'':'disabled'}>Gentag</button><button data-a=json>Hent .json</button><button class=pri data-a=save>Gem</button><button data-a=close>Luk</button>`;
  R.querySelector('.tl').innerHTML=`<div class=lb>Værktøj</div><button data-a=tool-move class="${S.tool==='move'?'on':''}">✥ Flyt / ret</button>
   <div class=lb>Ny form som</div>${Object.keys(NAME).map(k=>`<button data-a=new-${k} class="${S.tool==='new'&&S.nt===k?'on':''}"><i class=dot style="background:${COL[k]}"></i>${NAME[k]}</button>`).join('')}
   <div class=lb>Valgt form</div><button data-a=delshape ${sel?'':'disabled'}>🗑 Slet form</button><button data-a=restore ${S.ghost?'':'disabled'}>↺ Gendan OSM-form</button>
   <div class=lb>Hul</div><div class=hn><button data-h=0 class="${!S.hv?'on':''}">Alle</button>${Array.from({length:18},(_,i)=>`<button data-h=${i+1} class="${S.hv===i+1?'on':''}">${i+1}</button>`).join('')}</div>`;
  R.querySelector('.rt').innerHTML=sel?`<div class=lb style="margin-top:0">Valgt</div><div class=rw>Type<select data-a=type>${Object.keys(NAME).map(k=>`<option value=${k} ${sel.t===k?'selected':''}>${NAME[k]}</option>`).join('')}</select></div>
     <div class=rw>Punkter<b>${sel.p.length}</b></div><div class=rw>Kilde<b>${sel.osm?'OpenStreetMap':'Vores tegning'}</b></div><div class=rw>Status<b>${{osm:'Uændret',rettet:'Rettet',ny:'Ny',kladde:'Kladde'}[sel.st]||sel.st}</b></div>
     ${sel.note?`<div style="opacity:.7;font-size:12px;margin:6px 0">${esc(sel.note)}</div>`:''}
     ${sel.st==='kladde'?'<button class=pri data-a=approve style="width:100%">Godkend kladde</button>':''}
     ${S.sel.vi>=0?'<button data-a=delvert style="width:100%;margin-top:6px">Slet punkt (Delete)</button>':''}`
   :`<div class=lb style="margin-top:0">Sådan</div><div style="line-height:1.6;opacity:.85">Klik en form for at vælge den.<br>Træk i et hvidt punkt for at flytte det.<br>Træk i formen for at flytte hele formen.<br>Dobbeltklik på en kant for at tilføje punkt.<br>Delete sletter valgt punkt, Shift+Delete formen.<br>Scroll zoomer, træk i baggrunden flytter.<br>Mellemrum + træk flytter altid kortet.</div>`;
  R.querySelector('.st').innerHTML=(S.err?`<span class=er>${esc(S.err)}</span> `:'')+esc(S.msg||'')+(S.noimg?` <span class=er>Luftfoto mangler i lageret.</span> <input type=file accept="image/jpeg" id=bkf> (vælg hornbaek-samlet-2026.jpg)`:'');
  R.querySelectorAll('select[data-a=type]').forEach(s=>s.onchange=()=>{const x=S.shapes.find(q=>q.id===S.sel.id);push();x.t=s.value;if(x.st==='osm')x.st='rettet';ui();draw()});
  const f=R.querySelector('#bkf');if(f)f.onchange=async()=>{try{S.msg='Uploader luftfoto …';ui();await uploadImage(f.files[0]);S.msg='Luftfoto uploadet.';S.err='';ui();draw()}catch(e){S.err=e.message;ui()}};
}
function act(a){
  if(a==='undo')undo();else if(a==='redo')redo();else if(a==='save')save();else if(a==='close')close();else if(a==='json')dl();
  else if(a==='tool-move'){S.tool='move';S.draw=[];ui();draw()}
  else if(a.startsWith('new-')){S.tool='new';S.nt=a.slice(4);S.draw=[];S.sel=null;S.msg='Klik for at sætte punkter. Dobbeltklik eller Enter afslutter, Esc fortryder.';ui();draw()}
  else if(a==='delshape')delShape();else if(a==='delvert')delVertex();else if(a==='restore')restoreGhost();
  else if(a==='approve'){const s=S.shapes.find(q=>q.id===S.sel.id);push();s.st='ny';ui()}
}
async function save(){try{S.msg='Gemmer …';S.err='';ui();await dbSave();ui()}catch(e){S.err='Kunne ikke gemme: '+(e.message||e)+(e.code==='PGRST205'||/does not exist|schema cache/.test(e.message||'')?' – kør GolfStats-banekort.sql i Supabase.':'');ui()}}
function dl(){const b=new Blob([JSON.stringify(docOf())],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='banekort-'+S.ck.split(' ')[0].replace('æ','ae')+'.json';document.body.appendChild(a);a.click();a.remove()}
function size(){const w=S.cv.parentNode;S.cv.width=w.clientWidth;S.cv.height=w.clientHeight;draw()}
function close(){if(S.dirty&&!confirm('Der er ændringer, som ikke er gemt. Luk alligevel?'))return;document.removeEventListener('keydown',key);document.removeEventListener('keyup',keyup);window.removeEventListener('resize',size);S.root.remove();S=null}
BK.open=async function(opts){
  const ck=opts.ck||'hornbæk golfklub';
  S={ck,rest:opts.rest,token:opts.token,SB_URL:opts.SB_URL,SB_KEY:opts.SB_KEY,base:[],shapes:[],fjernet:[],undo:[],redo:[],dirty:0,rev:0,sel:null,ghost:null,tool:'move',nt:'fairway',draw:[],
    layers:{img:true,zon:true,osm:false},v:{x:0,y:0,z:0.2},hv:0,msg:'Henter …',err:''};
  const st=document.createElement('style');st.textContent=CSS;
  S.root=document.createElement('div');S.root.className='bk';S.root.innerHTML='<div class=tp></div><div class=md><div class=tl></div><div class=cw><canvas></canvas></div><div class=rt></div></div><div class=st></div>';
  S.root.appendChild(st);document.body.appendChild(S.root);S.cv=S.root.querySelector('canvas');
  S.root.addEventListener('click',e=>{const t=e.target.closest('[data-a],[data-h]');if(t){if(t.dataset.h!==undefined)gotoHole(+t.dataset.h);else if(t.tagName==='BUTTON')act(t.dataset.a)}
    if(e.target.dataset&&e.target.dataset.l){S.layers[e.target.dataset.l]=e.target.checked;draw()}});
  S.cv.addEventListener('pointerdown',down);S.cv.addEventListener('pointermove',move);S.cv.addEventListener('pointerup',up);S.cv.addEventListener('dblclick',dbl);S.cv.addEventListener('wheel',wheel,{passive:false});S.cv.addEventListener('contextmenu',e=>e.preventDefault());
  document.addEventListener('keydown',key);document.addEventListener('keyup',keyup);window.addEventListener('resize',size);
  ui();size();
  try{await loadBase();if(!(await dbLoad()))await seedShapes();await loadImage()}catch(e){S.err='Fejl ved indlæsning: '+(e.message||e)}
  if(!S.shapes.length&&!S.err)await seedShapes();
  S.msg=S.msg==='Henter …'?'Startet fra OpenStreetMap + vores rettelser (ikke gemt endnu).':S.msg;
  ui();gotoHole(0);
};
BK._state=()=>S;
})();
