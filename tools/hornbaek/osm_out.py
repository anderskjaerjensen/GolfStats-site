"""osm_out.py N [aar] [--kladder] : luftfoto til hul N (fra frame_n2.py) med OpenStreetMap-zoner + vores rettelser tegnet på.
Rød=fairway, cyan=green, gul=bunker, magenta=tee, blå=vand. Output: $GS_UD/GolfStats-hulNN-luftfoto-AAR-med-osm-zoner.png"""
import sys,os,numpy as np,cv2
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from osmlib import *
a=[x for x in sys.argv[1:] if not x.startswith('--')];N=int(a[0]);YR=a[1] if len(a)>1 else '2026';KL='--kladder' in sys.argv
UD=os.environ.get('GS_UD','.');Ai=frame_affine(N)
img=cv2.imread(f'{UD}/GolfStats-hul{N}-luftfoto-{YR}-til-chatgpt.jpg');img=cv2.resize(img,(W,H),interpolation=cv2.INTER_AREA)
col={'fairway':(0,0,255),'green':(255,255,0),'bunker':(0,230,255),'tee':(255,0,255),'water':(255,120,0),'water_hazard':(255,120,0)}
def px(c):q=Ai@np.array([*ll2m(c),1]);return q[:2]
o=img.copy()
for f in load_osm(KL)['features']:
    g=f['geometry'];p=f['properties'];kd=p.get('golf') or p.get('natural')
    if g['type']=='Polygon' and kd in col:
        P=np.array([px(c) for c in g['coordinates'][0]])
        if P[:,0].max()<0 or P[:,0].min()>W or P[:,1].max()<0 or P[:,1].min()>H:continue
        cv2.polylines(o,[np.round(P*16).astype(np.int32)],True,col[kd],2,cv2.LINE_AA,shift=4)
out=f'{UD}/GolfStats-hul{N:02d}-luftfoto-{YR}-med-osm-zoner.png';cv2.imwrite(out,o);print(out)
