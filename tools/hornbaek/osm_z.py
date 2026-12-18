"""osm_z.py N [--kladder] : zonekort (256x384 NNz.png + NNg.png) fra OpenStreetMap + osm_rettelser.json. Output i $GS_UD."""
import sys,os,numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from osmlib import *
a=[x for x in sys.argv[1:] if not x.startswith('--')];N=int(a[0]);KL='--kladder' in sys.argv;UD=os.environ.get('GS_UD','.')
Ai=frame_affine(N);S=4;w,h=256*S,384*S;sc=w/W
def px(c):
    q=Ai@np.array([*ll2m(c),1]);return [q[0]*sc,q[1]*sc]
d=load_osm(KL)
z=np.zeros((h,w),np.uint8);g=np.zeros((h,w),np.uint8)
def polys(kinds):
    for f in d['features']:
        pr=f['properties'];k=pr.get('golf') or pr.get('natural')
        if f['geometry']['type']=='Polygon' and k in kinds:yield k,f['geometry']['coordinates']
def fill(m,cs,v):
    cv2.fillPoly(m,[np.array([px(c) for c in cs[0]]).round().astype(np.int32)],v)
    for hole in cs[1:]:cv2.fillPoly(m,[np.array([px(c) for c in hole]).round().astype(np.int32)],0)
for k,cs in polys({'fairway','tee','green'}):fill(z,cs,85)
for f in d['features']:
    if f['geometry']['type']=='LineString' and f['properties'].get('golf')=='path':
        P=np.array([px(c) for c in f['geometry']['coordinates']]).round().astype(np.int32);cv2.polylines(z,[P],False,42,int(2.2*S))
for k,cs in polys({'bunker'}):fill(z,cs,170)
for k,cs in polys({'water','water_hazard'}):fill(z,cs,255)
for k,cs in polys({'green'}):fill(g,cs,255)
np.save(f'{UD}/osm_{N:02d}_hi_z.npy',z);np.save(f'{UD}/osm_{N:02d}_hi_g.npy',g)
zs=cv2.resize(z,(256,384),interpolation=cv2.INTER_NEAREST);gs=cv2.resize(g,(256,384),interpolation=cv2.INTER_NEAREST)
cv2.imwrite(f'{UD}/osm_{N:02d}z.png',zs);cv2.imwrite(f'{UD}/osm_{N:02d}g.png',gs);print('zonekort skrevet',N)
