create table public.applications (
  id uuid primary key,
  access_token_hash text not null,
  application_data jsonb not null,
  created_at timestamptz not null default now(),
  email_status text not null default 'pending' check (email_status in ('pending', 'sent', 'failed')),
  payment_choice text check (payment_choice in ('now', 'later')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'pending', 'paid')),
  yoco_checkout_id text unique,
  yoco_redirect_url text,
  yoco_payment_id text,
  paid_at timestamptz
);

alter table public.applications enable row level security;
revoke all on public.applications from anon, authenticated;
grant all on public.applications to service_role;
