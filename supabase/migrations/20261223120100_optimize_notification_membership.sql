-- Resolve account membership once per statement, preserving caller RLS.
alter policy "Customers read own notifications" on public.notifications
using (
  user_id = (select auth.uid())
  or lower(coalesce(customer_email, '')) = lower(coalesce((select auth.jwt() ->> 'email'), ''))
  or customer_phone in (
    select c.phone from public.customers c
    where lower(coalesce(c.email,'')) = lower(coalesce((select auth.jwt() ->> 'email'),''))
      and coalesce(c.phone,'') <> ''
  )
  or order_id in (
    select o.id::text from public.orders o
    where lower(coalesce(o.customer_email,'')) = lower(coalesce((select auth.jwt() ->> 'email'),''))
  )
  or replace(coalesce(order_id,''),'#','') in (
    select coalesce(o.order_number::text,'') from public.orders o
    where lower(coalesce(o.customer_email,'')) = lower(coalesce((select auth.jwt() ->> 'email'),''))
  )
  or (
    user_id is null and coalesce(customer_email,'') = ''
    and coalesce(customer_phone,'') = '' and coalesce(order_id,'') = ''
    and created_at >= (
      select min(c.created_at) from public.customers c
      where lower(coalesce(c.email,'')) = lower(coalesce((select auth.jwt() ->> 'email'),''))
    )
  )
);
