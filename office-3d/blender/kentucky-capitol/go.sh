cd "$(dirname "$0")"; cat head.py helpers.py statues.py body.py tail.py > build.py
if [ "$1" != "-r" ]; then python3 build.py ../tex ../out 2>&1 | grep -E "Error|error|line |tri|saved|^ {4}" ; else shift; fi
half=$(( ($#+1)/2 )); A="${@:1:$half}"; B="${@:$((half+1))}"
(timeout 250 python3 render.py -- $A ../out/kentucky-capitol.blend ../out/r- 840 540 10 >/tmp/ra.log 2>&1 & [ -n "$B" ] && timeout 250 python3 render.py -- $B ../out/kentucky-capitol.blend ../out/r- 840 540 10 > /tmp/rb.log 2>&1 & wait)
python3 sheet.py "$@"
