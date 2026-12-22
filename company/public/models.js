// Choosing a model from what is really there: a list by service, with a way to type a name that isn't on it.
import { h } from './ui.js';

const lists = new Map(), typing = new Set();                // where it runs, '' being Hermes -> what it offers; fields where a name is typed
let api, redraw = () => {}, known = () => [];
/** ask: fetches from the company. draw: shows the page again. used: models already in use or priced, for when the list can't be had. */
export const useModels = (ask, draw, used) => { api = ask; redraw = draw; known = used; };
function load(place, fresh) {
  const l = lists.get(place) || {}; if (l.asking) return l;
  const now = { ...l, asking: true }; lists.set(place, now);
  api('GET', '/models', { ...place && { connection: place }, ...fresh && { refresh: 1 } }).then(v => v, e => ({ systems: l.systems || [], problem: e.message })).then(v => { lists.set(place, { ...v, at: Date.now() }); redraw(); });
  return now;
}
/** The services Hermes offered when last asked, usual one first; empty until the list has come. */
export const offered = () => (lists.get('')?.systems || []).filter(s => s.models.length).sort((a, b) => b.usual - a.usual);
const price = p => !p ? '' : p.input === 'free' ? ', free' : p.input && p.output ? `, ${p.input} in, ${p.output} out` : '';

/** id: of the field. place: where it runs. set(model, provider): called with what was picked. none: what an empty choice means. */
export function modelPicker({ id, label, model = '', provider = '', place = '', none, set }) {
  let l = lists.get(place); if (!l || !l.asking && Date.now() - l.at > 3e5) l = load(place);
  const all = (l.systems || []).filter(s => s.models.length), here = s => !provider || [s.id, ...s.aliases || []].includes(provider);
  const home = model && all.filter(here).filter(s => s.models.some(m => m.id === model)).sort((a, b) => b.usual - a.usual)[0], key = (s, m) => JSON.stringify([m, s]);
  const others = [...new Set([...model && !home ? [model] : [], ...all.length ? [] : known()])].filter(Boolean), typed = typing.has(id);
  const usual = none ?? (place ? 'The one set for this service' : 'Hermes\'s usual model'), pick = e => {
    const v = e.target.value; if (v === 'type') { typing.add(id); return redraw(); }
    typing.delete(id); const [m, s] = v ? JSON.parse(v) : ['', '']; set(m, s);
  };
  return h('div', { class: 'models' },
    h('select', { id, 'aria-label': label, value: typed ? 'type' : !model ? '' : home ? key(home.id, model) : key(provider, model), onchange: pick },
      h('option', { value: '' }, l.model && none === undefined ? `${usual} (${l.model})` : usual),
      all.map(s => h('optgroup', { label: s.usual ? `${s.name}, the usual service` : s.name }, s.models.map(m => h('option', { value: key(s.id, m.id) }, m.id + price(m.price))))),
      others.length ? h('optgroup', { label: all.length ? 'Not on the list' : 'Used or priced here' }, others.map(m => h('option', { value: key(m === model ? provider : '', m) }, m))) : null,
      h('option', { value: 'type' }, 'Type another name…')),
    typed ? h('div', { class: 'typed' }, h('input', { id: `${id}-name`, 'aria-label': `${label}, typed`, placeholder: 'Exact model name', value: model, oninput: e => set(e.target.value, provider) }), place ? null : h('input', { id: `${id}-by`, 'aria-label': `Service for ${label.toLowerCase()}`, placeholder: "Service, if not Hermes's usual one", value: provider, oninput: e => set(model, e.target.value) })) : null,
    h('small', null, l.asking ? 'Getting the list…' : l.problem ? `${l.problem} ` : null, l.asking ? null : h('button', { type: 'button', class: 'link', onclick: () => { load(place, true); redraw(); } }, 'Refresh the list')));
}
