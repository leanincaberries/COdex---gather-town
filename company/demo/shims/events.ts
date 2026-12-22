export class EventEmitter {
  private on_ = new Map<string, Set<(x: any) => void>>();
  setMaxListeners() { return this; }
  on(t: string, f: (x: any) => void) { (this.on_.get(t) ?? this.on_.set(t, new Set()).get(t)!).add(f); return this; }
  off(t: string, f: (x: any) => void) { this.on_.get(t)?.delete(f); return this; }
  emit(t: string, x: any) { for (const f of [...this.on_.get(t) ?? []]) f(x); return true; }
}
