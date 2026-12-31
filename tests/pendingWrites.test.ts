import test from 'node:test';
import assert from 'node:assert/strict';
import { PendingWrites } from '../services/pendingWrites';

const storage = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v); }, removeItem: (k: string) => { map.delete(k); }, key: (i: number) => [...map.keys()][i] ?? null, get length() { return map.size; } };
};
const row = { id: 'e1', paymentStatus: 'טרם שולם', title: 'א' };

test('עדכון שנכשל נשאר על המסך, שורד רענון דף ונשלח שוב', async () => {
  const store = storage();
  const first = new PendingWrites(store, async () => { throw new Error('500'); });
  assert.equal(await first.save('events', 'e1', { paymentStatus: 'שולם' }), false);
  assert.equal(first.failedCount(), 1);
  const sent: unknown[] = [];
  const reopened = new PendingWrites(store, async (...args) => { sent.push(args); });
  assert.equal(reopened.overlay('events', [row], Date.now() + 1)[0].paymentStatus, 'שולם');
  await reopened.retryAll();
  assert.deepEqual(sent, [['events', 'e1', { paymentStatus: 'שולם' }]]);
  assert.equal(reopened.failedCount(), 0);
});
test('קריאה מהענן שהתחילה לפני האישור אינה מחזירה ערך ישן; קריאה מאוחרת גוברת', async () => {
  let clock = 100;
  const writes = new PendingWrites(storage(), async () => {}, () => {}, () => clock);
  assert.equal(await writes.save('events', 'e1', { paymentStatus: 'שולם' }), true);
  assert.equal(writes.overlay('events', [row], 90)[0].paymentStatus, 'שולם');
  clock = 200;
  assert.equal(writes.overlay('events', [row], 150)[0].paymentStatus, 'טרם שולם');
});
test('עדכון נוסף בזמן שליחה נשלח גם הוא', async () => {
  const sent: Record<string, unknown>[] = [];
  let release = () => {};
  const writes = new PendingWrites(storage(), async (_k, _i, patch) => { sent.push(patch); if (sent.length === 1) await new Promise<void>(r => { release = r; }); });
  const a = writes.save('events', 'e1', { amount: 1 });
  const b = writes.save('events', 'e1', { amount: 2 });
  release();
  assert.deepEqual([await a, await b], [true, true]);
  assert.equal(sent.at(-1)?.amount, 2);
  assert.equal(writes.failedCount(), 0);
});
