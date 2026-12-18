"""dhm_full.py LAG [m/px] : henter Danmarks Højdemodel som billede for hele banen (Datafordeler WMS, samme udsnit som luftfotoet).
LAG fx dhm_terraen_skyggekort, dhm_kurve_0_5_m. Skriver $GS_UD/hornbaek-LAG.png. Nøgle: DATAFORDELER_KEYFIL (aldrig i repoet).
Kreditering: Indeholder data fra Styrelsen for Dataforsyning og Infrastruktur, Danmarks Højdemodel."""
import subprocess,sys,os,json,time,numpy as np,cv2
LAG=sys.argv[1];R=float(sys.argv[2]) if len(sys.argv)>2 else 0.4;UD=os.environ.get('GS_UD','.');os.makedirs(f'{UD}/dhm_{LAG}',exist_ok=True)
key=open(os.environ.get('DATAFORDELER_KEYFIL','/tmp/claude-0/s/258990248844/scratchpad/priv/datafordeler.key')).read().strip()
bb=[713627,6215954,714786,6217733]   # samme udsnit som full_map.py (luftfoto)
w=int(round((bb[2]-bb[0])/R));h=int(round((bb[3]-bb[1])/R));TW=1500;nx=-(-w//TW);ny=-(-h//TW)
mos=np.zeros((h,w,3),np.uint8);fejl=[]
for iy in range(ny):
    for ix in range(nx):
        x0,x1=ix*TW,min(w,(ix+1)*TW);y0,y1=iy*TW,min(h,(iy+1)*TW);tw,th=x1-x0,y1-y0
        tb=[bb[0]+x0*R,bb[3]-y1*R,bb[0]+x1*R,bb[3]-y0*R];tf=f'{UD}/dhm_{LAG}/t_{iy}_{ix}.png';ti=cv2.imread(tf) if os.path.exists(tf) else None
        for k in range(10):
            if ti is not None and ti.shape[:2]==(th,tw):break
            if k:time.sleep(4)
            url=f'https://wms.datafordeler.dk/DHMNedboer/dhm/1.0.0/WMS?apikey={key}&SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&BBOX={tb[0]},{tb[1]},{tb[2]},{tb[3]}&CRS=EPSG:25832&WIDTH={tw}&HEIGHT={th}&STYLES=&FORMAT=image/png&Layers={LAG}'
            subprocess.run(['curl','-s','-m','240','-o',tf,url]);ti=cv2.imread(tf)
        if ti is None or ti.shape[:2]!=(th,tw):fejl.append((iy,ix));continue
        mos[y0:y1,x0:x1]=ti;print('tile',iy,ix,'ok',flush=True)
if fejl:print('MANGLER',fejl);sys.exit(1)
cv2.imwrite(f'{UD}/hornbaek-{LAG}.png',mos);json.dump({'lag':LAG,'bbox':bb,'m_per_px':R,'bredde':w,'hoejde':h},open(f'{UD}/hornbaek-{LAG}.json','w'));print('faerdig',w,h)
