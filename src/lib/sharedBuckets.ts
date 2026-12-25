import { supabase } from './supabase';

export type SharedBucketType = 'fixed_obligations' | 'safety_reserve' | 'future_goals';

export type SharedBucket = {
  id: string;
  household_id: string;
  owner_user_id: null;
  bucket_type: SharedBucketType;
  label: string;
  target_amount: number | string;
  balance: number | string;
  is_private: false;
  created_at: string;
};

export type SharedActivityEvent = {
  id: number;
  household_id: string;
  actor_user_id: string | null;
  event_type: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  created_at: string;
};

const SHARED_BUCKET_TYPES = 'in.(fixed_obligations,safety_reserve,future_goals)';

/**
 * Read only the three household-shared bucket types. RLS remains the
 * authorization boundary; the explicit filters are an additional scope guard.
 */
export function getSharedBuckets(householdId: string) {
  return supabase.selectRows<SharedBucket[]>('buckets', {
    household_id: `eq.${householdId}`,
    bucket_type: SHARED_BUCKET_TYPES,
    owner_user_id: 'is.null',
    is_private: 'eq.false',
    order: 'bucket_type.asc',
  });
}

/** Shared-only activity; the database policy limits rows to active members. */
export function getSharedActivity(householdId: string) {
  return supabase.selectRows<SharedActivityEvent[]>('shared_activity_events', {
    household_id: `eq.${householdId}`,
    order: 'created_at.desc',
    limit: '12',
  });
}
