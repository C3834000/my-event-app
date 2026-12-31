import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

/**
 * כניסת מנהל: אחרי סיסמה נכונה השרת נותן אישור חתום עם תפוגה, וכל פעולה על נתוני
 * לקוחות דורשת אותו. החתימה תלויה גם בסיסמה — החלפת סיסמה מנתקת את כל המחוברים.
 */
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;

function secretFor(purpose, env) {
  const service = String(env.SUPABASE_SERVICE_ROLE_KEY || '');
  const password = String(env.ADMIN_PASSWORD || '');
  if (!service || !password) return null;
  // כתובת היומן אינה תלויה בסיסמה, כדי שהחלפת סיסמה לא תנתק את יומן Google
  return createHash('sha256').update(purpose === 'calendar' ? `calendar:${service}` : `session:${service}:${password}`).digest();
}

export function sameSecret(left, right) {
  const a = createHash('sha256').update(String(left), 'utf8').digest();
  const b = createHash('sha256').update(String(right), 'utf8').digest();
  return timingSafeEqual(a, b);
}

export function issueAdminToken(env = process.env, now = Date.now()) {
  const secret = secretFor('session', env);
  if (!secret) return null;
  const expires = String(now + SESSION_MS);
  return `${expires}.${createHmac('sha256', secret).update(expires).digest('base64url')}`;
}

export function verifyAdminToken(token, env = process.env, now = Date.now()) {
  const secret = secretFor('session', env);
  const match = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ''));
  if (!secret || !match || Number(match[1]) <= now) return false;
  return sameSecret(match[2], createHmac('sha256', secret).update(match[1]).digest('base64url'));
}

export function calendarKey(env = process.env) {
  const secret = secretFor('calendar', env);
  return secret ? createHmac('sha256', secret).update('feed').digest('hex').slice(0, 40) : null;
}

export function isAdminRequest(event, env = process.env) {
  const headers = event.headers || {};
  const value = String(headers.authorization || headers.Authorization || '');
  return value.startsWith('Bearer ') && verifyAdminToken(value.slice(7).trim(), env);
}

/** מחזיר תשובת סירוב, או null כשהמבקש מחובר */
export function denyUnlessAdmin(event, headers = {}) {
  if (isAdminRequest(event)) return null;
  return {
    statusCode: 401,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ ok: false, success: false, error: 'נדרשת כניסה למערכת' }),
  };
}

/** מפתח השרת בלבד. אין נפילה למפתח הציבורי: הוא חסום במסד והיה מחזיר רשימות ריקות. */
export function getServerSupabase(env = process.env) {
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
