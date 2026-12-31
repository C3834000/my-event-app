import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { emailsService } from '../services/supabase';
import type { Email } from '../types';
import { desk } from './secretaryStyle';

const sentLabel = (value?: string) => { const date = new Date(value || ''); return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }); };

const SecretaryMail: React.FC = () => {
  const { userEmail, emailsSyncing, syncGmail } = useApp();
  const [emails, setEmails] = useState<Email[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    try { const rows = await emailsService.getAll(); if (!Array.isArray(rows)) throw new Error('Invalid response'); setEmails(rows); setLoaded(true); setError(false); }
    catch { setError(true); }
  }, []);
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 60000); return () => window.clearInterval(timer); }, [refresh]);
  const { rows, unreadCount } = useMemo(() => {
    const incoming = emails.filter(email => email.direction === 'inbound').sort((a, b) => (b.sentAt || b.createdAt || '').localeCompare(a.sentAt || a.createdAt || ''));
    const group = (items: Email[]) => { const seen = new Set<string>(); return items.filter(item => { const id = item.threadId || item.id; if (seen.has(id)) return false; seen.add(id); return true; }); };
    const unread = group(incoming.filter(email => email.isRead === false));
    return { rows: unread.length ? unread : group(incoming), unreadCount: unread.length };
  }, [emails]);
  const requestSync = async () => { setMessage(''); const result = await syncGmail(); setMessage(result.ok ? 'הסנכרון התחיל ברקע.' : 'לא ניתן להתחיל סנכרון.'); };
  return <section className={`h-full ${desk.pane}`} aria-labelledby="secretary-mail-heading">
    <div className={desk.paneHead}><h2 id="secretary-mail-heading" className={desk.heading}>דואר קליכיף</h2><p className="min-w-0 flex-1 truncate text-[15px] text-desk-muted">{unreadCount ? `${unreadCount} שיחות שלא נקראו` : 'אין שיחות שלא נקראו'} · <bdi dir="ltr">{userEmail}</bdi></p>
      {message && <span role="status" className="text-[15px] text-desk-muted">{message}</span>}
      <button type="button" disabled={emailsSyncing} onClick={() => void requestSync()} className={desk.secondary}><RefreshCw size={16} />{emailsSyncing ? 'מסנכרן…' : 'בדיקת דואר חדש'}</button><Link to="/mail" className={desk.primary}>לכל הדואר</Link></div>
    <div className="flex-1 min-h-0 overflow-y-auto">{error ? <p className="bg-red-50 px-5 py-2 text-red-800">לא ניתן לטעון את הדואר כרגע{loaded ? '; מוצג מידע קודם.' : '.'}</p> : !loaded ? <p className={desk.empty}>טוען דואר…</p> : rows.length ? rows.map(email => <Link key={email.id} to={`/mail?threadId=${encodeURIComponent(email.threadId || email.id)}`} className="grid items-baseline gap-x-5 border-b border-desk-line px-5 py-3 hover:bg-desk-bg md:grid-cols-[13rem_minmax(0,1fr)_auto]"><span className="truncate font-semibold text-desk-navy">{email.fromName || email.fromEmail || 'שולח לא ידוע'}</span><span className={`truncate ${email.isRead === false ? 'font-bold' : ''}`}>{email.subject || '(ללא נושא)'}</span><time className="text-[15px] text-desk-muted">{sentLabel(email.sentAt || email.createdAt)}</time></Link>) : <p className={desk.empty}>אין הודעות נכנסות בנתונים שנטענו.</p>}</div>
  </section>;
};
export default SecretaryMail;
