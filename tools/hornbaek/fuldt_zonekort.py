"""fuldt_zonekort.py [AAR] : tegner de aktuelle zoner (banekort.json, ellers OSM+osm_rettelser.json) oven paa det
samlede luftfoto hornbaek-samlet-AAR.jpg. Skriver $GS_UD/hornbaek-zoner-AAR.jpg. Ingen netvaerk, ingen noegle."""
import sys,os,json,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from geo import ll2utm
from osmlib import load_osm,load_frame,m2ll,KINDS
YR=int(sys.argv[1]) if len(sys.argv)>1 else 2026
IN=os.environ.get('GS_IND','/home/claude/work/full');UD=os.environ.get('GS_UD','.')
SC=float(os.environ.get('GS_SKALA','0.5'))
meta=json.load(open(f'{IN}/hornbaek-samlet-{YR}.json'));bb=meta['bbox'];R=meta['m_per_px']
img=cv2.imread(f'{IN}/hornbaek-samlet-{YR}.jpg')
img=cv2.resize(img,(int(img.shape[1]*SC),int(img.shape[0]*SC)),interpolation=cv2.INTER_AREA)
H,W=img.shape[:2];r=R/SC
def px(c):
    e,n=ll2utm(c[1],c[0]);return [(e-bb[0])/r,(bb[3]-n)/r]
FARVE={'fairway':(110,200,110),'green':(140,255,230),'tee':(230,200,120),'bunker':(60,200,255),'water':(255,150,60)}
d=load_osm()
lag=img.copy();kant=[]
for f in d['features']:
    if f['geometry']['type']!='Polygon':continue
    k=f['properties'].get('golf') or f['properties'].get('natural')
    if k not in KINDS:continue
    if k=='water_hazard':k='water'
    cs=f['geometry']['coordinates']
    ys=[np.array([px(c) for c in ring]).round().astype(np.int32) for ring in cs]
    cv2.fillPoly(lag,[ys[0]],FARVE[k])
    for hul in ys[1:]:cv2.fillPoly(lag,[hul],(0,0,0))
    kant.append((ys,FARVE[k],k))
cv2.addWeighted(lag,0.32,img,0.68,0,img)
for ys,c,k in kant:
    cv2.polylines(img,ys,True,c,max(1,int((3 if k=='green' else 2)*SC*2)),cv2.LINE_AA)
# hulnumre ved greens
for n in range(1,19):
    g=json.load(open(f'{HERE}/data/h{n:02d}.json'))['green']
    c=np.array(g,float).mean(0);p=px(m2ll(c[0],c[1]))
    s=max(.75,1.15*SC);t=str(n);(tw,th),_=cv2.getTextSize(t,cv2.FONT_HERSHEY_SIMPLEX,s,int(3*s))
    o=(int(p[0]),int(p[1]-th*3.4))
    cv2.circle(img,o,int(th*1.25),(28,28,28),-1,cv2.LINE_AA)
    cv2.circle(img,o,int(th*1.25),(140,255,230),max(1,int(1.4*s)),cv2.LINE_AA)
    cv2.putText(img,t,(o[0]-tw//2,o[1]+th//2),cv2.FONT_HERSHEY_SIMPLEX,s,(255,255,255),max(1,int(2*s)),cv2.LINE_AA)
# forklaring + kreditering
y=int(28*SC*2);x=int(28*SC*2);fs=max(.5,.9*SC*2)
for nm,k in [('Fairway','fairway'),('Green','green'),('Tee','tee'),('Bunker','bunker'),('Vand','water')]:
    cv2.rectangle(img,(x,y-int(18*fs)),(x+int(34*fs),y+int(6*fs)),FARVE[k],-1)
    cv2.putText(img,nm,(x+int(46*fs),y),cv2.FONT_HERSHEY_SIMPLEX,fs,(255,255,255),max(1,int(2*fs)),cv2.LINE_AA)
    y+=int(40*fs)
kred='Luftfoto: GeoDanmark ortofoto '+str(YR)+' (Datafordeler) - Zoner: (c) OpenStreetMap-bidragydere (ODbL) + egne rettelser'
cv2.putText(img,kred,(x,H-int(20*fs)),cv2.FONT_HERSHEY_SIMPLEX,fs*.72,(255,255,255),max(1,int(1.4*fs)),cv2.LINE_AA)
os.makedirs(UD,exist_ok=True)
cv2.imwrite(f'{UD}/hornbaek-zoner-{YR}.jpg',img,[cv2.IMWRITE_JPEG_QUALITY,88])
print('faerdig',W,H,len(kant),'zoner')
