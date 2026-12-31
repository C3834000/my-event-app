import { calendarKey, issueAdminToken, sameSecret } from './lib/adminSession.mjs';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
};

/** משווה את הסיסמה למשתנה הסביבה ADMIN_PASSWORD. הסיסמה לא נשמרת בקוד. */
export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false }) };
  }

  const expected = String(process.env.ADMIN_PASSWORD || '');
  if (!expected) {
    return {
      statusCode: 503,
      headers: CORS,
      body: JSON.stringify({ ok: false, error: 'ADMIN_PASSWORD is not configured' }),
    };
  }

  let password = '';
  try {
    password = String(JSON.parse(event.body || '{}').password || '');
  } catch {
    password = '';
  }

  if (!sameSecret(password, expected)) {
    await new Promise((resolve) => setTimeout(resolve, 1000)); // מאט ניחוש סיסמאות
    return { statusCode: 401, headers: CORS, body: JSON.stringify({ ok: false }) };
  }

  const token = issueAdminToken();
  if (!token) {
    return { statusCode: 503, headers: CORS, body: JSON.stringify({ ok: false, error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }) };
  }
  return { statusCode: 200, headers: CORS, body: JSON.stringify({ ok: true, token, calendarKey: calendarKey() }) };
};
