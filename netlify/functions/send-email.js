import { denyUnlessAdmin } from './lib/adminSession.mjs';
import { sendMail } from './lib/sendMail.mjs';

export const handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  const denied = denyUnlessAdmin(event, headers);
  if (denied) return denied;

  const { statusCode, body } = await sendMail(JSON.parse(event.body || '{}'));
  return { statusCode, headers, body: JSON.stringify(body) };
};
