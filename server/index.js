/**
 * שרת קטן לשליחת מיילים.
 * מריצים: cd server && npm install && node index.js
 * משתני סביבה ב-.env (או server/.env): ראה .env.example
 */
require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const path = require('path');
const { pathToFileURL } = require('url');
const express = require('express');
const cors = require('cors');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: true }));
app.use(express.json());

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return null;
  }
  return nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user, pass },
  });
}

function invokeNetlifyHandler(relativePath) {
  const url = pathToFileURL(path.join(__dirname, '..', 'netlify', 'functions', relativePath)).href;
  return import(url).then((mod) => mod.handler);
}

async function proxyNetlifyGet(relativePath, req, res) {
  try {
    const handler = await invokeNetlifyHandler(relativePath);
    const result = await handler({
      httpMethod: req.method,
      headers: req.headers,
      queryStringParameters: req.query || {},
      path: req.path,
    });
    const headers = result.headers || {};
    Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
    res.status(result.statusCode || 500).send(result.body ?? '');
  } catch (err) {
    console.error(relativePath, err);
    res.status(500).json({ success: false, error: 'Handler failed' });
  }
}

async function proxyNetlifyPost(relativePath, req, res) {
  try {
    const handler = await invokeNetlifyHandler(relativePath);
    const result = await handler({
      httpMethod: req.method,
      headers: req.headers,
      queryStringParameters: req.query || {},
      path: req.path,
      body: JSON.stringify(req.body || {}),
    });
    const headers = result.headers || {};
    Object.entries(headers).forEach(([k, v]) => res.setHeader(k, v));
    res.status(result.statusCode || 500).send(result.body ?? '');
  } catch (err) {
    console.error(relativePath, err);
    res.status(500).json({ success: false, error: 'Handler failed' });
  }
}

app.options('/api/crm-data', (_req, res) => res.sendStatus(204));
app.options('/api/gpt-data', (_req, res) => res.sendStatus(204));
app.options('/api/cashflow', (_req, res) => res.sendStatus(204));
app.options('/mcp', (_req, res) => res.sendStatus(204));
app.options('/api/mcp', (_req, res) => res.sendStatus(204));
app.get('/api/crm-data', (req, res) => proxyNetlifyGet('crm-data.js', req, res));
app.get('/api/gpt-data', (req, res) => proxyNetlifyGet('crm-data.js', req, res));
app.get('/api/cashflow', (req, res) => proxyNetlifyGet('cashflow.js', req, res));
app.post('/mcp', (req, res) => proxyNetlifyPost('mcp.js', req, res));
app.post('/api/mcp', (req, res) => proxyNetlifyPost('mcp.js', req, res));

// אותו קוד ואותה בדיקת כניסה כמו באתר החי. דורש SUPABASE_SERVICE_ROLE_KEY ב-server/.env.
// הדפים הציבוריים (booking-public) נבדקים עם netlify dev.
for (const [route, file] of Object.entries({
  '/api/admin-auth': 'admin-auth.js',
  '/api/db': 'db.js',
  '/api/send-email': 'send-email.js',
  '/api/green-invoice': 'green-invoice.js',
  '/api/gmail-reply': 'gmail-reply.js',
  '/api/gmail-sync-now': 'gmail-sync-now-background.js',
})) {
  app.post(route, (req, res) => proxyNetlifyPost(file, req, res));
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ ok: true, emailConfigured: !!getTransporter(), dbConfigured: !!(process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  if (!getTransporter()) {
    console.warn('Warning: SMTP not configured. Set SMTP_* in server/.env to send emails.');
  }
});
