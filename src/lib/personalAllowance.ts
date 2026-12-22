import { supabase } from './supabase';

export type PersonalAllowanceBucket = {
  id: string;
  household_id: string;
  owner_user_id: string;
  bucket_type: 'personal_allowance';
  label: string;
  balance: number | string;
  is_private: true;
};

export type PersonalAllowanceTransaction = {
  id: string;
  household_id: string;
  bucket_id: string;
  actor_user_id: string;
  amount: number | string;
  transaction_type: 'allocation' | 'spend' | 'withdrawal' | 'refill' | 'adjustment';
  memo: string | null;
  created_at: string;
};

export async function getOrCreatePrivateAllowance(householdId: string, userId: string) {
  const filters = {
    household_id: `eq.${householdId}`,
    owner_user_id: `eq.${userId}`,
    bucket_type: 'eq.personal_allowance',
    is_private: 'eq.true',
    limit: '1',
  };
  const existing = await supabase.selectRows<PersonalAllowanceBucket[]>('buckets', filters);
  if (existing[0]) return existing[0];

  try {
    await supabase.insertRows('buckets', {
      household_id: householdId,
      owner_user_id: userId,
      bucket_type: 'personal_allowance',
      label: 'Personal Allowance',
      is_private: true,
    });
  } catch (error) {
    // A concurrent tab may have created the unique owner allowance first.
    const afterRace = await supabase.selectRows<PersonalAllowanceBucket[]>('buckets', filters);
    if (!afterRace[0]) throw error;
    return afterRace[0];
  }

  const created = await supabase.selectRows<PersonalAllowanceBucket[]>('buckets', filters);
  if (!created[0]) throw new Error('Your private allowance could not be opened. Please try again.');
  return created[0];
}

/** The query is deliberately scoped to the signed-in owner and their private bucket. */
export function getPrivateAllowanceTransactions(
  householdId: string,
  bucketId: string,
  userId: string,
) {
  return supabase.selectRows<PersonalAllowanceTransaction[]>('bucket_transactions', {
    household_id: `eq.${householdId}`,
    bucket_id: `eq.${bucketId}`,
    actor_user_id: `eq.${userId}`,
    order: 'created_at.desc',
    limit: '30',
  });
}

export function postPrivateAllowanceTransaction(input: {
  householdId: string;
  bucketId: string;
  amount: number;
  kind: 'add' | 'spend';
  memo: string;
}) {
  return supabase.rpc<string>('post_bucket_transaction', {
    p_household_id: input.householdId,
    p_bucket_id: input.bucketId,
    p_amount: input.kind === 'spend' ? -input.amount : input.amount,
    p_transaction_type: input.kind === 'spend' ? 'spend' : 'allocation',
    p_memo: input.memo.trim() || null,
  });
}
