"""full_map.py AAR : henter hele banen som ét luftfoto (Datafordeler WMS, 0,25 m/px, tiles med retry, genoptager).
Skriver $GS_UD/hornbaek-samlet-AAR.jpg + hornbaek-samlet-AAR.json (UTM-udsnit, så kortet kan georefereres). Nøgle: DATAFORDELER_KEYFIL (aldrig i repoet)."""
import subprocess,sys,os,json,time,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from geo import ll2utm
from osmlib import *
YR=int(sys.argv[1]) if len(sys.argv)>1 else 2026;UD=os.environ.get('GS_UD','.');os.makedirs(f'{UD}/tiles{YR}',exist_ok=True)
key=open(os.environ.get('DATAFORDELER_KEYFIL','/tmp/claude-0/s/258990248844/scratchpad/priv/datafordeler.key')).read().strip()
xs=[];ys=[]
for n in range(1,19):
    for x,y in load_frame(n)['inv']([[0,0],[W,0],[0,H],[W,H]]):
        e,nn=ll2utm(LAT0+y/KY,LON0+x/KX);xs.append(e);ys.append(nn)
m=40;bb=[np.floor(min(xs)-m),np.floor(min(ys)-m),np.ceil(max(xs)+m),np.ceil(max(ys)+m)];R=0.25
w=int(round((bb[2]-bb[0])/R));h=int(round((bb[3]-bb[1])/R));TW=1500;nx=-(-w//TW);ny=-(-h//TW)
mos=np.zeros((h,w,3),np.uint8);fejl=[]
for iy in range(ny):
    for ix in range(nx):
        x0,x1=ix*TW,min(w,(ix+1)*TW);y0,y1=iy*TW,min(h,(iy+1)*TW);tw=x1-x0;th=y1-y0
        tb=[bb[0]+x0*R,bb[3]-y1*R,bb[0]+x1*R,bb[3]-y0*R];tf=f'{UD}/tiles{YR}/t_{iy}_{ix}.jpg'
        ti=cv2.imread(tf) if os.path.exists(tf) else None
        for k in range(12):
            if ti is not None and ti.shape[:2]==(th,tw):break
            if k:time.sleep(4)
            url=f'https://wms.datafordeler.dk/GeoDanmarkOrto/orto_foraar/1.0.0/WMS?layers=geodanmark_{YR}_10cm&service=WMS&version=1.3.0&request=GetMap&styles=&crs=EPSG:25832&bbox={tb[0]},{tb[1]},{tb[2]},{tb[3]}&format=image/jpeg&width={tw}&height={th}&apikey={key}'
            subprocess.run(['curl','-s','-m','240','-o',tf,url]);ti=cv2.imread(tf)
        if ti is None or ti.shape[:2]!=(th,tw):fejl.append((iy,ix));continue
        mos[y0:y1,x0:x1]=ti;print('tile',iy,ix,'ok',flush=True)
if fejl:print('MANGLER',fejl);sys.exit(1)
cv2.imwrite(f'{UD}/hornbaek-samlet-{YR}.jpg',mos,[cv2.IMWRITE_JPEG_QUALITY,93])
json.dump({'aar':YR,'crs':'EPSG:25832','bbox':bb,'m_per_px':R,'bredde':w,'hoejde':h},open(f'{UD}/hornbaek-samlet-{YR}.json','w'))
print('faerdig',w,h)
