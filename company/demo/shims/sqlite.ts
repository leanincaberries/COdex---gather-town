// node:sqlite's shape over sql.js, so the company's own storage code runs unchanged.
let SQL: any;
export const ready = async () => { SQL = await (globalThis as any).initSqlJs(); };
export class DatabaseSync {
  private db = new SQL.Database(); private made = new Map<string, any>();
  exec(sql: string) { this.db.exec(sql); }
  prepare(sql: string) {
    const db = this.db, s = this.made.get(sql) ?? this.made.set(sql, db.prepare(sql)).get(sql), bind = (a: any[]) => { s.reset(); s.bind(a); };
    return {
      all: (...a: any[]) => { const out = []; bind(a); while (s.step()) out.push(s.getAsObject()); s.reset(); return out; },
      get: (...a: any[]) => { bind(a); const v = s.step() ? s.getAsObject() : undefined; s.reset(); return v; },
      run: (...a: any[]) => { bind(a); s.step(); s.reset(); return { changes: db.getRowsModified(), lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0] }; },
    };
  }
  close() { this.db.close(); }
}
