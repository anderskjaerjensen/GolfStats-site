"""Fælles hjælpefunktioner til Hornbæk-luftfoto/zone-værktøjerne.
Alle manuelle rettelser ligger i osm_rettelser.json og lægges automatisk på OpenStreetMap-data."""
import json,os,sys,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__));DATA=os.path.join(HERE,'data')
LAT0,LON0=56.0456,12.4363;KX=111320*np.cos(np.radians(LAT0));KY=110574;W,H=1024,1536
def ll2m(c):return ((c[0]-LON0)*KX,(c[1]-LAT0)*KY)
def m2ll(x,y):return [LON0+x/KX,LAT0+y/KY]
def load_frame(n):
    """Hul-ramme (samme som appen): inv(app-px)->lokale meter, px(meter)->app-px."""
    import math
    D=json.load(open(f'{DATA}/h{n:02d}.json'));X=json.load(open(f'{DATA}/h{n:02d}_extra.json'))
    L=np.array(D['line'])
    def dseg(p,a,b):
        d=b-a;t=max(0,min(1,np.dot(p-a,d)/np.dot(d,d)));return np.hypot(*(p-(a+t*d)))
    dline=lambda p:min(dseg(p,a,b) for a,b in zip(L[:-1],L[1:]))
    water=[np.array(w) for w in X['water'] if min(dline(np.array(p)) for p in w)<40]
    cen=lambda r:np.mean(np.array(r),0)
    T0=L[0];GC=cen(D['green']);ang=math.pi/2-math.atan2(GC[1]-T0[1],GC[0]-T0[0])
    R=np.array([[math.cos(ang),-math.sin(ang)],[math.sin(ang),math.cos(ang)]]);rot=lambda P:np.array(P)@R.T
    allp=np.vstack([rot(r) for r in [D['fairway'],D['green'],*D['bunker'],*D['tee'],*water,D['line']]])
    bx=(allp[:,0].min()-32,allp[:,0].max()+32);by=(allp[:,1].min()-34,allp[:,1].max()+34)
    s=min((W-90)/(bx[1]-bx[0]),(H-110)/(by[1]-by[0]));cx=(bx[0]+bx[1])/2;cy=(by[0]+by[1])/2
    def px(p):
        q=rot(np.array(p,float).reshape(-1,2));return np.stack([W/2+(q[:,0]-cx)*s,H/2-(q[:,1]-cy)*s],1)
    def inv(P):
        P=np.array(P,float).reshape(-1,2);q=np.stack([(P[:,0]-W/2)/s+cx,-(P[:,1]-H/2)/s+cy],1);return q@R
    return dict(px=px,inv=inv,s=s)
def frame_affine(n):
    """app-px -> lokale meter er affin; returnér (A_inv) der tager (øst,nord,1) -> app-px"""
    t=load_frame(n);p=t['inv']([[0,0],[1,0],[0,1]])
    Af=np.array([[p[1,0]-p[0,0],p[2,0]-p[0,0],p[0,0]],[p[1,1]-p[0,1],p[2,1]-p[0,1],p[0,1]],[0,0,1]]);return np.linalg.inv(Af)
KINDS={'fairway','green','bunker','tee','water','water_hazard'}
def load_osm(med_kladder=False):
    """Zoner til værktøjerne. Findes banekort.json (hentet fra Banekort-editoren i admin), bruges den (alle former,
    stier/linjer tages fra OSM). Ellers OpenStreetMap + osm_rettelser.json. med_kladder=True medtager også kladder."""
    bk=f'{HERE}/banekort.json'
    if os.path.exists(bk):
        doc=json.load(open(bk));d=json.load(open(f'{DATA}/hornbaek-osm.geojson'))
        d['features']=[f for f in d['features'] if not(f['geometry']['type']=='Polygon' and (f['properties'].get('golf') or f['properties'].get('natural')) in KINDS)]
        for s in doc['shapes']:
            if s.get('st')=='kladde' and not med_kladder:continue
            pr={'natural':'water'} if s['t']=='water' else {'golf':s['t']}
            d['features'].append({'type':'Feature','id':s['id'],'properties':pr,'geometry':{'type':'Polygon','coordinates':[s['ll']+[s['ll'][0]]]}})
        return d
    d=json.load(open(f'{DATA}/hornbaek-osm.geojson'));r=json.load(open(f'{HERE}/osm_rettelser.json'))
    ex={e['osm'] for e in r.get('fjern',[])}
    d['features']=[f for f in d['features'] if f.get('id') not in ex]
    for a in r.get('tilfoej',[]):
        if a.get('godkendt') or med_kladder:
            d['features'].append({'type':'Feature','id':'rettelse/'+a['id'],'properties':{'golf':a['type'],'rettelse':a['note']},
                'geometry':{'type':'Polygon','coordinates':[a['polygon']]}})
    return d
