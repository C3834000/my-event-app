import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { AppEvent } from '../types';
import { addCalendarDays } from '../services/secretaryDesk';
import { excludeEventFromKpis, parseEventDateKey } from '../services/eventKpi';
import { bookingStatusLabel, isConfirmedBookingStatus } from '../services/bookingApproval';
import SecretaryPhones from './SecretaryPhones';
import { desk } from './secretaryStyle';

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
  return <div className="h-full min-h-0 grid grid-rows-[minmax(0,1fr)_minmax(0,14rem)] md:grid-rows-1 md:grid-cols-[minmax(0,1fr)_300px] gap-5">
    <section className={desk.pane} aria-labelledby="upcoming-heading">
      <div className={desk.paneHead}><h2 id="upcoming-heading" className={desk.heading}>אירועים ב־30 הימים הקרובים</h2>{ready && <span className="font-bold text-desk-gold tabular-nums">{rows.length}</span>}</div>
      <ul className="flex-1 min-h-0 overflow-y-auto divide-y divide-desk-line">
        {ready && rows.map(({ event, date }) => <li key={event.id}><Link to={`/events?eventId=${encodeURIComponent(event.id)}`} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 px-5 py-2.5 hover:bg-desk-bg">
          <span className="font-bold text-desk-navy">{dayLabel(date, today)}<bdi className="block text-right font-normal text-desk-muted" dir="ltr">{event.startTime || ''}</bdi></span>
          <span className="min-w-0"><span className="block font-bold break-words">{event.title || 'אירוע ללא שם'}</span><span className="block text-[15px] text-desk-muted">{[event.location, Number(event.clickersNeeded) > 0 ? `${event.clickersNeeded} משתתפים` : '', event.phone].filter(Boolean).join(' · ')}</span>{!isConfirmedBookingStatus(event.status) && <span className="text-[15px] font-bold text-desk-gold">{bookingStatusLabel(event.status)}</span>}</span>
        </Link></li>)}
        {(!ready || !rows.length) && <li className={desk.empty}>{ready ? 'אין אירועים בתקופה הקרובה.' : 'ממתינים לסנכרון…'}</li>}
      </ul>
    </section>
    <SecretaryPhones />
  </div>;
};
export default SecretaryUpcoming;
