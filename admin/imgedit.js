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
/* Bevar sort kontur: tynde mørke linjer, der kommer udefra og ind i markeringen (fx fairwaykant), bevares ved Erstat/Slet */
function keepLines(S,bb,m){
  const{W,wd}=S,w=bb.w,h=bb.h,L=new Float32Array(w*h),B=new Float32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=((bb.y+y)*W+bb.x+x)*4;L[y*w+x]=B[y*w+x]=.3*wd[i]+.59*wd[i+1]+.11*wd[i+2]}
  boxBlur(B,w,h,6);
  const D=new Uint8Array(w*h);for(let i=0;i<w*h;i++)D[i]=(B[i]-L[i]>13)?1:0;
  const dep=new Int16Array(w*h).fill(-1),q=[];
  for(let i=0;i<w*h;i++)if(D[i]&&m[i]<.999){dep[i]=0;q.push(i)}
  for(let k=0;k<q.length;k++){const p=q[k];if(dep[p]>=34)continue;const x=p%w,y=(p/w)|0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(D[j]&&dep[j]<0&&m[j]>0){dep[j]=dep[p]+1;q.push(j)}}}
  const K=new Float32Array(w*h);for(let i=0;i<w*h;i++)if(dep[i]>=0)K[i]=1;
  boxBlur(K,w,h,1);for(let i=0;i<w*h;i++)K[i]=Math.min(1,K[i]*1.6);
  return K;
}
function applyFill(S,op){
  const{W,H,wd}=S;if(!op.src&&!pickSource(S,op))return;
  const bb=bboxOf(op.poly,op.f*2+4,W,H),m=maskOf(op.poly,bb,op.f),[sx,sy,pw,ph]=op.src,sh=op.sh,o=op.o;
  const keep=op.kc?keepLines(S,bb,m):null;
  for(let y=0;y<bb.h;y++)for(let x=0;x<bb.w;x++){
    let a=m[y*bb.w+x]*o;if(keep)a*=1-keep[y*bb.w+x];if(a<.003)continue;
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
#ie .zr{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid transparent;color:rgba(236,243,238,.85);background:none;width:100%;text-align:left}#ie .zr i{width:12px;height:12px;border-radius:4px}#ie .zr span{flex:1}#ie .zr em{font-style:normal;color:rgba(236,243,238,.5);font-size:12px}#ie .zr.off{opacity:.38}
#ie .ms{color:#e9b44c;font-size:12.5px}#ie .ms.ok{color:#86dcaa}`;
const ICO={
 sel:'<path d="M5 3l12 8-5 1.5L9.5 18z"/>',
 mark:'<path d="M5 14c-2-5 3-10 8-9s8 5 5 9-8 6-11 3-2-3-2-3z" stroke-dasharray="3 2.5"/>',
 clone:'<path d="M4 18c2 0 3-1 3-3l7-9 4 3-8 8c0 2-2 3-6 3z"/><path d="M13 6l1-2 5 4-2 1"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
 move:'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
 fill:'<path d="M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"/>',
 draw:'<path d="M4 16c2-8 6-10 10-8s5 6 6 8"/>',
 obj:'<circle cx="9" cy="9" r="5"/><circle cx="16" cy="15" r="4"/>',
 zf:'<path d="M4 18l4-10 6 5 6-9"/><rect x="2.5" y="16.5" width="3" height="3" fill="currentColor"/><rect x="6.5" y="6.5" width="3" height="3" fill="currentColor"/><rect x="12.5" y="11.5" width="3" height="3" fill="currentColor"/><rect x="18.5" y="2.5" width="3" height="3" fill="currentColor"/>',
 zn:'<path d="M12 5v14M5 12h14"/>',
 zd:'<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
 el:'<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4"/>',
 sf:'<path d="M4 15c0-6 5-10 10-9s7 6 4 10-10 6-14-1z"/>',
 sk:'<path d="M4 15c0-6 5-10 10-9s7 6 4 10-10 6-14-1z" stroke-width="3"/>'};
const ti=(k)=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">${ICO[k]}</svg>`;
const KINDS=[['rough','Rough','#3d8a2a'],['fairway','Fairway','#8cc63f'],['green','Green','#a6d94c'],['sand','Sand','#e6d3a8'],['water','Vand','#1c4d8a'],['path','Sti','#d9c9a3'],['near','Kopiér fra nærområde',null]];
const TOOLS=[['sel','Vælg'],['move','Flyt'],null,['mark','Marker'],['clone','Clone'],['copy','Kopiér'],['fill','Erstat'],null,['el','Element'],['sf','Tegn form'],['sk','Kontur'],null,['zf','Form zone'],['zn','Ny zone'],['zd','Slet zone']];
const HINT={
 sel:'<b>Vælg</b> · træk for at flytte billedet, scroll for at zoome',
 mark:'<b>Marker</b> · vælg form i panelet og marker området. Polygon: klik punkter, dobbeltklik eller Enter lukker',
 clone:'<b>Clone</b> · Alt-klik (eller første klik) sætter kilden, derefter males med trækket',
 copy:'<b>Kopiér</b> · marker et element først, så kan kopien flyttes, drejes og skaleres',
 move:'<b>Flyt</b> · marker et element først, så flyttes det, og det gamle sted udfyldes',
 fill:'<b>Erstat område</b> · marker det, der skal væk, og vælg hvad der skal være i stedet',
 zf:'<b>Form zone</b> · tryk på en zone · træk i punkterne · træk i cirklen for nyt punkt · højreklik fjerner et punkt · træk i fladen flytter zonen',
 zn:'<b>Ny zone</b> · vælg type i panelet, klik punkter, dobbeltklik eller Enter lukker',
 el:'<b>Element</b> · tryk på en bunker, fairway, green eller sø · den vælges automatisk · så kan den flyttes, kopieres eller slettes',
 sf:'<b>Tegn form</b> · vælg type i panelet og klik punkter · kurven bliver blød af sig selv · dobbeltklik eller Enter lukker',
 sk:'<b>Kontur</b> · tryk på en form · træk i punkterne · træk i cirklen for nyt punkt · højreklik fjerner et punkt · Delete sletter formen',
 zd:'<b>Slet zone</b> · tryk på en zone og vælg Slet. Området overtager omgivelsernes zone'};
const ST=()=>S;

IE.open=async function(o){
  if(S)return;
  const ck=o.ck,hole=o.hole;
  S={ck,hole,o,tool:'mark',mode:'free',ops:[],redo:[],sel:null,float:null,view:{k:1,x:0,y:0},showOrig:false,
     p:{kind:'rough',m:.7,f:12,o:1,size:40,hard:.5,op:1,aligned:true,fx:12,rot:0,sc:1,vac:true,tol:24,grow:3,elz:true},cs:null,msg:'',dirty:false,pub:null,cur:[],pan:null,brush:null};
  if(!document.getElementById('ie-css')){const s=document.createElement('style');s.id='ie-css';s.textContent=CSS;document.head.appendChild(s)}
  const root=el(`<div id="ie" role="dialog" aria-label="Billededitor"><div class="tp"><button class="bt" id="ie-x">← Luk</button><b>Billededitor</b><span class="cr">${esc(o.title||'')}</span><span class="sp"></span>
   <button class="bt" id="ie-u" title="Fortryd (Ctrl+Z)">↶</button><button class="bt" id="ie-r" title="Gentag (Ctrl+Shift+Z)">↷</button>
   <div class="sg"><button id="ie-o">Original</button><button id="ie-e" class="on">Redigeret</button></div>
   <button class="bt" id="ie-zt" title="Vis eller skjul zonerne">Zoner: til</button><button class="bt" id="ie-rs">Nulstil</button><button class="bt" id="ie-sz" disabled>Gem zoner</button><button class="bt" id="ie-sd">Gem kladde</button><button class="bt p" id="ie-pb">Publicér</button></div>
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
  if(!S.fail){fit();await loadDraft();draw();if(o.zUrl)zLoad();else S.z={fail:true,on:false}}
};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(t,ok){S.msg=t;S.msgOk=!!ok;const m=S.root.querySelector('#ie-ms');if(m){m.textContent=t;m.className='ms'+(ok?' ok':'')}}
function setTool(t){
  if(S.float&&t!=='copy'&&t!=='move')S.float=null;
  S.tool=t;S.snew=[];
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
   `<div class="hr"></div><div class="t lt">${ti('obj')}Objekter<br><small style="font-size:10px">senere</small></div>`;
  tl.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{S.elBack=null;setTool(b.dataset.t)});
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
  else if(t==='zf'||t==='zn'||t==='zd')h=zPanel(t);
  else if(t==='sf'||t==='sk')h=shPanel(t);
  else if(t==='el')h=elPanel();
  h+=`<div class="cd" style="flex:1;min-height:90px"><span class="lb" style="margin-bottom:8px">Historik</span><div class="hs" id="ie-hs"></div></div>
   <div id="ie-vs"></div><div class="ms" id="ie-ms">${esc(S.msg)}</div><small id="ie-dr">${S.draftAt?'Kladde gemt '+S.draftAt+' · ':''}Originalbilledet bevares altid</small>`;
  pr.innerHTML=h;wirePanel();hist();vers();
  updZBtn();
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
  r.querySelectorAll('[data-zv]').forEach(b=>b.onclick=()=>{S.z.vis[b.dataset.zv]=!S.z.vis[b.dataset.zv];buildPanel();draw()});
  r.querySelectorAll('[data-zt]').forEach(b=>b.onclick=()=>zType(b.dataset.zt));
  r.querySelectorAll('[data-zc]').forEach(b=>b.onclick=()=>{S.z.newC=b.dataset.zc;buildPanel()});
  shWire();elWire();
  const q=(id,f)=>{const b=r.querySelector(id);if(b)b.onclick=f};q('#ie-zsm',zSmooth);q('#ie-zdp',zDup);q('#ie-zdl',zDelete);
}
function zPanel(t){
  const z=S.z;if(!z||!z.regions)return z&&z.fail?'<div><h3>Zoner</h3><small>Der er ikke noget zonekort til dette hul, så zoner kan ikke vises her.</small></div>':'<div><h3>Zoner</h3><small>Henter zoner …</small></div>';
  const cnt=c=>z.regions.filter(r=>r.c===c).length,r=z.regions.find(x=>x.id===z.sel);
  const list=`<div style="display:flex;flex-direction:column;gap:2px">${ZSH.map(c=>`<button class="zr ${z.vis[c]?'':'off'}" data-zv="${c}"><i style="background:${ZCOL[c]}"></i><span>${ZNM[c]}</span><em>${cnt(c)}</em></button>`).join('')}</div>`;
  const notes=(z.stale?'<small>Ældre gemte rettelser hører til en tidligere version af zonekortet og bruges ikke.</small>':'')+(z.skipped?`<small>${z.skipped} ældre rettelse${z.skipped>1?'r':''} (farvevalgte pletter) vises ikke i editoren, men virker stadig i appen.</small>`:'');
  const type=r?`<div><span class="lb">Type</span><div class="ch">${ZSH.map(c=>`<button data-zt="${c}" class="${r.c===c?'on':''}"><i class="sw" style="background:${ZCOL[c]}"></i>${ZNM[c]}</button>`).join('')}</div></div>
    <div class="cd"><span class="lb" style="margin-bottom:6px">Valgt zone</span><small>${ZNM[r.c]} · ${r.loops.reduce((a,L)=>a+L.length,0)} punkter${zchanged(r)?' · ændret':''}</small>
    <div class="ch" style="margin-top:8px"><button class="bt" id="ie-zsm">Udjævn kant</button><button class="bt" id="ie-zdp">Duplikér</button><button class="bt" id="ie-zdl">Slet</button></div></div>`:'<small>Tryk på en zone i billedet for at vælge den.</small>';
  if(t==='zn')return `<div><h3>Ny zone</h3><small>Vælg type og klik punkter langs kanten. Dobbeltklik eller Enter lukker formen.</small></div>
    <div><span class="lb">Type</span><div class="ch">${ZSH.map(c=>`<button data-zc="${c}" class="${(z.newC||'g')===c?'on':''}"><i class="sw" style="background:${ZCOL[c]}"></i>${ZNM[c]}</button>`).join('')}</div></div>${list}${notes}`;
  return `<div><h3>${t==='zd'?'Slet zone':'Form zone'}</h3><small>${t==='zd'?'Tryk på en zone og vælg Slet. Området får omgivelsernes zone.':'Træk i punkterne for at flytte dem. Zonerettelser gemmes ovenpå zonekortet med Gem zoner.'}</small></div>${list}${type}${notes}`;
}
function hist(){
  const h=S.root.querySelector('#ie-hs');if(!h)return;
  const nm=op=>op.t==='shape'?'Ny '+((SHK[op.s.kind]||{n:'form'}).n.toLowerCase()):op.t==='shapes'?'Kontur på '+op.list.length+' former':op.t==='shapeset'?'Ret form/kontur':op.t==='shapedel'?'Slet form':op.t==='fill'?'Erstat med '+(KINDS.find(k=>k[0]===op.k)||[0,op.k])[1].toLowerCase():op.t==='clone'?'Clone':(op.vac?'Flyt element':'Kopiér element');
  const rows=S.ops.map((op,i)=>`<div><b>${i+1}</b>${nm(op)}</div>`).concat(S.redo.slice().reverse().map((op,i)=>`<div class="fu"><b>${S.ops.length+i+1}</b>${nm(op)}</div>`));
  h.innerHTML=rows.join('')||'<div>Ingen rettelser endnu</div>';
  const zz=zTool()&&S.z;S.root.querySelector('#ie-u').disabled=zz?!(S.z.hist&&S.z.hist.length):!S.ops.length;S.root.querySelector('#ie-r').disabled=zz?!(S.z.redoH&&S.z.redoH.length):!S.redo.length;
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
  zdraw(c,v);shDraw(c,v);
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
function putAll(){S.wg.putImageData(S.wid,0,0);renderShapes(S.wg,curShapes())}
function rebuild(){S.wd.set(S.od.data);for(const op of S.ops)applyOp(S,op);putAll()}

/* ---------- Handlinger ---------- */
function commit(){
  const p=S.p;let op=null;
  if(S.tool==='fill'){
    if(!S.sel)return;op={t:'fill',poly:S.sel.map(q=>[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10]),k:p.kind,m:p.m,f:p.f,o:p.o,kc:p.kc!==false};
    if(!pickSource(S,op)){msg('Fandt ingen passende tekstur i billedet.');return}
  }else if((S.tool==='copy'||S.tool==='move')&&S.float){
    const f=S.float;op={t:'paste',poly:S.sel.map(q=>[Math.round(q[0]*10)/10,Math.round(q[1]*10)/10]),dx:Math.round(f.dx*10)/10,dy:Math.round(f.dy*10)/10,rot:f.rot,sc:f.sc,f:p.fx,o:1};
    if(S.tool==='move'){op.vac={t:'fill',poly:null,k:'near',m:.8,f:Math.max(8,p.fx),o:1,kc:p.kc!==false};}
  }
  if(!op)return;
  const before=S.wd.slice();
  try{if(op.vac){op.vac.poly=op.poly;pickSource(S,op.vac)}applyOp(S,op)}catch(e){S.wd.set(before);msg('Kunne ikke udføre: '+e.message);return}
  S.ops.push(op);S.redo=[];S.float=null;S.dirty=true;
  const wasTool=S.tool;
  if(S.tool==='copy'||S.tool==='move')S.tool=S.elBack||'mark';
  if(S.elDel){S.tool='el'}
  putAll();buildTools();buildPanel();draw();msg('Udført.',true);
  try{elAfter(op,wasTool)}catch(e){console.warn(e)}
}
function undo(){if(zTool()){zundo();return}if(!S.ops.length)return;S.redo.push(S.ops.pop());S.float=null;S.dirty=true;rebuild();buildPanel();draw()}
function redo(){if(zTool()){zredo();return}if(!S.redo.length)return;S.ops.push(S.redo.pop());S.dirty=true;rebuild();buildPanel();draw()}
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
    if(zTool()){if(e.button===2)return;zDown(ip,e);return}
    if(shTool()){if(e.button===2)return;shDown(ip,e);return}
    if(S.tool==='el'){if(e.button===2)return;elClick(ip);return}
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
    if(S.zd){zMove(ip);return}
    if(S.sd){shMove(ip);return}
    if(!drag){if(S.tool==='clone')draw();return}
    if(drag.t==='pan'){S.view.x=drag.vx+sx-drag.sx;S.view.y=drag.vy+sy-drag.sy;draw()}
    else if(drag.t==='mark'){if(S.mode==='free')S.cur.push(ip);else S.cur[1]=ip;draw()}
    else if(drag.t==='float'){S.float.dx=drag.dx+ip[0]-drag.sx;S.float.dy=drag.dy+ip[1]-drag.sy;draw()}
    else if(drag.t==='clone'){drag.pts.push(ip);S.cs.cur=[ip[0]+drag.off[0],ip[1]+drag.off[1]];liveClone(drag)}
  });
  const up=e=>{
    if(S.zd){zUp();return}
    if(S.sd){shUp();return}
    if(!drag)return;const d=drag;drag=null;
    if(d.t==='mark'){if(S.mode==='free'||S.cur.length>=2)finishSel()}
    else if(d.t==='clone'){
      const op={t:'clone',pts:d.pts.map(p=>[Math.round(p[0]*10)/10,Math.round(p[1]*10)/10]),off:d.off.map(v=>Math.round(v*10)/10),r:S.p.size/2,hd:S.p.hard,o:S.p.op};
      S.wd.set(d.before);applyOp(S,op);putAll();S.ops.push(op);S.redo=[];S.dirty=true;hist();draw();
    }
  };
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('contextmenu',e=>{e.preventDefault();if(zTool()){const[sx,sy]=pos(e);zRight(toImg(sx,sy))}else if(shTool()){const[sx,sy]=pos(e);shRight(toImg(sx,sy))}});
  cv.addEventListener('dblclick',()=>{if(S.tool==='sf'&&S.snew){S.snew.pop();shFinishNew();return}if(S.tool==='zn'&&S.z&&S.z.newPts){S.z.newPts.pop();zFinishNew();return}if(S.tool==='mark'&&S.mode==='poly'&&S.cur.length>=3){S.cur.pop();finishSel()}});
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
  r.querySelector('#ie-sz').onclick=zSave;r.querySelector('#ie-zt').onclick=()=>{if(S.z&&S.z.regions){S.z.on=!S.z.on;r.querySelector('#ie-zt').textContent='Zoner: '+(S.z.on?'til':'fra');draw()}};r.querySelector('#ie-sd').onclick=saveDraft;r.querySelector('#ie-pb').onclick=publish;r.querySelector('#ie-x').onclick=()=>IE.close();
  S.kd=e=>{
    if(!S)return;const mod=e.metaKey||e.ctrlKey;
    if(e.key===' '&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){S.space=true;e.preventDefault()}
    if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo()}
    else if(e.key==='Enter'&&S.tool==='zn')zFinishNew();
    else if(e.key==='Enter'&&S.tool==='sf')shFinishNew();
    else if((e.key==='Delete'||e.key==='Backspace')&&shTool()&&S.shs&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();shDelete()}
    else if(e.key==='Enter'&&S.tool==='mark'&&S.mode==='poly'&&S.cur.length>=3)finishSel();
    else if(e.key==='Escape'){if(S.snew&&S.snew.length){S.snew=[];draw()}else if(S.z&&S.z.newPts&&S.z.newPts.length){S.z.newPts=[];draw()}else if(S.cur.length){S.cur=[];draw()}else if(S.float){S.float=null;S.tool='mark';buildTools();buildPanel();draw()}else if(S.sel){S.sel=null;buildPanel();draw()}}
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
  const c=document.createElement('canvas');c.width=S.W;c.height=S.H;const g=c.getContext('2d');g.putImageData(new ImageData(new Uint8ClampedArray(S.wd),S.W,S.H),0,0);renderShapes(g,deriveShapes());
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

/* ---------- Zoner: vektorer ovenpå zonekortet ---------- */
const ZK=['r','f','g','b','w','p'];
const ZCOL={g:'#a8e08a',f:'#6fb34a',b:'#e6d9a6',w:'#4aa3d6',p:'#caa86a',r:'#2f6a3a'};
const ZNM={g:'Green',f:'Fairway',b:'Bunker',w:'Vand',p:'Sti',r:'Rough'};
const ZSH=['g','f','b','w','p'];
const zTool=()=>S&&(S.tool==='zf'||S.tool==='zn'||S.tool==='zd');
function zmaskStroke(w,h,f){
  const m=new Uint8Array(w*h),r=Math.max(.7,f.r*w),rr=r*r,P=f.p;
  const st=(cx,cy)=>{const x0=Math.max(0,Math.floor(cx-r)),x1=Math.min(w-1,Math.ceil(cx+r)),y0=Math.max(0,Math.floor(cy-r)),y1=Math.min(h-1,Math.ceil(cy+r));for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if((x-cx)*(x-cx)+(y-cy)*(y-cy)<=rr)m[y*w+x]=1};
  for(let i=0;i<P.length;i++){const ax=P[i][0]*(w-1),ay=P[i][1]*(h-1);st(ax,ay);if(i){const bx=P[i-1][0]*(w-1),by=P[i-1][1]*(h-1),n=Math.ceil(Math.hypot(ax-bx,ay-by)/Math.max(.5,r*.5));for(let t=1;t<n;t++)st(bx+(ax-bx)*t/n,by+(ay-by)*t/n)}}
  return m;
}
/* Udfylder polygoner (jævn-lige-regel, alle løkker) på zonerasteret. pts i zone-pixel. */
function zraster(loops,w,h){
  const m=new Uint8Array(w*h);
  for(let y=0;y<h;y++){
    const xs=[];
    for(const L of loops){const n=L.length;for(let i=0,j=n-1;i<n;j=i++){const yi=L[i][1],yj=L[j][1];if((yi>y+.5)!==(yj>y+.5))xs.push(L[i][0]+(y+.5-yi)*(L[j][0]-L[i][0])/(yj-yi))}}
    xs.sort((a,b)=>a-b);
    for(let k=0;k+1<xs.length;k+=2){const x0=Math.max(0,Math.ceil(xs[k]-.5)),x1=Math.min(w-1,Math.floor(xs[k+1]-.5));for(let x=x0;x<=x1;x++)m[y*w+x]=1}
  }
  return m;
}
function zpoly01(P,w,h){return zraster([P.map(q=>[q[0]*(w-1),q[1]*(h-1)])],w,h)}
function zlabel(mask,w,h){
  const lab=new Int32Array(w*h),comps=[];let n=0;
  for(let i=0;i<w*h;i++){
    if(!mask[i]||lab[i])continue;n++;const q=[i];lab[i]=n;
    for(let k=0;k<q.length;k++){const p=q[k],x=p%w,y=(p/w)|0;
      for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(mask[j]&&!lab[j]){lab[j]=n;q.push(j)}}}
    comps.push(q);
  }
  return comps;
}
function ztrace(idx,w,h){
  const inn=new Set(idx),E=new Map(),add=(a,b,c,d)=>{const k=a+','+b;(E.get(k)||E.set(k,[]).get(k)).push([c,d])};
  for(const p of idx){const x=p%w,y=(p/w)|0;
    if(!inn.has(p-w)||y===0)add(x,y,x+1,y);
    if(x===w-1||!inn.has(p+1))add(x+1,y,x+1,y+1);
    if(y===h-1||!inn.has(p+w))add(x+1,y+1,x,y+1);
    if(x===0||!inn.has(p-1))add(x,y+1,x,y);
  }
  const loops=[];
  while(E.size){
    const k0=E.keys().next().value,L=[];let[x,y]=k0.split(',').map(Number),dir=null;
    for(;;){
      const k=x+','+y,o=E.get(k);if(!o)break;
      let e=o[0];
      if(o.length>1&&dir){ /* ved diagonal berøring: foretræk højresving */
        const cr=c=>dir[0]*(c[1]-y)-dir[1]*(c[0]-x);let b=-1e9;for(const c of o){const v=cr(c);if(v>b){b=v;e=c}}
      }
      o.splice(o.indexOf(e),1);if(!o.length)E.delete(k);
      L.push([x,y]);dir=[e[0]-x,e[1]-y];x=e[0];y=e[1];
      if(x+','+y===k0&&!E.has(k0))break;if(x+','+y===k0)break;
    }
    if(L.length>=4)loops.push(L);
  }
  return loops;
}
function zarea(L){let a=0;for(let i=0;i<L.length;i++){const j=(i+1)%L.length;a+=L[i][0]*L[j][1]-L[j][0]*L[i][1]}return a/2}
function zdp(pts,eps){
  if(pts.length<4)return pts;
  const dist=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;if(!l)return Math.hypot(p[0]-a[0],p[1]-a[1]);const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l,0,1);return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)};
  const rec=(a,b,out)=>{let m=-1,mi=-1;for(let i=a+1;i<b;i++){const d=dist(pts[i],pts[a],pts[b]);if(d>m){m=d;mi=i}}if(m>eps){rec(a,mi,out);out.push(pts[mi]);rec(mi,b,out)}};
  let f=0;for(let i=1;i<pts.length;i++)if(Math.hypot(pts[i][0]-pts[0][0],pts[i][1]-pts[0][1])>Math.hypot(pts[f][0]-pts[0][0],pts[f][1]-pts[0][1]))f=i;
  const A=pts.slice(0,f+1),B=pts.slice(f).concat([pts[0]]);
  const oa=[A[0]],ob=[B[0]];const sv=pts;
  const run=(arr,out)=>{const keep=pts;pts=arr;rec(0,arr.length-1,out);out.push(arr[arr.length-1]);pts=keep};
  run(A,oa);run(B,ob);
  return oa.concat(ob.slice(1,-1));
}
function zsmooth(L){ /* Chaikin, ét trin, bevarer antal rimeligt lavt via zdp bagefter */
  const o=[];for(let i=0;i<L.length;i++){const a=L[i],b=L[(i+1)%L.length];o.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25]);o.push([a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])}
  return zdp(o,.35);
}
const zdeep=L=>L.map(l=>l.map(p=>[p[0],p[1]]));
function zbuild(){
  const z=S.z,{w,h,cls}=z,regs=[];let id=0;
  for(const c of ZSH){
    const code=ZK.indexOf(c),mask=new Uint8Array(w*h);for(let i=0;i<w*h;i++)if(cls[i]===code)mask[i]=1;
    for(const px of zlabel(mask,w,h)){
      if(px.length<4)continue;
      const loops=ztrace(px,w,h).map(l=>zdp(l,.75)).filter(l=>l.length>=3);
      loops.sort((a,b)=>Math.abs(zarea(b))-Math.abs(zarea(a)));
      if(!loops.length)continue;
      regs.push({id:++id,c,loops,orig:{c,loops:zdeep(loops)}});
    }
  }
  z.regions=regs;z.nid=id;z.del=[];z.hist=[];z.sel=null;
}
async function zLoad(){
  const o=S.o;if(!o.zUrl){S.z={fail:true,on:false};return}
  const ld=u=>new Promise(r=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>r(i);i.onerror=()=>r(null);i.src=u});
  const[zi,gi]=await Promise.all([ld(o.zUrl),ld(o.gUrl)]);if(!S)return;
  if(!zi){S.z={fail:true,on:false};buildPanel();return}
  const w=zi.naturalWidth,h=zi.naturalHeight,rd=im=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,w,h);return x.getImageData(0,0,w,h).data};
  const zd=rd(zi),gd=gi?rd(gi):null,cls=new Uint8Array(w*h);
  for(let i=0;i<w*h;i++){const v=zd[i*4];cls[i]=gd&&gd[i*4]>127?2:v<21?0:v<64?5:v<128?1:v<213?3:4}
  let skipped=0;const row=o.zoneRow,fx=row&&row.base===o.zb&&Array.isArray(row.fixes)?row.fixes:[];
  const put=(m,c)=>{const k=c==='g'?2:c==='f'?1:c==='b'?3:c==='w'?4:c==='p'?5:0;for(let i=0;i<w*h;i++)if(m[i])cls[i]=k};
  for(const f of fx){
    if(f.t==='p')put(zmaskStroke(w,h,f),f.c);else if(f.t==='o')put(zpoly01(f.p,w,h),f.c);
    else if(f.t==='m'&&f.w===w&&f.h===h){const m=new Uint8Array(w*h);for(const[s,l]of f.r)for(let i=s;i<s+l&&i<w*h;i++)m[i]=1;put(m,f.c)}else skipped++;
  }
  S.z={w,h,cls,on:true,vis:{g:1,f:1,b:1,w:1,p:1},skipped,stale:!!(row&&row.base!==o.zb&&row.fixes&&row.fixes.length),nfix:fx.length};
  zbuild();buildPanel();draw();
}
const zfx=()=>S.z.w?[S.W/S.z.w,S.H/S.z.h]:[1,1];
function zchanged(r){
  if(!r.orig)return true;if(r.orig.c!==r.c)return true;
  return JSON.stringify(r.loops)!==JSON.stringify(r.orig.loops);
}
const zcount=()=>S&&S.z&&S.z.regions?S.z.regions.filter(zchanged).length+S.z.del.length:0;
function zsnap(){const z=S.z;z.hist.push(JSON.stringify({r:z.regions.map(r=>({id:r.id,c:r.c,loops:r.loops,orig:r.orig})),d:z.del,sel:z.sel,nid:z.nid}));if(z.hist.length>80)z.hist.shift();z.redoH=[]}
function zrestore(j){const z=S.z,o=JSON.parse(j);z.regions=o.r;z.del=o.d;z.sel=o.sel;z.nid=o.nid}
function zundo(){const z=S.z;if(!z||!z.hist.length)return;z.redoH=z.redoH||[];z.redoH.push(JSON.stringify({r:z.regions,d:z.del,sel:z.sel,nid:z.nid}));zrestore(z.hist.pop());buildPanel();draw()}
function zredo(){const z=S.z;if(!z||!z.redoH||!z.redoH.length)return;z.hist.push(JSON.stringify({r:z.regions,d:z.del,sel:z.sel,nid:z.nid}));zrestore(z.redoH.pop());buildPanel();draw()}
function pip(L,x,y){let c=false;for(let i=0,j=L.length-1;i<L.length;j=i++){if((L[i][1]>y)!==(L[j][1]>y)&&x<(L[j][0]-L[i][0])*(y-L[i][1])/(L[j][1]-L[i][1])+L[i][0])c=!c}return c}
const zinside=(r,x,y)=>{let c=false;for(const L of r.loops)if(pip(L,x,y))c=!c;return c};
function zpick(x,y){
  const z=S.z;let best=null,ba=1e9;
  for(const r of z.regions){if(!z.vis[r.c])continue;if(zinside(r,x,y)){const a=Math.abs(zarea(r.loops[0]));if(a<ba){ba=a;best=r}}}
  return best;
}
function zdraw(c,v){
  const z=S.z;if(!z||!z.regions||!z.on)return;const[fx,fy]=zfx(),lw=1.6/v.k;
  const path=r=>{c.beginPath();for(const L of r.loops){L.forEach((p,i)=>i?c.lineTo(p[0]*fx,p[1]*fy):c.moveTo(p[0]*fx,p[1]*fy));c.closePath()}};
  for(const r of z.regions){
    if(!z.vis[r.c])continue;const sel=r.id===z.sel;path(r);
    c.globalAlpha=sel?.4:.28;c.fillStyle=ZCOL[r.c];c.fill('evenodd');c.globalAlpha=1;c.strokeStyle=ZCOL[r.c];c.lineWidth=(sel?2.6:1.8)*lw;c.lineJoin='round';c.stroke();
  }
  if(zTool()){
    const r=z.regions.find(x=>x.id===z.sel);
    if(r){const s=8/v.k;
      for(const L of r.loops){
        for(let i=0;i<L.length;i++){const a=L[i],b=L[(i+1)%L.length],mx=(a[0]+b[0])/2*fx,my=(a[1]+b[1])/2*fy;c.fillStyle='rgba(6,17,12,.8)';c.strokeStyle='#fff';c.lineWidth=1.6*lw;c.beginPath();c.arc(mx,my,3.6/v.k,0,7);c.fill();c.stroke()}
        for(const p of L){c.fillStyle='#fff';c.strokeStyle='#06110c';c.lineWidth=1.8*lw;c.beginPath();c.rect(p[0]*fx-s/2,p[1]*fy-s/2,s,s);c.fill();c.stroke()}
      }
    }
    if(z.newPts&&z.newPts.length){c.strokeStyle=ZCOL[z.newC||'g'];c.lineWidth=2.4*lw;c.beginPath();z.newPts.forEach((p,i)=>i?c.lineTo(p[0]*fx,p[1]*fy):c.moveTo(p[0]*fx,p[1]*fy));c.stroke();c.fillStyle='#fff';z.newPts.forEach(p=>{c.beginPath();c.arc(p[0]*fx,p[1]*fy,3.6/v.k,0,7);c.fill()})}
  }
}
function zhandle(r,ip,k){
  const[fx,fy]=zfx(),tol=10/k;let best=null,bd=tol;
  r.loops.forEach((L,li)=>L.forEach((p,vi)=>{const d=Math.hypot(p[0]*fx-ip[0],p[1]*fy-ip[1])*.8;if(d<bd){bd=d;best={t:'v',li,vi}}}));
  r.loops.forEach((L,li)=>L.forEach((p,vi)=>{const q=L[(vi+1)%L.length],d=Math.hypot((p[0]+q[0])/2*fx-ip[0],(p[1]+q[1])/2*fy-ip[1]);if(d<bd){bd=d;best={t:'m',li,vi}}}));
  return best;
}
function zDown(ip,e){
  const z=S.z;if(!z||!z.regions){msg('Zonerne er ikke hentet endnu.');return}
  z.on=true;const[fx,fy]=zfx(),zp=[ip[0]/fx,ip[1]/fy];
  if(S.tool==='zn'){
    z.newPts=z.newPts||[];z.newC=z.newC||S.p.zc||'g';z.newPts.push(zp);draw();return;
  }
  const r0=z.regions.find(x=>x.id===z.sel);
  if(S.tool==='zf'&&r0){
    const hd=zhandle(r0,ip,S.view.k);
    if(hd){zsnap();if(hd.t==='m'){const L=r0.loops[hd.li],a=L[hd.vi],b=L[(hd.vi+1)%L.length];L.splice(hd.vi+1,0,[(a[0]+b[0])/2,(a[1]+b[1])/2]);hd.vi++;hd.t='v'}S.zd={t:'v',r:r0,li:hd.li,vi:hd.vi};return}
  }
  const hit=zpick(zp[0],zp[1]);
  if(S.tool==='zd'){if(hit){z.sel=hit.id;buildPanel();draw()}else{z.sel=null;buildPanel();draw()}return}
  if(hit){
    const was=z.sel===hit.id;z.sel=hit.id;buildPanel();
    if(was&&S.tool==='zf'){zsnap();S.zd={t:'r',r:hit,sx:zp[0],sy:zp[1],orig:zdeep(hit.loops)}}
    draw();
  }else{z.sel=null;buildPanel();draw()}
}
function zMove(ip){
  const d=S.zd,[fx,fy]=zfx(),w=S.z.w,h=S.z.h;
  if(d.t==='v'){const p=d.r.loops[d.li][d.vi];p[0]=clamp(ip[0]/fx,0,w);p[1]=clamp(ip[1]/fy,0,h)}
  else if(d.t==='r'){const dx=ip[0]/fx-d.sx,dy=ip[1]/fy-d.sy;d.r.loops.forEach((L,i)=>L.forEach((p,j)=>{p[0]=clamp(d.orig[i][j][0]+dx,0,w);p[1]=clamp(d.orig[i][j][1]+dy,0,h)}))}
  draw();updZBtn();
}
function zUp(){S.zd=null;buildPanel();draw()}
function zRight(ip){
  const z=S.z;if(!z||!z.regions||S.tool!=='zf')return false;const r=z.regions.find(x=>x.id===z.sel);if(!r)return false;
  const hd=zhandle(r,ip,S.view.k);if(!hd||hd.t!=='v')return false;
  const L=r.loops[hd.li];if(L.length<=3)return true;zsnap();L.splice(hd.vi,1);buildPanel();draw();return true;
}
function zFinishNew(){
  const z=S.z;if(!z||!z.newPts||z.newPts.length<3){z&&(z.newPts=[]);draw();return}
  zsnap();const r={id:++z.nid,c:z.newC||'g',loops:[z.newPts.map(p=>[p[0],p[1]])],orig:null};
  z.regions.push(r);z.sel=r.id;z.newPts=[];S.tool='zf';buildTools();buildPanel();draw();
}
function zType(c){const r=S.z.regions.find(x=>x.id===S.z.sel);if(!r||r.c===c)return;zsnap();r.c=c;buildPanel();draw()}
function zDelete(){const z=S.z,i=z.regions.findIndex(x=>x.id===z.sel);if(i<0)return;zsnap();const r=z.regions[i];if(r.orig)z.del.push(r.orig&&{c:r.orig.c,loops:r.orig.loops});z.regions.splice(i,1);z.sel=null;buildPanel();draw()}
function zDup(){const z=S.z,r=z.regions.find(x=>x.id===z.sel);if(!r)return;zsnap();const n={id:++z.nid,c:r.c,loops:zdeep(r.loops).map(L=>L.map(p=>[p[0]+5,p[1]+5])),orig:null};z.regions.push(n);z.sel=n.id;buildPanel();draw()}
function zSmooth(){const z=S.z,r=z.regions.find(x=>x.id===z.sel);if(!r)return;zsnap();r.loops=r.loops.map(L=>zsmooth(L));buildPanel();draw()}
function updZBtn(){const b=S&&S.root&&S.root.querySelector('#ie-sz');if(!b)return;const n=zcount();b.textContent='Gem zoner'+(n?' ('+n+')':'');b.disabled=!n}
/* Rettelser som maskerettelser ('m'): præcis de pixels, der er ændret, i rækkefølge. */
function zrle(mask){const r=[];let s=-1;for(let i=0;i<=mask.length;i++){const on=i<mask.length&&mask[i];if(on&&s<0)s=i;else if(!on&&s>=0){r.push([s,i-s]);s=-1}}return r}
function zOps(){
  const z=S.z,{w,h}=z,cur=Uint8Array.from(z.cls),ops=[];
  const emit=(mask,c)=>{const r=zrle(mask);if(r.length)ops.push({t:'m',c:c==='r'?'r':c,w,h,r})};
  const nearest=(rem)=>{ /* fjernede pixels får klassen fra nærmeste pixel udenfor */
    const q=[],asg=new Int8Array(w*h).fill(-1);
    for(let i=0;i<w*h;i++)if(rem[i]){const x=i%w,y=(i/w)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(!rem[j]&&asg[i]<0){asg[i]=cur[j];q.push(i)}}}
    for(let k=0;k<q.length;k++){const i=q[k],x=i%w,y=(i/w)|0;for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(rem[j]&&asg[j]<0){asg[j]=asg[i];q.push(j)}}}
    for(let i=0;i<w*h;i++)if(rem[i]&&asg[i]<0)asg[i]=0;
    return asg;
  };
  const doRemove=rem=>{
    if(!rem.some(v=>v))return;const asg=nearest(rem);
    for(let k=0;k<6;k++){const m=new Uint8Array(w*h);let n=0;for(let i=0;i<w*h;i++)if(rem[i]&&asg[i]===k){m[i]=1;cur[i]=k;n++}if(n)emit(m,ZK[k])}
  };
  for(const d of z.del){const old=zraster(d.loops,w,h);doRemove(old)}
  for(const r of z.regions){
    if(!zchanged(r))continue;
    const nw=zraster(r.loops,w,h),old=r.orig?zraster(r.orig.loops,w,h):new Uint8Array(w*h),code=ZK.indexOf(r.c),cc=r.orig&&r.orig.c!==r.c;
    const rem=new Uint8Array(w*h),add=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++){if(old[i]&&!nw[i])rem[i]=1;if(nw[i]&&(!old[i]||cc))add[i]=1}
    doRemove(rem);
    let n=0;for(let i=0;i<w*h;i++)if(add[i]){cur[i]=code;n++}if(n)emit(add,r.c);
  }
  return{ops,cur};
}
async function zSave(){
  const z=S.z;if(!z||!zcount())return;const b=S.root.querySelector('#ie-sz');b.disabled=true;msg('Gemmer zoner …');
  try{
    const{ops,cur}=zOps(),o=S.o,rows=await rest('GET','zone_fixes?course_key=eq.'+encodeURIComponent(S.ck)+'&hole=eq.'+S.hole+'&select=rev,base,fixes'),old=rows&&rows[0];
    const keep=old&&old.base===o.zb&&Array.isArray(old.fixes)?old.fixes:[];
    const row={course_key:S.ck,hole:S.hole,base:o.zb,rev:(old?old.rev:0)+1,fixes:keep.concat(ops),updated_at:new Date().toISOString()};
    await rest('POST','zone_fixes?on_conflict=course_key,hole',[row],'resolution=merge-duplicates,return=minimal');
    z.cls=cur;z.regions.forEach(r=>{r.orig={c:r.c,loops:zdeep(r.loops)}});z.del=[];z.hist=[];z.redoH=[];
    msg('Zoner gemt kl. '+fmtT()+' ('+ops.length+' rettelser). Alle enheder får dem, næste gang de har net.',true);
    if(S.o.onZoneSaved)S.o.onZoneSaved(row);
  }catch(e){msg('Kunne ikke gemme zoner: '+e.message)}
  updZBtn();draw();
}

/* ---------- Former og kontur (fase 2) ----------
   Former er vektorkurver (bløde kurver gennem punkter) i billedets pixelkoordinater. De gemmes som handlinger
   ('shape','shapes','shapeset','shapedel') i samme liste som resten og tegnes oven på billedet, så de kan rettes bagefter. */
const shTool=()=>S&&(S.tool==='sf'||S.tool==='sk');
const dp=(o)=>JSON.parse(JSON.stringify(o));
const SHK={
 bunker:{n:'Bunker',fill:{on:true,c:'#e4d3ad'},contour:{on:true,c:'#2b2214',w:2.2,soft:.3,a:.85,inner:false},inner:{on:true,d:.45},drop:{on:false,d:.3}},
 green:{n:'Green',fill:{on:true,c:'#9fd266'},contour:{on:true,c:'#111111',w:2.5,soft:.3,a:.85,inner:false},inner:{on:false,d:.3},drop:{on:false,d:.3}},
 tee:{n:'Tee',fill:{on:true,c:'#a9da72'},contour:{on:true,c:'#111111',w:1.8,soft:.3,a:.8,inner:false},inner:{on:false,d:.3},drop:{on:false,d:.3}},
 line:{n:'Kontur',fill:{on:false,c:'#9fd266'},contour:{on:true,c:'#111111',w:2.5,soft:.3,a:.85,inner:false},inner:{on:false,d:.3},drop:{on:false,d:.3}}};
function deriveShapes(){
  const L=[];
  for(const op of S.ops){
    if(op.t==='shape')L.push(dp(op.s));
    else if(op.t==='shapes')op.list.forEach(x=>L.push(dp(x)));
    else if(op.t==='shapeset'){const i=L.findIndex(x=>x.id===op.id);if(i>=0)L[i]=dp(op.s)}
    else if(op.t==='shapedel'){const i=L.findIndex(x=>x.id===op.id);if(i>=0)L.splice(i,1)}
  }
  return L;
}
function curShapes(){const L=deriveShapes();if(S.live){const i=L.findIndex(x=>x.id===S.live.id);if(i>=0)L[i]=S.live}return L}
const shGet=id=>curShapes().find(x=>x.id===id)||null;
const shNewId=()=>1+curShapes().reduce((a,x)=>Math.max(a,x.id),0);
function hexA(h,a){const n=parseInt(h.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
function spath(c,P,closed){
  const n=P.length;c.beginPath();if(n<1)return;c.moveTo(P[0][0],P[0][1]);if(n===1)return;
  const seg=closed?n:n-1;
  for(let i=0;i<seg;i++){
    const p0=P[closed?(i-1+n)%n:Math.max(i-1,0)],p1=P[i],p2=P[(i+1)%n],p3=P[closed?(i+2)%n:Math.min(i+2,n-1)];
    c.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1]);
  }
  if(closed)c.closePath();
}
function renderShapes(g,list){
  if(!list||!list.length)return;
  const W=S.W,H=S.H;
  for(const s of list){
    if(!s.pts||s.pts.length<2)continue;const cl=s.closed&&s.pts.length>=3;
    g.save();g.lineJoin='round';g.lineCap='round';
    if(cl&&s.fill.on){
      g.save();if(s.drop.on){g.shadowColor='rgba(0,0,0,'+(.2+.5*s.drop.d)+')';g.shadowBlur=6+14*s.drop.d;g.shadowOffsetX=3;g.shadowOffsetY=5}
      g.fillStyle=s.fill.c;spath(g,s.pts,true);g.fill();g.restore();
    }
    if(cl&&s.inner.on){
      const d=s.inner.d;g.save();spath(g,s.pts,true);g.clip();
      g.shadowColor='rgba(25,15,0,'+(.3+.6*d)+')';g.shadowBlur=5+16*d;g.shadowOffsetX=2+4*d;g.shadowOffsetY=3+6*d;
      g.fillStyle='#000';g.beginPath();g.rect(-W,-H,W*3,H*3);
      // hullet i formen: tegn kurven igen modsat vej
      spath2(g,s.pts);g.fill('evenodd');g.restore();
    }
    if(s.contour.on&&s.contour.w>0){
      const k=s.contour;g.save();
      if(cl&&k.inner){spath(g,s.pts,true);g.clip()}
      if(k.soft>0){g.shadowColor=hexA(k.c,k.a);g.shadowBlur=k.soft*k.w*3}
      g.strokeStyle=hexA(k.c,k.a);g.lineWidth=k.w*(cl&&k.inner?2:1);spath(g,s.pts,cl);g.stroke();g.restore();
    }
    g.restore();
  }
}
function spath2(g,P){ /* føjer kurven til den aktuelle sti uden at starte en ny */
  const n=P.length;g.moveTo(P[0][0],P[0][1]);
  for(let i=0;i<n;i++){const p0=P[(i-1+n)%n],p1=P[i],p2=P[(i+1)%n],p3=P[(i+2)%n];g.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1])}
  g.closePath();
}
function shPush(op){S.ops.push(op);S.redo=[];S.dirty=true}
function shCommit(){if(!S.live)return;const s=S.live;S.live=null;shPush({t:'shapeset',id:s.id,s:dp(s)});putAll();buildPanel();draw()}
function shLive(){const s=S.live||(S.live=dp(shGet(S.shs)));return s}
function shNear(P,ip,k,closed){
  /* afstand til kurven, tilnærmet med polylinjen */
  const n=P.length;let best=1e9;
  for(let i=0;i<(closed?n:n-1);i++){const a=P[i],b=P[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy||1,t=clamp(((ip[0]-a[0])*dx+(ip[1]-a[1])*dy)/l,0,1);best=Math.min(best,Math.hypot(a[0]+t*dx-ip[0],a[1]+t*dy-ip[1]))}
  return best;
}
function shPick(ip){
  const L=curShapes(),tol=9/S.view.k;
  for(let i=L.length-1;i>=0;i--){const s=L[i],cl=s.closed&&s.pts.length>=3;if(cl&&pip(s.pts,ip[0],ip[1]))return s;if(shNear(s.pts,ip,S.view.k,cl)<tol)return s}
  return null;
}
function shHandle(s,ip){
  const tol=10/S.view.k;let best=null,bd=tol;const n=s.pts.length,cl=s.closed&&n>=3;
  s.pts.forEach((p,i)=>{const d=Math.hypot(p[0]-ip[0],p[1]-ip[1])*.8;if(d<bd){bd=d;best={t:'v',i}}});
  for(let i=0;i<(cl?n:n-1);i++){const a=s.pts[i],b=s.pts[(i+1)%n],d=Math.hypot((a[0]+b[0])/2-ip[0],(a[1]+b[1])/2-ip[1]);if(d<bd){bd=d;best={t:'m',i}}}
  return best;
}
function shDown(ip,e){
  if(S.tool==='sf'){S.snew=S.snew||[];S.snew.push([ip[0],ip[1]]);draw();return}
  if(S.sfree){S.sd={t:'free',pts:[ip]};return}
  const s=S.shs&&shGet(S.shs);
  if(s){
    const hd=shHandle(s,ip);
    if(hd){
      const L=shLive();
      if(hd.t==='m'){const a=L.pts[hd.i],b=L.pts[(hd.i+1)%L.pts.length];L.pts.splice(hd.i+1,0,[(a[0]+b[0])/2,(a[1]+b[1])/2]);hd.i++}
      S.sd={t:'v',i:hd.i};return;
    }
  }
  const hit=shPick(ip);
  if(hit){const was=S.shs===hit.id;S.shs=hit.id;buildPanel();if(was){const L=shLive();S.sd={t:'s',sx:ip[0],sy:ip[1],orig:dp(L.pts)}}draw()}
  else{S.shs=null;buildPanel();draw()}
}
function shMove(ip){
  const d=S.sd;
  if(d.t==='free'){d.pts.push(ip);draw();return}
  const L=S.live;if(!L)return;
  if(d.t==='v'){L.pts[d.i]=[clamp(ip[0],0,S.W),clamp(ip[1],0,S.H)]}
  else if(d.t==='s'){const dx=ip[0]-d.sx,dy=ip[1]-d.sy;L.pts=d.orig.map(p=>[p[0]+dx,p[1]+dy])}
  putAll();draw();
}
function shUp(){
  const d=S.sd;S.sd=null;
  if(d.t==='free'){
    const pts=simplify(d.pts,6);
    if(pts.length>=2){const s=Object.assign(dp(SHK.line),{id:shNewId(),kind:'line',closed:false,pts:pts.map(p=>[Math.round(p[0]*10)/10,Math.round(p[1]*10)/10])});shPush({t:'shape',s});S.shs=s.id;putAll();msg('Kontur tegnet.',true)}
    buildPanel();draw();return;
  }
  if(S.live){const o=deriveShapes().find(x=>x.id===S.live.id),moved=!o||JSON.stringify(o.pts)!==JSON.stringify(S.live.pts);if(moved)shCommit();else{S.live=null;putAll()}}
  buildPanel();draw();
}
function shRight(ip){
  const s=S.shs&&shGet(S.shs);if(!s)return;const hd=shHandle(s,ip);if(!hd||hd.t!=='v')return;
  const cl=s.closed&&s.pts.length>=3;if(s.pts.length<=(cl?3:2))return;
  const L=shLive();L.pts.splice(hd.i,1);shCommit();
}
function shFinishNew(){
  const pts=S.snew||[];S.snew=[];
  if(pts.length<3){draw();return}
  const k=S.p.sk||'bunker',s=Object.assign(dp(SHK[k]),{id:shNewId(),kind:k,closed:true,pts:pts.map(p=>[Math.round(p[0]*10)/10,Math.round(p[1]*10)/10])});
  shPush({t:'shape',s});S.shs=s.id;S.tool='sk';putAll();buildTools();buildPanel();draw();msg('Form tegnet. Træk i punkterne for at rette den.',true);
}
function shDelete(){
  if(!S.shs)return;shPush({t:'shapedel',id:S.shs});S.shs=null;S.live=null;putAll();buildPanel();draw();
}
function shDup(){
  const s=S.shs&&shGet(S.shs);if(!s)return;const n=dp(s);n.id=shNewId();n.pts=n.pts.map(p=>[p[0]+14,p[1]+14]);shPush({t:'shape',s:n});S.shs=n.id;putAll();buildPanel();draw();
}
function shFromZones(which){
  const z=S.z;if(!z||!z.regions){msg('Zonerne er ikke hentet endnu.');return}
  const[fx,fy]=zfx(),list=[];
  for(const r of z.regions){
    if(which==='sel'?r.id!==z.sel:r.c!==which)continue;
    const L=r.loops.slice().sort((a,b)=>Math.abs(zarea(b))-Math.abs(zarea(a)))[0];if(!L||L.length<3)continue;
    const kind=r.c==='b'?'bunker':'line',base=dp(SHK[kind==='bunker'?'bunker':'line']);
    base.fill.on=false;base.inner.on=false;
    list.push(Object.assign(base,{kind:'line',closed:true,id:shNewId()+list.length,pts:L.map(p=>[Math.round(p[0]*fx*10)/10,Math.round(p[1]*fy*10)/10])}));
  }
  if(!list.length){msg(which==='sel'?'Vælg en zone først (værktøjet Form zone).':'Fandt ingen zoner af den type.');return}
  shPush({t:'shapes',list});S.shs=list[0].id;putAll();buildPanel();draw();msg('Kontur lagt om '+list.length+' form'+(list.length>1?'er':'')+'. Ret punkterne, så den følger kanten.',true);
}
function shDraw(c,v){
  if(!shTool())return;const lw=1.6/v.k;
  const s=S.shs&&shGet(S.shs);
  if(s){
    c.save();c.setLineDash([7/v.k,5/v.k]);c.strokeStyle='#e9b44c';c.lineWidth=lw*1.4;spath(c,s.pts,s.closed&&s.pts.length>=3);c.stroke();c.setLineDash([]);
    const n=s.pts.length,cl=s.closed&&n>=3,sz=8/v.k;
    for(let i=0;i<(cl?n:n-1);i++){const a=s.pts[i],b=s.pts[(i+1)%n];c.fillStyle='rgba(6,17,12,.8)';c.strokeStyle='#fff';c.lineWidth=lw;c.beginPath();c.arc((a[0]+b[0])/2,(a[1]+b[1])/2,3.6/v.k,0,7);c.fill();c.stroke()}
    for(const p of s.pts){c.fillStyle='#fff';c.strokeStyle='#06110c';c.lineWidth=lw*1.1;c.beginPath();c.rect(p[0]-sz/2,p[1]-sz/2,sz,sz);c.fill();c.stroke()}
    c.restore();
  }
  if(S.tool==='sf'&&S.snew&&S.snew.length){
    c.save();c.strokeStyle='#e9b44c';c.lineWidth=lw*1.6;spath(c,S.snew,false);c.stroke();
    c.fillStyle='#fff';S.snew.forEach(p=>{c.beginPath();c.arc(p[0],p[1],4/v.k,0,7);c.fill()});c.restore();
  }
  if(S.sd&&S.sd.t==='free'){c.save();c.strokeStyle='#e9b44c';c.lineWidth=lw*1.6;c.beginPath();S.sd.pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.stroke();c.restore()}
}
const SPS=(o,path)=>path.split('.').reduce((a,k)=>a&&a[k],o);
function spSet(o,path,val){const ks=path.split('.'),l=ks.pop();ks.reduce((a,k)=>a[k],o)[l]=val}
const spSl=(path,lab,min,max,step,fmt,s)=>`<div><span class="lb">${lab}</span><div class="sl"><input type="range" data-sp="${path}" min="${min}" max="${max}" step="${step}" value="${SPS(s,path)}"><span>${fmt(SPS(s,path))}</span></div></div>`;
const spTg=(path,lab,s)=>`<div class="sl" style="justify-content:space-between"><span class="lb" style="margin:0;width:auto;text-align:left">${lab}</span><div class="ch"><button data-spt="${path}" class="${SPS(s,path)?'on':''}">${SPS(s,path)?'Til':'Fra'}</button></div></div>`;
function shPanel(t){
  const s=S.shs&&shGet(S.shs);
  if(t==='sf')return `<div><h3>Tegn form</h3><small>Vælg type, klik punkter langs kanten. Kurven bliver blød af sig selv. Dobbeltklik eller Enter lukker formen. Bagefter kan alt rettes.</small></div>
    <div><span class="lb">Type</span><div class="ch">${['bunker','green','tee'].map(k=>`<button data-sk="${k}" class="${(S.p.sk||'bunker')===k?'on':''}">${SHK[k].n}</button>`).join('')}</div></div>
    <small>${S.snew&&S.snew.length?S.snew.length+' punkter. Enter eller dobbeltklik lukker formen.':'Klik i billedet for at sætte det første punkt.'}</small>`;
  const sets=`<div class="cd"><span class="lb">Sæt kontur på</span><div class="ch"><button data-sz="g">Alle greens</button><button data-sz="b">Alle bunkere</button><button data-sz="sel">Valgt zone</button><button data-sfr="1" class="${S.sfree?'on':''}">Frihånd</button></div>
    <small style="display:block;margin-top:8px">${S.sfree?'Træk langs en kant i billedet for at tegne en kontur.':'Zonekanter bruges som udgangspunkt, og punkterne kan rettes bagefter.'}</small></div>`;
  if(!s)return `<div><h3>Kontur</h3><small>Den sorte streg rundt om greens, bunkere og tees.</small></div>${sets}<small>Tryk på en form i billedet for at rette dens kontur.</small>`;
  const sw=(path,cols)=>`<div class="ch">${cols.map(c=>`<button data-spv="${path}" data-val="${c}" title="${c}" style="width:30px;height:30px;padding:0;border-radius:9px;background:${c}" class="${SPS(s,path)===c?'on':''}"></button>`).join('')}<input type="color" data-sp="${path}" value="${SPS(s,path)}" style="width:34px;height:30px;border:0;background:none;padding:0"></div>`;
  const cl=s.closed&&s.pts.length>=3;
  return `<div><h3>${s.kind==='line'?'Kontur':SHK[s.kind]?SHK[s.kind].n:'Form'}</h3><small>${s.pts.length} punkter. Træk i punkterne for at rette.</small></div>${sets}
   <div class="cd"><span class="lb">Kontur</span>${spTg('contour.on','Sort streg',s)}
    <div style="margin:8px 0">${sw('contour.c',['#111111','#2b2214','#ffffff'])}</div>
    ${spSl('contour.w','Tykkelse',.5,8,.1,v=>(+v).toFixed(1).replace('.',',')+' px',s)}${spSl('contour.soft','Blødhed',0,1,.05,v=>(+v).toFixed(2).replace('.',','),s)}${spSl('contour.a','Styrke',.1,1,.05,pct,s)}
    ${cl?spTg('contour.inner','Kun indvendigt',s):''}</div>
   ${cl?`<div class="cd"><span class="lb">Fyld og skygge</span>${spTg('fill.on','Fyld med farve',s)}<div style="margin:8px 0">${sw('fill.c',['#e4d3ad','#9fd266','#a9da72'])}</div>
    ${spTg('inner.on','Indvendig skygge',s)}${spSl('inner.d','Dybde',0,1,.05,pct,s)}${spTg('drop.on','Slagskygge udenom',s)}</div>`:''}
   <div class="ch"><button class="bt" id="ie-shdp">Duplikér</button><button class="bt" id="ie-shdl">Slet form</button></div>`;
}
function shWire(){
  const r=S.root;
  r.querySelectorAll('[data-sk]').forEach(b=>b.onclick=()=>{S.p.sk=b.dataset.sk;buildPanel()});
  r.querySelectorAll('[data-sz]').forEach(b=>b.onclick=()=>shFromZones(b.dataset.sz));
  r.querySelectorAll('[data-sfr]').forEach(b=>b.onclick=()=>{S.sfree=!S.sfree;buildPanel()});
  r.querySelectorAll('[data-spt]').forEach(b=>b.onclick=()=>{const L=shLive();spSet(L,b.dataset.spt,!SPS(L,b.dataset.spt));shCommit()});
  r.querySelectorAll('[data-spv]').forEach(b=>b.onclick=()=>{const L=shLive();spSet(L,b.dataset.spv,b.dataset.val);shCommit()});
  r.querySelectorAll('input[data-sp]').forEach(i=>{
    i.oninput=()=>{const L=shLive(),v=i.type==='color'?i.value:parseFloat(i.value);spSet(L,i.dataset.sp,v);const sp=i.parentNode.querySelector('span');if(sp&&i.type!=='color'){const f=i.dataset.sp;sp.textContent=f==='contour.w'?(+v).toFixed(1).replace('.',',')+' px':f==='contour.soft'?(+v).toFixed(2).replace('.',','):pct(v)}putAll();draw()};
    i.onchange=()=>shCommit();
  });
  const q=(id,f)=>{const b=r.querySelector(id);if(b)b.onclick=f};q('#ie-shdp',shDup);q('#ie-shdl',shDelete);
}

/* ---------- Element (fase 2b): tryk på et element, så vælges det automatisk ----------
   Tryllestav med zonekortet som støtte. Resultatet er den samme markering som Marker giver, så Flyt, Kopiér og Erstat kan bruges direkte.
   Zonen følger med, så billede og zonekort forbliver ens. */
function morph(m,w,h,r,grow){
  const t=new Uint8Array(m.length),o=new Uint8Array(m.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=grow?0:1;for(let k=-r;k<=r;k++){const xx=x+k;if(xx<0||xx>=w){if(!grow)v=0;continue}const q=m[y*w+xx];if(grow&&q){v=1;break}if(!grow&&!q){v=0;break}}t[y*w+x]=v}
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){let v=grow?0:1;for(let k=-r;k<=r;k++){const yy=y+k;if(yy<0||yy>=h){if(!grow)v=0;continue}const q=t[yy*w+x];if(grow&&q){v=1;break}if(!grow&&!q){v=0;break}}o[y*w+x]=v}
  return o;
}
const elDil=(m,w,h,r)=>r>0?morph(m,w,h,r,true):m;
const elEro=(m,w,h,r)=>r>0?morph(m,w,h,r,false):m;
function elSegment(sx,sy,tol,grow){
  const{W,H,wd}=S,R=320,x0=Math.max(0,Math.round(sx)-R),y0=Math.max(0,Math.round(sy)-R),x1=Math.min(W,Math.round(sx)+R),y1=Math.min(H,Math.round(sy)+R),w=x1-x0,h=y1-y0;
  const ch=[0,1,2].map(c=>{const a=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)a[y*w+x]=wd[((y0+y)*W+x0+x)*4+c];boxBlur(a,w,h,2);return a});
  const px=Math.round(sx)-x0,py=Math.round(sy)-y0,si=py*w+px,seed=[ch[0][si],ch[1][si],ch[2][si]];
  /* tilladt område: zonen under klikket, udvidet */
  let allow=null,reg=null;
  const z=S.z;
  if(z&&z.regions){const[fx,fy]=zfx();reg=zpick(sx/fx,sy/fy);
    if(reg){const loops=reg.loops.map(L=>L.map(p=>[p[0]*fx-x0,p[1]*fy-y0]));allow=elDil(zraster(loops,w,h),w,h,26)}}
  const m=new Uint8Array(w*h),q=[si];m[si]=1;const t2=tol*tol;
  for(let k=0;k<q.length;k++){const p=q[k],x=p%w,y=(p/w)|0;
    for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=w||ny>=h)continue;const j=ny*w+nx;if(m[j])continue;
      if(allow&&!allow[j])continue;
      const d0=ch[0][j]-seed[0],d1=ch[1][j]-seed[1],d2=ch[2][j]-seed[2];
      if(d0*d0+d1*d1+d2*d2<=t2){m[j]=1;q.push(j)}}}
  let mk=elEro(elDil(m,w,h,3),w,h,3);   /* luk små huller */
  mk=elDil(mk,w,h,Math.round(grow));
  const comps=zlabel(mk,w,h).sort((a,b)=>b.length-a.length);
  let main=comps.find(c=>c.length>=30&&mk[si]);if(!main)main=comps[0];
  if(!main||main.length<40)return null;
  const loops=ztrace(main,w,h).sort((a,b)=>Math.abs(zarea(b))-Math.abs(zarea(a)));
  if(!loops.length)return null;
  let L=zdp(loops[0],1.4);L=zsmooth(L);
  return{poly:L.map(p=>[p[0]+x0,p[1]+y0]),area:main.length,reg,leaked:main.length>w*h*.5};
}
function elClick(ip){
  S.elSeed=[ip[0],ip[1]];elRun();
}
function elRun(){
  if(!S.elSeed)return;
  const r=elSegment(S.elSeed[0],S.elSeed[1],S.p.tol,S.p.grow);
  if(!r){msg('Fandt intet element her. Prøv at øge følsomheden eller tryk et andet sted.');return}
  S.sel=r.poly;S.elz=r.reg?r.reg.id:null;S.elInfo={c:r.reg?r.reg.c:null,area:r.area,leaked:r.leaked};
  msg(r.leaked?'Markeringen blev meget stor. Sænk følsomheden.':'');buildPanel();draw();
}
function elPanel(){
  const p=S.p,i=S.elInfo,sel=S.sel&&S.elInfo;
  const nm=i&&i.c?ZNM[i.c]:'Element';
  return `<div><h3>Element</h3><small>Tryk på en bunker, fairway, green eller sø. Elementet vælges automatisk. Zonekortet hjælper med at finde kanten.</small></div>
   ${slider('ie-tol','Følsomhed',6,60,1,p.tol,v=>Math.round(v))}${slider('ie-gr','Kant udenom',0,12,1,p.grow,px)}
   <small style="margin-top:-8px">Større følsomhed tager mere med. Kant udenom tager konturen og skyggen med.</small>
   ${sel?`<div class="cd"><span class="lb" style="margin-bottom:6px">Valgt: ${nm}</span><small>${i.area} pixels${S.elz&&S.z?' · zonen følger med':''}</small>
   <div class="ch" style="margin-top:10px"><button class="bt" id="ie-elmv">Flyt</button><button class="bt" id="ie-elcp">Kopiér</button><button class="bt" id="ie-eldl">Slet</button></div>
   <div class="ch" style="margin-top:8px"><button class="${p.elz?'on':''}" id="ie-elzs">Flyt zonen med: ${p.elz?'til':'fra'}</button></div><div class="ch" style="margin-top:8px"><button class="${p.kc!==false?'on':''}" id="ie-elkc">Bevar sort kontur: ${p.kc!==false?'til':'fra'}</button></div></div>`:'<small>Intet element valgt.</small>'}`;
}
function elWire(){
  const r=S.root,q=(id,f)=>{const b=r.querySelector(id);if(b)b.onclick=f};
  const t=r.querySelector('#ie-tol'),g=r.querySelector('#ie-gr');
  if(t)t.oninput=()=>{S.p.tol=+t.value;r.querySelector('#ie-tolv').textContent=Math.round(+t.value)};if(t)t.onchange=()=>elRun();
  if(g)g.oninput=()=>{S.p.grow=+g.value;r.querySelector('#ie-grv').textContent=px(+g.value)};if(g)g.onchange=()=>elRun();
  q('#ie-elmv',()=>{S.elBack='el';setTool('move')});
  q('#ie-elcp',()=>{S.elBack='el';setTool('copy')});
  q('#ie-eldl',()=>{const sf=S.p.f;S.p.kind='rough';S.p.f=6;S.elDel=true;S.tool='fill';commit();S.elDel=false;S.p.f=sf});
  q('#ie-elkc',()=>{S.p.kc=S.p.kc===false;buildPanel()});
  q('#ie-elzs',()=>{S.p.elz=!S.p.elz;buildPanel()});
}
function elXf(op,poly){
  const bb=bboxOf(poly,op.f*2+4,S.W,S.H),a=op.rot*Math.PI/180,cs=Math.cos(a)*op.sc,sn=Math.sin(a)*op.sc,cx=bb.x+bb.w/2,cy=bb.y+bb.h/2;
  return p=>{const ux=p[0]-cx,uy=p[1]-cy;return[cx+op.dx+ux*cs-uy*sn,cy+op.dy+ux*sn+uy*cs]};
}
function elAfter(op,tool){
  const z=S.z,fromEl=S.elBack==='el'||S.elDel,clr=()=>{if(fromEl){S.sel=null;S.elz=null;S.elInfo=null;buildPanel();draw()}};
  if(!S.elz||!z||!z.regions||!S.p.elz){clr();return}
  const r=z.regions.find(x=>x.id===S.elz);if(!r){clr();return}
  const[fx,fy]=zfx();
  if(op.t==='fill'&&S.elDel){zsnap();z.sel=r.id;zDelete();msg('Elementet er slettet, og zonen er fjernet. Husk Gem zoner.',true)}
  else if(op.t==='paste'){
    const f=elXf(op,op.poly),mv=L=>L.map(p=>{const q=f([p[0]*fx,p[1]*fy]);return[q[0]/fx,q[1]/fy]});
    zsnap();
    if(op.vac){r.loops=r.loops.map(mv)}
    else{const n={id:++z.nid,c:r.c,loops:r.loops.map(mv),orig:null};z.regions.push(n);z.sel=n.id}
    msg(op.vac?'Elementet er flyttet, og zonen er flyttet med. Husk Gem zoner.':'Elementet er kopieret, og der er lavet en ny zone. Husk Gem zoner.',true);
  }
  S.sel=null;S.elz=null;S.elInfo=null;updZBtn();buildPanel();draw();
}

IE._state=()=>S;IE._rb=()=>{rebuild();draw()};
})();
