/* GolfStats Billededitor (fase 1): lokale rettelser af hulbilleder.
   Redigeringer gemmes som en liste af handlinger i billedets egne pixelkoordinater. Originalen røres aldrig.
   Hver handling afspilles i rækkefølge oven på originalen, så fortryd, kladde og publicering giver samme billede. */
(function(){
const IE=window.IE={};
let S=null;
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const el=(h)=>{const d=document.createElement('div');d.innerHTML=h.trim();return d.firstChild};

/* ---------- Pixelværktøj ---------- */
function bboxOf(poly,pad,W,H){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const p of poly){if(p[0]<x0)x0=p[0];if(p[1]<y0)y0=p[1];if(p[0]>x1)x1=p[0];if(p[1]>y1)y1=p[1]}
  x0=Math.max(0,Math.floor(x0-pad));y0=Math.max(0,Math.floor(y0-pad));x1=Math.min(W,Math.ceil(x1+pad));y1=Math.min(H,Math.ceil(y1+pad));
  return{x:x0,y:y0,w:Math.max(1,x1-x0),h:Math.max(1,y1-y0)};
}
function boxBlur(m,w,h,r){
  if(r<1)return;const t=new Float32Array(m.length),n=2*r+1;
  for(let y=0;y<h;y++){let s=0;const o=y*w;for(let x=-r;x<=r;x++)s+=x>=0&&x<w?m[o+x]:0;
    for(let x=0;x<w;x++){t[o+x]=s/n;const a=x+r+1,b=x-r;s+=(a<w?m[o+a]:0)-(b>=0?m[o+b]:0)}}
  for(let x=0;x<w;x++){let s=0;for(let y=-r;y<=r;y++)s+=y>=0&&y<h?t[y*w+x]:0;
    for(let y=0;y<h;y++){m[y*w+x]=s/n;const a=y+r+1,b=y-r;s+=(a<h?t[a*w+x]:0)-(b>=0?t[b*w+x]:0)}}
}
function maskOf(poly,bb,feather){
  const c=document.createElement('canvas');c.width=bb.w;c.height=bb.h;const g=c.getContext('2d');
  g.fillStyle='#fff';g.beginPath();poly.forEach((p,i)=>i?g.lineTo(p[0]-bb.x,p[1]-bb.y):g.moveTo(p[0]-bb.x,p[1]-bb.y));g.closePath();g.fill();
  const d=g.getImageData(0,0,bb.w,bb.h).data,m=new Float32Array(bb.w*bb.h);
  for(let i=0;i<m.length;i++)m[i]=d[i*4+3]/255;
  const r=Math.round((feather||0)/2);if(r>0){boxBlur(m,bb.w,bb.h,r);boxBlur(m,bb.w,bb.h,r)}
  return m;
}
/* Referencefarver til de faste udfyldninger (RGB). Vælges som det sted i billedet, der ligner mest. */
const REF={rough:[64,112,42],fairway:[122,176,56],green:[150,198,70],sand:[224,208,168],water:[22,58,112],path:[214,200,168]};

/* Vælger kildeplaster og farveskift. Alt gemmes i handlingen, så afspilning giver samme resultat. */
function pickSource(S,op){
  const{W,H,wd}=S,bb=bboxOf(op.poly,op.f*2+4,W,H);
  const pw=Math.min(bb.w,140),ph=Math.min(bb.h,140),px=(x,y)=>(clamp(y,0,H-1)*W+clamp(x,0,W-1))*4;
  /* ring uden om området */
  const rx0=bb.x-8,ry0=bb.y-8,rx1=bb.x+bb.w+8,ry1=bb.y+bb.h+8,ring=[];
  for(let x=rx0;x<=rx1;x+=5){ring.push([x-bb.x,ry0-bb.y]);ring.push([x-bb.x,ry1-bb.y])}
  for(let y=ry0;y<=ry1;y+=5){ring.push([rx0-bb.x,y-bb.y]);ring.push([rx1-bb.x,y-bb.y])}
  let rm=[0,0,0],rn=0;
  for(const[ox,oy]of ring){const i=px(bb.x+ox,bb.y+oy);rm[0]+=wd[i];rm[1]+=wd[i+1];rm[2]+=wd[i+2];rn++}
  rm=rm.map(v=>v/rn);
  const ex=24,best=[];
  const cx0=Math.round(bb.x+bb.w/2),cy0=Math.round(bb.y+bb.h/2),ref=REF[op.k];
  for(let cy=0;cy+ph<=H;cy+=10)for(let cx=0;cx+pw<=W;cx+=10){
    if(cx<bb.x+bb.w+ex&&cx+pw>bb.x-ex&&cy<bb.y+bb.h+ex&&cy+ph>bb.y-ex)continue;
    /* gennemsnit og spredning på plastret */
    let r=0,g=0,b=0,r2=0,n=0;
    for(let y=cy;y<cy+ph;y+=6)for(let x=cx;x<cx+pw;x+=6){const i=(y*W+x)*4;r+=wd[i];g+=wd[i+1];b+=wd[i+2];r2+=wd[i]*wd[i]+wd[i+1]*wd[i+1]+wd[i+2]*wd[i+2];n++}
    r/=n;g/=n;b/=n;const sd=Math.sqrt(Math.max(0,r2/n-(r*r+g*g+b*b)));
    let sc;
    if(ref){sc=Math.hypot(r-ref[0],g-ref[1],b-ref[2])+sd*(op.k==='sand'||op.k==='water'||op.k==='path'?1.4:.6)}
    else{
      const d0=Math.hypot(r-rm[0],g-rm[1],b-rm[2]);let s=0;
      if(pw===bb.w&&ph===bb.h){for(const[ox,oy]of ring){const i=px(cx+ox,cy+oy),j=px(bb.x+ox,bb.y+oy);s+=(wd[i]-wd[j])**2+(wd[i+1]-wd[j+1])**2+(wd[i+2]-wd[j+2])**2}s=Math.sqrt(s/ring.length)}
      else s=d0;
      sc=s+d0*.6+sd*.25;
    }
    sc+=Math.hypot(cx-cx0,cy-cy0)*.02;
    best.push([sc,cx,cy,r,g,b]);
  }
  if(!best.length)return null;
  best.sort((a,b)=>a[0]-b[0]);const w=best[0];
  const m=op.k==='near'||op.k==='rough'||op.k==='fairway'||op.k==='green'?op.m:0;
  op.src=[w[1],w[2],pw,ph];op.sh=[(rm[0]-w[3])*m,(rm[1]-w[4])*m,(rm[2]-w[5])*m].map(v=>Math.round(v*10)/10);
  return op;
}
function applyFill(S,op){
  const{W,H,wd}=S;if(!op.src&&!pickSource(S,op))return;
  const bb=bboxOf(op.poly,op.f*2+4,W,H),m=maskOf(op.poly,bb,op.f),[sx,sy,pw,ph]=op.src,sh=op.sh,o=op.o;
  for(let y=0;y<bb.h;y++)for(let x=0;x<bb.w;x++){
    const a=m[y*bb.w+x]*o;if(a<.003)continue;
    let tx=x%pw,ty=y%ph;if((x/pw|0)&1)tx=pw-1-tx;if((y/ph|0)&1)ty=ph-1-ty;
    const si=((sy+ty)*W+sx+tx)*4,di=((bb.y+y)*W+bb.x+x)*4;
    for(let c=0;c<3;c++){const v=clamp(wd[si+c]+sh[c],0,255);wd[di+c]=wd[di+c]*(1-a)+v*a}
  }
}
function applyClone(S,op){
  const{W,H,wd}=S,snap=new Uint8ClampedArray(wd),r=op.r,[ox,oy]=op.off;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of op.pts){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}
  const bb={x:Math.max(0,Math.floor(x0-r)),y:Math.max(0,Math.floor(y0-r))};bb.w=Math.min(W,Math.ceil(x1+r))-bb.x;bb.h=Math.min(H,Math.ceil(y1+r))-bb.y;
  if(bb.w<1||bb.h<1)return;
  const al=new Float32Array(bb.w*bb.h),hd=op.hd;
  const dab=(cx,cy)=>{
    const ya=Math.max(bb.y,Math.floor(cy-r)),yb=Math.min(bb.y+bb.h-1,Math.ceil(cy+r)),xa=Math.max(bb.x,Math.floor(cx-r)),xb=Math.min(bb.x+bb.w-1,Math.ceil(cx+r));
    for(let y=ya;y<=yb;y++)for(let x=xa;x<=xb;x++){
      const d=Math.hypot(x-cx,y-cy)/r;if(d>=1)continue;
      const a=d<=hd?1:1-((d-hd)/(1-hd+1e-6))**1.5,i=(y-bb.y)*bb.w+x-bb.x;
      if(a>al[i])al[i]=a;
    }
  };
  const pts=op.pts;let last=null;
  for(const p of pts){
    if(!last){dab(p[0],p[1]);last=p;continue}
    const dx=p[0]-last[0],dy=p[1]-last[1],L=Math.hypot(dx,dy),st=Math.max(1,r*.2),n=Math.max(1,Math.ceil(L/st));
    for(let k=1;k<=n;k++)dab(last[0]+dx*k/n,last[1]+dy*k/n);last=p;
  }
  for(let y=0;y<bb.h;y++)for(let x=0;x<bb.w;x++){
    const a=al[y*bb.w+x]*op.o;if(a<.003)continue;
    const sx=clamp(Math.round(bb.x+x+ox),0,W-1),sy=clamp(Math.round(bb.y+y+oy),0,H-1),si=(sy*W+sx)*4,di=((bb.y+y)*W+bb.x+x)*4;
    for(let c=0;c<3;c++)wd[di+c]=wd[di+c]*(1-a)+snap[si+c]*a;
  }
}
/* Løfter markeringen ud som plaster med blød kant (RGBA) */
function liftPatch(S,poly,feather){
  const{W,H,wd}=S,bb=bboxOf(poly,feather*2+4,W,H),m=maskOf(poly,bb,feather);
  const c=document.createElement('canvas');c.width=bb.w;c.height=bb.h;const g=c.getContext('2d'),id=g.createImageData(bb.w,bb.h);
  for(let y=0;y<bb.h;y++)for(let x=0;x<bb.w;x++){const s=((bb.y+y)*W+bb.x+x)*4,d=(y*bb.w+x)*4;id.data[d]=wd[s];id.data[d+1]=wd[s+1];id.data[d+2]=wd[s+2];id.data[d+3]=Math.round(m[y*bb.w+x]*255)}
  g.putImageData(id,0,0);return{c,bb};
}
function patchXf(bb,op){
  const cx=bb.x+bb.w/2,cy=bb.y+bb.h/2,a=op.rot*Math.PI/180,cs=Math.cos(a)*op.sc,sn=Math.sin(a)*op.sc;
  return{cx,cy,cs,sn,dx:op.dx,dy:op.dy};
}
function applyPaste(S,op){
  const{W,H,wd}=S,lp=liftPatch(S,op.poly,op.f);
  if(op.vac){op.vac.poly=op.poly;applyFill(S,op.vac)}
  const bb=lp.bb,t=patchXf(bb,op);
  const corners=[[bb.x,bb.y],[bb.x+bb.w,bb.y],[bb.x,bb.y+bb.h],[bb.x+bb.w,bb.y+bb.h]].map(([x,y])=>{const ux=x-t.cx,uy=y-t.cy;return[t.cx+t.dx+ux*t.cs-uy*t.sn,t.cy+t.dy+ux*t.sn+uy*t.cs]});
  const o=bboxOf(corners,2,W,H),c=document.createElement('canvas');c.width=o.w;c.height=o.h;const g=c.getContext('2d');
  g.imageSmoothingQuality='high';g.setTransform(t.cs,t.sn,-t.sn,t.cs,t.cx+t.dx-o.x,t.cy+t.dy-o.y);g.drawImage(lp.c,bb.x-t.cx,bb.y-t.cy);
  const d=g.getImageData(0,0,o.w,o.h).data;
  for(let y=0;y<o.h;y++)for(let x=0;x<o.w;x++){
    const i=(y*o.w+x)*4,a=d[i+3]/255*op.o;if(a<.003)continue;const di=((o.y+y)*W+o.x+x)*4;
    for(let k=0;k<3;k++)wd[di+k]=wd[di+k]*(1-a)+d[i+k]*a;
  }
}
function applyOp(S,op){if(op.t==='fill')applyFill(S,op);else if(op.t==='clone')applyClone(S,op);else if(op.t==='paste')applyPaste(S,op)}
IE._pix={applyOp,bboxOf,maskOf,liftPatch,pickSource};

/* ---------- Visning og betjening ---------- */
const CSS=`#ie{position:fixed;inset:0;z-index:300;display:flex;flex-direction:column;background:radial-gradient(1000px 520px at 85% -5%,rgba(40,120,78,.28),transparent 62%),#06110c;color:#f3efe4;font-family:Inter,-apple-system,'Segoe UI',system-ui,sans-serif;font-size:14px}
#ie *{box-sizing:border-box}#ie .tp{display:flex;align-items:center;gap:12px;padding:10px 20px;border-bottom:1px solid rgba(134,220,170,.16);min-height:56px}
#ie .tp b{font-size:15px}#ie .cr{color:rgba(236,243,238,.64);font-size:13px}#ie .sp{flex:1}
#ie button{font:inherit;color:inherit;cursor:pointer}#ie button:disabled{opacity:.4;cursor:default}
#ie .bt{border:1px solid rgba(134,220,170,.16);padding:7px 13px;border-radius:10px;font-weight:500;background:none;font-size:13px;white-space:nowrap}
#ie .bt.p{background:#5fc78d;color:#06110c;border-color:transparent;font-weight:650}#ie .bt:hover:not(:disabled){background:rgba(134,220,170,.1)}#ie .bt.p:hover:not(:disabled){background:#86dcaa}
#ie .sg{display:flex;background:#0a1a12;border:1px solid rgba(134,220,170,.16);border-radius:11px;padding:3px}#ie .sg button{padding:5px 12px;border-radius:8px;color:rgba(236,243,238,.64);font-weight:500;font-size:13px;background:none;border:0}#ie .sg button.on{background:#133524;color:#f3efe4}
#ie .mn{flex:1;display:flex;min-height:0}#ie .tl{width:92px;border-right:1px solid rgba(134,220,170,.16);padding:12px 8px;display:flex;flex-direction:column;gap:6px;overflow:auto}
#ie .t{border-radius:12px;padding:9px 4px 7px;text-align:center;color:rgba(236,243,238,.64);font-size:11.5px;font-weight:500;border:1px solid transparent;background:none}
#ie .t svg{display:block;margin:0 auto 5px}#ie .t.on{background:#133524;color:#f3efe4;border-color:rgba(134,220,170,.16)}#ie .t.lt{opacity:.35;cursor:default}
#ie .hr{height:1px;background:rgba(134,220,170,.16);margin:4px 6px}
#ie .st{flex:1;position:relative;background:#040c08;min-width:0;overflow:hidden}#ie canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#ie .hn{position:absolute;top:12px;left:50%;transform:translateX(-50%);background:rgba(12,36,24,.92);border:1px solid rgba(134,220,170,.16);border-radius:99px;padding:7px 16px;color:rgba(236,243,238,.64);font-size:12.5px;white-space:nowrap;pointer-events:none;max-width:90%;overflow:hidden;text-overflow:ellipsis}
#ie .hn b{color:#86dcaa;font-weight:600}#ie .zm{position:absolute;left:14px;bottom:12px;display:flex;gap:6px;align-items:center;color:rgba(236,243,238,.64);font-size:12.5px}
#ie .zm button{height:30px;min-width:30px;padding:0 9px;border:1px solid rgba(134,220,170,.16);border-radius:10px;background:#0a1a12}
#ie .sx{position:absolute;right:14px;bottom:12px;color:rgba(236,243,238,.64);font-size:12.5px;font-family:ui-monospace,Menlo,monospace}
#ie .pr{width:330px;border-left:1px solid rgba(134,220,170,.16);padding:16px 18px;overflow:auto;display:flex;flex-direction:column;gap:14px}
#ie h3{font-size:15px;font-weight:600}#ie small{color:rgba(236,243,238,.64);font-size:12px}#ie .lb{font-size:12px;color:rgba(236,243,238,.64);font-weight:500;margin-bottom:7px;display:block}
#ie .ch{display:flex;flex-wrap:wrap;gap:6px}#ie .ch button{padding:6px 11px;border-radius:99px;border:1px solid rgba(134,220,170,.16);font-size:12.5px;color:rgba(236,243,238,.64);background:none}#ie .ch button.on{background:#133524;color:#f3efe4;border-color:rgba(134,220,170,.4)}
#ie .sw{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px;vertical-align:-1px}
#ie .sl{display:flex;align-items:center;gap:10px}#ie .sl input{flex:1;accent-color:#5fc78d}#ie .sl span{width:48px;text-align:right;font-size:12.5px;color:rgba(236,243,238,.64);font-family:ui-monospace,Menlo,monospace}
#ie .cd{background:linear-gradient(180deg,rgba(19,53,36,.55),rgba(12,31,21,.8));border:1px solid rgba(134,220,170,.16);border-radius:14px;padding:12px 14px}
#ie .hs{display:flex;flex-direction:column;gap:2px;font-size:12.5px;max-height:190px;overflow:auto}#ie .hs div{padding:5px 8px;border-radius:7px;color:rgba(236,243,238,.64);display:flex;gap:8px}#ie .hs b{color:#86dcaa;font-weight:600;min-width:16px}#ie .hs .fu{opacity:.4}
#ie .ac{display:flex;gap:8px}#ie .ac .bt{flex:1;text-align:center}#ie select{font:inherit;color:inherit;background:#0a1a12;border:1px solid rgba(134,220,170,.16);border-radius:10px;padding:6px 10px;width:100%}
#ie .ms{color:#e9b44c;font-size:12.5px}#ie .ms.ok{color:#86dcaa}`;
const ICO={
 sel:'<path d="M5 3l12 8-5 1.5L9.5 18z"/>',
 mark:'<path d="M5 14c-2-5 3-10 8-9s8 5 5 9-8 6-11 3-2-3-2-3z" stroke-dasharray="3 2.5"/>',
 clone:'<path d="M4 18c2 0 3-1 3-3l7-9 4 3-8 8c0 2-2 3-6 3z"/><path d="M13 6l1-2 5 4-2 1"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
 move:'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
 fill:'<path d="M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"/>',
 draw:'<path d="M4 16c2-8 6-10 10-8s5 6 6 8"/>',
 obj:'<circle cx="9" cy="9" r="5"/><circle cx="16" cy="15" r="4"/>'};
const ti=(k)=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">${ICO[k]}</svg>`;
const KINDS=[['rough','Rough','#3d8a2a'],['fairway','Fairway','#8cc63f'],['green','Green','#a6d94c'],['sand','Sand','#e6d3a8'],['water','Vand','#1c4d8a'],['path','Sti','#d9c9a3'],['near','Kopiér fra nærområde',null]];
const TOOLS=[['sel','Vælg'],['move','Flyt'],null,['mark','Marker'],['clone','Clone'],['copy','Kopiér'],['fill','Erstat']];
const HINT={
 sel:'<b>Vælg</b> · træk for at flytte billedet, scroll for at zoome',
 mark:'<b>Marker</b> · vælg form i panelet og marker området. Polygon: klik punkter, dobbeltklik eller Enter lukker',
 clone:'<b>Clone</b> · Alt-klik (eller første klik) sætter kilden, derefter males med trækket',
 copy:'<b>Kopiér</b> · marker et element først, så kan kopien flyttes, drejes og skaleres',
 move:'<b>Flyt</b> · marker et element først, så flyttes det, og det gamle sted udfyldes',
 fill:'<b>Erstat område</b> · marker det, der skal væk, og vælg hvad der skal være i stedet'};
const ST=()=>S;

IE.open=async function(o){
  if(S)return;
  const ck=o.ck,hole=o.hole;
  S={ck,hole,o,tool:'mark',mode:'free',ops:[],redo:[],sel:null,float:null,view:{k:1,x:0,y:0},showOrig:false,
     p:{kind:'rough',m:.7,f:12,o:1,size:40,hard:.5,op:1,aligned:true,fx:12,rot:0,sc:1,vac:true},cs:null,msg:'',dirty:false,pub:null,cur:[],pan:null,brush:null};
  if(!document.getElementById('ie-css')){const s=document.createElement('style');s.id='ie-css';s.textContent=CSS;document.head.appendChild(s)}
  const root=el(`<div id="ie" role="dialog" aria-label="Billededitor"><div class="tp"><button class="bt" id="ie-x">← Luk</button><b>Billededitor</b><span class="cr">${esc(o.title||'')}</span><span class="sp"></span>
   <button class="bt" id="ie-u" title="Fortryd (Ctrl+Z)">↶</button><button class="bt" id="ie-r" title="Gentag (Ctrl+Shift+Z)">↷</button>
   <div class="sg"><button id="ie-o">Original</button><button id="ie-e" class="on">Redigeret</button></div>
   <button class="bt" id="ie-rs">Nulstil</button><button class="bt" id="ie-sd">Gem kladde</button><button class="bt p" id="ie-pb">Publicér</button></div>
   <div class="mn"><div class="tl" id="ie-tl"></div><div class="st" id="ie-st"><canvas id="ie-cv"></canvas><div class="hn" id="ie-hn"></div>
   <div class="zm"><button id="ie-zo">−</button><span id="ie-zp">100%</span><button id="ie-zi">+</button><button id="ie-zf">Tilpas</button></div><div class="sx" id="ie-sx"></div></div>
   <div class="pr" id="ie-pr"></div></div></div>`);
  document.body.appendChild(root);document.body.style.overflow='hidden';
  S.root=root;
  try{
    const im=await new Promise((res,rej)=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>res(i);i.onerror=()=>rej(new Error('Kunne ikke hente hulbilledet'));i.src=o.imgUrl});
    const W=im.naturalWidth,H=im.naturalHeight;S.W=W;S.H=H;
    S.oc=document.createElement('canvas');S.oc.width=W;S.oc.height=H;const g=S.oc.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);
    S.od=g.getImageData(0,0,W,H);S.wd=new Uint8ClampedArray(S.od.data);
    S.wid=new ImageData(S.wd,W,H);S.wc=document.createElement('canvas');S.wc.width=W;S.wc.height=H;S.wg=S.wc.getContext('2d');S.wg.putImageData(S.wid,0,0);
  }catch(e){root.querySelector('#ie-hn').textContent=e.message;S.fail=true}
  S.cv=root.querySelector('#ie-cv');S.cx=S.cv.getContext('2d');
  bind();buildTools();buildPanel();
  if(!S.fail){fit();await loadDraft();draw()}
};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t,ok){S.msg=t;S.msgOk=!!ok;const m=S.root.querySelector('#ie-ms');if(m){m.textContent=t;m.className='ms'+(ok?' ok':'')}}
function setTool(t){
  if(S.float&&t!=='copy'&&t!=='move')S.float=null;
  S.tool=t;
  if((t==='copy'||t==='move')){
    if(!S.sel){msg('Marker et område først (værktøjet Marker).');S.tool='mark'}
    else if(!S.float){
      const lp=liftPatch(S,S.sel,S.p.fx);S.float={lp,dx:0,dy:0,rot:0,sc:1,kind:t};
    }else S.float.kind=t;
  }
  buildTools();buildPanel();draw();
}
function buildTools(){
  const tl=S.root.querySelector('#ie-tl');
  tl.innerHTML=TOOLS.map(t=>t?`<button class="t ${S.tool===t[0]?'on':''}" data-t="${t[0]}">${ti(t[0])}${t[1]}</button>`:'<div class="hr"></div>').join('')+
   `<div class="hr"></div><div class="t lt">${ti('draw')}Tegn<br><small style="font-size:10px">fase 2</small></div><div class="t lt">${ti('obj')}Objekter<br><small style="font-size:10px">fase 2</small></div>`;
  tl.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>setTool(b.dataset.t));
  S.root.querySelector('#ie-hn').innerHTML=HINT[S.tool];
}
function slider(id,lab,min,max,step,val,fmt){return `<div><span class="lb">${lab}</span><div class="sl"><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><span id="${id}v">${fmt(val)}</span></div></div>`}
function wire(id,key,fmt,cb){const i=S.root.querySelector('#'+id);if(!i)return;i.oninput=()=>{const v=parseFloat(i.value);S.p[key]=v;S.root.querySelector('#'+id+'v').textContent=fmt(v);if(cb)cb(v);draw()}}
const pct=v=>Math.round(v*100)+' %',px=v=>Math.round(v)+' px',dg=v=>Math.round(v)+'°';
function buildPanel(){
  const pr=S.root.querySelector('#ie-pr'),p=S.p,t=S.tool;let h='';
  const selTxt=S.sel?(()=>{const b=bboxOf(S.sel,0,S.W,S.H);return 'Markering '+b.w+' × '+b.h+' px'})():'Ingen markering';
  if(t==='sel')h=`<div><h3>Vælg</h3><small>Brug til at flytte rundt i billedet. Du kan også holde mellemrum nede og trække med et andet værktøj.</small></div>`;
  else if(t==='mark')h=`<div><h3>Marker</h3><small>${selTxt}</small></div><div><span class="lb">Form</span><div class="ch" id="ie-md">${[['free','Frihånd'],['poly','Polygon'],['rect','Rektangel'],['ell','Ellipse']].map(m=>`<button data-m="${m[0]}" class="${S.mode===m[0]?'on':''}">${m[1]}</button>`).join('')}</div></div>
    <div class="ac"><button class="bt" id="ie-cl" ${S.sel?'':'disabled'}>Fjern markering</button></div>`;
  else if(t==='fill')h=`<div><h3>Erstat område</h3><small>Kun pixels i markeringen ændres. Resten af billedet er urørt. ${selTxt}.</small></div>
    <div><span class="lb">Udfyld med</span><div class="ch" id="ie-kd">${KINDS.map(k=>`<button data-k="${k[0]}" class="${p.kind===k[0]?'on':''}">${k[2]?`<i class="sw" style="background:${k[2]}"></i>`:''}${k[1]}</button>`).join('')}</div></div>
    ${slider('ie-m','Tekstur-match',0,1,.05,p.m,pct)}<small style="margin-top:-8px">Henter farve fra græsset omkring markeringen.</small>${slider('ie-f','Kantudjævning',0,40,1,p.f,px)}${slider('ie-o','Gennemsigtighed',.1,1,.05,p.o,pct)}
    <div class="ac"><button class="bt p" id="ie-go" ${S.sel?'':'disabled'}>Udfør</button><button class="bt" id="ie-cl">Annullér</button></div>`;
  else if(t==='clone')h=`<div><h3>Clone</h3><small>${S.cs?'Kilde sat. Træk for at male.':'Klik i billedet for at sætte kilden.'}</small></div>
    ${slider('ie-sz','Penselstørrelse',6,160,1,p.size,px)}${slider('ie-hd','Hårdhed',0,1,.05,p.hard,pct)}${slider('ie-op','Gennemsigtighed',.1,1,.05,p.op,pct)}
    <div><span class="lb">Kilde</span><div class="ch" id="ie-al"><button data-a="1" class="${p.aligned?'on':''}">Aligned</button><button data-a="0" class="${p.aligned?'':'on'}">Fast kilde</button></div></div>`;
  else if(t==='copy'||t==='move')h=`<div><h3>${t==='copy'?'Kopiér element':'Flyt element'}</h3><small>Træk i elementet for at placere det. ${t==='move'?'Det gamle sted udfyldes med græs fra omgivelserne.':'Originalen bliver stående.'}</small></div>
    ${slider('ie-ro','Rotation',-180,180,1,S.float?S.float.rot:0,dg)}${slider('ie-sc','Størrelse',.3,2.5,.01,S.float?S.float.sc:1,pct)}${slider('ie-fx','Kantudjævning',0,30,1,p.fx,px)}
    <div class="ac"><button class="bt p" id="ie-go">Udfør</button><button class="bt" id="ie-cl">Annullér</button></div>`;
  h+=`<div class="cd" style="flex:1;min-height:90px"><span class="lb" style="margin-bottom:8px">Historik</span><div class="hs" id="ie-hs"></div></div>
   <div id="ie-vs"></div><div class="ms" id="ie-ms">${esc(S.msg)}</div><small id="ie-dr">${S.draftAt?'Kladde gemt '+S.draftAt+' · ':''}Originalbilledet bevares altid</small>`;
  pr.innerHTML=h;wirePanel();hist();vers();
  const sx=S.root.querySelector('#ie-sx');if(sx)sx.textContent=`${S.W||0} × ${S.H||0} px${S.sel?' · '+selTxt:''}`;
}
function wirePanel(){
  const r=S.root;
  r.querySelectorAll('#ie-md [data-m]').forEach(b=>b.onclick=()=>{S.mode=b.dataset.m;S.cur=[];buildPanel();draw()});
  r.querySelectorAll('#ie-kd [data-k]').forEach(b=>b.onclick=()=>{S.p.kind=b.dataset.k;buildPanel()});
  r.querySelectorAll('#ie-al [data-a]').forEach(b=>b.onclick=()=>{S.p.aligned=b.dataset.a==='1';buildPanel()});
  const cl=r.querySelector('#ie-cl');if(cl)cl.onclick=()=>{if(S.float){S.float=null;S.tool='mark'}else{S.sel=null;S.cur=[]}buildTools();buildPanel();draw()};
  wire('ie-m','m',pct);wire('ie-f','f',px);wire('ie-o','o',pct);wire('ie-sz','size',px);wire('ie-hd','hard',pct);wire('ie-op','op',pct);wire('ie-fx','fx',px);
  const ro=r.querySelector('#ie-ro'),sc=r.querySelector('#ie-sc');
  if(ro)ro.oninput=()=>{S.float.rot=+ro.value;r.querySelector('#ie-rov').textContent=dg(+ro.value);draw()};
  if(sc)sc.oninput=()=>{S.float.sc=+sc.value;r.querySelector('#ie-scv').textContent=pct(+sc.value);draw()};
  const go=r.querySelector('#ie-go');if(go)go.onclick=commit;
}
function hist(){
  const h=S.root.querySelector('#ie-hs');if(!h)return;
  const nm=op=>op.t==='fill'?'Erstat med '+(KINDS.find(k=>k[0]===op.k)||[0,op.k])[1].toLowerCase():op.t==='clone'?'Clone':(op.vac?'Flyt element':'Kopiér element');
  const rows=S.ops.map((op,i)=>`<div><b>${i+1}</b>${nm(op)}</div>`).concat(S.redo.slice().reverse().map((op,i)=>`<div class="fu"><b>${S.ops.length+i+1}</b>${nm(op)}</div>`));
  h.innerHTML=rows.join('')||'<div>Ingen rettelser endnu</div>';
  S.root.querySelector('#ie-u').disabled=!S.ops.length;S.root.querySelector('#ie-r').disabled=!S.redo.length;
}
function vers(){
  const v=S.root.querySelector('#ie-vs');if(!v)return;
  const hs=(S.pub&&S.pub.history)||[];
  if(!S.pub){v.innerHTML='';return}
  v.innerHTML=`<div class="cd"><span class="lb">Publicerede versioner</span><select id="ie-vsel">${hs.slice().reverse().map(x=>`<option value="${x.rev}" ${x.rev===S.pub.rev?'selected':''}>Version ${x.rev} · ${new Date(x.at).toLocaleString('da-DK',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${x.rev===S.pub.rev?' (aktiv)':''}</option>`).join('')}<option value="0">Original (billedet i appen)</option></select>
   <div class="ac" style="margin-top:8px"><button class="bt" id="ie-rv">Gendan valgt</button></div></div>`;
  v.querySelector('#ie-rv').onclick=restoreVer;
}

/* ---------- Visning ---------- */
function fit(){
  const st=S.root.querySelector('#ie-st'),w=st.clientWidth,h=st.clientHeight;if(!w)return;
  S.cv.width=w*devicePixelRatio;S.cv.height=h*devicePixelRatio;
  const k=Math.min((w-40)/S.W,(h-90)/S.H);S.view={k,x:(w-S.W*k)/2,y:(h-S.H*k)/2+10};
}
const toImg=(sx,sy)=>[(sx-S.view.x)/S.view.k,(sy-S.view.y)/S.view.k];
function draw(){
  if(!S||S.fail)return;
  const c=S.cx,d=devicePixelRatio,v=S.view;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,S.cv.width,S.cv.height);
  c.setTransform(d,0,0,d,0,0);c.imageSmoothingEnabled=v.k<1;c.imageSmoothingQuality='high';
  c.save();c.translate(v.x,v.y);c.scale(v.k,v.k);
  c.shadowColor='rgba(0,0,0,.6)';c.shadowBlur=30;c.fillStyle='#000';c.fillRect(0,0,S.W,S.H);c.shadowBlur=0;
  c.drawImage(S.showOrig?S.oc:S.wc,0,0);
  if(S.float&&!S.showOrig){
    const f=S.float,bb=f.lp.bb,t=patchXf(bb,{dx:f.dx,dy:f.dy,rot:f.rot,sc:f.sc});
    c.save();c.setTransform(d*v.k*t.cs,d*v.k*t.sn,-d*v.k*t.sn,d*v.k*t.cs,d*(v.x+v.k*(t.cx+t.dx)),d*(v.y+v.k*(t.cy+t.dy)));
    c.drawImage(f.lp.c,bb.x-t.cx,bb.y-t.cy);c.restore();
  }
  const lw=1.6/v.k;
  const path=(poly,close)=>{c.beginPath();poly.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));if(close)c.closePath()};
  const ants=(poly,close)=>{c.lineWidth=lw*2;c.setLineDash([7/v.k,5/v.k]);c.strokeStyle='#06110c';path(poly,close);c.stroke();c.lineDashOffset=6/v.k;c.strokeStyle='#fff';c.lineWidth=lw*1.6;path(poly,close);c.stroke();c.setLineDash([]);c.lineDashOffset=0};
  if(S.sel&&!S.showOrig){if(S.float){c.globalAlpha=.55}ants(S.sel,true);c.globalAlpha=1}
  if(S.cur.length>1)ants(S.cur,S.mode==='rect'||S.mode==='ell');
  if(S.mode==='poly'&&S.cur.length){c.fillStyle='#fff';S.cur.forEach(p=>{c.beginPath();c.arc(p[0],p[1],3.5/v.k,0,7);c.fill()})}
  if(S.tool==='clone'&&S.cs){c.strokeStyle='#e9b44c';c.lineWidth=2.2/v.k;const s=S.cs.cur||S.cs.pt,r=S.p.size/2;c.beginPath();c.arc(s[0],s[1],r,0,7);c.moveTo(s[0]-r-8/v.k,s[1]);c.lineTo(s[0]+r+8/v.k,s[1]);c.moveTo(s[0],s[1]-r-8/v.k);c.lineTo(s[0],s[1]+r+8/v.k);c.stroke()}
  if(S.tool==='clone'&&S.brush){c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.4/v.k;c.beginPath();c.arc(S.brush[0],S.brush[1],S.p.size/2,0,7);c.stroke()}
  c.restore();
  const z=S.root.querySelector('#ie-zp');if(z)z.textContent=Math.round(v.k*100)+'%';
}
function putAll(){S.wg.putImageData(S.wid,0,0)}
function rebuild(){S.wd.set(S.od.data);for(const op of S.ops)applyOp(S,op);putAll()}

/* ---------- Handlinger ---------- */
function commit(){
  const p=S.p;let op=null;
  if(S.tool==='fill'){
    if(!S.sel)return;op={t:'fill',poly:S.sel.map(q=>[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10]),k:p.kind,m:p.m,f:p.f,o:p.o};
    if(!pickSource(S,op)){msg('Fandt ingen passende tekstur i billedet.');return}
  }else if((S.tool==='copy'||S.tool==='move')&&S.float){
    const f=S.float;op={t:'paste',poly:S.sel.map(q=>[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10]),dx:Math.round(f.dx*10)/10,dy:Math.round(f.dy*10)/10,rot:f.rot,sc:f.sc,f:p.fx,o:1};
    if(S.tool==='move'){op.vac={t:'fill',poly:null,k:'near',m:.8,f:Math.max(8,p.fx),o:1};}
  }
  if(!op)return;
  const before=S.wd.slice();
  try{if(op.vac){op.vac.poly=op.poly;pickSource(S,op.vac)}applyOp(S,op)}catch(e){S.wd.set(before);msg('Kunne ikke udføre: '+e.message);return}
  S.ops.push(op);S.redo=[];S.float=null;S.dirty=true;
  if(S.tool==='copy'||S.tool==='move')S.tool='mark';
  putAll();buildTools();buildPanel();draw();msg('Udført.',true);
}
function undo(){if(!S.ops.length)return;S.redo.push(S.ops.pop());S.float=null;S.dirty=true;rebuild();buildPanel();draw()}
function redo(){if(!S.redo.length)return;S.ops.push(S.redo.pop());S.dirty=true;rebuild();buildPanel();draw()}
function reset(){if(!S.ops.length)return;if(!confirm('Nulstil alle rettelser på dette hul? Originalbilledet er uændret.'))return;S.ops=[];S.redo=[];S.float=null;S.dirty=true;rebuild();buildPanel();draw()}
function simplify(pts,t){
  if(pts.length<3)return pts;const out=[pts[0]];
  for(let i=1;i<pts.length-1;i++){const l=out[out.length-1];if(Math.hypot(pts[i][0]-l[0],pts[i][1]-l[1])>=t)out.push(pts[i])}
  out.push(pts[pts.length-1]);return out;
}
function finishSel(){
  let poly=null;
  if(S.mode==='rect'&&S.cur.length>=2){const[a,b]=[S.cur[0],S.cur[S.cur.length-1]];poly=[[a[0],a[1]],[b[0],a[1]],[b[0],b[1]],[a[0],b[1]]]}
  else if(S.mode==='ell'&&S.cur.length>=2){const[a,b]=[S.cur[0],S.cur[S.cur.length-1]],cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2,rx=Math.abs(b[0]-a[0])/2,ry=Math.abs(b[1]-a[1])/2;poly=[];for(let i=0;i<48;i++){const t=i/48*Math.PI*2;poly.push([cx+rx*Math.cos(t),cy+ry*Math.sin(t)])}}
  else if(S.cur.length>=3)poly=S.mode==='free'?simplify(S.cur,2):S.cur.slice();
  S.cur=[];
  if(poly){
    const bb=bboxOf(poly,0,S.W,S.H);
    if(bb.w<3||bb.h<3){msg('Markeringen er for lille.');}
    else{S.sel=poly.map(p=>[clamp(p[0],0,S.W),clamp(p[1],0,S.H)]);msg('');}
  }
  buildPanel();draw();
}

/* ---------- Mus og tastatur ---------- */
function bind(){
  const cv=S.cv,r=S.root;
  const pos=e=>{const b=cv.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};
  let drag=null;
  cv.addEventListener('pointerdown',e=>{
    if(S.fail)return;cv.setPointerCapture(e.pointerId);
    const[sx,sy]=pos(e),ip=toImg(sx,sy);
    if(e.button===1||S.space||S.tool==='sel'){drag={t:'pan',sx,sy,vx:S.view.x,vy:S.view.y};return}
    if(S.tool==='mark'){
      if(S.mode==='poly'){S.cur.push(ip);draw();return}
      S.cur=[ip,ip];drag={t:'mark'};return;
    }
    if(S.tool==='clone'){
      if(e.altKey||!S.cs){S.cs={pt:ip,cur:null,off:null};buildPanel();draw();return}
      const cs=S.cs,start=cs.pt;
      let off;
      if(S.p.aligned){if(!cs.off)cs.off=[start[0]-ip[0],start[1]-ip[1]];off=cs.off}else off=[start[0]-ip[0],start[1]-ip[1]];
      drag={t:'clone',off,pts:[ip],before:S.wd.slice(),last:ip};cs.cur=[ip[0]+off[0],ip[1]+off[1]];
      liveClone(drag);return;
    }
    if((S.tool==='copy'||S.tool==='move')&&S.float){drag={t:'float',sx:ip[0],sy:ip[1],dx:S.float.dx,dy:S.float.dy};return}
  });
  cv.addEventListener('pointermove',e=>{
    if(S.fail)return;const[sx,sy]=pos(e),ip=toImg(sx,sy);S.brush=ip;
    if(!drag){if(S.tool==='clone')draw();return}
    if(drag.t==='pan'){S.view.x=drag.vx+sx-drag.sx;S.view.y=drag.vy+sy-drag.sy;draw()}
    else if(drag.t==='mark'){if(S.mode==='free')S.cur.push(ip);else S.cur[1]=ip;draw()}
    else if(drag.t==='float'){S.float.dx=drag.dx+ip[0]-drag.sx;S.float.dy=drag.dy+ip[1]-drag.sy;draw()}
    else if(drag.t==='clone'){drag.pts.push(ip);S.cs.cur=[ip[0]+drag.off[0],ip[1]+drag.off[1]];liveClone(drag)}
  });
  const up=e=>{
    if(!drag)return;const d=drag;drag=null;
    if(d.t==='mark'){if(S.mode==='free'||S.cur.length>=2)finishSel()}
    else if(d.t==='clone'){
      const op={t:'clone',pts:d.pts.map(p=>[Math.round(p[0]*10)/10,Math.round(p[1]*10)/10]),off:d.off.map(v=>Math.round(v*10)/10),r:S.p.size/2,hd:S.p.hard,o:S.p.op};
      S.wd.set(d.before);applyOp(S,op);putAll();S.ops.push(op);S.redo=[];S.dirty=true;hist();draw();
    }
  };
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('dblclick',()=>{if(S.tool==='mark'&&S.mode==='poly'&&S.cur.length>=3){S.cur.pop();finishSel()}});
  cv.addEventListener('pointerleave',()=>{S.brush=null;if(S.tool==='clone')draw()});
  cv.addEventListener('wheel',e=>{
    e.preventDefault();if(S.fail)return;const[sx,sy]=pos(e),ip=toImg(sx,sy);
    const k=clamp(S.view.k*Math.exp(-e.deltaY*.0015),.1,8);S.view.k=k;S.view.x=sx-ip[0]*k;S.view.y=sy-ip[1]*k;draw();
  },{passive:false});
  const zoomBy=f=>{const st=r.querySelector('#ie-st'),sx=st.clientWidth/2,sy=st.clientHeight/2,ip=toImg(sx,sy),k=clamp(S.view.k*f,.1,8);S.view.k=k;S.view.x=sx-ip[0]*k;S.view.y=sy-ip[1]*k;draw()};
  r.querySelector('#ie-zi').onclick=()=>zoomBy(1.25);r.querySelector('#ie-zo').onclick=()=>zoomBy(.8);r.querySelector('#ie-zf').onclick=()=>{if(!S.fail){fit();draw()}};
  r.querySelector('#ie-u').onclick=undo;r.querySelector('#ie-r').onclick=redo;r.querySelector('#ie-rs').onclick=reset;
  r.querySelector('#ie-o').onclick=()=>{S.showOrig=true;r.querySelector('#ie-o').className='on';r.querySelector('#ie-e').className='';draw()};
  r.querySelector('#ie-e').onclick=()=>{S.showOrig=false;r.querySelector('#ie-e').className='on';r.querySelector('#ie-o').className='';draw()};
  r.querySelector('#ie-sd').onclick=saveDraft;r.querySelector('#ie-pb').onclick=publish;r.querySelector('#ie-x').onclick=()=>IE.close();
  S.kd=e=>{
    if(!S)return;const mod=e.metaKey||e.ctrlKey;
    if(e.key===' '&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){S.space=true;e.preventDefault()}
    if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
    else if(e.key==='Enter'&&S.tool==='mark'&&S.mode==='poly'&&S.cur.length>=3)finishSel();
    else if(e.key==='Escape'){if(S.cur.length){S.cur=[];draw()}else if(S.float){S.float=null;S.tool='mark';buildTools();buildPanel();draw()}else if(S.sel){S.sel=null;buildPanel();draw()}}
  };
  S.ku=e=>{if(e.key===' ')S.space=false};S.rz=()=>{if(S&&!S.fail){const k=S.view.k;fit();draw()}};
  document.addEventListener('keydown',S.kd);document.addEventListener('keyup',S.ku);window.addEventListener('resize',S.rz);
}
function liveClone(d){
  const op={t:'clone',pts:d.pts,off:d.off,r:S.p.size/2,hd:S.p.hard,o:S.p.op};
  S.wd.set(d.before);applyClone(S,op);putAll();draw();
}

/* ---------- Server: kladde, publicering, versioner ---------- */
const slug=k=>String(k).toLowerCase().replace(/æ/g,'ae').replace(/ø/g,'oe').replace(/å/g,'aa').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const pp=n=>String(n).padStart(2,'0');
const fmtT=()=>new Date().toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'});
async function loadDraft(){
  try{
    const[d,p]=await Promise.all([rest('GET','hole_image_edits?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole+'&select=ops,updated_at'),rest('GET','hole_images?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole+'&select=rev,url,history')]);
    S.pub=p&&p[0]||null;
    if(d&&d[0]&&Array.isArray(d[0].ops)&&d[0].ops.length){S.ops=d[0].ops;rebuild();S.draftAt=new Date(d[0].updated_at).toLocaleTimeString('da-DK',{hour:'2-digit',minute:'2-digit'});msg('Kladde indlæst.',true)}
    buildPanel();
  }catch(e){msg(/hole_image|schema cache|does not exist/i.test(e.message)?'Tabellerne til billededitoren mangler i Supabase. Kør GolfStats-billededitor.sql.':'Kunne ikke hente kladde: '+e.message)}
}
async function saveDraft(){
  const b=S.root.querySelector('#ie-sd');b.disabled=true;msg('Gemmer …');
  try{
    await rest('POST','hole_image_edits?on_conflict=course_key,hole',[{course_key:S.ck,hole:S.hole,ops:S.ops,updated_at:new Date().toISOString()}],'resolution=merge-duplicates,return=minimal');
    S.dirty=false;S.draftAt=fmtT();msg('Kladde gemt kl. '+S.draftAt+'.',true);const d=S.root.querySelector('#ie-dr');if(d)d.textContent='Kladde gemt '+S.draftAt+' · Originalbilledet bevares altid';
  }catch(e){msg('Kunne ikke gemme: '+e.message)}
  b.disabled=false;
}
async function toBlob(){
  const c=document.createElement('canvas');c.width=S.W;c.height=S.H;c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(S.wd),S.W,S.H),0,0);
  return await new Promise(res=>c.toBlob(res,'image/jpeg',.95));
}
async function publish(){
  if(!S.ops.length&&!confirm('Der er ingen rettelser. Publicér alligevel?'))return;
  if(!confirm('Publicér dette hulbillede? Appen bruger det i stedet for det nuværende, og forrige version kan gendannes.'))return;
  const b=S.root.querySelector('#ie-pb');b.disabled=true;msg('Publicerer …');
  try{
    await saveDraft();
    const cur=(await rest('GET','hole_images?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole+'&select=rev,history'))[0];
    const rev=(cur?cur.rev:0)+1,blob=await toBlob();
    const path=slug(S.ck)+'/'+pp(S.hole)+'-r'+rev+'.jpg',t=await token();
    const r=await fetch(SB_URL+'/storage/v1/object/hole-images/'+path,{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+t,'Content-Type':'image/jpeg','x-upsert':'true'},body:blob});
    if(!r.ok){let j=null;try{j=await r.json()}catch(e){}throw new Error((j&&(j.message||j.error))||('Upload fejlede ('+r.status+')'))}
    const url=SB_URL+'/storage/v1/object/public/hole-images/'+path,hist=((cur&&cur.history)||[]).concat([{rev,url,at:new Date().toISOString()}]);
    await rest('POST','hole_images?on_conflict=course_key,hole',[{course_key:S.ck,hole:S.hole,rev,url,history:hist,published_at:new Date().toISOString()}],'resolution=merge-duplicates,return=minimal');
    S.pub={rev,url,history:hist};S.dirty=false;vers();msg('Publiceret som version '+rev+' kl. '+fmtT()+'. Appen henter det nye billede, næste gang den har net.',true);
    if(S.o.onPublish)S.o.onPublish(rev,url);
  }catch(e){msg('Kunne ikke publicere: '+e.message)}
  b.disabled=false;
}
async function restoreVer(){
  const sel=S.root.querySelector('#ie-vsel'),rev=+sel.value;if(!S.pub)return;
  if(!confirm(rev?'Gendan version '+rev+'?':'Gå tilbage til billedet, der ligger i appen (uden rettelser)?'))return;
  try{
    if(rev===0)await rest('DELETE','hole_images?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole,undefined,'return=minimal'),S.pub=null;
    else{const x=S.pub.history.find(h=>h.rev===rev);if(!x)return;await rest('PATCH','hole_images?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole,{rev:x.rev,url:x.url,published_at:new Date().toISOString()},'return=minimal');S.pub.rev=x.rev;S.pub.url=x.url}
    vers();msg(rev?'Version '+rev+' er gendannet.':'Det oprindelige billede er gendannet.',true);
  }catch(e){msg('Kunne ikke gendanne: '+e.message)}
}
IE.close=function(){
  if(!S)return;if(S.dirty&&!confirm('Der er rettelser, du ikke har gemt som kladde. Luk alligevel?'))return;
  document.removeEventListener('keydown',S.kd);document.removeEventListener('keyup',S.ku);window.removeEventListener('resize',S.rz);
  S.root.remove();document.body.style.overflow='';const cb=S.o.onClose;S=null;if(cb)cb();
};
IE._state=()=>S;
})();
