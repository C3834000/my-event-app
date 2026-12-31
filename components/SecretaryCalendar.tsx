import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, MapPin, Package, UserRound } from 'lucide-react';
import { EventType, type AppEvent, type Customer } from '../types';
import { localDateKey } from '../services/secretaryDesk';
import { summarizeCalendarDays, type SecretaryCalendarDay } from '../services/secretaryCalendar';
import SecretaryDialog from './SecretaryDialog';
import { bookingStatusLabel } from '../services/bookingApproval';

const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const monthOf = (key: string) => { const [year, month] = key.split('-').map(Number); return new Date(year, month - 1, 1, 12); };
const fullDate = (key: string) => { const [year, month, day] = key.split('-').map(Number); return new Date(year, month - 1, day, 12).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); };

const equipment = (event: AppEvent) => {
  const count = Number(event.clickersNeeded);
  if (!Number.isFinite(count) || count <= 0) return '';
  if ([EventType.ClickAurimProgram, EventType.ClickForYouAurim].includes(event.eventType)) return `${count.toLocaleString('he-IL')} קליקאורים`;
  if ([EventType.ClickersProgram, EventType.ClickForYouClickers].includes(event.eventType)) return `${count.toLocaleString('he-IL')} קליקרים`;
  return '';
};

const CalendarDayDetails: React.FC<{ date: string; day?: SecretaryCalendarDay; customers: Customer[]; onClose: () => void }> = ({ date, day, customers, onClose }) => {
  const dayEvents = [
    ...(day?.booked || []).map(event => ({ event, pending: false })),
    ...(day?.pending || []).map(event => ({ event, pending: true })),
  ].sort((a, b) => {
    if (!a.event.startTime) return b.event.startTime ? 1 : 0;
    if (!b.event.startTime) return -1;
    return a.event.startTime.localeCompare(b.event.startTime);
  });

  return <SecretaryDialog title={`אירועים ל${fullDate(date)}`} onClose={onClose}>
    {dayEvents.length === 0 ? <p className="text-sm text-desk-muted">אין אירועים רשומים ליום זה.</p> : <>
      <p className="mb-3 text-sm text-desk-muted">{dayEvents.length} אירועים · {day?.booked.length || 0} שוריינו{day?.pending.length ? ` · ${day.pending.length} ממתינים לאישור` : ''}</p>
      <ul className="space-y-3">
        {dayEvents.map(({ event, pending }) => {
          const customer = customers.find(item => item.id === event.customerId);
          const quantity = equipment(event);
          return <li key={event.id} className="rounded-xl border border-desk-line bg-desk-bg p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h4 className="min-w-0 break-words font-bold text-desk-ink">{event.title || 'אירוע ללא שם'}</h4>
              <span className={`rounded-full px-2 py-1 text-xs font-bold ${pending ? 'bg-desk-gold-soft text-desk-gold-ink' : 'bg-desk-selected text-desk-navy'}`}>{bookingStatusLabel(event.status)}</span>
            </div>
            <div className="mt-2 space-y-1 text-sm text-desk-muted">
              <p className="flex items-center gap-1.5"><Clock size={15} className="shrink-0" />{event.startTime || event.endTime ? <span dir="ltr">{event.startTime || '—'}{event.endTime ? `–${event.endTime}` : ''}</span> : 'שעה לא צוינה'}</p>
              {customer?.name && <p className="flex items-center gap-1.5"><UserRound size={15} className="shrink-0" />{customer.name}</p>}
              {event.location && <p className="flex items-start gap-1.5"><MapPin size={15} className="mt-0.5 shrink-0" /><span className="break-words">{event.location}</span></p>}
              {event.eventType && <p>{event.eventType}</p>}
              {quantity && <p className="flex items-center gap-1.5"><Package size={15} className="shrink-0" />{quantity}</p>}
            </div>
            <Link to={`/events?eventId=${encodeURIComponent(event.id)}`} className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-desk-navy hover:underline">פתיחת פרטי האירוע <ChevronLeft size={15} /></Link>
          </li>;
        })}
      </ul>
    </>}
  </SecretaryDialog>;
};

const SecretaryCalendar: React.FC<{ events: AppEvent[]; customers: Customer[]; today: string }> = ({ events, customers, today }) => {
  const [month, setMonth] = useState(() => monthOf(today));
  const [selected, setSelected] = useState(today);
  const [detailsDate, setDetailsDate] = useState<string | null>(null);
  const days = useMemo(() => summarizeCalendarDays(events), [events]);
  const selectedDay = days.get(selected);
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1, 12).getDay();
  const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12).getDate();
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= lastDay ? localDateKey(new Date(month.getFullYear(), month.getMonth(), day, 12)) : '';
  });
  const moveMonth = (offset: number) => { const next = new Date(month.getFullYear(), month.getMonth() + offset, 1, 12); setMonth(next); setSelected(localDateKey(next)); };
  const goToday = () => { setMonth(monthOf(today)); setSelected(today); };

  return <section className="h-full min-h-0 flex flex-col " aria-labelledby="secretary-calendar-heading">
    <div className="flex items-center justify-between gap-1 shrink-0">
      <h2 id="secretary-calendar-heading" className="sr-only">לוח שנה</h2>
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => moveMonth(-1)} aria-label="חודש קודם" className="rounded-lg p-1 hover:bg-desk-selected"><ChevronRight size={17} /></button>
        <span className="text-base font-bold text-center min-w-[8rem]">{month.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</span>
        <button type="button" onClick={() => moveMonth(1)} aria-label="חודש הבא" className="rounded-lg p-1 hover:bg-desk-selected"><ChevronLeft size={17} /></button>
        <button type="button" onClick={goToday} className="rounded-lg bg-desk-gold-soft px-3 py-1 text-sm font-bold text-desk-gold-ink">היום</button>
      </div>
    </div>
    <div className="mt-2 rounded-xl bg-desk-selected px-3 py-2 shrink-0" aria-live="polite">
      <p className="text-xs font-bold text-desk-navy">{fullDate(selected)}</p>
      <div className="flex flex-wrap items-baseline gap-x-4 text-desk-navy"><p><strong className="text-lg">{selectedDay?.booked.length || 0}</strong> <span className="text-xs font-bold">אירועים שוריינו</span></p><p><strong className="text-lg">{(selectedDay?.clickers || 0).toLocaleString('he-IL')}</strong> <span className="text-xs font-bold">קליקרים מוזמנים</span></p>{!!selectedDay?.clickaorim && <p className="text-xs font-bold">{selectedDay.clickaorim} קליקאורים</p>}{!!selectedDay?.pending.length && <p className="text-xs text-desk-gold">{selectedDay.pending.length} ממתינים לאישור</p>}</div>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold text-desk-muted shrink-0">{WEEKDAYS.map(day => <div key={day} className="py-1">{day}</div>)}</div>
    <div className="grid grid-cols-7 grid-rows-6 gap-1 flex-1 min-h-0">
      {cells.map((key, index) => {
        if (!key) return <div key={`blank-${index}`} aria-hidden="true" />;
        const day = days.get(key);
        const bookings = day?.booked.length || 0;
        const pending = day?.pending.length || 0;
        const clickers = day?.clickers || 0;
        const eventCount = bookings + pending;
        return <button key={key} type="button" onClick={() => { setSelected(key); setDetailsDate(key); }} aria-pressed={selected === key} aria-haspopup="dialog" aria-label={`${fullDate(key)}: ${bookings} אירועים שוריינו, ${clickers} קליקרים מוזמנים${pending ? `, ${pending} ממתינים לאישור` : ''}`} className={`min-w-0 min-h-0 overflow-hidden rounded-lg border px-2 py-1 text-right leading-tight focus-visible:outline focus-visible:outline-2 focus-visible:outline-desk-gold ${eventCount ? 'border-desk-edge bg-[#d9e5f1] hover:bg-[#c9d9e9]' : 'border-desk-line bg-white hover:border-desk-edge'} ${selected === key ? 'ring-2 ring-inset ring-desk-navy' : ''}`}>
          <span className="flex items-baseline justify-between gap-1"><span className={`text-[15px] font-bold ${key === today ? 'text-desk-gold' : ''}`}>{Number(key.slice(-2))}</span>{!!eventCount && <span className="truncate text-xs font-bold text-desk-navy">{eventCount === 1 ? 'אירוע' : `${eventCount} אירועים`}</span>}</span>
          {!!clickers && <span className="block truncate text-xs text-desk-muted max-sm:hidden">{clickers.toLocaleString('he-IL')} קליקרים</span>}
          {!!pending && <span className="block truncate text-xs font-bold text-desk-gold max-sm:hidden">{pending} לאישור</span>}
        </button>;
      })}
    </div>
    <p className="pt-1 text-xs leading-tight text-desk-muted shrink-0">ימים כחולים כוללים אירועים · לחצו על יום לפירוט<br />סך הקליקרים שהוזמנו ליום; זמינות תלויה גם בשעות האירועים.</p>
    {detailsDate && <CalendarDayDetails date={detailsDate} day={days.get(detailsDate)} customers={customers} onClose={() => setDetailsDate(null)} />}
  </section>;
};
export default SecretaryCalendar;
