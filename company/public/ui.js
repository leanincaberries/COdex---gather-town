// Small building blocks: making elements, updating the page in place, forms, faces.
import { modelPicker } from './models.js';

export function h(tag, props, ...kids) {
  const el = document.createElementNS(h.svg.has(tag) ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') || k === 'value' || k === 'checked' || k === 'key') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false && c !== '') el.append(c);
  if (tag === 'select' && props?.value !== undefined) el.value = props.value;   // its options exist only now
  return el;
}
h.svg = new Set(['svg', 'path', 'rect', 'circle', 'ellipse', 'g', 'line']);

const EVENTS = ['onclick', 'oninput', 'onchange', 'onsubmit', 'onkeydown', 'ondragstart', 'ondragover', 'ondragleave', 'ondrop', 'ontoggle'];
/** Make `old` look like `now` while keeping focus, scrolling, open sections and typed text. */
export function morph(old, now) {
  if (old.nodeType !== now.nodeType || old.nodeName !== now.nodeName || old.key !== now.key) { old.replaceWith(now); return; }
  if (old.nodeType === 3) { if (old.data !== now.data) old.data = now.data; return; }
  for (const { name } of [...old.attributes]) if (!now.hasAttribute(name) && !(name === 'open' && old.tagName === 'DETAILS')) old.removeAttribute(name);
  for (const { name, value } of now.attributes) if (old.getAttribute(name) !== value && !(name === 'open' && old.tagName === 'DETAILS')) old.setAttribute(name, value);
  for (const e of EVENTS) if (old[e] !== now[e]) old[e] = now[e];
  children(old, now);
  if ('checked' in now && old.checked !== now.checked) old.checked = now.checked;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(old.tagName) && old.type !== 'file' && old.value !== now.value) old.value = now.value;
}
export function children(old, now) {
  const keyed = new Map([...old.childNodes].filter(c => c.key !== undefined).map(c => [c.key, c]));
  let at = old.firstChild;
  for (const n of [...now.childNodes]) {
    const same = n.key !== undefined ? keyed.get(n.key) : at && at.key === undefined ? at : null;
    if (!same) { old.insertBefore(n, at); continue; }
    if (same !== at) old.insertBefore(same, at); else at = at.nextSibling;
    morph(same, n);
  }
  while (at) { const next = at.nextSibling; at.remove(); at = next; }
}

// ---------- words and numbers ----------
export const count = (n, one, many = one + 's') => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const tokens = n => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
export const money = n => n === null ? 'no price set' : n && n < 0.01 ? 'under $0.01' : `$${n.toFixed(2)}`;
export const lasting = ms => ms < 60e3 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${(ms / 3600e3).toFixed(1)} h`;
export const clockTime = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export function when(t) {
  const d = new Date(t), days = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), day = days === 0 ? '' : days === -1 ? 'yesterday ' : days === 1 ? 'tomorrow ' : d.toLocaleDateString([], { weekday: Math.abs(days) < 7 ? 'short' : undefined, month: 'short', day: 'numeric' }) + ', ';
  return day + clockTime(t);
}

/** Plain text with the few bits of Markdown that agents use, built as elements so nothing in it can run. */
export function prose(s) {
  const inline = t => t.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|https?:\/\/[^\s)>\]]+)/g).map(p => p.startsWith('`') && p.length > 2 ? h('code', null, p.slice(1, -1)) : p.startsWith('**') && p.length > 4 ? h('strong', null, p.slice(2, -2)) : /^https?:/.test(p) ? h('a', { href: p, target: '_blank', rel: 'noreferrer noopener' }, p) : p);
  const out = []; let list = null, code = null;
  for (const line of String(s ?? '').split('\n')) {
    if (line.startsWith('```')) { if (code) { out.push(h('pre', null, code.join('\n'))); code = null; } else code = []; list = null; continue; }
    if (code) { code.push(line); continue; }
    const li = /^\s*(?:[-*]|\d+[.)])\s+(.*)/.exec(line), head = /^#{1,4}\s+(.*)/.exec(line);
    if (li) { if (!list) out.push(list = h(/^\s*\d/.test(line) ? 'ol' : 'ul')); list.append(h('li', null, inline(li[1]))); continue; }
    list = null;
    if (head) out.push(h('h4', null, inline(head[1]))); else if (line.trim()) out.push(h('p', null, inline(line)));
  }
  if (code) out.push(h('pre', null, code.join('\n')));
  return h('div', { class: 'prose' }, out);
}

// ---------- faces ----------
const SKIN = ['#f3c9a5', '#d99e73', '#a86b43', '#6f4327', '#ffdcc2', '#c4825a'], HAIR = ['#2b1d16', '#5a3420', '#a4622a', '#d9b25f', '#1c2733', '#8a8f98', '#7b2d26'];
export const LOOKS = { skin: SKIN, hair: HAIR, style: ['short', 'long', 'bun', 'curly', 'bald', 'cap'] };
const hash = s => [...s].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
export function looks(e) { const n = hash(e.id), a = e.appearance || {}; return { skin: a.skin || SKIN[n % 6], hair: a.hair || HAIR[(n >>> 4) % 7], style: a.style || LOOKS.style[(n >>> 9) % 5] }; }
export function face(e, shirt, size = 44) {
  const { skin, hair, style } = looks(e);
  const px = (x, y, w, t, f) => h('rect', { x, y, width: w, height: t, fill: f });
  const top = { short: [px(4, 1, 8, 3, hair), px(3, 3, 1, 3, hair), px(12, 3, 1, 3, hair)], long: [px(4, 1, 8, 3, hair), px(3, 2, 2, 9, hair), px(11, 2, 2, 9, hair)], bun: [px(6, 0, 4, 2, hair), px(4, 1, 8, 3, hair), px(3, 3, 1, 2, hair), px(12, 3, 1, 2, hair)],
    curly: [px(3, 1, 10, 3, hair), px(2, 3, 2, 4, hair), px(12, 3, 2, 4, hair), px(5, 0, 2, 1, hair), px(9, 0, 2, 1, hair)], bald: [px(3, 5, 1, 2, hair), px(12, 5, 1, 2, hair)], cap: [px(4, 1, 8, 3, shirt), px(3, 3, 11, 1, shirt)] }[style] || [];
  return h('svg', { class: 'face', viewBox: '0 0 16 16', width: size, height: size, 'shape-rendering': 'crispEdges', 'aria-hidden': 'true' },
    style === 'long' ? top.splice(1) : null, px(4, 2, 8, 8, skin), px(5, 10, 6, 1, skin), top, px(6, 6, 1, 1, '#16211f'), px(9, 6, 1, 1, '#16211f'), px(7, 8, 2, 1, '#00000040'), px(3, 11, 10, 5, shirt), px(2, 12, 1, 4, shirt), px(13, 12, 1, 4, shirt), px(7, 11, 2, 2, '#ffffff60'));
}

// ---------- forms ----------
/** Unsaved typing, by form, so refreshing the page never loses it. */
export const drafts = {};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const localDate = t => { const d = new Date(t - new Date(t).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
/** fields: [name, label, type, extra]. `show(values)` can hide a field. Only what changed is sent, unless `all`. */
export function form(id, fields, values, save, { button = 'Save', all = false, redraw, also } = {}) {
  const d = drafts[id] ||= {}, now = { ...values, ...d }, set = (k, v, again) => { d[k] = v; if (again !== false) redraw(); };
  const field = ([k, label, type, x = {}]) => {
    if (x.show && !x.show(now)) return null;
    const fid = `${id}-${k}`, v = now[k], base = { id: fid, name: k, placeholder: x.hint };
    const note = x.note && h('small', null, x.note), wrap = (...c) => h('div', { class: 'field' + (x.wide || type === 'model' ? ' wide' : ''), key: fid }, h('label', { for: fid }, label), ...c, note);
    switch (type) {
      case 'area': return wrap(h('textarea', { ...base, rows: x.rows || 3, value: v ?? '', oninput: e => set(k, e.target.value) }));
      case 'select': return wrap(h('select', { ...base, value: v ?? '', onchange: e => set(k, x.number ? Number(e.target.value) : e.target.value || (x.none ? null : '')) }, x.options.map(([val, name]) => h('option', { value: val ?? '' }, name))));
      case 'model': return wrap(modelPicker({ id: fid, label, model: v ?? '', provider: now[x.by] ?? '', place: x.place?.(now) ?? '', none: x.none, set: (m, by) => { d[k] = m; if (!x.place?.(now)) d[x.by] = by; redraw(); } }));
      case 'number': return wrap(h('input', { ...base, type: 'number', min: 0, step: x.step || 1, value: v ?? (x.blank ? '' : 0), oninput: e => set(k, x.blank && e.target.value === '' ? null : Number(e.target.value)) }));
      case 'when': return wrap(h('input', { ...base, type: 'datetime-local', value: v ? localDate(v) : '', onchange: e => set(k, e.target.value ? new Date(e.target.value).getTime() : null) }));
      case 'time': return wrap(h('input', { ...base, type: 'time', value: v ?? '', onchange: e => set(k, e.target.value) }));
      case 'check': return h('label', { class: 'check wide', key: fid }, h('input', { ...base, type: 'checkbox', checked: !!v, onchange: e => set(k, e.target.checked) }), h('span', null, label, note));
      case 'days': case 'many': {
        const opts = type === 'days' ? DAYS.map((n, i) => [i, n]) : x.options, has = v ?? [];
        return h('fieldset', { class: 'field wide', key: fid }, h('legend', null, label), h('div', { class: 'picks' }, opts.map(([val, name]) => h('label', { class: 'pick' }, h('input', { type: 'checkbox', id: `${fid}-${val}`, checked: has.includes(val), onchange: e => set(k, e.target.checked ? [...has, val] : has.filter(y => y !== val)) }), h('span', null, name)))), note);
      }
      case 'steps': {
        const steps = v ?? [], put = s => set(k, s);
        return h('fieldset', { class: 'field wide', key: fid }, h('legend', null, label), h('ol', { class: 'steps' }, steps.map((s, i) => h('li', null,
          h('textarea', { rows: 2, id: `${fid}-${i}`, 'aria-label': `Step ${i + 1}`, value: s.do, oninput: e => put(steps.map((y, j) => j === i ? { ...y, do: e.target.value } : y)) }),
          h('div', { class: 'row' }, h('label', { class: 'pick' }, h('input', { type: 'checkbox', id: `${fid}-ask-${i}`, checked: s.ask, onchange: e => put(steps.map((y, j) => j === i ? { ...y, ask: e.target.checked } : y)) }), h('span', null, 'Stop for my OK after this')),
            h('button', { type: 'button', class: 'quiet', disabled: i === 0, 'aria-label': `Move step ${i + 1} up`, onclick: () => put([...steps.slice(0, i - 1), s, steps[i - 1], ...steps.slice(i + 1)]) }, 'Up'),
            h('button', { type: 'button', class: 'quiet', 'aria-label': `Remove step ${i + 1}`, onclick: () => put(steps.filter((_, j) => j !== i)) }, 'Remove'))))),
          h('button', { type: 'button', class: 'plain', onclick: () => put([...steps, { do: '', ask: false }]) }, 'Add a step'), note);
      }
      default: return wrap(h('input', { ...base, type: type || 'text', list: x.list, value: v ?? '', required: x.required, oninput: e => set(k, e.target.value) }));
    }
  };
  const go = async e => {
    e.preventDefault(); const b = e.target.querySelector('.go'); b.disabled = true;
    try { if (await save(all ? now : { ...d }) !== false) delete drafts[id]; } finally { b.disabled = false; redraw(); }
  };
  return h('form', { class: 'form', id, key: id, onsubmit: go }, fields.map(field), also, h('div', { class: 'row wide' }, h('button', { class: 'go', disabled: !all && !Object.keys(d).length }, button), !all && Object.keys(d).length ? h('button', { type: 'button', class: 'plain', onclick: () => { delete drafts[id]; redraw(); } }, 'Undo changes') : null));
}
