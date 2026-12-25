import { supabase } from './supabase';
import type { SharedBucket, SharedBucketType } from './sharedBuckets';

export type SharedBucketTransaction = {
  id: string;
  household_id: string;
  bucket_id: string;
  actor_user_id: string;
  amount: number | string;
  transaction_type: 'allocation' | 'spend' | 'withdrawal' | 'refill' | 'adjustment';
  memo: string | null;
  created_at: string;
};

const SHARED_TYPES: SharedBucketType[] = ['fixed_obligations', 'safety_reserve', 'future_goals'];

/** Read ledger rows only for a bucket already selected from the shared-bucket query. */
export function getSharedBucketTransactions(householdId: string, bucket: SharedBucket) {
  if (
    bucket.household_id !== householdId ||
    !SHARED_TYPES.includes(bucket.bucket_type) ||
    bucket.owner_user_id !== null ||
    bucket.is_private !== false
  ) {
    throw new Error('Only a household-shared bucket can be opened here.');
  }
  return supabase.selectRows<SharedBucketTransaction[]>('bucket_transactions', {
    household_id: `eq.${householdId}`,
    bucket_id: `eq.${bucket.id}`,
    order: 'created_at.desc',
    limit: '10',
  });
}

/**
 * Record a positive allocation to a shared bucket through the existing,
 * owner-authorized ledger RPC. The database remains the authorization boundary.
 */
export function allocateToSharedBucket(input: {
  householdId: string;
  bucket: SharedBucket;
  amount: number;
  memo: string;
}) {
  const { bucket, amount, memo } = input;
  if (
    bucket.household_id !== input.householdId ||
    !SHARED_TYPES.includes(bucket.bucket_type) ||
    bucket.owner_user_id !== null ||
    bucket.is_private !== false
  ) {
    throw new Error('Only a household-shared bucket can receive an allocation.');
  }
  if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
    throw new Error('Enter a positive amount with no more than two decimal places.');
  }
  if (amount > 999999999999.99) {
    throw new Error('The amount is larger than the supported limit.');
  }
  if (memo.length > 240) throw new Error('Keep the note to 240 characters or fewer.');

  return supabase.rpc<string>('post_bucket_transaction', {
    p_household_id: input.householdId,
    p_bucket_id: bucket.id,
    p_amount: amount,
    p_transaction_type: 'allocation',
    p_memo: memo.trim() || null,
  });
}
