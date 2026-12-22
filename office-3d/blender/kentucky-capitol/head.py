# Models the rotunda and dome of the Kentucky State Capitol, Frankfort, in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# Published (Kentucky's New State Capitol, 1910): rotunda 57 ft across, dome 212 ft from terrace to the top of the lantern, block
# 80 ft high, pediment 74 ft wide, portico columns 27 ft 10 in. Nave columns about 26 ft (state's own history). The other heights
# were worked out from photographs. The naves are cut short after two bays, and the office wings are left out.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin
TEX, OUT = sys.argv[-2], sys.argv[-1]

