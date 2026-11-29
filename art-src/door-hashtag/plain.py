# clear the floral motif out of the two panels beside the seal, leaving plain carved wood
import numpy as np, cv2, sys
from PIL import Image
src=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
out=src.copy()
rng=np.random.default_rng(7)
CREAM=np.array([209,192,163],np.float32)   # the door's plain cream, a shade deeper in the recess
for (x0,y0,x1,y1) in [(194,570,450,644),(576,569,836,644)]:
    pad=16
    X0,Y0,X1,Y1=x0-pad,y0-pad,x1+pad,y1+pad
    reg=src[Y0:Y1,X0:X1]
    H,W=reg.shape[:2]
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    # a recessed panel: a little shadow under the top edge and along the sides
    dy=np.clip((yy-pad)/18,0,1); dx=np.minimum(np.clip((xx-pad)/26,0,1),np.clip((W-pad-xx)/26,0,1))
    shade=0.93+0.07*(dy**0.6)*(0.6+0.4*dx)
    base=CREAM[None,None,:]*shade[...,None]
    n=rng.normal(0,1,(H,W)).astype(np.float32)
    n=cv2.GaussianBlur(n,(0,0),sigmaX=5,sigmaY=0.8); n=n/n.std()*4.2
    n2=cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),0.7); n2=n2/n2.std()*2.0
    field=base+(n+n2)[...,None]*np.array([1,0.96,0.9],np.float32)
    w=np.zeros((H,W),np.float32); w[pad:-pad,pad:-pad]=1
    w=cv2.GaussianBlur(w,(0,0),1.4)
    out[Y0:Y1,X0:X1]=reg*(1-w[...,None])+field*w[...,None]
Image.fromarray(np.clip(out,0,255).astype(np.uint8)).save(sys.argv[2])
