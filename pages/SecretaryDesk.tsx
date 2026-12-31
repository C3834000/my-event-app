import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckSquare, ChevronLeft, CircleDollarSign, type LucideIcon, Mail, PhoneMissed, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildSecretaryDeskData, localDateKey } from '../services/secretaryDesk';
import SecretaryBookings from '../components/SecretaryBookings';
import SecretaryCalendar from '../components/SecretaryCalendar';
import SecretaryCollections from '../components/SecretaryCollections';
import SecretaryDialog from '../components/SecretaryDialog';
import SecretaryMail from '../components/SecretaryMail';
import SecretaryMonthlyFinance from '../components/SecretaryMonthlyFinance';
import SecretaryNoAnswer from '../components/SecretaryNoAnswer';
import SecretaryTasks from '../components/SecretaryTasks';
import SecretaryUpcoming from '../components/SecretaryUpcoming';
import TasksBoard from './TasksBoard';

type Tab = 'tasks' | 'noanswer' | 'collections' | 'mail' | 'events';
/** שלוש חלופות מראה לאותו תוכן, עד שהמזכירה תבחר אחת. /desk?view=2 פותח חלופה ישירות. */
type Look = '1' | '2' | '3';
const LOOKS: Record<Look, string> = { '1': 'לשוניות', '2': 'תפריט צד', '3': 'כרטיסים' };
const LOOK_KEY = 'secretary_desk_look_v1';
const isLook = (value: string | null): value is Look => value === '1' || value === '2' || value === '3';
const readLook = (): Look => { try { const saved = localStorage.getItem(LOOK_KEY); return isLook(saved) ? saved : '1'; } catch { return '1'; } };

const TABS: { id: Tab; label: string; icon: LucideIcon; card: string; tone: string }[] = [
  { id: 'tasks', label: 'משימות', icon: CheckSquare, card: 'bg-violet-700 text-white', tone: 'text-violet-700' },
  { id: 'collections', label: 'גבייה', icon: CircleDollarSign, card: 'bg-amber-300 text-amber-950', tone: 'text-amber-700' },
  { id: 'noanswer', label: 'אין מענה', icon: PhoneMissed, card: 'bg-orange-200 text-orange-950', tone: 'text-orange-600' },
  { id: 'events', label: 'אירועים וטלפונים', icon: CalendarDays, card: 'bg-sky-200 text-sky-950', tone: 'text-sky-700' },
  { id: 'mail', label: 'דואר', icon: Mail, card: 'bg-teal-200 text-teal-950', tone: 'text-teal-700' },
];

const SecretaryDesk: React.FC = () => {
  const { tasks, leads, events, customers, cloudSyncOk, lastCloudSyncAt, reloadFromCloud } = useApp();
  const [params] = useSearchParams();
  const requested = params.get('view');
  const [look, setLook] = useState<Look>(() => isLook(requested) ? requested : readLook());
  const [active, setActive] = useState<Tab | null>(null);
  const [taskView, setTaskView] = useState<'board' | 'list'>('board');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [syncError, setSyncError] = useState('');
  useEffect(() => { if (isLook(requested)) setLook(requested); }, [requested]);
  useEffect(() => { try { localStorage.setItem(LOOK_KEY, look); } catch { /* אחסון חסום */ } }, [look]);

  const now = new Date();
  const today = localDateKey(now);
  const data = useMemo(() => buildSecretaryDeskData(tasks, leads, events, customers, today), [tasks, leads, events, customers, today]);
  const ready = !!lastCloudSyncAt;
  const status = cloudSyncOk && ready && !syncError ? `מעודכן ${new Date(lastCloudSyncAt!).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}` : syncError || (ready ? 'החיבור נותק' : 'מסנכרן…');
  const openTasks = data.grouped.urgent.length + data.grouped.today.length + data.grouped.backlog.length;
  const counts: Partial<Record<Tab, number>> = { tasks: openTasks, noanswer: data.grouped.no_answer.length, collections: data.debt.length, events: data.upcoming.length };
  const count = (tab: Tab) => ready ? counts[tab] : undefined;
  const debtTotal = data.debt.reduce((sum, item) => sum + item.amount, 0);

  const panel = (tab: Tab) => {
    switch (tab) {
      case 'tasks': return <div className="h-full min-h-0 flex flex-col gap-2">
        <div className="flex shrink-0 gap-1">{([['board', 'לוח משימות'], ['list', 'רשימה יומית']] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={taskView === key} onClick={() => setTaskView(key)} className={`rounded-lg px-3 py-1.5 text-sm font-bold ${taskView === key ? 'bg-violet-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{label}</button>)}</div>
        <div className="flex-1 min-h-0">{taskView === 'board' ? <TasksBoard embedded /> : <SecretaryTasks data={data} today={today} ready={ready} refresh={reloadFromCloud} />}</div>
      </div>;
      case 'noanswer': return <SecretaryNoAnswer tasks={data.grouped.no_answer} events={events} customers={customers} ready={ready} refresh={reloadFromCloud} />;
      case 'collections': return <SecretaryCollections debt={ready ? data.debt : []} events={events} customers={customers} today={today} tasks={data.mine} ready={ready} refresh={reloadFromCloud} />;
      case 'mail': return <SecretaryMail />;
      case 'events': return <SecretaryUpcoming events={events} today={today} ready={ready} />;
    }
  };

  const dateLine = `${now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })} · ${status}`;
  const quiet = 'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold';
  const actions = (button: string) => <div className="flex flex-wrap items-center gap-2">
    <SecretaryBookings events={events} customers={customers} ready={ready} />
    <button type="button" disabled={!ready} onClick={() => setCalendarOpen(true)} aria-haspopup="dialog" className={`${quiet} ${button} disabled:opacity-50`}><CalendarDays size={16} /> לוח שנה</button>
    <button type="button" onClick={() => { setSyncError(''); void reloadFromCloud().catch(() => setSyncError('הרענון נכשל')); }} className={`${quiet} ${button}`}><RefreshCw size={16} /> רענון</button>
    <label className={`${quiet} ${button}`}>מראה<select value={look} onChange={event => { setLook(event.target.value as Look); setActive(null); }} className="rounded bg-white px-1 py-0.5 text-slate-900">{(Object.keys(LOOKS) as Look[]).map(key => <option key={key} value={key}>{key}. {LOOKS[key]}</option>)}</select></label>
  </div>;
  const current = active || 'tasks';
  const finance = (className: string, stacked = false) => <SecretaryMonthlyFinance events={events} today={today} ready={ready} stacked={stacked} className={className} />;

  let screen: React.ReactNode;
  if (look === '2') {
    screen = <div className="h-full min-h-0 flex flex-col md:flex-row bg-white">
      <div className="shrink-0 md:w-56 md:overflow-y-auto bg-slate-900 text-white flex flex-col gap-3 px-3 pt-3 pb-3 md:pt-16">
        <nav aria-label="אזורי שולחן המזכירה" className="flex md:flex-col gap-1 overflow-x-auto pr-12 md:pr-0">
          {TABS.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={current === id} onClick={() => setActive(id)} className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-right font-bold ${current === id ? 'bg-white text-slate-900' : 'text-slate-200 hover:bg-slate-800'}`}><Icon size={19} className="shrink-0" /><span className="flex-1 whitespace-nowrap text-sm">{label}</span>{!!count(id) && <span className="text-sm tabular-nums">{count(id)}</span>}</button>)}
        </nav>
        {finance('md:mt-auto border-t border-slate-700 pt-3', true)}
      </div>
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2"><div><h1 className="font-black text-slate-900">שולחן המזכירה</h1><p className="text-xs text-slate-500">{dateLine}</p></div>{actions('bg-slate-100 text-slate-800')}</header>
        <main className="flex-1 min-h-0 p-4">{panel(current)}</main>
      </div>
    </div>;
  } else if (look === '3') {
    const tab = TABS.find(item => item.id === active);
    const preview: Record<Tab, string[]> = {
      tasks: [...data.grouped.urgent, ...data.grouped.today, ...data.grouped.backlog].slice(0, 5).map(task => task.title),
      noanswer: data.grouped.no_answer.slice(0, 2).map(task => task.title),
      collections: data.debt.slice(0, 3).map(item => `${item.customer?.name || item.event.title} · ₪${Math.round(item.amount).toLocaleString('he-IL')}`),
      events: data.upcoming.slice(0, 2).map(event => event.title || 'אירוע ללא שם'),
      mail: ['הודעות נכנסות ומענה'],
    };
    screen = <div className="h-full min-h-0 flex flex-col bg-[#eef0f4]">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 py-2 pr-16">
        {tab ? <button type="button" onClick={() => setActive(null)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 font-bold text-white"><ArrowRight size={18} /> חזרה לשולחן</button> : <div><h1 className="text-lg font-black text-slate-900">שולחן המזכירה</h1><p className="text-xs text-slate-600">{dateLine}</p></div>}
        {actions('bg-white text-slate-800')}
      </header>
      {tab ? <main className="flex-1 min-h-0 mx-4 mb-4 rounded-2xl bg-white p-4">{panel(tab.id)}</main> : <main className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 px-4 pb-4">
        {finance('shrink-0 px-1 py-2 text-slate-900')}
        <div className="flex-1 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:grid-rows-2 min-h-[21rem]">
          {TABS.map(({ id, label, icon: Icon, card }) => <button key={id} type="button" onClick={() => setActive(id)} className={`flex min-h-[9rem] min-w-0 flex-col items-stretch rounded-2xl p-4 text-right transition-transform hover:-translate-y-0.5 motion-reduce:transition-none ${card} ${id === 'tasks' ? 'lg:row-span-2' : ''} ${id === 'collections' ? 'lg:col-span-2' : ''} ${id === 'events' ? 'lg:col-span-2 lg:order-last' : ''}`}>
            <span className="flex items-center gap-2 text-lg font-black"><Icon size={22} className="shrink-0" /><span className="flex-1">{label}</span>{count(id) !== undefined && <span className="text-3xl leading-none tabular-nums">{count(id)}</span>}</span>
            {id === 'collections' && ready && <span className="mt-1 text-sm font-bold">סך הכול ₪{Math.round(debtTotal).toLocaleString('he-IL')}</span>}
            <span className="mt-3 block min-h-0 flex-1 overflow-hidden text-sm">{ready && preview[id].map((line, index) => <span key={index} className="block truncate py-0.5">{line}</span>)}</span>
            <span className="mt-2 inline-flex items-center gap-1 text-sm font-bold">פתיחה <ChevronLeft size={16} /></span>
          </button>)}
        </div>
      </main>}
    </div>;
  } else {
    screen = <div className="h-full min-h-0 flex flex-col bg-slate-200">
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 pt-2 pr-16"><div><h1 className="text-lg font-black text-slate-900">שולחן המזכירה</h1><p className="text-xs text-slate-600">{dateLine}</p></div>{actions('bg-white text-slate-800')}</header>
      {finance('shrink-0 px-4 py-2 text-slate-900')}
      <nav aria-label="אזורי שולחן המזכירה" className="shrink-0 flex gap-1 overflow-x-auto px-3">
        {TABS.map(({ id, label, icon: Icon, tone }) => <button key={id} type="button" aria-pressed={current === id} onClick={() => setActive(id)} className={`flex shrink-0 items-center gap-2 rounded-t-xl px-4 py-2.5 font-bold ${current === id ? 'bg-white text-slate-900' : 'text-slate-700 hover:bg-slate-100/70'}`}><Icon size={18} className={tone} />{label}{!!count(id) && <span className="rounded-full bg-slate-900 px-2 text-xs leading-5 text-white tabular-nums">{count(id)}</span>}</button>)}
      </nav>
      <main className="flex-1 min-h-0 bg-white p-4">{panel(current)}</main>
    </div>;
  }

  return <div className="h-full min-h-0" dir="rtl">
    {screen}
    {calendarOpen && <SecretaryDialog title="לוח שנה" wide onClose={() => setCalendarOpen(false)}><div className="h-[70dvh] min-h-[24rem]"><SecretaryCalendar events={events} customers={customers} today={today} /></div></SecretaryDialog>}
  </div>;
};
export default SecretaryDesk;
