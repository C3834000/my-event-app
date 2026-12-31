import { EventStatus, PaymentStatus, type AppEvent } from '../types';
import { isPaidForKpi, numMoney, parseEventDateKey } from './eventKpi';

/** משלים עדכון תשלום כך שהסכום, הסטטוס והתאריך תמיד יתאימו זה לזה. */
export function resolvePaymentPatch(event: AppEvent, updates: Partial<AppEvent>, today: string): Partial<AppEvent> {
  const patch: Partial<AppEvent> = { ...updates };
  const wasPaid = isPaidForKpi(event.paymentStatus);
  const previousPaid = numMoney(event.paidAmount);
  const amount = numMoney(patch.amount ?? event.amount);
  const statusChanged = patch.paymentStatus !== undefined && patch.paymentStatus !== event.paymentStatus;
  const paidChanged = patch.paidAmount !== undefined && numMoney(patch.paidAmount) !== previousPaid;

  if (statusChanged) {
    // חזרה ל"טרם שולם" מאפסת סכום ישן; שמירה רגילה של אירוע אינה נוגעת בו
    if (patch.paymentStatus === PaymentStatus.NotPaid) patch.paidAmount = 0;
  } else if (!wasPaid) {
    const entered = numMoney(patch.paidAmount ?? event.paidAmount);
    if (patch.status === EventStatus.Paid && event.status !== EventStatus.Paid) patch.paymentStatus = PaymentStatus.Paid;
    else if (paidChanged && amount > 0 && entered >= amount) patch.paymentStatus = PaymentStatus.Paid;
    else if (paidChanged && entered > 0) patch.paymentStatus = PaymentStatus.PaidPartial;
    else if (paidChanged) patch.paymentStatus = PaymentStatus.NotPaid;
  }

  const nowPaid = isPaidForKpi(patch.paymentStatus ?? event.paymentStatus);
  if (patch.paymentStatus && nowPaid && numMoney(patch.paidAmount ?? event.paidAmount) < amount) patch.paidAmount = amount;

  // תאריך שנרשם מראש הוא מועד מוסכם. כשהכסף מתקבל נרשם התאריך בפועל, אלא אם הוזן תאריך אחר.
  const moneyArrived = (nowPaid && !wasPaid) || numMoney(patch.paidAmount ?? event.paidAmount) > previousPaid;
  if (moneyArrived) {
    const existing = parseEventDateKey(event.paymentDate);
    const entered = parseEventDateKey(patch.paymentDate);
    if (!entered || (entered === existing && entered > today)) patch.paymentDate = today;
  }
  return patch;
}
