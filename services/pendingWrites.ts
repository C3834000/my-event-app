/**
 * תור שמירות: כל עדכון נרשם בדפדפן לפני השליחה ונמחק רק אחרי שהשרת אישר.
 * כך עדכון שנכשל (רשת, שינה של המחשב, שגיאת שרת) אינו נעלם, וסנכרון שהתחיל
 * לפני השמירה אינו מחזיר למסך ערך ישן.
 */
export type WriteKind = 'events' | 'customers' | 'leads' | 'tasks';
type Patch = Record<string, unknown>;
interface Entry { kind: WriteKind; id: string; patch: Patch; token: string; error?: string }
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
type Sender = (kind: WriteKind, id: string, patch: Patch) => Promise<unknown>;

const PREFIX = 'crm_pending_write_v1:';
const keyOf = (kind: WriteKind, id: string) => `${PREFIX}${kind}:${id}`;

export class PendingWrites {
  /** גיבוי לזיכרון כשהאחסון בדפדפן מלא או חסום */
  private memory = new Map<string, Entry>();
  private inFlight = new Map<string, Promise<boolean>>();
  private confirmed: { kind: WriteKind; id: string; patch: Patch; at: number }[] = [];
  private counter = 0;

  constructor(private store: Store, private send: Sender, private onChange: () => void = () => {}, private now: () => number = Date.now) {}

  private read(key: string): Entry | null {
    const inMemory = this.memory.get(key);
    if (inMemory) return inMemory;
    try { return JSON.parse(this.store.getItem(key) || 'null'); } catch { return null; }
  }
  private write(key: string, entry: Entry) {
    try { this.store.setItem(key, JSON.stringify(entry)); this.memory.delete(key); }
    catch { this.memory.set(key, entry); }
  }
  private remove(key: string) {
    this.memory.delete(key);
    try { this.store.removeItem(key); } catch { /* אחסון חסום */ }
  }
  private keys(): string[] {
    const keys = new Set(this.memory.keys());
    try {
      for (let i = 0; i < this.store.length; i++) {
        const key = this.store.key(i);
        if (key?.startsWith(PREFIX)) keys.add(key);
      }
    } catch { /* אחסון חסום */ }
    return [...keys];
  }
  private entries(): Entry[] {
    return this.keys().map(key => this.read(key)).filter((entry): entry is Entry => !!entry);
  }

  /** רושם ושולח. מחזיר true רק כשהשרת אישר. */
  save(kind: WriteKind, id: string, patch: Patch): Promise<boolean> {
    const key = keyOf(kind, id);
    const token = `${this.now()}_${++this.counter}_${Math.random().toString(36).slice(2, 8)}`;
    this.write(key, { kind, id, patch: { ...this.read(key)?.patch, ...patch }, token });
    return this.flushKey(key);
  }

  private flushKey(key: string): Promise<boolean> {
    // שליחה שכבר רצה בודקת בסיומה אם נוסף עדכון חדש, ושולחת גם אותו
    const running = this.inFlight.get(key);
    if (running) return running;
    const run = this.sendUntilSettled(key).finally(() => { this.inFlight.delete(key); this.onChange(); });
    this.inFlight.set(key, run);
    return run;
  }
  private async sendUntilSettled(key: string): Promise<boolean> {
    for (;;) {
      const entry = this.read(key);
      if (!entry) return true;
      try {
        await this.send(entry.kind, entry.id, entry.patch);
      } catch (error) {
        const latest = this.read(key);
        if (!latest) return true;
        this.write(key, { ...latest, error: error instanceof Error ? error.message : String(error) });
        return false;
      }
      this.confirmed.push({ kind: entry.kind, id: entry.id, patch: entry.patch, at: this.now() });
      if (this.read(key)?.token === entry.token) { this.remove(key); return true; }
    }
  }

  async retryAll(): Promise<void> { await Promise.all(this.keys().map(key => this.flushKey(key))); }
  drop(kind: WriteKind, id: string) { this.remove(keyOf(kind, id)); this.onChange(); }
  discardFailed() { for (const entry of this.entries()) if (entry.error) this.remove(keyOf(entry.kind, entry.id)); this.onChange(); }
  failedCount(): number { return this.entries().filter(entry => entry.error).length; }

  /** מניח על נתוני הענן שינויים שטרם אושרו, או שאושרו אחרי שהקריאה מהענן התחילה. */
  overlay<T extends { id: string }>(kind: WriteKind, rows: T[], readStartedAt: number): T[] {
    const patches = new Map<string, Patch>();
    const add = (id: string, patch: Patch) => patches.set(id, { ...patches.get(id), ...patch });
    for (const item of this.confirmed) if (item.kind === kind && item.at >= readStartedAt) add(item.id, item.patch);
    for (const entry of this.entries()) if (entry.kind === kind) add(entry.id, entry.patch);
    return patches.size ? rows.map(row => patches.has(row.id) ? { ...row, ...patches.get(row.id) } : row) : rows;
  }
  /** אישורים ישנים מכל קריאה שעוד עשויה להסתיים אינם נחוצים */
  forgetConfirmedBefore(time: number) { this.confirmed = this.confirmed.filter(item => item.at >= time); }
}
