"""frame_n.py N [aar] : luftfoto (Datafordeler, forårsflyvning) beskaaret til hul N's appramme (1536x2304) -> /mnt/user-data/outputs"""
import json,subprocess,sys,os,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from geo import utm2ll,ll2utm
from osmlib import load_frame as load,W,H
N=int(sys.argv[1]);YR=int(sys.argv[2]) if len(sys.argv)>2 else 2023
LAT0,LON0=56.0456,12.4363;KX=111320*np.cos(np.radians(LAT0));KY=110574
UD=os.environ.get('GS_UD','.');os.makedirs(UD,exist_ok=True)  # udmappe
KEYFIL=os.environ.get('DATAFORDELER_KEYFIL','/tmp/claude-0/s/258990248844/scratchpad/priv/datafordeler.key')  # nøglen ligger ALDRIG i repoet
t=load(N);key=open(KEYFIL).read().strip()
cor=t['inv']([[0,0],[W,0],[0,H],[W,H]])
cs=[ll2utm(LAT0+y/KY,LON0+x/KX) for x,y in cor]
m=25;bb=[min(c[0] for c in cs)-m,min(c[1] for c in cs)-m,max(c[0] for c in cs)+m,max(c[1] for c in cs)+m]
w=int(round((bb[2]-bb[0])/0.25));h=int(round((bb[3]-bb[1])/0.25));print('bb',[round(v) for v in bb],w,h)
fn=f'{UD}/h{N}_{YR}_025.jpg'
if not os.path.exists(fn):
    TW=1800;nx=-(-w//TW);ny=-(-h//TW);mos=np.zeros((h,w,3),np.uint8)
    for iy in range(ny):
        for ix in range(nx):
            px0,px1=ix*TW,min(w,(ix+1)*TW);py0,py1=iy*TW,min(h,(iy+1)*TW)
            tb=[bb[0]+px0*0.25,bb[3]-py1*0.25,bb[0]+px1*0.25,bb[3]-py0*0.25];tw=px1-px0;th=py1-py0
            url=f'https://wms.datafordeler.dk/GeoDanmarkOrto/orto_foraar/1.0.0/WMS?layers=geodanmark_{YR}_10cm&service=WMS&version=1.3.0&request=GetMap&styles=&crs=EPSG:25832&bbox={tb[0]},{tb[1]},{tb[2]},{tb[3]}&format=image/jpeg&width={tw}&height={th}&apikey={key}'
            tf=f'/tmp/t_{N}_{iy}_{ix}.jpg'
            for k in range(10):
                if k:__import__("time").sleep(4)
                r=subprocess.run(['curl','-s','-m','240','-o',tf,'-w','%{http_code}',url],capture_output=True,text=True)
                ti=cv2.imread(tf)
                if ti is not None and ti.shape[:2]==(th,tw):break
            assert ti is not None and ti.shape[:2]==(th,tw),('tile',iy,ix,r.stdout)
            mos[py0:py1,px0:px1]=ti
    cv2.imwrite(fn,mos,[cv2.IMWRITE_JPEG_QUALITY,95])
o=cv2.imread(fn);assert o is not None and o.shape[:2]==(h,w),(None if o is None else o.shape)
pts=[];loc=[]
for ox in (0,w//2,w-1):
    for oy in (0,h//2,h-1):
        la,lo=utm2ll(bb[0]+ox*0.25,bb[3]-oy*0.25);pts.append([ox,oy,1]);loc.append([(lo-LON0)*KX,(la-LAT0)*KY])
S=np.linalg.lstsq(np.array(pts,float),np.array(loc),rcond=None)[0].T;Si=np.linalg.inv(np.vstack([S,[0,0,1]]))
p=t['inv']([[0,0],[1,0],[0,1]]);Af=np.array([[p[1,0]-p[0,0],p[2,0]-p[0,0],p[0,0]],[p[1,1]-p[0,1],p[2,1]-p[0,1],p[0,1]],[0,0,1]])
k=1.5;M=(Si@Af@np.diag([1/k,1/k,1]))[:2];sz=(int(W*k),int(H*k))
fr=cv2.warpAffine(o,M,sz,flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP)
valid=cv2.warpAffine(np.full(o.shape[:2],255,np.uint8),M,sz,flags=cv2.INTER_NEAREST|cv2.WARP_INVERSE_MAP)
hole=cv2.dilate((valid<255).astype(np.uint8)*255,np.ones((9,9),np.uint8));print('ugyldig',round(float((valid<255).mean()),4))
if hole.any():
    sm=cv2.resize(fr,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA);hm=cv2.resize(hole,None,fx=.25,fy=.25,interpolation=cv2.INTER_NEAREST)
    inp=cv2.resize(cv2.inpaint(sm,hm,9,cv2.INPAINT_TELEA),sz,interpolation=cv2.INTER_CUBIC);fr=np.where(hole[...,None]>0,inp,fr)
out=f'{UD}/GolfStats-hul{N}-luftfoto-{YR}-til-chatgpt.jpg'
cv2.imwrite(out,fr,[cv2.IMWRITE_JPEG_QUALITY,95]);cv2.imwrite(f'{UD}/frame{N}_{YR}_s.jpg',cv2.resize(fr,(512,768),interpolation=cv2.INTER_AREA))
print('ok',out)
