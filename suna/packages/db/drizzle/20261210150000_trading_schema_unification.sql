CREATE SCHEMA IF NOT EXISTS "trading";
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."agents" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"group_category" text DEFAULT 'Analysts' NOT NULL,
	"shape" text DEFAULT 'circle' NOT NULL,
	"color" text DEFAULT '#10B981' NOT NULL,
	"expression" text DEFAULT 'attentive' NOT NULL,
	"description" text,
	"system_prompt" text,
	"model" text DEFAULT 'zed' NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"is_pinned" boolean DEFAULT true NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"pending_approvals_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trading"."agents" ADD COLUMN IF NOT EXISTS "model" text DEFAULT 'zed' NOT NULL;
--> statement-breakpoint
ALTER TABLE "trading"."agents" ADD COLUMN IF NOT EXISTS "is_admin" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "trading"."agents" ADD COLUMN IF NOT EXISTS "is_pinned" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "trading"."agents" ADD COLUMN IF NOT EXISTS "is_archived" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "trading"."agents" ADD COLUMN IF NOT EXISTS "pending_approvals_count" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."swarm_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticker" text NOT NULL,
	"agent_id" text NOT NULL,
	"decision" text NOT NULL,
	"confidence" double precision DEFAULT 0 NOT NULL,
	"reasoning" text DEFAULT '' NOT NULL,
	"risk_score" double precision DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trading_swarm_decisions_ticker_created" ON "trading"."swarm_decisions" ("ticker", "created_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."swarm_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"ticker" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"debate_rounds" integer DEFAULT 1 NOT NULL,
	"signal" text,
	"confidence" double precision,
	"note" text,
	"phase_logs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"votes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."bot_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"bot_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trading_bot_events_bot_created" ON "trading"."bot_events" ("bot_id", "created_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."bot_messages" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"project_id" text DEFAULT 'b0000000-0000-0000-0000-000000000001' NOT NULL,
	"session_id" text NOT NULL,
	"caller_id" text DEFAULT 'default' NOT NULL,
	"agent_id" text NOT NULL,
	"agent_name" text NOT NULL,
	"sender" text NOT NULL,
	"content" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "trading"."bot_messages" ADD COLUMN IF NOT EXISTS "caller_id" text DEFAULT 'default' NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trading_bot_messages_session_created" ON "trading"."bot_messages" ("session_id", "created_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."groups" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"agent_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"caller_id" text DEFAULT 'default' NOT NULL,
	"agent_id" text NOT NULL,
	"agent_name" text NOT NULL,
	"action_type" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"resolution_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trading_approvals_status" ON "trading"."approvals" ("status", "created_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."memory" (
	"id" text PRIMARY KEY NOT NULL,
	"caller_id" text DEFAULT 'default' NOT NULL,
	"scope" text DEFAULT 'workspace' NOT NULL,
	"agent_id" text,
	"key" text NOT NULL,
	"value" text NOT NULL,
	"source" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_trading_memory_caller" ON "trading"."memory" ("caller_id", "updated_at" DESC);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."routines" (
	"id" text PRIMARY KEY NOT NULL,
	"caller_id" text DEFAULT 'default' NOT NULL,
	"name" text NOT NULL,
	"agent_id" text NOT NULL,
	"instruction" text NOT NULL,
	"interval_ms" integer DEFAULT 3600000 NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"next_run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"caller_id" text DEFAULT 'default' NOT NULL,
	"session_id" text NOT NULL,
	"from_agent" text NOT NULL,
	"to_agent" text NOT NULL,
	"instruction" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"result" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."journal_trades" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" text,
	"entry_date" text NOT NULL,
	"entry_time" text,
	"exit_date" text,
	"exit_time" text,
	"instrument" text NOT NULL,
	"direction" text NOT NULL,
	"lots" double precision DEFAULT 0 NOT NULL,
	"entry_price" double precision DEFAULT 0 NOT NULL,
	"exit_price" double precision DEFAULT 0 NOT NULL,
	"stop_loss" double precision,
	"take_profit" double precision,
	"pnl" double precision DEFAULT 0 NOT NULL,
	"risk_r" double precision,
	"return_r" double precision,
	"swap" double precision DEFAULT 0 NOT NULL,
	"commission" double precision DEFAULT 0 NOT NULL,
	"followed_plan" boolean DEFAULT true NOT NULL,
	"plan_name" text,
	"confluences" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"trade_management" text,
	"mistakes" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"entry_emotion" text,
	"exit_emotion" text,
	"notes" text,
	"chart_htf" text,
	"chart_mtf" text,
	"chart_ltf" text,
	"session" text DEFAULT 'London',
	"duration" text,
	"split_orders" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "trading"."journal_charts" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"timeframe" text NOT NULL,
	"mime_type" text NOT NULL,
	"data" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."dhan_connections" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text DEFAULT 'trading' NOT NULL,
	"user_id" text,
	"client_id" text,
	"access_token" text,
	"status" text DEFAULT 'disconnected' NOT NULL,
	"expires_at" timestamp with time zone,
	"connected_at" timestamp with time zone,
	"disconnected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "user_id" text;
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "client_id" text;
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "access_token" text;
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "connected_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "public"."dhan_connections" ADD COLUMN IF NOT EXISTS "disconnected_at" timestamp with time zone;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "idx_dhan_connections_project_user" ON "public"."dhan_connections" ("project_id", "user_id") WHERE "user_id" IS NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "public"."dhan_orders" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"project_id" text DEFAULT 'trading' NOT NULL,
	"user_id" text,
	"connection_id" text,
	"dhan_order_id" text,
	"symbol" text NOT NULL,
	"security_id" text,
	"exchange_segment" text DEFAULT 'NSE_EQ' NOT NULL,
	"transaction_type" text NOT NULL,
	"order_type" text DEFAULT 'MARKET' NOT NULL,
	"product_type" text DEFAULT 'INTRADAY' NOT NULL,
	"quantity" integer NOT NULL,
	"price" double precision DEFAULT 0,
	"trigger_price" double precision DEFAULT 0,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_dhan_orders_project_user_created" ON "public"."dhan_orders" ("project_id", "user_id", "created_at" DESC);
