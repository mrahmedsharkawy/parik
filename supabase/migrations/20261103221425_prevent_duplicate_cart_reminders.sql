-- Emergency hotfix: a customer could have several historical cart rows and
-- more than one stale cron entry could invoke the dispatcher concurrently.
-- Stop every matching job first, consolidate carts by authenticated customer,
-- then install exactly one scheduler entry.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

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

create or replace function public.prepare_abandoned_cart_daily_queue()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only one preparation pass may run at a time.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('bariq-abandoned-cart-reminder-v2')
  );

  -- Resolve browser endpoints, native cart rows, email variants and phone
  -- variants to the same authenticated customer whenever possible.
  with identified as (
    select
      cart.id,
      coalesce(
        subscription.user_id::text,
        email_user.id::text,
        phone_user.id::text,
        case
          when nullif(pg_catalog.lower(pg_catalog.btrim(cart.user_email)), '') is not null
            then 'email:' || pg_catalog.lower(pg_catalog.btrim(cart.user_email))
        end,
        case
          when nullif(pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'), '') is not null
            then 'phone:' || pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g')
        end,
        'endpoint:' || cart.endpoint
      ) as customer_key,
      coalesce(
        nullif(pg_catalog.lower(pg_catalog.btrim(cart.user_email)), ''),
        nullif(pg_catalog.lower(pg_catalog.btrim(subscription.user_email)), ''),
        pg_catalog.lower(pg_catalog.btrim(email_user.email)),
        pg_catalog.lower(pg_catalog.btrim(phone_user.email))
      ) as resolved_email,
      coalesce(
        nullif(pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'), ''),
        nullif(pg_catalog.regexp_replace(subscription.user_phone, '[^0-9]', '', 'g'), ''),
        nullif(pg_catalog.regexp_replace(email_user.phone, '[^0-9]', '', 'g'), ''),
        nullif(pg_catalog.regexp_replace(phone_user.phone, '[^0-9]', '', 'g'), '')
      ) as resolved_phone,
      coalesce(subscription.user_id, email_user.id, phone_user.id) as resolved_user_id,
      cart.updated_at
    from public.abandoned_carts as cart
    left join public.push_subscriptions as subscription
      on subscription.endpoint = cart.endpoint
    left join lateral (
      select account.id, account.email, account.phone
      from auth.users as account
      where nullif(
        coalesce(
          pg_catalog.lower(pg_catalog.btrim(cart.user_email)),
          pg_catalog.lower(pg_catalog.btrim(subscription.user_email))
        ),
        ''
      ) is not null
        and pg_catalog.lower(account.email) = coalesce(
          nullif(pg_catalog.lower(pg_catalog.btrim(cart.user_email)), ''),
          nullif(pg_catalog.lower(pg_catalog.btrim(subscription.user_email)), '')
        )
      order by account.created_at desc
      limit 1
    ) as email_user on true
    left join lateral (
      select account.id, account.email, account.phone
      from auth.users as account
      where nullif(
        coalesce(
          pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'),
          pg_catalog.regexp_replace(subscription.user_phone, '[^0-9]', '', 'g')
        ),
        ''
      ) is not null
        and pg_catalog.regexp_replace(
          coalesce(account.phone, account.raw_user_meta_data ->> 'phone', ''),
          '[^0-9]', '', 'g'
        ) = coalesce(
          nullif(pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'), ''),
          nullif(pg_catalog.regexp_replace(subscription.user_phone, '[^0-9]', '', 'g'), '')
        )
      order by account.created_at desc
      limit 1
    ) as phone_user on true
    where cart.status in ('pending', 'notified')
      and cart.cart_count > 0
  ),
  ranked as (
    select
      identified.*,
      pg_catalog.row_number() over (
        partition by identified.customer_key
        order by identified.updated_at desc, identified.id desc
      ) as customer_position
    from identified
  )
  update public.abandoned_carts as cart
  set
    user_email = coalesce(ranked.resolved_email, cart.user_email),
    user_phone = coalesce(ranked.resolved_phone, cart.user_phone),
    status = case when ranked.customer_position = 1 then cart.status else 'cleared' end,
    last_error = case
      when ranked.customer_position = 1 then cart.last_error
      else 'duplicate customer cart suppressed by daily reminder guard'
    end,
    updated_at = pg_catalog.now()
  from ranked
  where cart.id = ranked.id;

  -- Re-open only the single retained cart after a full 24 hours.
  update public.abandoned_carts
  set
    status = 'pending',
    scheduled_at = pg_catalog.now(),
    send_attempts = 0,
    last_error = '',
    updated_at = pg_catalog.now()
  where status = 'notified'
    and cart_count > 0
    and notified_at <= pg_catalog.now() - interval '24 hours';

  -- Notification history is the final daily gate. This also protects against
  -- an old endpoint being reinserted after carts were consolidated.
  with recent_delivery as (
    select
      cart.id,
      pg_catalog.max(notification.created_at) as last_sent_at
    from public.abandoned_carts as cart
    left join public.push_subscriptions as subscription
      on subscription.endpoint = cart.endpoint
    join public.notifications as notification
      on notification.type = 'abandoned_cart'
     and notification.created_at > pg_catalog.now() - interval '24 hours'
     and (
       (
         coalesce(
           nullif(pg_catalog.lower(pg_catalog.btrim(cart.user_email)), ''),
           nullif(pg_catalog.lower(pg_catalog.btrim(subscription.user_email)), '')
         ) is not null
         and pg_catalog.lower(pg_catalog.btrim(notification.customer_email)) =
           coalesce(
             nullif(pg_catalog.lower(pg_catalog.btrim(cart.user_email)), ''),
             nullif(pg_catalog.lower(pg_catalog.btrim(subscription.user_email)), '')
           )
       )
       or (
         coalesce(
           nullif(pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'), ''),
           nullif(pg_catalog.regexp_replace(subscription.user_phone, '[^0-9]', '', 'g'), '')
         ) is not null
         and pg_catalog.regexp_replace(notification.customer_phone, '[^0-9]', '', 'g') =
           coalesce(
             nullif(pg_catalog.regexp_replace(cart.user_phone, '[^0-9]', '', 'g'), ''),
             nullif(pg_catalog.regexp_replace(subscription.user_phone, '[^0-9]', '', 'g'), '')
           )
       )
       or (
         subscription.user_id is not null
         and notification.user_id = subscription.user_id
       )
     )
    where cart.status = 'pending'
      and cart.scheduled_at <= pg_catalog.now()
    group by cart.id
  )
  update public.abandoned_carts as cart
  set
    scheduled_at = recent_delivery.last_sent_at + interval '24 hours',
    updated_at = pg_catalog.now()
  from recent_delivery
  where cart.id = recent_delivery.id
    and cart.status = 'pending';
end;
$$;

revoke all on function public.prepare_abandoned_cart_daily_queue()
  from public, anon, authenticated;

-- Apply consolidation before the dispatcher is allowed to run again. Because
-- today's notifications are present in the inbox, retained carts are delayed
-- until 24 hours after the most recent one rather than sent immediately.
select public.prepare_abandoned_cart_daily_queue();

select cron.schedule(
  'bariq-abandoned-cart-reminder-daily-guard',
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
