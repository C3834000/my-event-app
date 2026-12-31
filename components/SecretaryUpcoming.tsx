import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import type { AppEvent } from '../types';
import { addCalendarDays } from '../services/secretaryDesk';
import { excludeEventFromKpis, parseEventDateKey } from '../services/eventKpi';
import { bookingStatusLabel, isConfirmedBookingStatus } from '../services/bookingApproval';
import SecretaryPhones from './SecretaryPhones';

const dayLabel = (key: string, today: string) => {
  if (key === today) return 'היום';
  if (key === addCalendarDays(today, 1)) return 'מחר';
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric' });
};

const SecretaryUpcoming: React.FC<{ events: AppEvent[]; today: string; ready: boolean }> = ({ events, today, ready }) => {
  const rows = useMemo(() => {
    const end = addCalendarDays(today, 30);
    return events.map(event => ({ event, date: parseEventDateKey(event.date) || '' }))
      .filter(({ event, date }) => date >= today && date <= end && !excludeEventFromKpis(event))
      .sort((a, b) => a.date.localeCompare(b.date) || (a.event.startTime || '').localeCompare(b.event.startTime || ''));
  }, [events, today]);
  return <div className="h-full min-h-0 grid grid-rows-[minmax(0,1fr)_minmax(0,14rem)] md:grid-rows-1 md:grid-cols-[minmax(0,1fr)_16rem] gap-5">
    <section className="min-h-0 flex flex-col" aria-labelledby="upcoming-heading">
      <h2 id="upcoming-heading" className="flex items-center gap-2 text-lg font-black text-slate-900"><CalendarDays size={20} className="text-sky-700" /> אירועים ב־30 הימים הקרובים {ready && <span className="text-slate-500">({rows.length})</span>}</h2>
      <ul className="mt-2 flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200">
        {ready && rows.map(({ event, date }) => <li key={event.id}><Link to={`/events?eventId=${encodeURIComponent(event.id)}`} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 py-2.5 hover:bg-slate-50">
          <span className="text-sm font-bold text-sky-800">{dayLabel(date, today)}<bdi className="block font-normal text-slate-500" dir="ltr">{event.startTime || ''}</bdi></span>
          <span className="min-w-0"><span className="block font-bold text-slate-900 break-words">{event.title || 'אירוע ללא שם'}</span><span className="block text-sm text-slate-500">{[event.location, Number(event.clickersNeeded) > 0 ? `${event.clickersNeeded} משתתפים` : '', event.phone].filter(Boolean).join(' · ')}</span>{!isConfirmedBookingStatus(event.status) && <span className="text-sm font-bold text-amber-800">{bookingStatusLabel(event.status)}</span>}</span>
        </Link></li>)}
        {(!ready || !rows.length) && <li className="py-8 text-center text-slate-500">{ready ? 'אין אירועים בתקופה הקרובה.' : 'ממתינים לסנכרון…'}</li>}
      </ul>
    </section>
    <SecretaryPhones />
  </div>;
};
export default SecretaryUpcoming;
