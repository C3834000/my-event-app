import { randomBytes } from 'node:crypto';
import { bookingEmail } from '../../services/bookingApproval.ts';
import { EventStatus, EventType, PaymentStatus } from '../../types.ts';
import { getServerSupabase, sameSecret } from './lib/adminSession.mjs';
import { sendMail } from './lib/sendMail.mjs';

/**
 * הפעולות היחידות שפתוחות בלי כניסה: בדיקת זמינות, מילוי מוקדם מקישור אישי ושליחת הזמנה.
 * כל פעולה מחזירה רק את השדות שהדף הציבורי מציג — לעולם לא רשימת לקוחות.
 */
const HEADERS = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const MAX_REQUESTS_PER_HOUR = 40;
const PAGE = 1000;
const OFFICE_EMAIL = 'c3834000@gmail.com';

const reply = (statusCode, body) => ({ statusCode, headers: HEADERS, body: JSON.stringify(body) });
const refuse = (statusCode, error) => Object.assign(new Error(error), { statusCode });

function phoneKey(phone) {
  let d = String(phone || '').replace(/[^0-9]/g, '');
  if (d.startsWith('972') && d.length >= 11) d = '0' + d.slice(3);
  if (d.length === 9 && d.startsWith('5')) d = '0' + d;
  return d.length >= 9 ? d : '';
}
const emailKey = (email) => String(email || '').trim().toLowerCase();
const text = (value, max = 300) => (value === null || value === undefined || typeof value === 'object' ? '' : String(value).trim().slice(0, max));
const number = (value, max) => Math.min(max, Math.max(0, Number(value) || 0));
const validId = (id) => (typeof id === 'string' && /^[\w:-]{1,80}$/.test(id) ? id : '');
const israelDate = (time) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(time);

/** Supabase מחזיר עד 1000 שורות בבקשה */
async function readAll(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().order('id').range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

async function availability(supabase) {
  const since = israelDate(Date.now() - 2 * 24 * 60 * 60 * 1000);
  const rows = await readAll(() => supabase.from('events')
    .select('id,date,start_time,end_time,status,clickers_needed,event_type').gte('date', since));
  return rows.filter((row) => row.status !== EventStatus.Cancelled).map((row) => ({
    id: row.id, date: row.date, startTime: row.start_time, endTime: row.end_time,
    clickersNeeded: row.clickers_needed, eventType: row.event_type,
  }));
}

async function findContact(supabase, table, id) {
  if (!validId(id)) return null;
  const columns = table === 'customers' ? 'id,name,phone,email,company_name' : 'id,name,phone,email';
  const { data, error } = await supabase.from(table).select(columns).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

async function contact(supabase, { leadId, customerId }) {
  const lead = await findContact(supabase, 'leads', leadId);
  const row = lead || await findContact(supabase, 'customers', customerId);
  const { data: settings } = await supabase.from('settings').select('portal_video_url').eq('id', 'main').maybeSingle();
  const portalVideoUrl = settings?.portal_video_url || '';
  if (!row) return { contact: null, portalVideoUrl };
  // מספרים קצרים מהמערכת הישנה ניתנים לניחוש, ולכן מחזירים עבורם שם בלבד
  const guessable = /^\d{1,12}$/.test(row.id);
  return {
    portalVideoUrl,
    contact: {
      kind: lead ? 'lead' : 'customer',
      name: row.name || '',
      phone: guessable ? '' : row.phone || '',
      email: guessable ? '' : row.email || '',
      companyName: guessable ? '' : row.company_name || '',
    },
  };
}

async function book(supabase, input) {
  const data = input.data && typeof input.data === 'object' ? input.data : {};
  const name = text(data.name, 120);
  const phone = text(data.phone, 40);
  const email = text(data.email, 200).replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF\u00A0\s]/g, '');
  if (!/^[^@,;<>"]+@[^@,;<>"]+\.[^@,;<>".]+$/.test(email)) throw refuse(400, 'יש להזין כתובת דוא״ל תקינה כדי לקבל את אישור הבקשה והאירוע.');
  if (!name || !phoneKey(phone)) throw refuse(400, 'יש להזין שם ומספר טלפון תקין.');
  const date = text(data.date, 10) || israelDate(Date.now());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw refuse(400, 'תאריך האירוע אינו תקין.');
  const time = (value, fallback) => (/^\d{1,2}:\d{2}/.test(text(value, 8)) ? text(value, 5) : fallback);
  const startTime = time(data.startTime, '10:00');

  const { data: sameDay, error: dayError } = await supabase.from('events').select('id,customer_id,phone,start_time').eq('date', date);
  if (dayError) throw dayError;
  const duplicate = sameDay.find((row) => phoneKey(row.phone) === phoneKey(phone) && String(row.start_time || '10:00').slice(0, 5) === startTime);
  if (duplicate) return { eventId: duplicate.id, customerId: '', emailSent: false, duplicate: true };

  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await supabase.from('events').select('id', { count: 'exact', head: true })
    .eq('status', EventStatus.PendingApproval).gte('created_at', hourAgo);
  if (countError) throw countError;
  if ((count || 0) >= MAX_REQUESTS_PER_HOUR) throw refuse(429, 'התקבלו הרבה בקשות בשעה האחרונה. אפשר לנסות שוב מאוחר יותר או לפנות למשרד.');

  const leadId = validId(input.leadId);
  const now = Date.now();
  let customerId = (await findContact(supabase, 'customers', input.customerId))?.id || '';
  if (!customerId) {
    const customers = await readAll(() => supabase.from('customers').select('id,phone'));
    customerId = customers.find((row) => phoneKey(row.phone) === phoneKey(phone))?.id || '';
  }
  if (!customerId) {
    customerId = `c_${now}_${randomBytes(6).toString('hex')}`;
    const { error } = await supabase.from('customers').insert([{ id: customerId, name, phone, email, notes: leadId ? `הגיע מליד ${leadId}` : null }]);
    if (error) throw error;
  }

  const event = {
    id: `e_${now}_${randomBytes(3).toString('hex')}`,
    customerId,
    title: `אירוע – ${name}`,
    externalId: `H-${now}`,
    date,
    startTime,
    endTime: time(data.endTime, '11:30'),
    amount: number(data.amount, 10_000_000),
    paidAmount: 0,
    status: EventStatus.PendingApproval,
    paymentStatus: PaymentStatus.NotPaid,
    eventType: text(data.eventType, 100) || EventType.ClickersProgram,
    location: text(data.location),
    tag: 'קליכיף',
    phone,
    email,
    clickersNeeded: Math.round(number(data.clickersNeeded, 100_000)),
    notes: text(data.notes, 3000),
    hebrewDate: text(data.hebrewDate, 100),
    paymentDate: /^\d{4}-\d{2}-\d{2}$/.test(text(data.paymentDate)) ? text(data.paymentDate) : '',
    invoiceName: text(data.invoiceName),
    paymentMethod: text(data.paymentMethod, 100),
    termsAccepted: true,
  };
  const row = Object.fromEntries(Object.entries(event)
    .map(([key, value]) => [key.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()), value === '' ? null : value]));
  const { error: eventError } = await supabase.from('events').insert([row]);
  if (eventError) throw eventError;

  const { data: saved } = await supabase.from('settings').select('company_name,contact_phone').eq('id', 'main').maybeSingle();
  const settings = { companyName: saved?.company_name || 'קליכיף', contactPhone: saved?.contact_phone || '052-9934000' };
  const receipt = await sendMail(bookingEmail(event, 'received', settings));
  const emailSent = receipt.body.success === true;
  if (!emailSent) console.error('[booking-public] receipt failed:', receipt.body.error);
  const office = await sendMail({
    to: OFFICE_EMAIL,
    subject: `בקשת הזמנת אירוע ממתינה לאישור - ${name.replace(/[\r\n]+/g, ' ')}`,
    text: `התקבלה בקשה חדשה להזמנת אירוע.\n\nשם: ${name}\nטלפון: ${phone}\nמייל: ${email}\nתאריך: ${date}\nשעות: ${event.startTime} - ${event.endTime}\nמיקום: ${event.location || '-'}\nסוג: ${event.eventType}\nמשתתפים: ${event.clickersNeeded}\nסכום: ${event.amount} ₪\nהערות: ${event.notes || '-'}\n\n${emailSent ? 'אישור קבלת הבקשה נשלח למבקש.' : 'שליחת אישור קבלת הבקשה נכשלה.'}\nלבדיקה ואישור בשולחן המזכירה: https://myecrm2026.netlify.app/#/desk`,
  });
  if (!office.body.success) console.error('[booking-public] office mail failed:', office.body.error);

  // הליד הפך להזמנה. התאמה לפי שם נעשית בניקוי הלידים היומי.
  try {
    const leads = await readAll(() => supabase.from('leads').select('id,phone,email'));
    const ids = leads.filter((lead) => lead.id === leadId || phoneKey(lead.phone) === phoneKey(phone) || (lead.email && emailKey(lead.email) === emailKey(email))).map((lead) => lead.id);
    if (ids.length) {
      const { error } = await supabase.from('leads').delete().in('id', ids);
      if (error) throw error;
    }
  } catch (err) {
    console.error('[booking-public] lead cleanup failed:', err?.message || err);
  }
  return { eventId: event.id, customerId, emailSent, duplicate: false };
}

/** שאלת כן/לא מעורך החידונים (שרת לשרת): האם למייל או לטלפון הזה יש הזמנה */
async function hasBooking(supabase, event, input) {
  const expected = process.env.QUIKHIV_MARK_PAID_SECRET;
  if (!expected || !sameSecret(event.headers?.['x-crm-secret'] || '', expected)) throw refuse(401, 'Unauthorized');
  const phone = phoneKey(input.phone);
  const email = emailKey(input.email);
  const rows = (await Promise.all(['customers', 'events'].map((table) => readAll(() => supabase.from(table).select('id,phone,email'))))).flat();
  if (email && rows.some((row) => emailKey(row.email) === email)) return { matched: 'email' };
  if (phone && rows.some((row) => phoneKey(row.phone) === phone)) return { matched: 'phone' };
  return { matched: null };
}

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });
  let input;
  try {
    input = JSON.parse(event.body || '{}') || {};
  } catch {
    return reply(400, { error: 'Invalid JSON body' });
  }
  const supabase = getServerSupabase();
  if (!supabase) return reply(503, { error: 'Database not configured' });
  try {
    switch (input.action) {
      case 'availability': return reply(200, { data: await availability(supabase) });
      case 'contact': return reply(200, { data: await contact(supabase, input) });
      case 'book': return reply(200, { data: await book(supabase, input) });
      case 'hasBooking': return reply(200, { data: await hasBooking(supabase, event, input) });
      default: return reply(400, { error: 'Unknown action' });
    }
  } catch (err) {
    if (err?.statusCode) return reply(err.statusCode, { error: err.message });
    console.error('[booking-public]', input.action, err?.message || err);
    return reply(500, { error: 'שגיאה בשרת. אפשר לנסות שוב או לפנות למשרד.' });
  }
};
