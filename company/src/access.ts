// Who may use the owner's API. The owner has one key; a helper, such as another app or agent, gets a key
// of its own, so the record can tell them apart and the owner can switch it off.
import { createHash } from 'node:crypto';
import { Refused, id, secret, text } from './common.ts';
import type { Company } from './company.ts';
import type { Row } from './db.ts';

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

export class Access {
  private co: Company;
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  /** The owner's own key, made when it is first needed. */
  owner(): string {
    const has = this.db.get(`SELECT value FROM settings WHERE key='owner_key'`)?.value; if (has) return has;
    const key = secret(); this.db.run(`INSERT INTO settings(key,value) VALUES ('owner_key',?)`, key); return key;
  }
  /** For when someone else has the owner's key. The old one stops working at once; helpers keep theirs. */
  renew(): Row {
    return this.co.change(() => { const key = secret(); this.db.run(`INSERT INTO settings(key,value) VALUES ('owner_key',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, key); this.co.emit('access.owner', null, null); return { key }; });
  }
  list(): Row[] { return this.db.all('SELECT * FROM access ORDER BY created_at, rowid').map(this.look); }
  private look = (a: Row): Row => ({ id: a.id, name: a.name, on: !!a.enabled, createdAt: a.created_at, usedAt: a.used_at });
  /** The key itself is only ever in this answer. What is kept can check it but not show it. */
  add(v: Row): Row {
    return this.co.change(() => {
      const name = text(v.name, 'Name', { max: 60, required: true }), key = secret(), aid = id('k_');
      if (['owner', 'you', 'company'].includes(name.toLowerCase())) throw new Refused('Pick a name that can\'t be mistaken for you.');
      if (this.db.get('SELECT 1 FROM access WHERE name=? COLLATE NOCASE', name)) throw new Refused(`There is already a key for ${name}.`, 409);
      this.db.run('INSERT INTO access(id,name,hash,created_at) VALUES (?,?,?,?)', aid, name, hash(key), this.co.now());
      this.co.emit('access.changed', null, null, { name, what: 'added' });
      return { ...this.one(aid), key };
    });
  }
  private one(aid: string): Row { const a = this.db.get('SELECT * FROM access WHERE id=?', aid); if (!a) throw new Refused('No such key.', 404); return this.look(a); }
  turn(aid: string, on: unknown): Row {
    if (typeof on !== 'boolean') throw new Refused('Say on or off.');
    return this.co.change(() => {
      const a = this.one(aid); if (a.on === on) return a;
      this.db.run('UPDATE access SET enabled=? WHERE id=?', on ? 1 : 0, aid); this.co.emit('access.changed', null, null, { name: a.name, what: on ? 'on' : 'off' });
      return this.one(aid);
    });
  }
  /** Whose key this is, or null when it opens nothing. */
  who(key: string): string | null {
    const a = key ? this.db.get('SELECT * FROM access WHERE hash=? AND enabled=1', hash(key)) : undefined; if (!a) return null;
    const now = this.co.now(); if (now - (a.used_at ?? 0) > 60_000) this.db.run('UPDATE access SET used_at=? WHERE id=?', now, a.id);
    return a.name;
  }
}
