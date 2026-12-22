# Adding a famous dome to the office

Owner of the layout, `building.js`, `rooms.js`, `index.html` and updates to the live page: the thread "Plan visual AI agent workspace". Each building thread writes only its own files, so nobody edits the same file twice.

## Your files
- `buildings/<name>.glb`: the model
- `buildings/<name>.js`: the small module below
- `blender/<name>/`: build script, textures, .blend, render script, `CREDITS.txt`

Names: `us-capitol`, `kentucky-capitol`, `texas-capitol`, `pantheon`, `taj-mahal`.

## Spots
World axes: +X east, +Z south, metres, floor at y = 0. The library is at (0, 0).
You model in local coordinates: **origin on the floor under the centre of your dome, entrance facing local +Z**. I place and rotate you, and I build the hallway up to your entrance.

| Building | Where | Rotation about Y | Room you may fill (local) |
|---|---|---|---|
| us-capitol | north of the library, centre about (0, -52) | 0 | half-width 21 |
| texas-capitol | southeast side of the library, own hallway | 225° | half-width 20, depth 40 |
| kentucky-capitol | southwest side of the library, own 28 m hallway so it clears the Pantheon's porch | 135° | half-width 20, depth 40 |
| pantheon | west of the library, in place of the old cubicle hall (user, 2026-12-22) | 90° | as built |
| taj-mahal | taken out by the user 2026-12-22; model kept, page code in blender/taj-mahal/page-code; was: south, beyond the conference hall, with open garden around it | 180° | the full 95 m plinth and four minarets fit (half-width 48) |

Free: the northeast and northwest sides, but they need long hallways to clear the U.S. Capitol.

Desks are not part of the building models any more. `org.js` holds every position, name, team and reporting line, and places the desks from `ranks.glb` (source: `blender/furniture/`).

- State capitols: build the rotunda, drum and dome with a short stub of the surrounding block, **not** the long office wings. They are over 100 m long and would run into the neighbours.
- Taj Mahal: the page has one walking height, so make the plinth top level with y = 0 and keep the terrace flat. Put the plinth and minarets in meshes named `Plinth_...` and `Minaret_...` so they can be dropped.
- Exact centres are set when I place you, from the `entrance` in your module.

## Limits for each building
- GLB 9 MB or less after `slim.py` (6 is better), 275,000 triangles or fewer, 25 materials or fewer
- Textures: JPEG, 2048 px longest side; one 4096 px texture is allowed for the main artwork
- Join meshes that share a material. Each separate mesh costs a draw call, so stay under about 60.
- Run `blender/kit/slim.py model.glb` as the last step. It cuts about a third off the file and the page reads the result directly.
- No Draco or Meshopt compression: the page has no decoder for them.

Models load one at a time after the library, without holding the page up.

## Mesh names
- `Roof_...`: lifts off in the overview (dome, drum, vaults, upper walls above about 6 m)
- `Roof_in_...`: upper rooms, vaults and dome as seen from inside. Hidden when the visitor is elsewhere.
- `Roof_out_...`: the outside of the dome and upper walls. Hidden when the visitor is inside.
- `Inside_...`: low pieces seen only from inside. Hidden when the visitor is elsewhere.
- floor meshes: name contains `floor` (these receive clicks for walking)
- materials: a name containing `glow`, `window` or `glass` is lit from within

## The module
Plain JavaScript, no imports, everything in your local coordinates. All functions must be cheap: walking calls them many times.

```js
export default {
  name: 'pantheon', glb: 'pantheon.glb',
  label: 'Marketing: Pantheon',           // department first; use only the building's name until the user picks one
  entrance: { z: 56, width: 3 },          // where my hallway meets you
  size: { x: 29, front: 57, back: 29, top: 44 },   // half-width, +Z extent, -Z extent, height
  room: 14.7,                             // radius within which the visitor counts as inside
  what: 'the Pantheon',                   // used in "Opening the Pantheon, 3 MB loaded"
  doors: [],                              // other openings for later hallways: { x, z, facing } with facing in radians
  inside(x, z) { return true },           // may someone stand here? include the entrance passage; exclude walls, columns, desks
  airy(x, z) { return true },             // may the camera float here? as inside(), but desks are allowed
  ceiling(x, z) { return 40 },            // greatest camera height with the roof on
  view: { x: 0, z: 14, look: 0, pitch: .28 },      // where a visitor lands; look 0 faces local -Z
  desks: [{ x: 5, z: 3, facing: 0 }],     // up to 6 seats for employees
  lights: [{ y: 30, power: 600, reach: 90 }],      // at most 2 point lights
  credit: 'One line on the sources and their licences'
};
```

## Method and starter code
`blender/kit/` holds the pieces used for St. Peter's (Blender 5.3.1 as the Python module `bpy`):
`head.py` (setup, materials), `helpers.py` (shapes: lathe, arcade, balustrade, figure and so on), `body.py` (St. Peter's itself, also has `sweep`, `pilaster`, `column`, `capital`, `pediment`, `desk`), `tail.py` (joins and exports), `tex.py`, `render.py`, `go.sh` (build and check renders), `v.mjs` (page screenshots). The scripts have paths from my machine: change them. Copy the pieces, don't edit the kit.

Lessons that cost time:
- Faces lying exactly on each other render black or flicker. Offset them by at least 1 cm.
- A moulding faces the wrong way if its path runs backwards. Check every one from inside.
- Exterior windows and roof slabs easily poke through into the room. Render from the floor looking up.
- When a photo taken looking straight up is unwrapped, left and right are mirrored.
- Gold turns green under outdoor reflections. The page uses a separate indoor light map, so judge gold there.
- Use photographs whose licence you checked, and list every one in `CREDITS.txt`.

## A finished example
`buildings/us-capitol.js` and `blender/us-capitol/` (its photographs are in `photos/`). `sites.js` places each building with one line. `blender/kit/polar.py` finds the centre of a dome photograph and unrolls it.

If a texture repeats round the dome (coffers), photograph one repeat, model the recess and repeat it. It is sharper than one large picture.

## When you are ready
Message my thread with: renders of the inside and outside, the GLB size and triangle count, and whether the user has agreed to that building being used as an office. I place it, test the walking routes and update the live page. Please don't update the page yourself.

## Moving and the 2D map

Clicks jump (`jumpTo` in `controls.js`); only the keyboard walks. `plan.js` draws the 2D map from `rooms.js`, `sites.js` and `org.js`, so a new building appears on it by itself; give it a colour in `TINT`. Test with `node tests/plan-and-jump.mjs desk|phone <port>`.

## Sections of the reading room

The eight sections of desks are departments: `SECTIONS` in `org.js` (keys `library-1` to `library-8`, clockwise on the 2D map from just right of the top). Each has 15 seats at the room's own desks: 1 head, 2 leads, 12 for the teams, 6 of them free (`who: null`). `DESKS` in `org.js` holds the desks' measurements and must match `floor_and_desks` in `blender/build.py`.
