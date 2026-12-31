import React, { useState } from 'react';
import { Check, Phone, PhoneMissed, Undo2 } from 'lucide-react';
import type { AppEvent, Customer, Task } from '../types';
import { markTaskNoAnswer, noAnswerAttempts, saveSecretaryTask } from '../services/secretaryTaskUpdate';

const PHONE = /(?:\+972|0)[\d-]{8,12}/;
const stamp = (value: string) => new Date(value).toLocaleString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

const SecretaryNoAnswer: React.FC<{ tasks: Task[]; events: AppEvent[]; customers: Customer[]; ready: boolean; refresh: () => Promise<void> }> = ({ tasks, events, customers, ready, refresh }) => {
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const phoneOf = (task: Task) => {
    const event = events.find(item => item.id === task.eventId);
    return event?.phone || customers.find(item => item.id === event?.customerId)?.phone || `${task.title} ${task.notes || ''}`.match(PHONE)?.[0] || '';
  };
  const run = async (task: Task, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(task.id); setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'העדכון לא אושר בענן.'); }
    finally { setBusy(''); }
  };
  // מי שלא ניסו אותו הכי הרבה זמן מופיע ראשון
  const rows = tasks.map(task => ({ task, attempts: noAnswerAttempts(task) })).sort((a, b) => (a.attempts[0]?.at || '').localeCompare(b.attempts[0]?.at || ''));

  return <section className="h-full min-h-0 flex flex-col" aria-labelledby="no-answer-heading">
    <h2 id="no-answer-heading" className="flex items-center gap-2 text-lg font-black text-slate-900"><PhoneMissed size={20} className="text-orange-600" /> שיחות ללא מענה</h2>
    <p className="text-sm text-slate-500">ממתינות כאן בנפרד ולא נדחות למחר. מי שלא ניסו אותו הכי הרבה זמן מופיע ראשון.</p>
    {message && <p role="alert" className="mt-2 text-sm font-bold text-red-700">{message}</p>}
    <ul className="mt-3 flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200">
      {rows.map(({ task, attempts }) => {
        const phone = phoneOf(task);
        return <li key={task.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
          <div className="min-w-[14rem] flex-1">
            <p className="font-bold text-slate-900 break-words">{task.title}</p>
            <p className="text-sm text-slate-500">{attempts.length ? `${attempts.length === 1 ? 'ניסיון אחד' : `${attempts.length} ניסיונות`} · אחרון: ${stamp(attempts[0].at)}` : 'עדיין לא תועד ניסיון'}</p>
          </div>
          {phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-100 px-3 py-2 text-sm font-bold text-sky-900"><Phone size={15} /><bdi dir="ltr">{phone}</bdi></a>}
          <div className="flex flex-wrap gap-2 text-sm font-bold">
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => markTaskNoAnswer(task.id, refresh))} className="rounded-lg bg-orange-100 px-3 py-2 text-orange-900 disabled:opacity-50">{busy === task.id ? 'שומר…' : 'שוב אין מענה'}</button>
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => saveSecretaryTask(task.id, { isCompleted: true, progress: 100, completedDate: new Date().toISOString(), deskStatus: null }, refresh))} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-white disabled:opacity-50"><Check size={15} /> ענו, טופל</button>
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => saveSecretaryTask(task.id, { deskStatus: null }, refresh))} className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><Undo2 size={15} /> חזרה למשימות</button>
          </div>
        </li>;
      })}
      {!rows.length && <li className="py-8 text-center text-slate-500">{ready ? 'אין שיחות ממתינות. כשלא עונים, לוחצים "אין מענה" במשימה או בגבייה והיא עוברת לכאן.' : 'ממתינים לסנכרון…'}</li>}
    </ul>
  </section>;
};
export default SecretaryNoAnswer;
