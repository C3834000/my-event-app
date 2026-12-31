import React, { useMemo } from 'react';
import type { AppEvent } from '../types';
import { summarizeSecretaryMonthlyFinance } from '../services/secretaryMonthlyFinance';

const money = (amount: number) => `₪${Math.round(amount).toLocaleString('he-IL')}`;

/** שלושת הנתונים של החודש הנוכחי, בכותרת השולחן. */
const SecretaryMonthlyFinance: React.FC<{ events: AppEvent[]; today: string; ready: boolean }> = ({ events, today, ready }) => {
  const totals = useMemo(() => summarizeSecretaryMonthlyFinance(events, today), [events, today]);
  const [year, month] = today.split('-').map(Number);
  const monthName = new Date(year, month - 1, 1, 12).toLocaleDateString('he-IL', { month: 'long' });
  const items = [
    { label: `אירועים שנסגרו ב${monthName}`, value: String(totals.createdCount), hint: 'הזמנות מאושרות שנרשמו החודש' },
    { label: 'שווי האירועים', value: money(totals.created), hint: 'סכום ההזמנות המאושרות שנרשמו החודש' },
    { label: `התקבל ב${monthName}`, value: money(totals.paid), hint: `${totals.paidCount} תשלומים לפי תאריך התשלום` },
  ];
  return <dl aria-label={`נתוני ${monthName}`} className="flex gap-6 sm:gap-9">
    {items.map(item => <div key={item.label} title={item.hint} className="min-w-0"><dt className="text-xs leading-tight text-desk-mist sm:text-sm">{item.label}</dt><dd className="font-desk-title text-xl font-medium leading-tight text-desk-gold-light tabular-nums sm:text-[25px]">{ready ? item.value : '—'}</dd></div>)}
  </dl>;
};
export default SecretaryMonthlyFinance;
