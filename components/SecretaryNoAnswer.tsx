import React, { useState } from 'react';
import { Check, Phone, PhoneMissed, Undo2 } from 'lucide-react';
import type { AppEvent, Customer, Task } from '../types';
import { eventForTask } from '../utils/eventTasks';
import { deskTaskPhone } from '../services/secretaryDesk';
import { desk } from './secretaryStyle';
import { markTaskNoAnswer, noAnswerAttempts, saveSecretaryTask } from '../services/secretaryTaskUpdate';

const stamp = (value: string) => new Date(value).toLocaleString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

const SecretaryNoAnswer: React.FC<{ tasks: Task[]; events: AppEvent[]; customers: Customer[]; ready: boolean; refresh: () => Promise<void> }> = ({ tasks, events, customers, ready, refresh }) => {
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const run = async (task: Task, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(task.id); setMessage('');
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'העדכון לא אושר בענן.'); }
    finally { setBusy(''); }
  };
  // מי שלא ניסו אותו הכי הרבה זמן מופיע ראשון
  const rows = tasks.map(task => ({ task, attempts: noAnswerAttempts(task) })).sort((a, b) => (a.attempts[0]?.at || '').localeCompare(b.attempts[0]?.at || ''));

  return <section className={`h-full ${desk.pane}`} aria-labelledby="no-answer-heading">
    <div className={desk.paneHead}><h2 id="no-answer-heading" className={desk.heading}>שיחות ללא מענה</h2><p className="text-[15px] text-desk-muted">מי שלא ניסו אותו הכי הרבה זמן מופיע ראשון.</p></div>
    {message && <p role="alert" className="shrink-0 bg-red-50 px-5 py-2 font-semibold text-red-800">{message}</p>}
    <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-desk-line">
      {rows.map(({ task, attempts }) => {
        const phone = deskTaskPhone(task, eventForTask(events, task), customers);
        return <li key={task.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <div className="min-w-[14rem] flex-1">
            <p className="font-bold break-words">{task.title}</p>
            <p className="text-[15px] text-desk-muted">{attempts.length ? `${attempts.length === 1 ? 'ניסיון אחד' : `${attempts.length} ניסיונות`} · אחרון: ${stamp(attempts[0].at)}` : 'עדיין לא תועד ניסיון'}</p>
          </div>
          {phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className={desk.secondary}><Phone size={15} /><bdi dir="ltr">{phone}</bdi></a>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => markTaskNoAnswer(task.id, refresh))} className={desk.gold}><PhoneMissed size={16} />{busy === task.id ? 'שומר…' : 'שוב אין מענה'}</button>
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => saveSecretaryTask(task.id, { isCompleted: true, progress: 100, completedDate: new Date().toISOString(), deskStatus: null }, refresh))} className={desk.primary}><Check size={15} /> ענו, טופל</button>
            <button type="button" disabled={!!busy} onClick={() => void run(task, () => saveSecretaryTask(task.id, { deskStatus: null }, refresh))} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-2 font-semibold text-desk-muted hover:text-desk-navy disabled:opacity-50"><Undo2 size={15} /> חזרה למשימות</button>
          </div>
        </li>;
      })}
      {!rows.length && <li className={desk.empty}>{ready ? 'אין שיחות ממתינות. כשלא עונים, לוחצים "אין מענה" במשימה או בגבייה והיא עוברת לכאן.' : 'ממתינים לסנכרון…'}</li>}
    </ul>
  </section>;
};
export default SecretaryNoAnswer;
