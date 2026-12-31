create table if not exists orders (
  id integer primary key,
  customer text not null,
  model text not null,
  status text not null,
  status_since timestamptz not null,
  seeded boolean not null default true,
  last_modified_at timestamptz,
  source_pages text not null default '',
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists status_history (
  id bigserial primary key,
  order_id integer not null,
  status text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  seeded boolean not null default false
);

create index if not exists status_history_order_id_idx on status_history (order_id, started_at desc);

create table if not exists sync_state (
  id integer primary key,
  last_success_at timestamptz,
  last_attempt_at timestamptz,
  last_error text,
  source text,
  poll_lock_until timestamptz
);

insert into sync_state (id, source)
values (1, 'sample')
on conflict (id) do nothing;
