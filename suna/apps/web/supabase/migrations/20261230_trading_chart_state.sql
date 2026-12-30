-- Persistent chart layouts, templates, and drawings (TradingView parity)
CREATE TABLE IF NOT EXISTS public.trading_chart_state (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('layouts', 'templates', 'drawings')),
  state_key text NOT NULL DEFAULT 'trading',
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS trading_chart_state_kind_key_idx
  ON public.trading_chart_state (kind, state_key);
