import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export interface DhanScopeRef {
  projectId?: string;
  userId?: string;
  connectionId?: string;
}

export interface DhanConnectionRecord {
  id: string;
  project_id: string;
  user_id?: string | null;
  client_id: string | null;
  name: string | null;
  auth_method: string | null;
  status: 'active' | 'disconnected' | 'expired';
  connected_at: string | null;
  expires_at: string | null;
  disconnected_at: string | null;
  last_synced_at: string | null;
  snapshot_funds: Record<string, unknown> | null;
  snapshot_positions: unknown[] | null;
  snapshot_summary: Record<string, unknown> | null;
  updated_at: string;
}

function getSupabase(): SupabaseClient | null {
  const url =
    process.env.SUPABASE_SERVER_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false },
  });
}

function normalizeScope(scope?: DhanScopeRef | string): {
  id: string;
  projectId: string;
  userId: string | null;
} {
  if (typeof scope === 'string') {
    const projectId = scope.trim() || 'trading';
    return {
      id: `${projectId}:unscoped:dhan`,
      projectId,
      userId: null,
    };
  }
  const projectId = scope?.projectId?.trim() || 'trading';
  const userId = scope?.userId?.trim() || null;
  const id =
    scope?.connectionId?.trim() ||
    `${projectId}:${userId || 'unscoped'}:dhan`;
  return { id, projectId, userId };
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === 'PGRST204' ||
    error.code === '42703' ||
    Boolean(error.message?.includes('user_id'))
  );
}

export async function upsertDhanConnection(input: {
  projectId?: string;
  userId?: string;
  connectionId?: string;
  clientId: string;
  name?: string | null;
  authMethod?: string;
  connectedAt?: string;
  expiresAt?: string;
}): Promise<DhanConnectionRecord | null> {
  try {
    const supabase = getSupabase();
    if (!supabase) return null;

    const { id, projectId, userId } = normalizeScope({
      projectId: input.projectId,
      userId: input.userId,
      connectionId: input.connectionId,
    });
    const connectedAt = input.connectedAt || new Date().toISOString();
    const connectedMs = new Date(connectedAt).getTime();
    const expiresAt =
      input.expiresAt ||
      new Date((Number.isNaN(connectedMs) ? Date.now() : connectedMs) + TWENTY_FOUR_HOURS_MS).toISOString();

    const basePayload: Record<string, unknown> = {
      id,
      project_id: projectId,
      client_id: input.clientId,
      name: input.name || null,
      auth_method: input.authMethod || 'totp',
      status: 'active',
      connected_at: connectedAt,
      expires_at: expiresAt,
      disconnected_at: null,
      updated_at: new Date().toISOString(),
    };

    if (userId) {
      basePayload.user_id = userId;
    }

    let { data, error } = await supabase
      .from('dhan_connections')
      .upsert(basePayload, { onConflict: 'id' })
      .select('*')
      .maybeSingle();

    if (error && userId && isMissingColumnError(error)) {
      delete basePayload.user_id;
      const retry = await supabase
        .from('dhan_connections')
        .upsert(basePayload, { onConflict: 'id' })
        .select('*')
        .maybeSingle();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      console.warn('[dhan/db] upsertDhanConnection error:', error.message);
      return null;
    }
    return data as DhanConnectionRecord | null;
  } catch (err) {
    console.warn('[dhan/db] upsertDhanConnection failed:', err);
    return null;
  }
}

export async function markDhanDisconnected(
  scope?: DhanScopeRef | string,
  reason: 'disconnected' | 'expired' = 'disconnected',
): Promise<void> {
  try {
    const supabase = getSupabase();
    if (!supabase) return;

    const { id, projectId, userId } = normalizeScope(scope);
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      id,
      project_id: projectId,
      status: reason,
      disconnected_at: now,
      updated_at: now,
    };
    if (userId) {
      payload.user_id = userId;
    }

    let { error } = await supabase.from('dhan_connections').upsert(payload, { onConflict: 'id' });
    if (error && userId && isMissingColumnError(error)) {
      delete payload.user_id;
      const retry = await supabase.from('dhan_connections').upsert(payload, { onConflict: 'id' });
      error = retry.error;
    }
    if (error) {
      console.warn('[dhan/db] markDhanDisconnected error:', error.message);
    }
  } catch (err) {
    console.warn('[dhan/db] markDhanDisconnected failed:', err);
  }
}

export async function getDhanConnectionRecord(
  scope?: DhanScopeRef | string,
): Promise<DhanConnectionRecord | null> {
  try {
    const supabase = getSupabase();
    if (!supabase) return null;

    const { id } = normalizeScope(scope);
    const { data, error } = await supabase
      .from('dhan_connections')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !data) return null;
    const record = data as DhanConnectionRecord;

    if (record.status === 'active' && record.expires_at) {
      const expMs = new Date(record.expires_at).getTime();
      if (!Number.isNaN(expMs) && Date.now() >= expMs) {
        await markDhanDisconnected(scope, 'expired');
        return {
          ...record,
          status: 'expired',
          disconnected_at: new Date().toISOString(),
        };
      }
    }

    return record;
  } catch {
    return null;
  }
}

export async function saveDhanDashboardSnapshot(
  scope: DhanScopeRef | string | undefined,
  snapshot: {
    funds?: unknown;
    positions?: unknown[];
    summary?: Record<string, unknown>;
    tradingGoal?: { targetAmount: number; targetDate: string };
    startingCapital?: number;
  },
): Promise<void> {
  try {
    const supabase = getSupabase();
    if (!supabase) return;

    const { id, projectId, userId } = normalizeScope(scope);
    const now = new Date().toISOString();
    const payload: Record<string, unknown> = {
      id,
      project_id: projectId,
      last_synced_at: now,
      updated_at: now,
    };
    if (userId) payload.user_id = userId;
    if (snapshot.funds !== undefined) payload.snapshot_funds = snapshot.funds;
    if (snapshot.positions !== undefined) payload.snapshot_positions = snapshot.positions;

    // Preserve persisted tradingGoal & startingCapital inside snapshot_summary
    if (
      snapshot.summary !== undefined ||
      snapshot.tradingGoal !== undefined ||
      snapshot.startingCapital !== undefined
    ) {
      const { data: existingRow } = await supabase
        .from('dhan_connections')
        .select('snapshot_summary')
        .eq('id', id)
        .maybeSingle();
      const prevSummary =
        (existingRow?.snapshot_summary as Record<string, unknown> | null) || {};
      const mergedSummary: Record<string, unknown> = {
        ...prevSummary,
        ...(snapshot.summary || {}),
      };
      if (snapshot.tradingGoal !== undefined) {
        mergedSummary.tradingGoal = snapshot.tradingGoal;
      }
      if (snapshot.startingCapital !== undefined) {
        mergedSummary.startingCapital = snapshot.startingCapital;
      }
      payload.snapshot_summary = mergedSummary;
    }

    const { error } = await supabase.from('dhan_connections').upsert(payload, { onConflict: 'id' });
    if (error && userId && isMissingColumnError(error)) {
      delete payload.user_id;
      await supabase.from('dhan_connections').upsert(payload, { onConflict: 'id' });
    }
  } catch {
    // Non-blocking snapshot persistence
  }
}
