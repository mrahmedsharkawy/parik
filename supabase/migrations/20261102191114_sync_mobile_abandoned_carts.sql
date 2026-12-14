-- Convert the cart snapshot already written by the released mobile apps into
-- the server-side abandoned-cart queue. No mobile release is required.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.sync_mobile_cart_to_reminder_queue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  item_count integer := 0;
  reminder_endpoint text;
  clean_email text;
begin
  if new.data_type <> 'cart' then
    return new;
  end if;

  clean_email := lower(trim(coalesce(new.user_email, '')));
  if clean_email = '' then
    return new;
  end if;

  select coalesce(sum(
    case
      when jsonb_typeof(item) = 'object'
        and coalesce(item ->> 'qty', '') ~ '^[0-9]+$'
        then greatest((item ->> 'qty')::integer, 1)
      else 1
    end
  ), 0)::integer
  into item_count
  from jsonb_array_elements(
    case
      when jsonb_typeof(new.data -> 'items') = 'array'
        then new.data -> 'items'
      else '[]'::jsonb
    end
  ) as cart_item(item);

  reminder_endpoint := 'native-sync:' || md5(clean_email);

  if item_count <= 0 then
    insert into public.abandoned_carts (
      endpoint, user_email, cart_count, status, updated_at, last_error
    ) values (
      reminder_endpoint, clean_email, 0, 'cleared', now(), ''
    )
    on conflict (endpoint) do update set
      user_email = excluded.user_email,
      cart_count = 0,
      status = 'cleared',
      notified_at = null,
      send_attempts = 0,
      last_error = '',
      updated_at = now();
    return new;
  end if;

  insert into public.abandoned_carts (
    endpoint,
    user_email,
    user_lang,
    cart_count,
    status,
    scheduled_at,
    last_cart_at,
    notified_at,
    send_attempts,
    last_error,
    updated_at
  ) values (
    reminder_endpoint,
    clean_email,
    'ar',
    item_count,
    'pending',
    now() + interval '45 minutes',
    now(),
    null,
    0,
    '',
    now()
  )
  on conflict (endpoint) do update set
    user_email = excluded.user_email,
    cart_count = excluded.cart_count,
    status = 'pending',
    scheduled_at = excluded.scheduled_at,
    last_cart_at = excluded.last_cart_at,
    notified_at = null,
    send_attempts = 0,
    last_error = '',
    updated_at = now();

  return new;
end;
$$;

revoke all on function public.sync_mobile_cart_to_reminder_queue()
  from public, anon, authenticated;

drop trigger if exists user_sync_mobile_cart_reminder on public.user_sync;
create trigger user_sync_mobile_cart_reminder
after insert or update of data, updated_at
on public.user_sync
for each row
when (new.data_type = 'cart')
execute function public.sync_mobile_cart_to_reminder_queue();

create or replace function public.prepare_abandoned_cart_daily_queue()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A customer can have more than one historic browser endpoint. Keep only
  -- the most recently updated cart so one customer never receives duplicates.
  with ranked as (
    select
      id,
      row_number() over (
        partition by coalesce(
          nullif(lower(trim(user_email)), ''),
          nullif(regexp_replace(user_phone, '[^0-9]', '', 'g'), ''),
          endpoint
        )
        order by updated_at desc, id desc
      ) as position
    from public.abandoned_carts
    where status = 'pending'
  )
  update public.abandoned_carts as cart
  set
    status = 'cleared',
    last_error = 'duplicate reminder suppressed',
    updated_at = now()
  from ranked
  where cart.id = ranked.id
    and ranked.position > 1;

  -- Keep reminding once per day while the cart still has products.
  update public.abandoned_carts
  set
    status = 'pending',
    scheduled_at = now(),
    send_attempts = 0,
    last_error = '',
    updated_at = now()
  where status = 'notified'
    and cart_count > 0
    and notified_at <= now() - interval '24 hours';

  -- Even if an older job or endpoint re-queues the cart, the inbox history is
  -- the final guard that prevents a second cart notification within 24 hours.
  with recent as (
    select cart.id, max(notification.created_at) as last_sent_at
    from public.abandoned_carts as cart
    join public.notifications as notification
      on notification.type = 'abandoned_cart'
      and notification.created_at > now() - interval '24 hours'
      and (
        (coalesce(trim(cart.user_email), '') <> '' and
          lower(trim(notification.customer_email)) = lower(trim(cart.user_email)))
        or
        (coalesce(trim(cart.user_phone), '') <> '' and
          regexp_replace(notification.customer_phone, '[^0-9]', '', 'g') =
          regexp_replace(cart.user_phone, '[^0-9]', '', 'g'))
      )
    where cart.status = 'pending'
      and cart.scheduled_at <= now()
    group by cart.id
  )
  update public.abandoned_carts as cart
  set
    scheduled_at = recent.last_sent_at + interval '24 hours',
    updated_at = now()
  from recent
  where cart.status = 'pending'
    and cart.id = recent.id;
end;
$$;

revoke all on function public.prepare_abandoned_cart_daily_queue()
  from public, anon, authenticated;

-- Replace any stale scheduler entry and run the reminder dispatcher every
-- five minutes. The Edge Function performs its own cron-secret validation.
do $$
declare
  existing_job bigint;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'bariq-abandoned-cart-reminder'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

select cron.schedule(
  'bariq-abandoned-cart-reminder',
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
    );
  $job$
);

-- Occasion reminders run once every morning at 08:00 UAE time (04:00 UTC).
-- The Edge Function also records last_reminder_sent_at per occasion/year, so
-- rerunning the job cannot send the same occasion reminder twice.
do $$
declare
  existing_job bigint;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'bariq-occasion-reminders'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

select cron.schedule(
  'bariq-occasion-reminders',
  '0 4 * * *',
  $job$
    select net.http_post(
      url := 'https://knleehjjejfeobcmpwnw.supabase.co/functions/v1/occasion-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', 'bariq-occ-cron-20260822'
      ),
      body := '{}'::jsonb
    );
  $job$
);
