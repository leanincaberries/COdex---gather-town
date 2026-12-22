import numpy as np, cv2
def eye(path,c,r0,r1,smooth=5):
    im=cv2.imread(path); lab=cv2.GaussianBlur(im,(0,0),smooth/2).astype(np.float32); H,W=im.shape[:2]; c=np.array(c,float)
    for it in range(8):
        P=[]
        for a in np.linspace(0,2*np.pi,360,endpoint=False):
            r=np.arange(r0,r1); x=c[0]+r*np.cos(a); y=c[1]+r*np.sin(a)
            if x.min()<2 or y.min()<2 or x.max()>W-3 or y.max()>H-3: continue
            v=lab[y.astype(int),x.astype(int)].mean(1); d=v[8:]-v[:-8]; k=np.argmax(d); P.append((x[k+4],y[k+4]))
        P=np.array(P,np.float32); e=cv2.fitEllipse(P)
        for _ in range(4):
            res=np.abs(np.hypot(*(P-e[0]).T)-np.mean(e[1])/2); e=cv2.fitEllipse(P[res<np.percentile(res,75)+1])
        c=np.array(e[0])
    return im,c,e
def unwrap(im,c,r0,r1,nr,na,ell=None):
    a=np.linspace(0,2*np.pi,na,endpoint=False); r=np.linspace(r0,r1,nr)
    mx=(c[0]+np.outer(r,np.cos(a))).astype(np.float32); my=(c[1]+np.outer(r,np.sin(a))).astype(np.float32)
    o=cv2.remap(im,mx,my,cv2.INTER_CUBIC,borderValue=(0,0,0)); m=(mx>1)&(my>1)&(mx<im.shape[1]-2)&(my<im.shape[0]-2); return o,m
if __name__=='__main__':
    for f,c,a,b,o in (('ref/art/apo.webp',(960,720),500,640,'pa'),('ref/up.webp',(724,480),135,185,'pu')):
        im,c,e=eye(f,c,a,b,5 if a>300 else 2); R=np.mean(e[1])/2; print(f,c,e,R)
        s,m=unwrap(im,c,R*.95,R*(2.12 if 'apo' in f else 4.6),700,4320); cv2.imwrite(o+'.jpg',s)
        g=s.mean(2)
        for lo in range(0,700,70):
            seg=g[lo:lo+70]; mm=m[lo:lo+70]
            if mm.all(1).sum()<30: 
                print(lo,'partial',mm.mean()); continue
            F=np.abs(np.fft.rfft(seg-seg.mean(1,keepdims=True),axis=1)).mean(0); print(lo,np.argsort(-F[4:300])[:6]+4)
