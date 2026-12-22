# Models the rotunda and dome of the Texas State Capitol, Austin, in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# Every height and radius below is in FEET, read off the measured drawings of the Historic American Buildings Survey
# (HABS TEX,227-AUST,13-, sheets 14, 18, 59, 66, 68 and 69, public domain). One global scale turns feet into metres.
# The long wings are left out: the rotunda, its passages, the south foyer and a stub of the block round it are modelled.
# Local axes: origin on the floor under the dome, +z is the real south front (the way in), y up.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin, atan2, hypot
TEX, OUT = sys.argv[-2], sys.argv[-1]
FT = .3048
