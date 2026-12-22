import sys
from PIL import Image
n=[k for k in sys.argv[1:] if k!='cmp'];o=Image.new('RGB',(1690,550*((len(n)+1)//2)))
for i,k in enumerate(n): o.paste(Image.open('../out/r-%s.png'%k).convert('RGB'),(i%2*850,i//2*550))
o.save('../out/r.png')
