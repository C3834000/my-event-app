import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleDollarSign, Mail, Phone, X } from 'lucide-react';
import type { AppEvent, Customer, Task } from '../types';
import { useApp } from '../context/AppContext';
import { collectionTaskId, saveCollectionFollowUp } from '../services/secretaryCollections';
import { tasksService } from '../services/supabase';
import { eventOpenAmount, excludeEventFromKpis, numMoney, parseEventDateKey } from '../services/eventKpi';
import { isConfirmedBookingStatus } from '../services/bookingApproval';
import SecretaryPayment from './SecretaryPayment';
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

  return <section className="h-full min-h-0 flex flex-col" aria-labelledby="secretary-collections-heading">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 shrink-0">
      <h2 id="secretary-collections-heading" className="flex items-center gap-2 text-lg font-black text-slate-900"><CircleDollarSign size={20} className="text-amber-700" /> גבייה</h2>
      <div className="flex flex-wrap gap-1">{viewTabs.map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${view === key ? 'bg-amber-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}</div>
      <input value={search} onChange={event => setSearch(event.target.value)} placeholder="חיפוש שם או טלפון" aria-label="חיפוש בגבייה" className="min-w-[9rem] flex-1 max-w-xs rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
    </div>
    <div className="mt-2 flex flex-wrap items-center gap-x-4 text-sm text-slate-600 shrink-0">
      {ready && <p><strong className="text-slate-900 tabular-nums">{money(total)}</strong> · {rows.length} {view === 'paid' ? 'תשלומים' : 'אירועים'}</p>}
      {view === 'paid' && <label>תקופה: <select value={paidRange} onChange={event => setPaidRange(event.target.value as 'month' | 'all')} className="rounded border border-slate-300 bg-white px-2 py-1"><option value="month">החודש</option><option value="all">הכול</option></select></label>}
      {notice && <p role="status" className="font-bold text-emerald-800">{notice}</p>}
    </div>
    <ul className="mt-2 flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200">
      {ready && rows.map(item => {
        const follow = tasks.find(task => task.id === collectionTaskId(item.event.id));
        const phone = phoneOf(item);
        return <li key={item.event.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 pl-2">
          <div className="min-w-[13rem] flex-1">
            <Link to={`/events?eventId=${encodeURIComponent(item.event.id)}`} className="font-bold text-slate-900 hover:underline">{nameOf(item)}</Link>
            <p className="text-sm text-slate-500">{view === 'paid' ? `${parseEventDateKey(item.event.paymentDate) ? `שולם ${dateLabel(item.event.paymentDate)}` : 'ללא תאריך תשלום'} · ${item.event.paymentStatus} · ` : ''}אירוע {dateLabel(item.event.date)}{follow?.deskStatus === 'no_answer' && view !== 'paid' ? <strong className="text-orange-800"> · אין מענה</strong> : follow?.dueDate && !follow.isCompleted && view !== 'paid' ? <strong className="text-amber-800"> · מעקב {dateLabel(follow.dueDate)}</strong> : null}</p>
          </div>
          {view !== 'paid' && phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1 text-sm font-bold text-sky-800"><Phone size={14} /><bdi dir="ltr">{phone}</bdi></a>}
          <strong className={`min-w-[5.5rem] text-left tabular-nums ${view === 'paid' ? 'text-emerald-800' : 'text-slate-900'}`}>{money(item.amount)}</strong>
          {view !== 'paid' && <span className="flex gap-2 text-sm font-bold"><button type="button" onClick={() => { setNotice(''); setPaying(item); }} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-white">שולם</button><button type="button" onClick={() => { setNotice(''); open(item); }} className="rounded-lg bg-amber-100 px-3 py-1.5 text-amber-900">טיפול</button></span>}
        </li>;
      })}
      {(!ready || !rows.length) && <li className="py-8 text-center text-slate-500">{!ready ? 'ממתינים לסנכרון…' : query ? 'לא נמצאו תוצאות.' : view === 'paid' ? 'עדיין לא נרשמו תשלומים החודש.' : 'אין יתרות פתוחות כאן.'}</li>}
    </ul>
    {paying && <SecretaryPayment event={paying.event} name={nameOf(paying)} balance={paying.amount} today={today} onClose={() => setPaying(null)} onSaved={text => { setPaying(null); setNotice(text); }} />}

    {selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/60 p-3" role="dialog" aria-modal="true" aria-label="טיפול בגבייה"><div className="w-full max-w-xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
      <div className="flex justify-between items-start gap-2"><div className="min-w-0"><h3 className="font-black text-lg">טיפול בגבייה · {selected.customer?.name || selected.event.title}</h3><p className="text-sm text-slate-500">{selected.event.title} · {dateLabel(selected.event.date)} · יתרה {money(selected.amount)}</p></div><button type="button" onClick={() => setSelected(null)} aria-label="סגירה"><X size={20} /></button></div>
      {(selected.event.phone || selected.customer?.phone) && <a href={`tel:${(selected.event.phone || selected.customer?.phone || '').replace(/[^+\d]/g, '')}`} className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-sky-700"><Phone size={14} /> {selected.event.phone || selected.customer?.phone}</a>}
      <div className="mt-3 flex gap-2 border-b border-slate-200 pb-2"><button type="button" onClick={() => { setTab('follow'); setMessage(''); }} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === 'follow' ? 'bg-amber-100 text-amber-900' : 'text-slate-500'}`}>תיעוד ותזכורת</button><button type="button" onClick={() => { setTab('mail'); setMessage(''); }} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${tab === 'mail' ? 'bg-sky-100 text-sky-800' : 'text-slate-500'}`}><Mail size={14} className="inline" /> מייל</button></div>
      {tab === 'follow' ? <div className="mt-3 space-y-3"><div className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-xs font-black text-slate-600">תיעוד אחרון</p>{loadingTask ? <p className="text-xs text-slate-500">טוענת…</p> : task?.activityLog?.length ? <ul className="mt-1 space-y-1">{task.activityLog.slice(-2).reverse().map(entry => <li key={entry.id} className="text-xs text-slate-700"><span className="text-slate-400">{new Date(entry.at).toLocaleDateString('he-IL')} · </span>{entry.text}</li>)}</ul> : <p className="text-xs text-slate-500">אין תיעוד עדיין.</p>}{task?.dueDate && !task.isCompleted && <p className="mt-1 text-xs font-bold text-amber-800">מעקב נקבע ל־{dateLabel(task.dueDate)}{task.dueTime ? ` בשעה ${task.dueTime.slice(0, 5)}` : ''}</p>}{task?.activityLog && task.activityLog.length > 2 && <Link to={`/tasks?taskId=${encodeURIComponent(task.id)}`} className="text-xs font-bold text-violet-700">לתיעוד המלא במשימה</Link>}</div>
        <label className="block text-sm font-bold">הערה על השיחה או הטיפול<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} placeholder="לדוגמה: דיברנו, ביקשו לחזור ביום ראשון" className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-sm font-bold">תאריך למעקב<input type="date" value={date} onChange={event => setDate(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="text-sm font-bold">שעה<input type="time" value={time} onChange={event => setTime(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label></div>
        <div className="flex gap-2 text-xs"><span className="text-slate-500">בחירה מהירה:</span><button type="button" onClick={() => setDate(addCalendarDays(localDateKey(new Date()), 1))} className="font-bold text-amber-800">מחר</button><button type="button" onClick={() => setDate(addCalendarDays(localDateKey(new Date()), 7))} className="font-bold text-amber-800">בעוד שבוע</button></div>
        <p className="text-xs text-slate-500">תאריך המעקב יוצר משימה למזכירה ותזכורת ב־CRM. שמירת הערה ללא תאריך יוצרת משימה פתוחה למעקב.</p><button type="button" disabled={busy || loadingTask || (!note.trim() && !date)} onClick={() => void save()} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'שומרת…' : 'שמירת הטיפול'}</button> <button type="button" disabled={busy || loadingTask} onClick={() => void noAnswer()} className="rounded-lg bg-orange-100 px-4 py-2 text-sm font-bold text-orange-900 disabled:opacity-50">אין מענה</button>
      </div> : <form onSubmit={(event) => void send(event)} className="mt-3 space-y-2"><label className="block text-sm font-bold">אל<input type="email" required value={to} onChange={event => setTo(event.target.value)} dir="ltr" className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="block text-sm font-bold">נושא<input required value={subject} onChange={event => setSubject(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><label className="block text-sm font-bold">תוכן ההודעה<textarea required rows={4} value={body} onChange={event => setBody(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 p-2 text-sm font-normal" /></label><button disabled={busy || sent} className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'שולחת…' : sent ? 'נשלח' : 'שליחת מייל'}</button></form>}
      {message && <p role="status" className="mt-3 text-sm font-bold text-slate-700">{message}</p>}
    </div></div>}
  </section>;
};
export default SecretaryCollections;
