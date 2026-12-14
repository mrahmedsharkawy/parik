-- Run abandoned-cart reminders only during the 16:00 hour in Dubai.
-- The five-minute scheduler remains useful for the existing rolling 24-hour
-- guard: if yesterday's delivery completed a few seconds after 16:00, the
-- next five-minute pass can send it without postponing it for another day.

do $$
declare
  stale_job record;
begin
  for stale_job in
    select jobid
    from cron.job
    where jobname ilike '%abandoned%cart%'
       or command ilike '%abandoned-cart-reminder%'
  loop
    perform cron.unschedule(stale_job.jobid);
  end loop;
end;
$$;

select cron.schedule(
  'bariq-abandoned-cart-reminder-4pm-uae',
  '*/5 * * * *',
  $job$
    select public.prepare_abandoned_cart_daily_queue();

    select net.http_post(
      url := 'https://knleehjjejfeobcmpwnw.supabase.co/functions/v1/abandoned-cart-reminder',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', 'bariq-cart-cron-20260822'
      ),
      body := '{}'::jsonb
    )
    where extract(hour from timezone('Asia/Dubai', now())) = 16;
  $job$
);
