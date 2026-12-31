import React, { useState } from 'react';
import { PaymentStatus, type AppEvent } from '../types';
import { useApp } from '../context/AppContext';
import { numMoney, PAID_PAYMENT_STATUSES } from '../services/eventKpi';
import SecretaryDialog from './SecretaryDialog';

/** רישום תשלום שהתקבל. החלון נסגר רק אחרי שהענן אישר את השמירה. */
const SecretaryPayment: React.FC<{ event: AppEvent; name: string; balance: number; today: string; onClose: () => void; onSaved: (text: string) => void }> = ({ event, name, balance, today, onClose, onSaved }) => {
  const { updateEvent } = useApp();
  const [amount, setAmount] = useState(String(balance));
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState<PaymentStatus>(PaymentStatus.Paid);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const received = numMoney(amount);
  const remaining = balance - received;
  const save = async (submit: React.FormEvent) => {
    submit.preventDefault();
    if (busy || received <= 0 || remaining < 0) return;
    setBusy(true); setError('');
    const saved = await updateEvent(event.id, {
      paidAmount: numMoney(event.amount) - remaining,
      paymentStatus: remaining > 0 ? PaymentStatus.PaidPartial : method,
      paymentDate: date,
    });
    setBusy(false);
    if (saved) onSaved(`התשלום של ${name} נשמר${remaining > 0 ? `. נותרו ₪${remaining.toLocaleString('he-IL')}` : ''}.`);
    else setError('הענן עדיין לא אישר את השמירה. העדכון שמור במחשב הזה והמערכת תנסה שוב לבד.');
  };
  const field = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 font-normal';
  return <SecretaryDialog title={`תשלום שהתקבל: ${name}`} onClose={onClose}>
    <form onSubmit={event => void save(event)} className="space-y-4">
      <p className="text-sm text-slate-600">{event.title} · יתרה ₪{balance.toLocaleString('he-IL')}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm font-bold">סכום שהתקבל<input type="number" min="0.01" max={balance} step="any" required value={amount} onChange={e => setAmount(e.target.value)} className={field} /></label>
        <label className="text-sm font-bold">תאריך התשלום<input type="date" required max={today} value={date} onChange={e => setDate(e.target.value)} className={field} /></label>
        <label className="text-sm font-bold">איך שולם<select value={method} disabled={remaining > 0} onChange={e => setMethod(e.target.value as PaymentStatus)} className={field}>{PAID_PAYMENT_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}</select></label>
      </div>
      {remaining > 0 && received > 0 && <p className="text-sm font-bold text-amber-800">תשלום חלקי. נותרו ₪{remaining.toLocaleString('he-IL')} לגבייה.</p>}
      {error && <p role="alert" className="text-sm font-bold text-red-700">{error}</p>}
      <button disabled={busy || received <= 0 || remaining < 0} className="rounded-lg bg-emerald-700 px-5 py-2.5 font-bold text-white disabled:opacity-50">{busy ? 'שומר…' : 'שמירת התשלום'}</button>
    </form>
  </SecretaryDialog>;
};
export default SecretaryPayment;
