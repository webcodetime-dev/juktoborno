import numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
a=np.asarray(Image.open('/tmp/logo.png').convert('RGB')).astype(np.float32)
H,W,_=a.shape
R,G,B=a[...,0],a[...,1],a[...,2]
lum=0.299*R+0.587*G+0.114*B
yy,xx=np.mgrid[0:H,0:W]
yel=(R>150)&(G>120)&(B<170)&(R-B>45)&(yy<870)
F=nd.binary_fill_holes(nd.binary_dilation(yel,iterations=2))
for y in range(700,870):
    xs=np.where(yel[y])[0]
    if len(xs): F[y,xs.min():xs.max()+1]=True
F=nd.binary_fill_holes(nd.binary_erosion(F,iterations=2)|yel)
lab,n=nd.label(F); F=lab==(1+int(np.argmax(nd.sum(F,lab,range(1,n+1)))))

clean=nd.binary_erosion(yel,iterations=3).astype(np.float32)
bg=np.zeros_like(a); filled=np.zeros((H,W),bool)
for s in (5,15,45,120):
    num=cv2.GaussianBlur(a*clean[...,None],(0,0),s); den=cv2.GaussianBlur(clean,(0,0),s)
    m=(den>0.03)&~filled
    bg[m]=(num/np.maximum(den,1e-4)[...,None])[m]; filled|=m
bgl=0.299*bg[...,0]+0.587*bg[...,1]+0.114*bg[...,2]

box=(xx>=440)&(xx<=775)&(yy>=588)&(yy<=866)
GL=856
# --- flag cloth: greenish/reddish
green=(G-R>9)&(G>12)
red=(R-G>40)&(R-B>40)&~yel
cloth=(green|red)&box&(yy<=800)
cloth=nd.binary_closing(cloth,iterations=3)
cloth=nd.binary_fill_holes(cloth)
lab,n=nd.label(cloth); cloth=lab==lab[690,590]
extra=box&(yy>=600)&(yy<=790)&(xx>=452)&(np.linalg.norm(a-np.array([240,215,85]),axis=-1)>90)&(lum<120)
extra&=nd.binary_dilation(cloth,iterations=14)&nd.binary_erosion(F,iterations=3)
cloth=nd.binary_fill_holes(cloth|extra)
cloth=nd.binary_fill_holes(nd.binary_closing(cloth,iterations=6))&(nd.binary_dilation(green|red|extra,iterations=2))
cloth=nd.binary_fill_holes(cloth)
# --- pole
p0=np.array([447.,596.]); p1=np.array([492.,GL]); d=p1-p0
t=((xx-p0[0])*d[0]+(yy-p0[1])*d[1])/(d@d)
dist=np.hypot(xx-(p0[0]+t*d[0]),yy-(p0[1]+t*d[1]))
diffbg=np.linalg.norm(a-bg,axis=-1)
pole=(dist<4.5)&(t>-0.02)&(t<=1.0)&((diffbg>60)|~F)&(lum<140)
# --- boy
boy=box&(xx>=474)&(xx<=540)&(yy>=740)&(yy<=GL)&(lum<110)&~cloth
lab,n=nd.label(boy); boy=lab==lab[800,507]
boy&=~pole
colext=np.zeros((H,W),bool)
for x in range(360,545):
    if lum[834,x]<80: colext[834:GL+1,x]=True
boy|=colext&(xx>=500)&(xx<=540)
pole|=colext&(xx>=484)&(xx<500)
hard=cloth|pole|boy
soft=nd.binary_dilation(hard,iterations=2)
# alpha
alpha=np.zeros((H,W),np.float32)
ins=soft&F
alpha[ins]=np.clip(diffbg[ins]/140,0,1)
alpha[hard&nd.binary_erosion(hard,iterations=1)]=1
out=soft&~F
# outside disc: cloth by mask (blurred), others dark→1
cm=cv2.GaussianBlur(cloth.astype(np.float32),(0,0),0.7)
alpha[out]=np.maximum(alpha[out],cm[out])
alpha[colext&(xx>=484)]=1
al=np.maximum(alpha,1e-3)[...,None]
col=np.where(F[...,None],(a-(1-al)*bg)/al,a)
col=np.clip(col,0,255)
def save(name,c,A):
    o=np.zeros((H,W,4),np.uint8); o[...,:3]=np.clip(c,0,255); o[...,3]=np.clip(A*255,0,255)
    Image.fromarray(o).save(f'/tmp/layers/{name}.png')
flagSel=nd.binary_dilation(cloth|pole,iterations=2)&~boy&~((yy>846)&~colext)
boySel=nd.binary_dilation(boy,iterations=1)&~(cloth|pole)&~((yy>846)&~colext)
save('flag',col,np.where(flagSel,alpha,0))
save('boy',col,np.where(boySel,alpha,0))
grpAny=(flagSel|boySel)&(alpha>0.03)

# --- tree
treeA=np.clip(1-lum/np.maximum(bgl,1),0,1)*F
treeA[grpAny]=0
trunk=colext&(xx<484)&~F
treeA[trunk]=1
edge=F&~nd.binary_erosion(F,iterations=3)
treeA[edge&(treeA<0.6)]=0
treeA[treeA<0.05]=0
lab,n=nd.label(treeA>0); sz=nd.sum(treeA>0,lab,range(1,n+1))
for i,v in enumerate(sz):
    if v<40: treeA[lab==i+1]=0
save('tree',np.zeros_like(a),treeA)

# --- sun (exact) and sun-fill (holes under the trunk foot / flag edge closed, used only while scaled up)
def sun_layer(F, name):
    nony=nd.binary_dilation(~yel&F,iterations=4)
    sunCol=np.where((yel&~nony)[...,None],a,bg)
    sunA=np.zeros((H,W),np.float32)
    inner=nd.binary_erosion(F,iterations=2); sunA[inner]=1
    band=F&~inner; sunA[band]=np.clip(lum[band]/np.maximum(bgl[band],1),0,1)
    near=nd.binary_dilation(F,iterations=2)&~F
    sunA[near]=np.clip((lum[near]/np.maximum(bgl[near],1)-0.15)/0.85,0,1)
    sunCol=np.where((sunA<1)[...,None],bg,sunCol)
    save(name,sunCol,sunA)
sun_layer(F,'sun')
ys_,xs_=np.where(F&(yy>780))
pts=np.stack([xs_,ys_],1).astype(np.int32)
hull=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(hull,cv2.convexHull(pts),1)
hull=hull.astype(bool)&(yy>780)
F2=F|hull|nd.binary_erosion(cloth,iterations=2)
F2|=nd.binary_closing(F2,iterations=10)&nd.binary_dilation(cloth,iterations=10)
F2=nd.binary_fill_holes(F2)
sun_layer(F2,'sunfill')

# --- text
tA=np.zeros((H,W),np.float32); txt=yy>=870
mx=a.max(-1); tA[txt]=np.clip((mx[txt]-12)/(200-12),0,1)
save('text',np.where(tA[...,None]>0,a/np.maximum(tA,1e-3)[...,None],0),tA)

ys,xs=np.where(F); cx,cy=xs.mean(),ys.mean()
bd=F&~nd.binary_erosion(F); by,bx=np.where(bd); r=np.hypot(bx-cx,by-cy)
print('centre %.4f %.4f  minr %.1f'%(cx/W,cy/H,r.min()))

# ---- running rig for the boy (see web/src/hero.tsx): upper body + two legs pivoting at the hips
# (run /tmp/layers/rig.py logic: cut legs below y=826, overlap from y=814, split at x=512.5)
import numpy as np
from PIL import Image
b=np.asarray(Image.open('/tmp/layers/boy.png')).copy()
H,W,_=b.shape
yy,xx=np.mgrid[0:H,0:W]
b[(xx>532)&(yy>838),3]=0   # stray ground-edge pixels
CUT=826; TOP=814; SPLIT=512.5
up=b.copy(); up[yy>=CUT,3]=0
la=b.copy(); la[(yy<TOP)|(xx>=SPLIT),3]=0
lb=b.copy(); lb[(yy<TOP)|(xx<SPLIT),3]=0
for n,im in [('boy',b),('boy-up',up),('leg-a',la),('leg-b',lb)]:
    Image.fromarray(im).save(f'/home/claude/juktoborno/web/src/assets/hero/{n}.webp','WEBP',quality=90,method=6,alpha_quality=100,lossless=False)
print('pivot A %.4f%% %.4f%%  B %.4f%% %.4f%%'%(505.5/W*100,818/H*100,518/W*100,818/H*100))
