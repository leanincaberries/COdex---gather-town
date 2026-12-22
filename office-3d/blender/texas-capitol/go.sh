cd ~/work/tx; P=~/work/v/bin/python; cat head.py helpers.py body.py tail.py > build.py; [ -z "$NB" ] && $P build.py tex out 2>&1 | grep -vE "INFO|^$" ; [ -z "$NB" ] && python3 slim.py out/texas-capitol.glb
half=$(( ($#+1)/2 )); A="${@:1:$half}"; B="${@:$((half+1))}"; S="${SZ:-840 540 12}"
$P render.py -- $A out/texas-capitol.blend out/r- $S >out/a.log 2>&1 & [ -n "$B" ] && $P render.py -- $B out/texas-capitol.blend out/r- $S > out/b.log 2>&1; wait
grep -h Error out/?.log; $P -c "
import sys
from PIL import Image
n=sys.argv[1:];im=[Image.open('out/r-%s.png'%k).convert('RGB') for k in n];w,h=im[0].size;o=Image.new('RGB',(w*2+10,(h+10)*((len(n)+1)//2)))
for i,k in enumerate(im): o.paste(k,(i%2*(w+10),i//2*(h+10)))
o.save('out/r.png')" "$@"
