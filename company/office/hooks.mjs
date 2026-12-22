// The office's own files (office-3d/) are used exactly as they are. These are the places where they let other code in;
// build.mjs stops if one is missing.
//   seat.who        undefined: a placeholder person; null: an empty desk; { skin, hair, shirt }: that person
//   repaint()       from building.js: show what the seats' who says now. The 2D map follows when plan.stamp changes
//   'office:open'   an event on window when a seat is clicked; preventDefault() keeps the built-in card closed
//   __grand.focus   the spot the overview looks at
//   plan.names      false leaves out the place names, for a page that shows its own
//   plan.margins    how much of the 2D map's edges is covered by panels: [left, top, right, bottom]
//   space.room, at  in org.js: the desk sections of the reading room, and where each one is
export const HOOKS = { 'building.js': ['repaint', 'q.who === null'], 'controls.js': ["'office:open'", 'focus: want.focus'], 'plan.js': ['plan.stamp', 'plan.margins', 'plan.names'], 'org.js': ["room: 'rotunda'", 'at:'] };
export function check(name, text) { for (const x of HOOKS[name]) if (!text.includes(x)) throw new Error(`${name} no longer has ${x}. See office/hooks.mjs.`); }
