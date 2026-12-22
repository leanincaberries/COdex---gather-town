// Everything that can be set about one employee, as form fields. Used by the command center and by the 3D office.
const TRUST = [['close', 'Close: you approve plans and finished work'], ['standard', 'Standard: you approve plans that split up work'], ['free', 'Free: goes ahead alone']];
export function employeeFields(co, roles, id) {
  // Someone who works in another system can't lead people or check work, and most of the model and tool settings live over there.
  const outside = v => co.connections?.find(c => c.id === v.connection), here = v => !outside(v), now = co.employees.find(e => e.id === id);
  const people = (none, kept) => [[null, none], ...co.employees.filter(e => e.id !== id && (!e.connection || e.id === kept)).map(e => [e.id, `${e.name}${e.title ? `, ${e.title}` : ''}`])];
  return [['name', 'Name', 'text', { required: true }], ['title', 'Role', 'text', { hint: 'Researcher' }], ['department', 'Department', 'select', { options: co.departments.map(d => [d.id, d.name]) }], ['reportsTo', 'Reports to', 'select', { options: people('You', now?.reportsTo), none: true }],
    ['connection', 'Runs on', 'select', { options: [[null, 'Hermes'], ...(co.connections || []).map(c => [c.id, `${c.name} (${c.label})`])], none: true, wide: true, show: () => co.connections?.length > 0, note: 'Moving someone clears their model settings and starts their open work over.' }],
    ['checkedBy', 'Work is checked by', 'select', { options: people('Nobody', now?.checkedBy), none: true, note: 'They can send it back up to twice before you see it.' }], ['trust', 'How much freedom', 'select', { options: TRUST, wide: true }], ['about', 'How they should work', 'area', { rows: 6, wide: true, hint: 'What good work looks like, what to avoid, who to ask' }], ['workflow', 'Workflow, step by step', 'steps'],
    ['model', 'Model', 'model', { by: 'provider', place: v => v.connection || '', show: v => here(v) || outside(v).kind === 'chat' }], ['effort', 'Thinking', 'select', { show: here, options: [['', "Model's default"], ['none', 'None'], ['minimal', 'Very little'], ['low', 'A little'], ['medium', 'Medium'], ['high', 'A lot'], ['xhigh', 'As much as possible']] }],
    ['backupModel', 'Backup model', 'model', { by: 'backupProvider', none: 'None', show: here, note: 'Used when a turn on the usual model fails.' }], ['monthlyTokens', 'Monthly token limit', 'number', { note: '0 means no limit. They pause when they reach it.' }],
    ['skills', 'Trained in', 'many', { options: co.skills.map(s => [s.id, s.name]), show: () => co.skills.length > 0 }],
    ['limitTools', 'Choose which tools they may use', 'check', { show: here, note: "Off means Hermes's usual tools." }], ['tools', 'Allowed tools', 'many', { options: Object.entries(roles?.tools || {}), show: v => here(v) && v.limitTools }],
    ['shift', 'Only work at set hours', 'check'], ['days', 'Days', 'days', { show: v => v.shift }], ['from', 'From', 'time', { show: v => v.shift }], ['until', 'To', 'time', { show: v => v.shift }]];
}
export const formValues = e => ({ ...e, limitTools: !!e.tools, tools: e.tools || ['web', 'file', 'memory', 'skills', 'todo'], shift: !!e.hours, days: e.hours?.days || [1, 2, 3, 4, 5], from: e.hours?.from || '09:00', until: e.hours?.to || '17:00' });
export function fromForm(v, now) {
  const { limitTools, tools, shift, days, from, until, ...rest } = v;
  if ('limitTools' in v || 'tools' in v) rest.tools = now.limitTools ? now.tools : null;
  if (['shift', 'days', 'from', 'until'].some(k => k in v)) rest.hours = now.shift ? { days: now.days, from: now.from, to: now.until } : null;
  return rest;
}
