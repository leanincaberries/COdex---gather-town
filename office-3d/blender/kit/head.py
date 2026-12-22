# Models the crossing and dome of St. Peter's Basilica, Rome, in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# From published measurements: dome 41.5 m across inside, 117.57 m from floor to the vault of the lantern, 136.57 m to the
# top of the cross, 16 ribs and 16 windows, medallions 8.5 m, baldachin 28.74 m. Heights in the drum were read off the dome
# photograph. The arms are shortened and three are closed with apses; the fourth opens to the hallway.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin
TEX, OUT = sys.argv[-2], sys.argv[-1]

