# Models the Rotunda and dome of the United States Capitol in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# From the Architect of the Capitol's figures: Rotunda 96 ft across, 180 ft from the floor to the top of the canopy, sandstone walls
# 48 ft, history frieze 58 ft up, first gallery 85 ft up, canopy 65 ft across and 20 ft deep, 36 windows, 36 columns outside, 135 ft across,
# 288 ft to the top of Freedom. Levels between those were read off the official photograph taken straight up from the floor.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin
TEX, OUT = sys.argv[-2], sys.argv[-1]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)

