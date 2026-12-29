-- Persistent storage for user Pine scripts and chart workspace state (indicators, active scripts, drawings)
create table if not exists public.trading_chart_scripts (
  id text primary key,
  project_id text not null default 'trading',
  name text not null,
  code text not null,
  is_active boolean not null default false,
  logs jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists idx_trading_chart_scripts_project
  on public.trading_chart_scripts (project_id, updated_at desc);
