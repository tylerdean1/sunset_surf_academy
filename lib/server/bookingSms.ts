import type { BookingEmailData, DeliveryResult } from '@/lib/server/bookingEmail';

type BookingSmsData = Pick<BookingEmailData, 'id' | 'customerName' | 'customerPhone' | 'lessonName' | 'date' | 'timeLabels'>;

const endpoint = 'https://opensms.dev/api/v1/messages';
const clean = (value: string) => value.replace(/[\r\n\t]+/g, ' ').trim();
export function formatBookingSms(booking: BookingSmsData): string {
  return [
    'Sunset Surf Academy: New lesson request',
    'Client: ' + clean(booking.customerName),
    'Phone: ' + clean(booking.customerPhone),
    'Lesson: ' + clean(booking.lessonName),
    'Date: ' + clean(booking.date),
    'Time: ' + booking.timeLabels.map(clean).join(', ') + ' (Puerto Rico)',
    'Pending approval',
  ].join('\n').slice(0, 1600);
}

// A provider job ID means accepted into the OpenSMS queue, not delivered to the handset.
export async function sendBookingSms(booking: BookingSmsData): Promise<DeliveryResult> {
  const apiKey = process.env.OPENSMS_API_KEY;
  const to = process.env.BOOKING_SMS_TO?.trim();
  if (!apiKey || !to || !/^\+[1-9]\d{7,14}$/.test(to)) return { status: 'unconfigured' };
  try {
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', cache: 'no-store',
      headers: {
        Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json',
        'Idempotency-Key': `sunset-booking-${booking.id}-admin-sms`,
      },
      body: JSON.stringify({ to, message: formatBookingSms(booking) }),
      signal: AbortSignal.timeout(8000),
    });
    const result = await response.json().catch(() => null);
    if (response.status === 202 && typeof result?.id === 'string' && result.id) {
      return { status: 'sent', id: result.id };
    }
    return { status: 'failed' };
  } catch {
    // Retry the original provider request with the same idempotency key.
    return { status: 'failed' };
  }
}

export async function inspectBookingSms(providerId: string): Promise<string | null> {
  const apiKey = process.env.OPENSMS_API_KEY;
  if (!apiKey) return null;
  try {
    const response = await fetch(`${endpoint}/${encodeURIComponent(providerId)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    const record = await response.json().catch(() => null);
    return response.ok && typeof record?.status === 'string' ? record.status : null;
  } catch { return null; }
}
