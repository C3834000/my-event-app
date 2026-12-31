import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePaymentPatch } from '../services/eventPayment';
import { EventStatus, PaymentStatus, type AppEvent } from '../types';

const today = '2026-12-31';
const event = (overrides: Partial<AppEvent> = {}): AppEvent => ({ id: '1', amount: 1000, paidAmount: 0, status: EventStatus.Booked, paymentStatus: PaymentStatus.NotPaid, ...overrides } as AppEvent);

test('סכום מלא שהוזן בלי לשנות סטטוס נשמר כשולם ואינו מתאפס', () => {
  const patch = resolvePaymentPatch(event(), { paidAmount: 1000, paymentStatus: PaymentStatus.NotPaid, paymentDate: '' }, today);
  assert.equal(patch.paidAmount, 1000);
  assert.equal(patch.paymentStatus, PaymentStatus.Paid);
  assert.equal(patch.paymentDate, today);
});
test('סטטוס האירוע "שולם מלא" מעדכן גם את התשלום', () => {
  const patch = resolvePaymentPatch(event(), { status: EventStatus.Paid, paidAmount: 0, paymentStatus: PaymentStatus.NotPaid }, today);
  assert.equal(patch.paidAmount, 1000);
  assert.equal(patch.paymentStatus, PaymentStatus.Paid);
});
test('תשלום חלקי נשמר, ושמירה נוספת של האירוע אינה מוחקת אותו', () => {
  const patch = resolvePaymentPatch(event(), { paidAmount: 400, paymentStatus: PaymentStatus.NotPaid }, today);
  assert.equal(patch.paidAmount, 400);
  assert.equal(patch.paymentStatus, PaymentStatus.PaidPartial);
  assert.equal(resolvePaymentPatch(event({ paidAmount: 400 }), { notes: 'x', paymentStatus: PaymentStatus.NotPaid, paidAmount: 400 }, today).paidAmount, 400);
});
test('מועד תשלום מוסכם מוחלף בתאריך בפועל, ותאריך שהוזן נשמר', () => {
  assert.equal(resolvePaymentPatch(event({ paymentDate: '2026-11-15' }), { paymentStatus: PaymentStatus.PaidCash }, today).paymentDate, today);
  assert.equal(resolvePaymentPatch(event({ paymentDate: '2027-01-20' }), { paymentStatus: PaymentStatus.PaidCash, paymentDate: '2027-01-20' }, today).paymentDate, today);
  assert.equal(resolvePaymentPatch(event({ paymentDate: '2027-01-20' }), { paymentStatus: PaymentStatus.PaidCash, paymentDate: '2026-12-28' }, today).paymentDate, '2026-12-28');
});
test('חזרה ל"טרם שולם" מאפסת סכום, ועדכון שאינו תשלום אינו נוגע בו', () => {
  assert.equal(resolvePaymentPatch(event({ paidAmount: 1000, paymentStatus: PaymentStatus.Paid }), { paymentStatus: PaymentStatus.NotPaid }, today).paidAmount, 0);
  assert.deepEqual(resolvePaymentPatch(event({ paidAmount: 1000, paymentStatus: PaymentStatus.Paid }), { notes: 'x' }, today), { notes: 'x' });
});
