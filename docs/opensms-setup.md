# OpenSMS booking alerts

Status: code prepared; SMS activation requires the owner to pair a gateway and configure secrets.
1. Sign in at https://opensms.dev/login, create an API key, install the official Android gateway, and pair the sending phone. Grant SMS/background permissions and verify it is online.
2. In the Jazzy Vercel project's production environment, set `OPENSMS_API_KEY` as a sensitive server-side variable and `BOOKING_SMS_TO` to the verified administrator's E.164 number. Do not use public environment variables or commit the key.
3. Redeploy and verify the production build before applying `docs/opensms-activation.sql` to the Jazzy Supabase database. Do not apply while an older email-only worker is serving production. Verify the trigger and unchanged service-only privileges/RLS. Record this activation in migration history when applying it.
4. Submit an explicitly labeled synthetic booking with permission from the administrator. Check one SMS provider job and the existing two email notifications. The local outbox's sent status means the provider accepted a job; inspect provider_event or the OpenSMS dashboard to see the handset handoff. Do not automatically resend unconfirmed jobs.
5. The gateway uses the sender's SIM plan and must stay online. OpenSMS stores the recipient and message body (see https://opensms.dev/privacy); confirm that this processing is acceptable before activation. Only the name, number, lesson, date, and requested times are sent, not email or notes. No previous bookings are backfilled.

For rollback, first drop the enqueue trigger and drain or cancel any queued SMS jobs before reverting the worker. Keep the email channel unchanged.
