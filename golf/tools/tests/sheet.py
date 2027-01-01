import sys
from PIL import Image
# sheet.py out cols w h crop(l,t,r,b in 0..1) files...
out,cols,w,h,cr=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),[float(x) for x in sys.argv[5].split(',')]; fs=sys.argv[6:]
rows=-(-len(fs)//cols); S=Image.new('RGB',(cols*w,rows*h))
for i,f in enumerate(fs):
    im=Image.open(f'/home/claude/golftest/shots/{f}.png').convert('RGB'); W,H=im.size; im=im.crop((int(cr[0]*W),int(cr[1]*H),int(cr[2]*W),int(cr[3]*H))).resize((w,h),Image.LANCZOS); S.paste(im,((i%cols)*w,(i//cols)*h))
S.save(out)
