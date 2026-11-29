# carve the hashtag into the two plain panels: gilded letters sunk into the wood, lit from above
import numpy as np, cv2, sys
from PIL import Image
img=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
SP=sys.argv[3]
def shift(m,dy,dx=0):
    M=np.float32([[1,0,dx],[0,1,dy]]); return cv2.warpAffine(m,M,(m.shape[1],m.shape[0]),borderMode=cv2.BORDER_CONSTANT)
for key,(x0,y0) in {'l':(194,570),'r':(576,569)}.items():
    big=np.asarray(Image.open(f'{SP}/mask_{key}.png').convert('RGBA'))[...,3].astype(np.float32)/255
    S=4
    # work at 4x for clean edges, then bring the result down
    H,W=big.shape
    reg=cv2.resize(img[y0:y0+H//S,x0:x0+W//S],(W,H),interpolation=cv2.INTER_CUBIC)
    m=big
    yy=np.mgrid[0:H,0:W][0].astype(np.float32)
    # gold leaf in the cut: deeper at the top of each stroke, brighter where it catches light below
    top=np.array([122,82,30],np.float32); bot=np.array([198,152,70],np.float32)
    rows=np.where(m.max(1)>0.5)[0]; a,b=rows.min(),rows.max()
    t=np.clip((yy-a)/max(1,b-a),0,1)[...,None]
    gold=top*(1-t)+bot*t
    # the walls of the cut: shadow along the upper inside edge, a glint along the lower one
    wall_top=np.clip(m-shift(m,2.4*S/4*1.0*1.6),0,1)
    wall_bot=np.clip(m-shift(m,-1.6*S/4*1.6),0,1)
    wall_top=cv2.GaussianBlur(wall_top,(0,0),1.2); wall_bot=cv2.GaussianBlur(wall_bot,(0,0),1.2)
    letter=gold*(1-0.55*wall_top[...,None])+np.array([255,236,190],np.float32)*0.45*wall_bot[...,None]
    # a fine dark rim where the wood was cut, so the letters read against the cream
    rim=np.clip(cv2.GaussianBlur(m,(0,0),2.2)*1.6-m,0,1)
    wood=reg*(1-0.42*rim[...,None])
    out=wood*(1-m[...,None])+letter*m[...,None]
    small=cv2.resize(out,(W//S,H//S),interpolation=cv2.INTER_AREA)
    img[y0:y0+H//S,x0:x0+W//S]=small
Image.fromarray(np.clip(img,0,255).astype(np.uint8)).save(sys.argv[2])
