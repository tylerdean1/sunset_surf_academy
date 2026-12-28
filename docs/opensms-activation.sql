-- Manual activation ONLY after production worker is deployed, the gateway is paired,
-- and OPENSMS_API_KEY and BOOKING_SMS_TO are configured and verified.
-- Do not run as an initial deployment migration: the older worker assumes email-only.
BEGIN;
ALTER TABLE public.booking_notifications
  DROP CONSTRAINT booking_notifications_recipient_kind_check,
  ADD CONSTRAINT booking_notifications_recipient_kind_check
    CHECK (recipient_kind IN ('admin','customer','admin_sms'));

CREATE FUNCTION public.enqueue_booking_admin_sms()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.booking_notifications (booking_id, recipient_kind, payload)
  VALUES (NEW.booking_id, 'admin_sms', jsonb_build_object(
    'id', NEW.payload->'id',
    'customerName', NEW.payload->'customerName',
    'customerPhone', NEW.payload->'customerPhone',
    'lessonName', NEW.payload->'lessonName',
    'date', NEW.payload->'date',
    'timeLabels', NEW.payload->'timeLabels'
  ))
  ON CONFLICT (booking_id, recipient_kind) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enqueue_booking_admin_sms() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enqueue_booking_admin_sms
AFTER INSERT ON public.booking_notifications
FOR EACH ROW WHEN (NEW.recipient_kind = 'admin')
EXECUTE FUNCTION public.enqueue_booking_admin_sms();
COMMIT;

-- No backfill: only new booking requests enqueue texts.
-- Disable new SMS enqueueing with:
-- DROP TRIGGER enqueue_booking_admin_sms ON public.booking_notifications;
