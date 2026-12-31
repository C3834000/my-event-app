/** מנקה מספר בודד לחיוג, או null אם הוא לא מספר טלפון תקין. */
const normalizeSingle = (raw: string): string | null => {
  const text = raw.trim();
  // רק ספרות ותווי הפרדה. פוסל מיילים, טקסט חופשי ומספרים שאקסל קיצר (9.7E+11).
  if (!/^\+?[\d\s\-().]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, '');
  if (text.startsWith('+') && !digits.startsWith('972')) return /^\d{8,15}$/.test(digits) ? `+${digits}` : null;

  const local = digits.replace(/^(00)?972/, '').replace(/^0/, '');
  // נייד / 07X: 9 ספרות אחרי ה-0. קווי: 8 ספרות אחרי ה-0.
  if (/^[57]\d{8}$/.test(local) || /^[23489]\d{7}$/.test(local)) return `0${local}`;
  // 1-700 / 1-800 מחויגים בלי 0 מוביל.
  return /^1[78]00\d{6}$/.test(digits) ? digits : null;
};

/** קישור חיוג (tel:) למספר כפי שנשמר במערכת. אם יש כמה מספרים בשדה, הראשון התקין. */
export const dialHref = (phone?: string | null): string | null => {
  const text = String(phone ?? '').trim();
  if (!text) return null;
  const number = normalizeSingle(text)
    ?? text.split(/[\s,;/]+/).map(normalizeSingle).find(Boolean);
  return number ? `tel:${number}` : null;
};
