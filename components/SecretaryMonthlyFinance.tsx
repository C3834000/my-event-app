import React, { useMemo } from 'react';
import type { AppEvent } from '../types';
import { summarizeSecretaryMonthlyFinance } from '../services/secretaryMonthlyFinance';

const money = (amount: number) => `₪${Math.round(amount).toLocaleString('he-IL')}`;

/** שלושת הנתונים של החודש. stacked מציג אותם זה מתחת לזה בתפריט הצד. */
const SecretaryMonthlyFinance: React.FC<{ events: AppEvent[]; today: string; ready: boolean; stacked?: boolean; className?: string }> = ({ events, today, ready, stacked, className = '' }) => {
  const totals = useMemo(() => summarizeSecretaryMonthlyFinance(events, today), [events, today]);
  const [year, month] = today.split('-').map(Number);
  const monthName = new Date(year, month - 1, 1, 12).toLocaleDateString('he-IL', { month: 'long' });
  const items = [
    { label: `אירועים שנסגרו ב${monthName}`, value: String(totals.createdCount), hint: 'הזמנות מאושרות שנרשמו החודש' },
    { label: 'שווי האירועים שנסגרו', value: money(totals.created), hint: 'סכום ההזמנות המאושרות שנרשמו החודש' },
    { label: `כסף שהתקבל ב${monthName}`, value: money(totals.paid), hint: `${totals.paidCount} תשלומים לפי תאריך התשלום` },
  ];
  return <dl aria-label={`נתוני ${monthName}`} className={`${stacked ? 'grid grid-cols-3 md:grid-cols-1 gap-3' : 'grid grid-cols-3 gap-4'} ${className}`}>
    {items.map(item => <div key={item.label} title={item.hint} className="min-w-0"><dt className="text-xs sm:text-sm leading-tight opacity-80">{item.label}</dt><dd className="text-lg sm:text-xl font-black tabular-nums">{ready ? item.value : '—'}</dd></div>)}
  </dl>;
};
export default SecretaryMonthlyFinance;
