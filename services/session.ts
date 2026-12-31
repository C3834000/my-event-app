/**
 * אישור הכניסה שהשרת נתן אחרי הקשת הסיסמה. נשמר עד סגירת הלשונית (כמו קודם),
 * ונשלח עם כל פנייה לנתונים. בלי אישור תקף השרת לא מחזיר דבר.
 */
const TOKEN_KEY = 'crm_admin_token';
const CALENDAR_KEY = 'crm_calendar_key';
const CHANGE_EVENT = 'crm-session-change';

const read = (key: string): string => {
  try { return sessionStorage.getItem(key) || ''; } catch { return ''; }
};

export const hasSession = (): boolean => Number(read(TOKEN_KEY).split('.')[0]) > Date.now();
export const getCalendarKey = (): string => read(CALENDAR_KEY);

export function startSession(token: string, calendarKey?: string | null) {
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(CALENDAR_KEY, calendarKey || '');
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function endSession() {
  try { sessionStorage.removeItem(TOKEN_KEY); } catch { /* אחסון חסום */ }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function onSessionChange(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

/** fetch עם אישור הכניסה. תשובת 401 מחזירה למסך הסיסמה. */
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = read(TOKEN_KEY);
  const response = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } });
  // אישור שהוחלף בזמן ההמתנה (כניסה מחדש) לא יימחק בגלל תשובה ישנה
  if (response.status === 401 && token === read(TOKEN_KEY)) endSession();
  return response;
}
