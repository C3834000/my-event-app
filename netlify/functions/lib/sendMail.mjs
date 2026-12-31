import nodemailer from 'nodemailer';

// ניקוי תווים בלתי-נראים (סימני כיווניות RTL וכו') שגורמים לדומיין Punycode שגוי
const sanitizeAddress = (value) =>
  String(value || '')
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u061C\uFEFF\u00A0]/g, '')
    .replace(/\s+/g, '')
    .trim();

/** שולח מייל מתיבת העסק. נקרא רק אחרי בדיקת כניסה, או עם נוסח קבוע של השרת. */
export async function sendMail({ to, subject, text, html }, env = process.env) {
  const cleanTo = Array.isArray(to) ? to.map(sanitizeAddress).filter(Boolean) : sanitizeAddress(to);

  if (!cleanTo || !cleanTo.length || !subject) {
    return { statusCode: 400, body: ({ error: 'Missing to or subject' }) };
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, FROM_EMAIL, FROM_NAME } = env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    return { statusCode: 503, body: ({ error: 'Email not configured on server' }) };
  }

  const port = Number(SMTP_PORT) || 587;
  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  try {
    await transporter.sendMail({
      from: `"${FROM_NAME || 'קליכיף'}" <${FROM_EMAIL || SMTP_USER}>`,
      to: Array.isArray(cleanTo) ? cleanTo.join(', ') : cleanTo,
      subject,
      text: text || (html ? html.replace(/<[^>]+>/g, '') : ''),
      html: html || undefined,
    });
    return { statusCode: 200, body: ({ success: true }) };
  } catch (err) {
    const message = err.message || String(err);
    const authFailed =
      /Invalid login|535|Authentication failed|EAUTH|bad credentials|Username and Password not accepted/i.test(
        message
      );
    const payload = {
      success: false,
      error: message,
      ...(authFailed && {
        hint:
          'אימות SMTP נכשל. ב-Gmail צריך "סיסמת אפליקציה" (לא סיסמת הגוגל הרגילה), ולעדכן ב-Netlify: Site configuration -> Environment variables -> SMTP_PASS. SMTP_USER = full Gmail. If FROM_EMAIL is set, use same as SMTP_USER. After env changes: Trigger deploy. Gmail needs App Password, not login password.',
      }),
    };
    return { statusCode: 500, body: (payload) };
  }
}
