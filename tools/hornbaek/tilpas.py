"""tilpas.py N ChatGPT-billede.png [reference.jpg] : tilpasser farver/lys (LAB-kvantiler + skyggeløft) til reference (default hul 1 i appen),
bygger zonekort fra banekort.json/OSM, måler kantpasning og laver overlay. Output i $GS_UD: NN_tilpasset.png, osm_NNz.png, osm_NNg.png, NN_overlay.jpg, NN_sidestilling.jpg"""
import sys,os,subprocess,numpy as np,cv2
HERE=os.path.dirname(os.path.abspath(__file__));UD=os.environ.get('GS_UD','.')
N=int(sys.argv[1]);src=sys.argv[2];ref=sys.argv[3] if len(sys.argv)>3 else '/home/claude/golfstats/guides/hornbaek/01.jpg'
subprocess.run([sys.executable,'-I',f'{HERE}/osm_z.py',str(N)],check=True,env={**os.environ,'GS_UD':UD})
r=cv2.imread(src);r=cv2.resize(r,(1024,1536),interpolation=cv2.INTER_AREA) if r.shape[:2]!=(1536,1024) else r
rf=cv2.imread(ref);lr=cv2.cvtColor(r,cv2.COLOR_BGR2LAB).astype(np.float32);lf=cv2.cvtColor(rf,cv2.COLOR_BGR2LAB).astype(np.float32)
k=[0.6,0.9,0.9];out=lr.copy()
for c in range(3):
    s=np.sort(lr[...,c].ravel());t=np.sort(lf[...,c].ravel());idx=np.linspace(0,len(t)-1,len(s)).astype(int)
    out[...,c]=lr[...,c]*(1-k[c])+np.interp(lr[...,c].ravel(),s,t[idx]).reshape(lr[...,c].shape)*k[c]
L=out[...,0];L+=0.5*np.clip(cv2.GaussianBlur(L,(0,0),25)-L,0,60)
res=cv2.cvtColor(np.clip(out,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR);cv2.imwrite(f'{UD}/{N:02d}_tilpasset.png',res)
hi=cv2.resize(np.load(f'{UD}/osm_{N:02d}_hi_z.npy'),(1024,1536),interpolation=cv2.INTER_NEAREST)
g=cv2.resize(np.load(f'{UD}/osm_{N:02d}_hi_g.npy'),(1024,1536),interpolation=cv2.INTER_NEAREST)
Lg=cv2.cvtColor(res,cv2.COLOR_BGR2GRAY).astype(np.float32);dark=((cv2.GaussianBlur(Lg,(0,0),4)-Lg)>10).astype(np.uint8);dist=cv2.distanceTransform(1-dark,cv2.DIST_L2,3)
for nm,v in(('fairway/green/tee',85),('bunker',170),('vand',255)):
    m=(hi==v).astype(np.uint8);e=m-cv2.erode(m,np.ones((3,3)));d=dist[e>0]
    if len(d):print(f'{nm}: {len(d)} kantpixels, inden for 3 px: {100*(d<=3).mean():.0f}%, inden for 6 px: {100*(d<=6).mean():.0f}%')
o=res.copy()
for v,c in((85,(0,0,255)),(170,(0,230,255)),(255,(255,120,0))):
    cs,_=cv2.findContours((hi==v).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);cv2.drawContours(o,cs,-1,c,2)
cs,_=cv2.findContours((g>0).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE);cv2.drawContours(o,cs,-1,(255,255,0),2)
cv2.imwrite(f'{UD}/{N:02d}_overlay.jpg',cv2.resize(o,(683,1024),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_JPEG_QUALITY,90])
cv2.imwrite(f'{UD}/{N:02d}_sidestilling.jpg',np.hstack([cv2.resize(r,(512,768),interpolation=cv2.INTER_AREA),cv2.resize(res,(512,768),interpolation=cv2.INTER_AREA)]),[cv2.IMWRITE_JPEG_QUALITY,90])
