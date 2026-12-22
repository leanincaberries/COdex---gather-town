# Models the desks that show rank in every space: the head's desk on its dais, a team lead's desk on a low plinth, a team
# member's desk, and the chair at the head of a conference table. Metres; the origin is on the floor under the middle of the
# desk; the person sits on the +z side and looks toward -z.   Run:  sh go.sh /some/output/folder
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin
TEX, OUT = sys.argv[-2], sys.argv[-1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)

