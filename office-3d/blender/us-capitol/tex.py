import numpy as np, cv2, glob
from polar import eye, unwrap
rng=np.random.default_rng(4); L=lambda f:cv2.imread('ref/'+f); S=lambda n,im,q=88:(cv2.imwrite(f'tex/{n}.jpg',np.clip(im,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q]),print(n,im.shape))
# --- canopy fresco: straight-up photo, rim mirrored outward for places seen only from the side
im,c,e=eye('ref/art/apo.webp',(960,720),500,640,5); R=567.5; N=1792; K=1.17
y,x=np.mgrid[0:N,0:N].astype(np.float32); x=(x-N/2+.5)/(N/2)*K*R; y=(y-N/2+.5)/(N/2)*K*R; r=np.hypot(x,y); a=np.arctan2(y,x); lim=R*.985-6*0
teeth=lim-8; rr=np.where(r>teeth,2*teeth-r,r)
F=cv2.remap(im,(c[0]+rr*np.cos(a)).astype(np.float32),(c[1]+rr*np.sin(a)).astype(np.float32),cv2.INTER_CUBIC).astype(np.float32); B=cv2.GaussianBlur(F,(0,0),26)*.62; k=np.clip((r-teeth)/26,0,1)[...,None]; S('fresco',F*(1-k)+B*k,84)
# --- coffers: average the repeats
na=36*240; r0,r1=R*.985,R*2.1; nr=1400; s,m=unwrap(im,c,r0,r1,nr,na); s=s.reshape(nr,36,240,3).astype(np.float32); m=m.reshape(nr,36,240)
def pick(lo,hi,n=6):      # sharp mean of the best-covered repeats
    ok=[k for k in range(36) if m[lo:hi,k].all()]; T=s[lo:hi][:,ok]; mid=np.median(T,1); d=((T-mid[:,None])**2).mean((0,2,3)); T=T[:,np.argsort(d)[:n]]; print(len(ok)); return np.median(T,1)
row=lambda v:int((v/700*(2.12-.95)+.95-.985)/(2.1-.985)*nr)      # rows as read in pa.jpg
tone=lambda t:np.clip((t/255)**1.12*np.array([.93,.955,.965])*255,0,255)
b=pick(row(33),row(205),3); b=np.roll(b,0,1); S('eyeborder',tone(cv2.resize(np.tile(b,(1,2,1)),(960,700),interpolation=cv2.INTER_CUBIC)))
t=np.roll(pick(row(340),row(489),3),103,1); np.save('tile.npy',t)
S('coffer',tone(cv2.resize(t,(512,512),interpolation=cv2.INTER_CUBIC)))
# --- history frieze: nineteen scenes, five metres apiece on the average, three rows of an atlas
P=[]
for i in range(19):
    f=L(f'art/f{i:02d}.webp'); h,w=f.shape[:2]; y0,y1=int(h*.035),int(h*.955); x0,x1=int(w*.012),int(w*.978)
    if i==18: x1=int(w*.60)
    f=f[y0:y1,x0:x1]; g=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY).astype(np.float32); g=(g-g.mean())/g.std()*46+104; f=g[...,None]*np.array([.80,.92,1.0]); P.append(f)
H=336; asp=[p.shape[1]/p.shape[0] for p in P]; W=3*4096; sc=W/sum(a*H for a in asp); print('frieze squeeze',sc)
wd=[a*H*sc for a in asp]; cut=np.round(np.cumsum([0]+wd)).astype(int); strip=np.concatenate([cv2.resize(np.clip(p,0,255).astype(np.uint8),(cut[i+1]-cut[i],H),interpolation=cv2.INTER_AREA) for i,p in enumerate(P)],1)
S('history',np.concatenate([strip[:,k*4096:(k+1)*4096] for k in range(3)],0),74)
# --- paintings
names=['decl','burg','corn2','resig','miss','colu','pilg','poca']; A=np.zeros((2732,2048,3),np.uint8)
for i,n in enumerate(names):
    p=L(f'art/{n}.webp'); h,w=p.shape[:2]; p=p[int(h*.01):int(h*.985),int(w*.008):int(w*.992)]; A[i//2*683:(i//2+1)*683,i%2*1024:(i%2+1)*1024]=cv2.resize(p,(1024,683),interpolation=cv2.INTER_AREA)
S('paintings',A,80)
# --- carvings
def rect(f,q,w,h): return cv2.warpPerspective(L(f),cv2.getPerspectiveTransform(np.float32(q),np.float32([(0,0),(w,0),(w,h),(0,h)])),(w,h),flags=cv2.INTER_AREA)
reliefs=[rect('art/r1.webp',[(222,404),(1272,404),(1272,1475),(222,1475)],512,512),rect('art/r2.webp',[(198,376),(1288,376),(1288,1475),(198,1475)],512,512),rect('art/r3.webp',[(444,162),(1026,162),(1026,1850),(444,1850)],353,1024),rect('art/r4.webp',[(432,150),(1075,150),(1075,1850),(432,1850)],353,1024)]
A=np.zeros((1024,1218,3),np.uint8); A[:512,:512]=reliefs[0]; A[512:,:512]=reliefs[1]; A[:,512:865]=reliefs[2]; A[:,865:]=reliefs[3]; S('reliefs',A,80)
pan=[rect('art/p1.webp',[(284,625),(1637,622),(1637,1015),(284,1018)],1024,300),rect('art/p2.webp',[(290,610),(1620,608),(1618,985),(290,985)],1024,300),rect('art/p3.webp',[(284,615),(1637,612),(1637,990),(284,992)],1024,300),rect('art/p4.webp',[(297,614),(1643,610),(1640,985),(297,988)],1024,300)]
l,rr_=pan[1][:,:262],pan[1][:,-262:]; pan.append(cv2.resize(np.concatenate([l,rr_,l,rr_],1),(1024,300),interpolation=cv2.INTER_AREA))
S('panels',np.concatenate(pan,0),80)
# clock over the east door
S('clock',rect('art/r1.webp',[(590,1572),(892,1572),(892,1860),(590,1860)],256,256),88)
# --- sandstone: real blocks from the official photographs, laid in a running bond
src=[(L('art/r3.webp'),(10,60,330,1900)),(L('art/r3.webp'),(1130,60,1490,1900)),(L('art/r4.webp'),(10,60,340,1900)),(L('art/r4.webp'),(1155,60,1490,1900)),(L('art/r2.webp'),(1315,200,1490,1900)),(L('art/p1.webp'),(300,1100,1700,1270)),(L('art/p3.webp'),(300,1100,1700,1270))]
N=2048; C=12; h=N//C+1; T=np.zeros((N,N,3),np.float32); goal=np.array([176,196,208.])
for j in range(C):
    x=int(rng.integers(0,400)); x0=x
    while x<x0+N:
        w=min(int(rng.integers(330,680)),x0+N-x); 
        if x0+N-x-w<200: w=x0+N-x
        im0,(a,b,c1,d)=src[rng.integers(len(src))]; pw,ph=min(c1-a-2,300),76; px=int(rng.integers(a,c1-pw)); py=int(rng.integers(b,d-ph)); p=cv2.GaussianBlur(im0[py:py+ph,px:px+pw],(0,0),.8)
        p=cv2.resize(p,(w,h),interpolation=cv2.INTER_CUBIC).astype(np.float32); m0=p.mean((0,1)); p=(p-m0)*.8+goal*.55+(m0*(goal.mean()/m0.mean()))*.45+rng.normal(0,7)
        if rng.random()<.5: p=p[:,::-1]
        p[:3]*=.80; p[:,:3]*=.82; p[3:5]*=1.05
        ix=np.arange(x,x+w)%N; y0=j*N//C; hh=min(h,N-y0); T[y0:y0+hh][:,ix]=p[:hh]; x+=w
S('sandstone',cv2.resize(T,(1536,1536),interpolation=cv2.INTER_AREA),78)
# plain painted-iron cream and one sandstone without joints for mouldings
f=rng.normal(0,1,(256,256,3)).astype(np.float32); f=cv2.GaussianBlur(f,(0,0),6)*18
S('stone',cv2.GaussianBlur(cv2.resize(L('art/p1.webp')[1110:1190,320:560],(256,256)),(0,0),1).astype(np.float32)*.35+goal*.65)
# --- floor: quarter of the Rotunda, rings of waxed sandstone round the white marble slab
N=2048; y,x=np.mgrid[0:N,0:N].astype(np.float32); X=x/N*14.8; Y=(N-1-y)/N*14.8; r=np.hypot(X,Y); a=np.arctan2(X,Y); base=np.zeros((N,N,3),np.float32); nz=cv2.GaussianBlur(rng.normal(0,1,(N,N)).astype(np.float32),(0,0),2)*7+cv2.resize(cv2.GaussianBlur(rng.normal(0,1,(256,256)).astype(np.float32),(0,0),6),(N,N))*70
rings=[0,.62,1.35,2.35,3.4,4.45,5.5,6.6,7.7,8.8,9.9,11.0,12.1,13.2,14.8]
for i in range(len(rings)-1):
    m=(r>=rings[i])&(r<rings[i+1]); mid=(rings[i]+rings[i+1])/2; n=1 if i==0 else max(2,round(mid*np.pi/2/1.75)); off=.5*(i%2); s=np.floor(a/(np.pi/2)*n+off).astype(int)
    for k in range(-1,n+2):
        q=m&(s==k); 
        if not q.any(): continue
        g=rng.random(); col=np.array([206,216,222]) if i==0 else (np.array([92,103,106]) if g<.13 and i>2 else np.array([104,136,160])*(.88+.24*rng.random())*(1+rng.normal(0,.018,3))); base[q]=col
    if i: e=np.abs((a/(np.pi/2)*n+off)%1); e=np.minimum(e,1-e)/n*(np.pi/2)*r; base[m&(e<.012)]*=.5
    base[np.abs(r-rings[i])<.012]*=.5
S('floor',cv2.resize(base+nz[...,None]*.6,(1536,1536),interpolation=cv2.INTER_AREA),78)
# --- small repeating mouldings
S('flower',(lambda q:np.clip((q.astype(np.float32)/255)**.85*np.array([214,232,244.])*1.03,0,255))(rect('c2.png',[(506,347),(630,378),(629,494),(503,466)],256,256)))
g=cv2.cvtColor(cv2.imread('/root/stp/tex/egg.jpg'),cv2.COLOR_BGR2GRAY).astype(np.float32); g=(g-g.mean())/g.std()*30+186; S('egg',cv2.resize(g,(512,64))[...,None]*np.array([.90,.955,1.0]))
g=cv2.cvtColor(cv2.imread('/root/stp/tex/capwhite.jpg'),cv2.COLOR_BGR2GRAY).astype(np.float32); S('cap',g[...,None]*np.array([.86,.92,.97]))
key=np.zeros((64,128),np.float32)
K=["################","#..............#","#.###########..#","#.#.........#..#","#.#.#######.#..#","#.#.#.....#.#..#","#.#.#..####.#..#","###.#.......####"]
for j,l in enumerate(K):
    for i,ch in enumerate(l): key[j*8:(j+1)*8,i*8:(i+1)*8]=ch=='#'
sh=np.roll(cv2.GaussianBlur(key,(0,0),1.5),(2,2),(0,1)); lit=150+key*70-np.clip(sh-key,0,1)*70
S('key',np.tile(lit,(1,4))[...,None]*np.array([.86,.92,.97])); S('keygold',np.tile(lit,(1,4))[...,None]*np.array([.25,.62,.93]))
# --- windows: small panes and daylight
w=np.zeros((512,256,3),np.float32); w[:]=np.linspace(255,215,512)[:,None,None]*np.array([1,.965,.90]); 
for k in range(0,5): w[:,max(0,k*64-4):k*64+4]=(120,135,140)
for k in range(0,9): w[max(0,k*64-3):k*64+3]=(120,135,140)
S('window',w)
import shutil
for n in ('wood','desktop','green'): shutil.copy(f'/root/stp/tex/{n}.jpg','tex/')
