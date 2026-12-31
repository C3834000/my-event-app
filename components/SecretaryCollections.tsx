import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, Search, X } from 'lucide-react';
import type { AppEvent, Customer, Task } from '../types';
import { useApp } from '../context/AppContext';
import { collectionTaskId, saveCollectionFollowUp } from '../services/secretaryCollections';
import { tasksService } from '../services/supabase';
import { eventOpenAmount, excludeEventFromKpis, numMoney, parseEventDateKey } from '../services/eventKpi';
import { isConfirmedBookingStatus } from '../services/bookingApproval';
import SecretaryPayment from './SecretaryPayment';
import { desk } from './secretaryStyle';
import { addCalendarDays, localDateKey } from '../services/secretaryDesk';

type View = 'debt' | 'future' | 'paid';
type DebtItem = { event: AppEvent; customer?: Customer; amount: number };
const money = (value: number) => `₪${Math.round(value).toLocaleString('he-IL')}`;
const dateLabel = (value?: string) => { const key = parseEventDateKey(value); return key ? key.split('-').reverse().join('.') : 'ללא תאריך'; };

const SecretaryCollections: React.FC<{ debt: DebtItem[]; events: AppEvent[]; customers: Customer[]; today: string; tasks: Task[]; ready: boolean; refresh: () => Promise<void> }> = ({ debt, events, customers, today, tasks, ready, refresh }) => {
  const { replyToEmail } = useApp();
  const [view, setView] = useState<View>('debt');
  const [paidRange, setPaidRange] = useState<'month' | 'all'>('month');
  const [search, setSearch] = useState('');
  const [paying, setPaying] = useState<DebtItem | null>(null);
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<DebtItem | null>(null);
  const [tab, setTab] = useState<'follow' | 'mail'>('follow');
  const [task, setTask] = useState<Task | null>(null);
  const [loadingTask, setLoadingTask] = useState(false);
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('09:00');
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState('');
  const { future, paid } = useMemo(() => {
    const byId = new Map<string, Customer>(customers.map(customer => [customer.id, customer]));
    const item = (event: AppEvent, amount: number): DebtItem => ({ event, customer: byId.get(event.customerId), amount });
    const dateOf = (event: AppEvent) => parseEventDateKey(event.date) || '';
    const paidOn = (event: AppEvent) => parseEventDateKey(event.paymentDate) || '';
    const active = events.filter(event => !excludeEventFromKpis(event));
    return {
      future: active.filter(event => isConfirmedBookingStatus(event.status) && dateOf(event) >= today && eventOpenAmount(event) > 0).sort((a, b) => dateOf(a).localeCompare(dateOf(b))).map(event => item(event, eventOpenAmount(event))),
      paid: active.filter(event => numMoney(event.paidAmount) > 0).sort((a, b) => paidOn(b).localeCompare(paidOn(a)) || dateOf(b).localeCompare(dateOf(a))).map(event => item(event, numMoney(event.paidAmount))),
    };
  }, [events, customers, today]);
  const paidShown = paidRange === 'all' ? paid : paid.filter(item => { const key = parseEventDateKey(item.event.paymentDate); return !!key && key <= today && key.slice(0, 7) === today.slice(0, 7); });
  const query = search.trim().toLowerCase();
  const nameOf = (item: DebtItem) => item.customer?.name || item.event.title || 'ללא שם';
  const phoneOf = (item: DebtItem) => item.event.phone || item.customer?.phone || '';
  const rows = (view === 'debt' ? debt : view === 'future' ? future : paidShown).filter(item => !query || `${nameOf(item)} ${item.event.title} ${phoneOf(item)}`.toLowerCase().includes(query));
  const total = rows.reduce((sum, item) => sum + item.amount, 0);
  const viewTabs: [View, string][] = [['debt', 'לגבייה'], ['future', 'אירועים שטרם התקיימו'], ['paid', 'שולם']];

  const open = (item: DebtItem) => {
    setSelected(item); setTab('follow'); setTask(null); setNote(''); setDate(''); setTime('09:00'); setMessage(''); setSent(false);
    setTo(item.event.email || item.customer?.email || '');
    setSubject(`מעקב תשלום – ${item.event.title || 'אירוע'}`);
    setBody(`שלום,\n\nאשמח לעדכון לגבי יתרת התשלום עבור ${item.event.title || 'האירוע'} (${money(item.amount)}).\n\nתודה רבה`);
  };
  useEffect(() => {
    if (!selected) return;
    let active = true; setLoadingTask(true);
    void tasksService.getById(collectionTaskId(selected.event.id)).then(row => { if (active) setTask(row); }).catch(() => { if (active) setMessage('לא ניתן לטעון את תיעוד הגבייה כעת.'); }).finally(() => { if (active) setLoadingTask(false); });
    return () => { active = false; };
  }, [selected]);

  const save = async () => {
    if (!selected || busy) return; setBusy(true); setMessage('');
    try {
      await saveCollectionFollowUp(selected.event, note, date, time, refresh);
      setNote(''); setDate('');
      try { setTask(await tasksService.getById(collectionTaskId(selected.event.id))); setMessage('הטיפול נשמר.'); }
      catch { setMessage('הטיפול נשמר. רעננו כדי לראות את התיעוד.'); }
    } catch (error) { setMessage(error instanceof Error ? error.message : 'לא התקבל אישור לשמירה.'); }
    finally { setBusy(false); }
  };
  const noAnswer = async () => {
    if (!selected || busy) return; setBusy(true); setMessage('');
    try { await saveCollectionFollowUp(selected.event, '', '', '', refresh, tasksService, true); setSelected(null); setNotice('השיחה תועדה ועברה ללשונית "אין מענה".'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'לא התקבל אישור לשמירה.'); }
    finally { setBusy(false); }
  };
  const send = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selected || busy || sent) return; setBusy(true); setMessage('');
    try {
      const result = await replyToEmail({ to: to.trim(), subject: subject.trim(), text: body.trim(), customerId: selected.event.customerId || null });
      if (!result.ok) { setMessage('לא התקבל אישור לשליחה. בדקו את הדואר היוצא לפני ניסיון נוסף.'); return; }
      setSent(true); setMessage('המייל נשלח.');
    } catch { setMessage('לא התקבל אישור לשליחה. בדקו את הדואר היוצא לפני ניסיון נוסף.'); }
    finally { setBusy(false); }
  };

  const asideTitle = view === 'debt' ? 'נותר לגבות' : view === 'future' ? 'צפוי להתקבל' : paidRange === 'month' ? 'התקבל החודש' : 'התקבל בסך הכול';
  const countLabel = view === 'debt' ? 'אירועים שהתקיימו' : view === 'future' ? 'אירועים שטרם התקיימו' : 'תשלומים';

  return <div className="h-full min-h-0 grid gap-5 max-lg:grid-rows-[auto_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_300px]">
    <section className={`${desk.pane} max-lg:order-last`} aria-label="גבייה">
      <div className={desk.paneHead}>
        <div className="flex flex-wrap gap-1.5">{viewTabs.map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={desk.tab(view === key)}>{label}</button>)}</div>
        {view === 'paid' && <select value={paidRange} onChange={event => setPaidRange(event.target.value as 'month' | 'all')} aria-label="תקופה" className={`${desk.field} !py-1.5`}><option value="month">החודש</option><option value="all">כל התקופה</option></select>}
        <label className={`${desk.field} flex w-full items-center gap-2 !py-1.5 focus-within:border-desk-navy sm:mr-auto sm:w-56`}><Search size={17} className="shrink-0 text-desk-muted" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="שם או טלפון" aria-label="חיפוש בגבייה" className="min-w-0 flex-1 bg-transparent placeholder:text-desk-muted focus:outline-none" /></label>
      </div>
      {notice && <p role="status" className="shrink-0 bg-desk-selected px-5 py-2 font-semibold text-desk-navy">{notice}</p>}
      <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-desk-line">
        {ready && rows.map(item => {
          const follow = tasks.find(task => task.id === collectionTaskId(item.event.id));
          const phone = phoneOf(item);
          const paidDate = parseEventDateKey(item.event.paymentDate);
          return <li key={item.event.id} className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-5 py-2">
            <div className="min-w-[12rem] flex-1">
              <Link to={`/events?eventId=${encodeURIComponent(item.event.id)}`} className="block break-words font-bold leading-tight hover:underline">{nameOf(item)}</Link>
              <p className="text-[15px] leading-snug text-desk-muted">{view === 'paid' ? `${paidDate ? `שולם ב־${dateLabel(paidDate)}` : 'ללא תאריך תשלום'}, ${item.event.paymentStatus}` : `אירוע ב־${dateLabel(item.event.date)}`}{view === 'paid' ? null : follow?.deskStatus === 'no_answer' ? <strong className="text-desk-gold"> · אין מענה</strong> : follow?.dueDate && !follow.isCompleted ? <strong className="text-desk-gold"> · מעקב ב־{dateLabel(follow.dueDate)}</strong> : null}</p>
            </div>
            {view !== 'paid' && phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="w-32 tabular-nums hover:underline"><bdi dir="ltr">{phone}</bdi></a>}
            <strong className={`w-24 font-desk-title text-xl font-medium tabular-nums ${view === 'paid' ? 'text-[#23704d]' : 'text-desk-navy'}`}>{money(item.amount)}</strong>
            {view !== 'paid' && <span className="flex gap-2"><button type="button" onClick={() => { setNotice(''); open(item); }} className={`${desk.secondary} !py-1.5`}>טיפול</button><button type="button" onClick={() => { setNotice(''); setPaying(item); }} className={`${desk.primary} !py-1.5`}>שולם</button></span>}
          </li>;
        })}
        {(!ready || !rows.length) && <li className={desk.empty}>{!ready ? 'ממתינים לסנכרון…' : query ? 'לא נמצאו תוצאות.' : view === 'paid' ? 'עדיין לא נרשמו תשלומים החודש.' : 'אין יתרות פתוחות כאן.'}</li>}
      </ul>
    </section>
    <aside className={`${desk.pane} px-6 py-3 lg:overflow-y-auto lg:py-5`}>
      <div className="max-lg:flex max-lg:flex-wrap max-lg:items-baseline max-lg:gap-x-3">
        <h2 className="font-semibold text-desk-muted">{asideTitle}</h2>
        <p className="font-desk-title text-2xl font-medium leading-tight text-desk-navy tabular-nums lg:text-4xl">{ready ? money(total) : '—'}</p>
        {ready && <p className="text-[15px] text-desk-muted">{rows.length} {countLabel}</p>}
      </div>
      {ready && view !== 'paid' && !!paid.length && <div className="mt-5 border-t border-desk-line pt-4 max-lg:hidden">
        <h3 className={desk.label}>שולם לאחרונה</h3>
        <ul>{paid.slice(0, 4).map(item => <li key={item.event.id} className="flex justify-between gap-3 py-1.5"><span className="min-w-0"><span className="block truncate">{nameOf(item)}</span><span className="block truncate text-sm text-desk-muted">{dateLabel(item.event.paymentDate)}, {item.event.paymentStatus}</span></span><strong className="shrink-0 text-[#23704d] tabular-nums">{money(item.amount)}</strong></li>)}</ul>
        <button type="button" onClick={() => setView('paid')} className={`${desk.link} mt-1`}>לכל התשלומים</button>
      </div>}
    </aside>
    {paying && <SecretaryPayment event={paying.event} name={nameOf(paying)} balance={paying.amount} today={today} onClose={() => setPaying(null)} onSaved={text => { setPaying(null); setNotice(text); }} />}

    {selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-desk-navy-dark/60 p-3" role="dialog" aria-modal="true" aria-label="טיפול בגבייה"><div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
      <div className="flex justify-between items-start gap-2"><div className="min-w-0"><h3 className="font-desk-title text-xl font-medium text-desk-navy">טיפול בגבייה · {selected.customer?.name || selected.event.title}</h3><p className="text-sm text-desk-muted">{selected.event.title} · {dateLabel(selected.event.date)} · יתרה {money(selected.amount)}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="סגירה"><X size={20} /></button></div>
      {(selected.event.phone || selected.customer?.phone) && <a href={`tel:${(selected.event.phone || selected.customer?.phone || '').replace(/[^+\d]/g, '')}`} className="mt-2 inline-flex items-center gap-1 font-bold text-desk-navy"><Phone size={14} /> {selected.event.phone || selected.customer?.phone}</a>}
      <div className="mt-3 flex gap-2 border-b border-desk-line pb-2"><button type="button" onClick={() => { setTab('follow'); setMessage(''); }} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === 'follow' ? 'bg-desk-navy text-white' : 'text-desk-muted'}`}>תיעוד ותזכורת</button><button type="button" onClick={() => { setTab('mail'); setMessage(''); }} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === 'mail' ? 'bg-desk-navy text-white' : 'text-desk-muted'}`}><Mail size={14} className="inline" /> מייל</button></div>
      {tab === 'follow' ? <div className="mt-3 space-y-3"><div className="rounded-lg bg-desk-bg px-3 py-2"><p className="text-sm font-bold text-desk-gold">תיעוד אחרון</p>{loadingTask ? <p className="text-xs text-desk-muted">טוען…</p> : task?.activityLog?.length ? <ul className="mt-1 space-y-1">{task.activityLog.slice(-2).reverse().map(entry => <li key={entry.id} className="text-xs text-desk-ink"><span className="text-desk-muted">{new Date(entry.at).toLocaleDateString('he-IL')} · </span>{entry.text}</li>)}</ul> : <p className="text-xs text-desk-muted">אין תיעוד עדיין.</p>}{task?.dueDate && !task.isCompleted && <p className="mt-1 text-xs font-bold text-desk-gold">מעקב נקבע ל־{dateLabel(task.dueDate)}{task.dueTime ? ` בשעה ${task.dueTime.slice(0, 5)}` : ''}</p>}{task?.activityLog && task.activityLog.length > 2 && <Link to={`/tasks?taskId=${encodeURIComponent(task.id)}`} className="text-xs font-bold text-desk-navy">לתיעוד המלא במשימה</Link>}</div>
        <label className="block text-sm font-bold">הערה על השיחה או הטיפול<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} placeholder="לדוגמה: דיברנו, ביקשו לחזור ביום ראשון" className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-sm font-bold">תאריך למעקב<input type="date" value={date} onChange={event => setDate(event.target.value)} className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label><label className="text-sm font-bold">שעה<input type="time" value={time} onChange={event => setTime(event.target.value)} className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label></div>
        <div className="flex gap-2 text-xs"><span className="text-desk-muted">בחירה מהירה:</span><button type="button" onClick={() => setDate(addCalendarDays(localDateKey(new Date()), 1))} className="font-bold text-desk-gold">מחר</button><button type="button" onClick={() => setDate(addCalendarDays(localDateKey(new Date()), 7))} className="font-bold text-desk-gold">בעוד שבוע</button></div>
        <p className="text-xs text-desk-muted">תאריך המעקב יוצר משימה למזכירה ותזכורת ב־CRM. שמירת הערה ללא תאריך יוצרת משימה פתוחה למעקב.</p><button type="button" disabled={busy || loadingTask || (!note.trim() && !date)} onClick={() => void save()} className={desk.primary}>{busy ? 'שומר…' : 'שמירת הטיפול'}</button> <button type="button" disabled={busy || loadingTask} onClick={() => void noAnswer()} className={desk.gold}>אין מענה</button>
      </div> : <form onSubmit={(event) => void send(event)} className="mt-3 space-y-2"><label className="block text-sm font-bold">אל<input type="email" required value={to} onChange={event => setTo(event.target.value)} dir="ltr" className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label><label className="block text-sm font-bold">נושא<input required value={subject} onChange={event => setSubject(event.target.value)} className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label><label className="block text-sm font-bold">תוכן ההודעה<textarea required rows={4} value={body} onChange={event => setBody(event.target.value)} className="mt-1 w-full rounded-lg border border-desk-line p-2 text-sm font-normal" /></label><button disabled={busy || sent} className={desk.primary}>{busy ? 'שולח…' : sent ? 'נשלח' : 'שליחת מייל'}</button></form>}
      {message && <p role="status" className="mt-3 text-sm font-bold text-desk-ink">{message}</p>}
    </div></div>}
  </div>;
};
export default SecretaryCollections;
