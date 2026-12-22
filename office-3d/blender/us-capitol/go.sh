cd /root/cap; cat head.py helpers.py body.py tail.py > build.py; python3 build.py tex out 2>&1 | grep -E "Error|error|line |triang|saved|^R|slim|sculpt" 
half=$(( ($#+1)/2 )); A="${@:1:$half}"; B="${@:$((half+1))}"
(timeout 170 python3 render.py -- $A out/us-capitol.blend out/r- 840 540 10 >/dev/null 2>&1 & [ -n "$B" ] && timeout 170 python3 render.py -- $B out/us-capitol.blend out/r- 840 540 10 > /dev/null 2>&1 & wait)
python3 -c "
import sys
from PIL import Image
n=sys.argv[1:];o=Image.new('RGB',(1690,550*((len(n)+1)//2)))
for i,k in enumerate(n): o.paste(Image.open('out/r-%s.png'%k).convert('RGB'),(i%2*850,i//2*550))
o.save('out/r.png')" "$@"
