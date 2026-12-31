import React, { useMemo, useState } from 'react';
import { Calendar, CalendarDays, ListChecks, type LucideIcon, Mail, PhoneMissed, RefreshCw, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildSecretaryDeskData, localDateKey } from '../services/secretaryDesk';
import SecretaryBookings from '../components/SecretaryBookings';
import SecretaryCalendar from '../components/SecretaryCalendar';
import SecretaryCollections from '../components/SecretaryCollections';
import SecretaryDialog from '../components/SecretaryDialog';
import SecretaryMail from '../components/SecretaryMail';
import SecretaryMonthlyFinance from '../components/SecretaryMonthlyFinance';
import SecretaryNoAnswer from '../components/SecretaryNoAnswer';
import SecretaryTaskDesk from '../components/SecretaryTaskDesk';
import SecretaryUpcoming from '../components/SecretaryUpcoming';

type Tab = 'tasks' | 'collections' | 'noanswer' | 'events' | 'mail';
const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'tasks', label: 'משימות', icon: ListChecks },
  { id: 'collections', label: 'גבייה', icon: Wallet },
  { id: 'noanswer', label: 'אין מענה', icon: PhoneMissed },
  { id: 'events', label: 'אירועים וטלפונים', icon: CalendarDays },
  { id: 'mail', label: 'דואר', icon: Mail },
];

const SecretaryDesk: React.FC = () => {
  const { tasks, leads, events, customers, emails, cloudSyncOk, lastCloudSyncAt, reloadFromCloud } = useApp();
  const [active, setActive] = useState<Tab>('tasks');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncError, setSyncError] = useState('');

  const now = new Date();
  const today = localDateKey(now);
  const data = useMemo(() => buildSecretaryDeskData(tasks, leads, events, customers, today), [tasks, leads, events, customers, today]);
  const unreadMail = useMemo(() => new Set(emails.filter(email => email.direction === 'inbound' && email.isRead === false).map(email => email.threadId || email.id)).size, [emails]);
  const ready = !!lastCloudSyncAt;
  const status = cloudSyncOk && ready && !syncError ? `מעודכן ${new Date(lastCloudSyncAt!).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}` : syncError || (ready ? 'החיבור נותק' : 'מסנכרן…');
  const { urgent, today: dueToday, week, later, backlog, no_answer } = data.grouped;
  const counts: Partial<Record<Tab, number>> = { tasks: urgent.length + dueToday.length + week.length + later.length + backlog.length, collections: data.debt.length, noanswer: no_answer.length, mail: unreadMail };
  const refresh = async () => {
    setRefreshing(true); setSyncError('');
    try { await reloadFromCloud(); } catch { setSyncError('הרענון נכשל'); } finally { setRefreshing(false); }
  };

  const panel = () => {
    switch (active) {
      case 'tasks': return <SecretaryTaskDesk today={today} ready={ready} />;
      case 'collections': return <SecretaryCollections debt={ready ? data.debt : []} events={events} customers={customers} today={today} tasks={data.mine} ready={ready} refresh={reloadFromCloud} />;
      case 'noanswer': return <SecretaryNoAnswer tasks={no_answer} events={events} customers={customers} ready={ready} refresh={reloadFromCloud} />;
      case 'events': return <SecretaryUpcoming events={events} today={today} ready={ready} />;
      case 'mail': return <SecretaryMail />;
    }
  };

  const tool = 'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-[15px] font-semibold text-desk-mist hover:bg-white/10 hover:text-white disabled:opacity-50';
  return <div className="h-full min-h-0 flex flex-col bg-desk-bg font-desk text-base text-desk-ink" dir="rtl">
    <div className="shrink-0 bg-desk-navy text-white">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-2 pl-4 pr-16 pt-3 md:pl-7">
        <img src="/logo-desk.png" alt="קליכיף" className="h-14 w-auto" />
        <div>
          <h1 className="font-desk-title text-2xl font-medium leading-tight">שולחן המזכירה</h1>
          <p className="flex items-center gap-1.5 text-sm text-desk-mist">{now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' })} · {status}
            <button type="button" disabled={refreshing} onClick={() => void refresh()} aria-label="רענון" title="רענון" className="rounded p-1 hover:bg-white/10 hover:text-white"><RefreshCw size={14} className={refreshing ? 'animate-spin motion-reduce:animate-none' : ''} /></button></p>
        </div>
        <div className="max-md:-mr-12 max-md:w-full md:mr-auto"><SecretaryMonthlyFinance events={events} today={today} ready={ready} /></div>
      </header>
      <div className="flex flex-wrap-reverse items-end justify-between gap-x-4 px-3 md:px-7">
        <nav aria-label="אזורי שולחן המזכירה" className="flex max-w-full gap-1 overflow-x-auto pt-1 [scrollbar-width:none]">
          {TABS.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-current={active === id ? 'page' : undefined} onClick={() => setActive(id)} className={`flex shrink-0 items-center gap-2 rounded-t-[10px] px-4 pb-3 pt-2.5 text-[17px] lg:px-5 ${active === id ? 'bg-desk-bg font-bold text-desk-navy' : 'font-semibold text-[#d3deea] hover:bg-white/10 hover:text-white'}`}><Icon size={19} className="shrink-0" />{label}{ready && !!counts[id] && <span className={`text-sm tabular-nums ${active === id ? 'font-bold text-desk-gold' : 'text-desk-mist'}`}>{counts[id]}</span>}</button>)}
        </nav>
        <div className="flex gap-1 pb-1.5">
          <SecretaryBookings events={events} customers={customers} ready={ready} className={tool} />
          <button type="button" disabled={!ready} onClick={() => setCalendarOpen(true)} aria-haspopup="dialog" className={tool}><Calendar size={18} /> לוח שנה</button>
        </div>
      </div>
    </div>
    <main className="flex-1 min-h-0 p-3 md:px-7 md:py-5">{panel()}</main>
    {calendarOpen && <SecretaryDialog title="לוח שנה" wide onClose={() => setCalendarOpen(false)}><div className="h-[70dvh] min-h-[24rem]"><SecretaryCalendar events={events} customers={customers} today={today} /></div></SecretaryDialog>}
  </div>;
};
export default SecretaryDesk;
