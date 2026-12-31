import type { AppEvent } from '../types';

export interface PublicContact { kind: 'lead' | 'customer'; name: string; phone: string; email: string; companyName: string }
export interface PublicContactResult { contact: PublicContact | null; portalVideoUrl: string }
export interface PublicBookingResult { eventId: string; customerId: string; emailSent: boolean; duplicate: boolean }

/** הדפים הציבוריים פונים רק לכאן, ומקבלים רק את מה שהם מציגים */
async function call<T>(action: string, params: Record<string, unknown> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/.netlify/functions/booking-public', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...params }),
    });
  } catch {
    throw new Error('לא ניתן להתחבר לשרת. בדקו את החיבור לאינטרנט ונסו שוב.');
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !('data' in result)) throw new Error(result.error || 'שגיאה בשרת. אפשר לנסות שוב.');
  return result.data;
}

export const getPublicAvailability = () => call<AppEvent[]>('availability');
export const getPublicContact = (ids: { leadId?: string | null; customerId?: string | null }) => call<PublicContactResult>('contact', ids);
export const submitPublicBooking = (data: unknown, leadId?: string, customerId?: string) =>
  call<PublicBookingResult>('book', { data, leadId, customerId });
