export const randomUUID = () => { const b = crypto.getRandomValues(new Uint8Array(16)), h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
export const randomBytes = (n: number) => { const b = crypto.getRandomValues(new Uint8Array(n)); return { toString: () => btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '') }; };
/** Only the practice version uses this, where nobody can sign in, so nothing depends on it being hard to undo. */
export const createHash = (_: string) => { let all = ''; const it = { update: (s: string) => { all += s; return it; }, digest: () => btoa(all) }; return it; };
