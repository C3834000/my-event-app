import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Check, Clock, CornerDownLeft, ListTree, Mail, Phone, PhoneMissed, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { type Task, TaskPriority } from '../types';
import { getTaskCategories, getTopCategory, topCategoryMeta, useCategoryConfig } from '../data/taskCategories';
import { addCalendarDays, deskTaskPhone, groupDeskTasks, localDateKey, type SecretaryBucket } from '../services/secretaryDesk';
import { appendSecretaryTaskActivity, markTaskNoAnswer } from '../services/secretaryTaskUpdate';
import { parseEventDateKey } from '../services/eventKpi';
import { tasksService } from '../services/supabase';
import { eventForTask } from '../utils/eventTasks';
import SecretaryDialog from './SecretaryDialog';
import TaskDetailsPanel from './TaskDetailsPanel';
import { desk } from './secretaryStyle';

const GROUPS: { label: string; buckets: SecretaryBucket[] }[] = [
  { label: 'היום', buckets: ['urgent', 'today'] },
  { label: 'השבוע', buckets: ['week'] },
  { label: 'בהמשך', buckets: ['later'] },
  { label: 'בלי תאריך', buckets: ['backlog'] },
  { label: 'ממתין למשה', buckets: ['stuck'] },
  { label: 'בוצע היום', buckets: ['done'] },
];
const newId = () => `t_${globalThis.crypto?.randomUUID?.() || `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`}`;
const dayMonth = (key: string) => key.split('-').reverse().slice(0, 2).map(Number).join('.');
const stamp = (value: string, today: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const key = localDateKey(date);
  const day = key === today ? 'היום' : key === addCalendarDays(today, -1) ? 'אתמול' : dayMonth(key);
  return `${day}, ${date.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`;
};
const dueText = (task: Task, today: string): string => {
  const due = parseEventDateKey(task.dueDate);
  if (!due) return '';
  const time = task.dueTime?.slice(0, 5);
  if (due === today) return time || 'היום';
  if (due === addCalendarDays(today, -1)) return 'מאתמול';
  if (due < today) return `מ־${dayMonth(due)}`;
  if (due === addCalendarDays(today, 1)) return 'מחר';
  if (due > addCalendarDays(today, 6)) return dayMonth(due);
  const [year, month, day] = due.split('-').map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString('he-IL', { weekday: 'long' });
};

const DoneCircle: React.FC<{ task: Task; onToggle: () => void }> = ({ task, onToggle }) => <button type="button" onClick={onToggle} aria-label={`${task.isCompleted ? 'ביטול ביצוע' : 'סימון כבוצע'}: ${task.title}`} className="group -m-2 shrink-0 p-2">
  <span className={`grid h-5 w-5 place-items-center rounded-full border-[1.6px] ${task.isCompleted ? 'border-desk-navy bg-desk-navy text-white' : 'border-[#8397ab] text-transparent group-hover:border-desk-navy group-hover:text-desk-navy'}`}><Check size={12} strokeWidth={3} /></span>
</button>;

/** המשימות של המזכירה: רשימה לפי מועד, ולצידה המשימה שנבחרה. */
const SecretaryTaskDesk: React.FC<{ today: string; ready: boolean }> = ({ today, ready }) => {
  const { tasks, events, customers, emails, updateTask, toggleTask, deleteTask, updateEvent, reloadFromCloud } = useApp();
  useCategoryConfig();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showMoshe, setShowMoshe] = useState(false);
  const [search, setSearch] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [rescheduling, setRescheduling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean; undoId?: string } | null>(null);

  const query = search.trim().toLowerCase();
  const groups = useMemo(() => {
    const visible = tasks.filter(task => (task.assignee === 'מזכירה' || (showMoshe && getTopCategory(task.category) !== 'hidden'))
      && (!query || `${task.title} ${task.notes || ''} ${task.category}`.toLowerCase().includes(query)));
    const byBucket = groupDeskTasks(visible, today);
    return GROUPS.map(group => ({ label: group.label, items: group.buckets.flatMap(bucket => byBucket[bucket]) })).filter(group => group.items.length);
  }, [tasks, showMoshe, query, today]);
  const ordered = groups.flatMap(group => group.items);
  // בלי בחירה מפורשת מוצגת המשימה הראשונה, כדי שהצד השני של המסך לא יהיה ריק
  const current = (selectedId ? tasks.find(task => task.id === selectedId) : undefined) || ordered[0];
  const event = current ? eventForTask(events, current) : undefined;
  const phone = current ? deskTaskPhone(current, event, customers) : '';
  const due = parseEventDateKey(current?.dueDate);
  const log = (Array.isArray(current?.activityLog) ? current!.activityLog! : []).filter(entry => entry?.at && entry.text).sort((a, b) => b.at.localeCompare(a.at));
  const draft = current ? drafts[current.id] || '' : '';
  const threadEmail = current?.emailThreadId ? emails.find(email => email.threadId === current.emailThreadId || email.id === current.emailThreadId) : undefined;

  const select = (id: string | null) => { setSelectedId(id); setRescheduling(false); };
  const toggle = (task: Task) => {
    toggleTask(task.id);
    if (!task.isCompleted) { setNotice({ text: `בוצע: ${task.title}`, undoId: task.id }); if (current?.id === task.id) select(null); }
    else setNotice(null);
  };
  const setStatus = (status: 'stuck' | 'partial') => { if (current) { setSelectedId(current.id); updateTask(current.id, { deskStatus: current.deskStatus === status ? null : status }); } };
  const run = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setNotice(null);
    try { await action(); }
    catch (error) { setNotice({ text: error instanceof Error ? error.message : 'העדכון לא אושר בענן.', error: true }); }
    finally { setBusy(false); }
  };
  const noAnswer = (task: Task) => run(async () => {
    await markTaskNoAnswer(task.id, reloadFromCloud);
    if (task.assignee !== 'מזכירה') updateTask(task.id, { assignee: 'מזכירה' });
    select(null); setNotice({ text: 'השיחה עברה ללשונית "אין מענה".' });
  });
  const addUpdate = (submit: React.FormEvent) => {
    submit.preventDefault();
    if (!current || !draft.trim()) return;
    const { id } = current;
    void run(async () => { await appendSecretaryTaskActivity(id, draft, reloadFromCloud); setDrafts(previous => ({ ...previous, [id]: '' })); });
  };
  const addTask = (submit: React.FormEvent) => {
    submit.preventDefault();
    if (!title.trim()) return;
    void run(async () => {
      const id = newId();
      const saved = await tasksService.create({ id, title: title.trim(), assignee: 'מזכירה', category: 'כללי', priority: TaskPriority.Medium, isCompleted: false, estimatedTimeMin: 0, progress: 0, dueDate: date || undefined }).catch(() => null);
      if (!saved || saved.id !== id) throw new Error('לא התקבל אישור לשמירת המשימה. רעננו לפני ניסיון נוסף.');
      setTitle(''); setDate(today); setSearch('');
      await reloadFromCloud().catch(() => {});
      select(id);
    });
  };

  const top = current ? getTopCategory(current.category) : 'hidden';
  const categories = getTaskCategories({ includeHidden: false });
  const subTasks = current?.subTasks || [];
  const statusButton = (on: boolean) => on ? desk.primary : desk.secondary;

  return <div className="h-full min-h-0 grid gap-5 md:grid-cols-[minmax(280px,2fr)_minmax(0,3fr)]">
    <section className={`${desk.pane} ${selectedId ? 'max-md:hidden' : ''}`} aria-label="רשימת המשימות">
      <form onSubmit={addTask} className="shrink-0 flex flex-wrap items-center gap-2 border-b border-desk-line px-4 py-2">
        <Plus size={20} className="shrink-0 text-desk-gold" />
        <input value={title} onChange={change => setTitle(change.target.value)} disabled={!ready} placeholder="משימה חדשה" aria-label="משימה חדשה" className="min-w-0 flex-1 bg-transparent py-1.5 placeholder:text-desk-muted focus:outline-none" />
        {title.trim() && <><input type="date" value={date} onChange={change => setDate(change.target.value)} aria-label="תאריך למשימה החדשה" className={`${desk.field} !px-2 !py-1 text-sm`} /><button disabled={busy} className={`${desk.primary} !px-3 !py-1`}>הוספה</button></>}
      </form>
      {notice && <p role={notice.error ? 'alert' : 'status'} className={`shrink-0 flex items-center gap-3 px-5 py-2 text-[15px] ${notice.error ? 'bg-red-50 font-semibold text-red-800' : 'bg-desk-selected text-desk-navy'}`}><span className="min-w-0 truncate">{notice.text}</span>{notice.undoId && <button type="button" onClick={() => { toggleTask(notice.undoId!); setNotice(null); }} className="shrink-0 font-bold underline underline-offset-4">ביטול</button>}</p>}
      <div className="flex-1 min-h-0 overflow-y-auto pb-2">
        {ready && groups.map(group => <section key={group.label}>
          <h2 className={`${desk.label} px-5 pb-1 pt-3.5`}>{group.label}</h2>
          <ul>{group.items.map(task => {
            const taskDue = parseEventDateKey(task.dueDate);
            const late = !!taskDue && taskDue < today && !task.isCompleted;
            return <li key={task.id} className={`flex items-center gap-3 px-5 ${current?.id === task.id ? 'bg-desk-selected' : 'hover:bg-desk-bg'}`}>
              <DoneCircle task={task} onToggle={() => toggle(task)} />
              <button type="button" onClick={() => select(task.id)} aria-current={current?.id === task.id ? 'true' : undefined} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-right">
                <span className={`min-w-0 flex-1 truncate font-semibold ${task.isCompleted ? 'text-desk-muted line-through' : ''}`} title={task.title}>{task.title}</span>
                {task.priority >= TaskPriority.High && !task.isCompleted && <span className="shrink-0 text-sm font-bold text-[#b23a2e]">דחוף</span>}
                {!task.isCompleted && <span className={`shrink-0 text-[15px] ${late ? 'font-semibold text-[#b23a2e]' : 'text-desk-muted'}`}>{dueText(task, today)}</span>}
              </button>
            </li>;
          })}</ul>
        </section>)}
        {(!ready || !ordered.length) && <p className={desk.empty}>{!ready ? 'ממתינים לסנכרון…' : query ? 'לא נמצאו משימות.' : 'אין משימות פתוחות. אפשר להוסיף משימה בשורה למעלה.'}</p>}
      </div>
      <div className="shrink-0 flex items-center gap-3 border-t border-desk-line px-4 py-1.5 text-[15px] text-desk-muted">
        <label className="flex min-w-0 flex-1 items-center gap-2"><Search size={17} className="shrink-0" /><input value={search} onChange={change => setSearch(change.target.value)} placeholder="חיפוש משימה" aria-label="חיפוש משימה" className="min-w-0 flex-1 bg-transparent py-1.5 text-desk-ink placeholder:text-desk-muted focus:outline-none" /></label>
        <label className="flex shrink-0 items-center gap-2"><input type="checkbox" checked={showMoshe} onChange={change => setShowMoshe(change.target.checked)} className="h-4 w-4 accent-desk-navy" />גם של משה</label>
      </div>
    </section>

    <section className={`${desk.pane} ${selectedId ? '' : 'max-md:hidden'}`} aria-label="המשימה שנבחרה">
      {ready && current ? <>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 pt-5 md:px-7">
          <button type="button" onClick={() => select(null)} className="mb-3 inline-flex items-center gap-2 font-bold text-desk-navy md:hidden"><ArrowRight size={18} /> לרשימה</button>
          <div className="flex items-start gap-4">
            <h2 className="min-w-0 flex-1 break-words font-desk-title text-[27px] font-medium leading-tight text-desk-navy">{current.title}</h2>
            <button type="button" onClick={() => { setSelectedId(current.id); setEditing(true); }} className="inline-flex shrink-0 items-center gap-1.5 py-1 text-[15px] font-semibold text-desk-muted hover:text-desk-navy"><SlidersHorizontal size={16} /> כל הפרטים</button>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1.5 text-[#45576a]">
            {due && <span className="inline-flex items-center gap-2"><Clock size={18} />{due === today ? 'היום' : due === addCalendarDays(today, 1) ? 'מחר' : dayMonth(due)}{current.dueTime ? `, ${current.dueTime.slice(0, 5)}` : ''}</span>}
            {phone && <a href={`tel:${phone.replace(/[^+\d]/g, '')}`} className="inline-flex items-center gap-2 hover:text-desk-navy hover:underline"><Phone size={18} /><bdi dir="ltr">{phone}</bdi></a>}
            {event && <Link to={`/events?eventId=${encodeURIComponent(event.id)}`} className="inline-flex items-center gap-2 hover:text-desk-navy hover:underline"><CalendarDays size={18} />{event.title || 'אירוע'}{parseEventDateKey(event.date) ? `, ${dayMonth(parseEventDateKey(event.date)!)}` : ''}</Link>}
            {current.emailThreadId && <Link to={`/mail?threadId=${encodeURIComponent(current.emailThreadId)}`} className="inline-flex items-center gap-2 hover:text-desk-navy hover:underline"><Mail size={18} />המייל המקושר</Link>}
            {!!subTasks.length && <span className="inline-flex items-center gap-2"><ListTree size={18} />{subTasks.filter(item => item.isCompleted).length} מתוך {subTasks.length} תתי־משימות</span>}
            {current.assignee !== 'מזכירה' && <span>באחריות משה</span>}
          </div>
          <div className="mt-4 flex flex-wrap gap-2.5 border-b border-desk-line pb-5">
            <button type="button" onClick={() => toggle(current)} className={desk.primary}><Check size={18} />{current.isCompleted ? 'ביטול ביצוע' : 'בוצע'}</button>
            {!current.isCompleted && <>
              <button type="button" disabled={busy} onClick={() => void noAnswer(current)} className={desk.gold}><PhoneMissed size={18} />אין מענה</button>
              <button type="button" aria-pressed={current.deskStatus === 'stuck'} onClick={() => setStatus('stuck')} className={statusButton(current.deskStatus === 'stuck')}>ממתין למשה</button>
              <button type="button" aria-pressed={current.deskStatus === 'partial'} onClick={() => setStatus('partial')} className={statusButton(current.deskStatus === 'partial')}>בוצע חלקית</button>
              <button type="button" aria-expanded={rescheduling} onClick={() => { setSelectedId(current.id); setRescheduling(!rescheduling); }} className={desk.secondary}>שינוי מועד</button>
            </>}
            {rescheduling && !current.isCompleted && <div className="flex w-full flex-wrap items-center gap-2.5 pt-1">
              <input type="date" aria-label="תאריך חדש" value={due || ''} onChange={change => updateTask(current.id, { dueDate: change.target.value || undefined })} className={desk.field} />
              <input type="time" aria-label="שעה" value={current.dueTime?.slice(0, 5) || ''} onChange={change => updateTask(current.id, { dueTime: change.target.value || undefined })} className={desk.field} />
              <button type="button" onClick={() => updateTask(current.id, { dueDate: today })} className={desk.link}>היום</button>
              <button type="button" onClick={() => updateTask(current.id, { dueDate: addCalendarDays(today, 1) })} className={desk.link}>מחר</button>
              <button type="button" onClick={() => updateTask(current.id, { dueDate: addCalendarDays(today, 7) })} className={desk.link}>בעוד שבוע</button>
            </div>}
          </div>
          {(current.notes || current.requiredResources || current.doneNote) && <><h3 className={`${desk.label} mt-4`}>פרטים</h3><p className="mt-1 whitespace-pre-wrap break-words">{[current.notes || current.requiredResources, current.doneNote].filter(Boolean).join('\n')}</p></>}
          <h3 className={`${desk.label} mt-4`}>מה נעשה עד עכשיו</h3>
          {log.length ? <ul className="mb-4 mt-1">{log.map(entry => <li key={entry.id} className="grid grid-cols-[6.75rem_minmax(0,1fr)] py-1.5"><time className="text-[15px] text-desk-muted">{stamp(entry.at, today)}</time><span className="whitespace-pre-wrap break-words">{entry.text}</span></li>)}</ul> : <p className="mb-4 mt-1 text-desk-muted">עוד לא נרשמו עדכונים.</p>}
        </div>
        <form onSubmit={addUpdate} className="shrink-0 px-5 pb-5 pt-1 md:px-7">
          <div className="flex items-center rounded-lg border border-desk-edge focus-within:border-desk-navy">
            <input value={draft} onChange={change => { setSelectedId(current.id); setDrafts(previous => ({ ...previous, [current.id]: change.target.value })); }} onKeyDown={key => { if (key.key === 'Enter' && key.nativeEvent.isComposing) key.preventDefault(); }} placeholder="הוספת עדכון" aria-label="הוספת עדכון" className="min-w-0 flex-1 rounded-lg bg-transparent px-4 py-2.5 placeholder:text-desk-muted focus:outline-none" />
            <button disabled={busy || !draft.trim()} aria-label="שמירת העדכון" className="px-4 py-2.5 text-desk-navy disabled:text-desk-muted"><CornerDownLeft size={18} /></button>
          </div>
        </form>
      </> : <p className={`${desk.empty} m-auto`}>{ready ? 'כאן יופיעו פרטי המשימה שתיבחר.' : 'ממתינים לסנכרון…'}</p>}
    </section>

    {editing && current && <SecretaryDialog title="כל פרטי המשימה" wide onClose={() => setEditing(false)}><div className="h-[68dvh] min-h-[22rem]">
      <TaskDetailsPanel
        task={current}
        meta={{ ...topCategoryMeta(top === 'hidden' ? 'לסיווג' : top), header: 'bg-desk-navy' }}
        categoryOptions={categories.includes(current.category) ? categories : [current.category, ...categories]}
        pinned={current.focusDate === today}
        onUpdate={patch => updateTask(current.id, patch)}
        onToggle={() => { toggle(current); setEditing(false); }}
        onPin={() => updateTask(current.id, { focusDate: current.focusDate === today ? null : today })}
        onDelete={() => { if (!confirm('למחוק את המשימה?')) return; deleteTask(current.id); setEditing(false); select(null); }}
        event={event}
        onUnlinkEvent={() => { if (!event) return; updateTask(current.id, { eventId: null }); if (event.taskId === current.id) void updateEvent(event.id, { taskId: undefined }); }}
        email={current.emailThreadId ? { threadId: current.emailThreadId, subject: threadEmail?.subject || 'מייל' } : undefined}
        onUnlinkEmail={() => updateTask(current.id, { emailThreadId: null })}
      />
    </div></SecretaryDialog>}
  </div>;
};
export default SecretaryTaskDesk;
