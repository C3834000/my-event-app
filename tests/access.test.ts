import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { handler as db } from '../netlify/functions/db.js';
import { handler as adminAuth } from '../netlify/functions/admin-auth.js';
import { handler as sendEmail } from '../netlify/functions/send-email.js';
import { handler as gmailReply } from '../netlify/functions/gmail-reply.js';
import { handler as gmailSync } from '../netlify/functions/gmail-sync-now-background.js';
import { handler as greenInvoice } from '../netlify/functions/green-invoice.js';
import { handler as calendar } from '../netlify/functions/calendar-ics.js';
import { handler as pub } from '../netlify/functions/booking-public.mjs';
import { issueAdminToken, verifyAdminToken } from '../netlify/functions/lib/adminSession.mjs';

type Row = Record<string, any>;
let tables: Record<string, Row[]>;
let requests: string[];

/** Supabase מדומה: מסנן לפי eq/gte/in, ומוסיף או מוחק שורות */
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(String(input?.url || input));
  const method = init.method || 'GET';
  requests.push(`${method} ${url.pathname}`);
  assert.equal(new Headers(init.headers).get('apikey'), 'service-key');
  const name = url.pathname.split('/').pop()!;
  const match = (row: Row) => [...url.searchParams].every(([key, value]) => {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(key)) return true;
    const dot = value.indexOf('.');
    const op = value.slice(0, dot), arg = value.slice(dot + 1);
    if (op === 'eq') return String(row[key]) === arg;
    if (op === 'gte') return String(row[key]) >= arg;
    if (op === 'in') return arg.slice(1, -1).split(',').map(v => v.replace(/"/g, '')).includes(String(row[key]));
    throw new Error(`unsupported ${op}`);
  });
  const rows = (tables[name] ||= []);
  if (method === 'POST') { rows.push(...JSON.parse(init.body).map((r: Row) => ({ created_at: new Date().toISOString(), ...r }))); return new Response(null, { status: 201 }); }
  if (method === 'DELETE') { tables[name] = rows.filter(r => !match(r)); return new Response(null, { status: 204 }); }
  const found = rows.filter(match);
  const headers = { 'content-type': 'application/json', 'content-range': `0-${found.length}/${found.length}` };
  if (method === 'HEAD') return new Response(null, { status: 200, headers });
  const offset = Number(url.searchParams.get('offset') || 0);
  return new Response(JSON.stringify(found.slice(offset, offset + Number(url.searchParams.get('limit') || 1000))), { status: 200, headers });
}) as typeof fetch;

const post = (handler: any, body: unknown, headers = {}) => handler({ httpMethod: 'POST', headers, body: JSON.stringify(body) });
const bearer = (token: string | null) => ({ authorization: `Bearer ${token}` });
const call = async (body: unknown, headers = {}) => { const r = await post(pub, body, headers); return { status: r.statusCode, ...JSON.parse(r.body) }; };
const booking = { name: 'ישראל', phone: '050-1234567', email: 'a@example.com', date: '2099-05-01', startTime: '18:00', endTime: '19:30', clickersNeeded: 80, amount: '1500', paymentDate: '' };

beforeEach(() => {
  Object.assign(process.env, { VITE_SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'service-key', ADMIN_PASSWORD: 'right', QUIKHIV_MARK_PAID_SECRET: 'shared' });
  for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) delete process.env[key];
  requests = [];
  tables = {
    customers: [{ id: 'c_1700000000000', name: 'דנה', phone: '972521111111', email: 'Dana@Example.com', company_name: 'חברה' }, { id: '1234567890', name: 'ישן', phone: '0533333333', email: 'old@example.com' }],
    leads: [{ id: 'l_1', name: 'ליד', phone: '0501234567', email: '' }, { id: 'l_2', name: 'אחר', phone: '', email: '' }],
    events: [
      { id: 'e_1', title: 'אירוע – דנה', phone: '0521111111', email: 'dana@example.com', amount: 900, notes: 'סודי', location: 'חיפה', date: '2099-01-01', start_time: '10:00', end_time: '11:30', status: 'שוריין', clickers_needed: 50, event_type: 'x' },
      { id: 'e_2', date: '2099-01-02', status: 'בוטל' }, { id: 'e_3', date: '2020-01-01', status: 'שוריין' },
    ],
    settings: [{ id: 'main', company_name: 'קליכיף', contact_phone: '050', portal_video_url: 'https://v' }],
  };
});

test('בלי כניסה כל פעולות הניהול נדחות, ואף פנייה לא מגיעה למסד', async () => {
  const forged = issueAdminToken({ ADMIN_PASSWORD: 'guess', SUPABASE_SERVICE_ROLE_KEY: 'service-key' } as any);
  const expired = issueAdminToken(process.env, Date.now() - 8 * 24 * 3600_000);
  for (const headers of [{}, { authorization: 'Bearer true' }, bearer(forged), bearer(expired), bearer(null)]) {
    for (const handler of [db, sendEmail, gmailReply, gmailSync, greenInvoice]) {
      const r: any = await post(handler, { table: 'customers', action: 'getAll', to: 'x@example.com', subject: 'x' }, headers);
      assert.equal(r.statusCode, 401);
    }
  }
  assert.deepEqual(requests, []);
});

test('סיסמה נכונה נותנת אישור שפותח את הנתונים; שגויה לא', async () => {
  assert.equal((await post(adminAuth, { password: 'wrong' })).statusCode, 401);
  const login = JSON.parse((await post(adminAuth, { password: 'right' })).body);
  assert.ok(verifyAdminToken(login.token));
  const r = await post(db, { table: 'customers', action: 'getAll' }, bearer(login.token));
  assert.equal(r.statusCode, 200);
  assert.equal(JSON.parse(r.body).data.length, 2);
  assert.equal((await post(db, { table: 'documents', action: 'getAll' }, bearer(login.token))).statusCode, 400);
  process.env.ADMIN_PASSWORD = 'changed';
  assert.equal(verifyAdminToken(login.token), false);
});

test('בלי מפתח שרת אין כניסה ואין נפילה למפתח הציבורי', async () => {
  const token = issueAdminToken();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.VITE_SUPABASE_ANON_KEY = 'anon';
  assert.equal((await post(adminAuth, { password: 'right' })).statusCode, 503);
  assert.equal((await post(db, { table: 'customers', action: 'getAll' }, bearer(token))).statusCode, 401);
  assert.equal((await call({ action: 'availability' })).status, 503);
});

test('יומן בלי מפתח מציג שעות בלבד; עם מפתח מציג פרטים', async () => {
  const feed = async (key?: string) => (await calendar({ httpMethod: 'GET', queryStringParameters: { key } } as any)).body;
  const masked = await feed();
  assert.match(masked, /DTSTART;TZID=Asia\/Jerusalem:20990101T100000/);
  for (const secret of ['דנה', '0521111111', 'dana@', '900', 'סודי', 'חיפה']) assert.ok(!masked.includes(secret), secret);
  assert.ok(!(await feed('wrong')).includes('0521111111'));
  const { calendarKey } = JSON.parse((await post(adminAuth, { password: 'right' })).body);
  assert.match(await feed(calendarKey), /0521111111/);
});

test('זמינות ציבורית מחזירה רק שעות וכמויות של אירועים עתידיים', async () => {
  const { data } = await call({ action: 'availability' });
  assert.deepEqual(data, [{ id: 'e_1', date: '2099-01-01', startTime: '10:00', endTime: '11:30', clickersNeeded: 50, eventType: 'x' }]);
});

test('קישור אישי מחזיר רק את בעל הקישור, ובמזהה שניתן לניחוש רק שם', async () => {
  const own = await call({ action: 'contact', customerId: 'c_1700000000000' });
  assert.deepEqual(own.data.contact, { kind: 'customer', name: 'דנה', phone: '972521111111', email: 'Dana@Example.com', companyName: 'חברה' });
  const old = await call({ action: 'contact', leadId: '1234567890', customerId: '1234567890' });
  assert.deepEqual(old.data.contact, { kind: 'customer', name: 'ישן', phone: '', email: '', companyName: '' });
  for (const id of ['*', 'c_1,c_2', { a: 1 }, '', 'missing']) assert.equal((await call({ action: 'contact', customerId: id })).data.contact, null);
});

test('הזמנה נשמרת כממתינה לאישור, יוצרת לקוח, מסירה את הליד וחוסמת כפילות', async () => {
  const first = await call({ action: 'book', leadId: 'l_1', data: { ...booking, status: 'שולם מלא', paidAmount: 999 } });
  assert.equal(first.status, 200);
  const event = tables.events.at(-1)!;
  assert.equal(event.id, first.data.eventId);
  assert.equal(event.status, 'בקשת הזמנה ממתינה לאישור');
  assert.equal(event.paid_amount, 0);
  assert.equal(event.amount, 1500);
  assert.equal(event.payment_date, null);
  assert.equal(tables.customers.length, 3);
  assert.equal(event.customer_id, tables.customers[2].id);
  assert.deepEqual(tables.leads.map(l => l.id), ['l_2']);
  const again = await call({ action: 'book', data: { ...booking, phone: '+972 50-123-4567' } });
  assert.equal(again.data.duplicate, true);
  assert.equal(tables.events.length, 4);
});

test('לקוח קיים מזוהה לפי טלפון, וקלט לא תקין נדחה בלי שמירה', async () => {
  await call({ action: 'book', data: { ...booking, phone: '0521111111' } });
  assert.equal(tables.events.at(-1)!.customer_id, 'c_1700000000000');
  assert.equal(tables.customers.length, 2);
  for (const bad of [{ email: 'a@example.com,b@example.com' }, { email: '' }, { phone: '12' }, { name: '' }, { date: 'x' }]) {
    assert.equal((await call({ action: 'book', data: { ...booking, ...bad } })).status, 400);
  }
  assert.equal(tables.events.length, 4);
});

test('הצפת הזמנות נעצרת', async () => {
  for (let i = 0; i < 40; i++) tables.events.push({ id: `f_${i}`, date: '2099-06-01', status: 'בקשת הזמנה ממתינה לאישור', created_at: new Date().toISOString() });
  assert.equal((await call({ action: 'book', data: booking })).status, 429);
});

test('בדיקת הזמנה מעורך החידונים דורשת סוד ומחזירה רק סוג התאמה', async () => {
  assert.equal((await call({ action: 'hasBooking', email: 'dana@example.com' })).status, 401);
  const ask = async (q: Row) => (await call({ action: 'hasBooking', ...q }, { 'x-crm-secret': 'shared' })).data;
  assert.deepEqual(await ask({ email: 'DANA@example.com' }), { matched: 'email' });
  assert.deepEqual(await ask({ phone: '053-3333333' }), { matched: 'phone' });
  assert.deepEqual(await ask({ email: '', phone: '' }), { matched: null });
});
