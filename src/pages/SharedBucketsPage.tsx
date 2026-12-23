import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { getActiveHouseholds, getActiveMembers, type HouseholdWithMembership, type Membership } from '../lib/households';
import { getSharedActivity, getSharedBuckets, type SharedActivityEvent, type SharedBucket, type SharedBucketType } from '../lib/sharedBuckets';
import {
  allocateToSharedBucket,
  getSharedBucketTransactions,
  type SharedBucketTransaction,
} from '../lib/sharedBucketTransactions';

type HouseholdSharedView = {
  item: HouseholdWithMembership;
  members: Membership[];
  buckets: SharedBucket[];
  activity: SharedActivityEvent[];
  transactions: Record<string, SharedBucketTransaction[]>;
};

const BUCKETS: { type: SharedBucketType; title: string; description: string }[] = [
  { type: 'fixed_obligations', title: 'Fixed Obligations', description: 'Shared plans for regular household commitments.' },
  { type: 'safety_reserve', title: 'Safety Reserve', description: 'A shared buffer with room for a considered refill plan.' },
  { type: 'future_goals', title: 'Future Goals', description: 'Shared plans for things you are working toward.' },
];

function formatAmount(value: number | string, currency: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function SharedBucketsPage() {
  const { session } = useAuth();
  const [views, setViews] = useState<HouseholdSharedView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyBucket, setBusyBucket] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [memos, setMemos] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    setLoading(true);
    setError('');
    try {
      const households = await getActiveHouseholds(session.user.id);
      const nextViews = await Promise.all(households.map(async (item) => {
        const [members, buckets, activity] = await Promise.all([
          getActiveMembers(item.household.id),
          getSharedBuckets(item.household.id),
          getSharedActivity(item.household.id),
        ]);
        const transactionPairs = await Promise.all(buckets.map(async (bucket) => [
          bucket.id,
          await getSharedBucketTransactions(item.household.id, bucket),
        ] as const));
        return { item, members, buckets, activity, transactions: Object.fromEntries(transactionPairs) };
      }));
      setViews(nextViews);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Shared household information is temporarily unavailable.');
      setViews([]);
    } finally {
      setLoading(false);
    }
  }, [session?.user.id]);

  useEffect(() => { void load(); }, [load]);

  async function submitAllocation(event: FormEvent, household: HouseholdSharedView['item'], bucket: SharedBucket) {
    event.preventDefault();
    setError('');
    setMessage('');
    const rawAmount = amounts[bucket.id] || '';
    const amount = Number(rawAmount);
    const memo = memos[bucket.id] || '';
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) {
      setError('Enter a positive amount with no more than two decimal places.');
      return;
    }
    if (memo.length > 240) {
      setError('Keep the note to 240 characters or fewer.');
      return;
    }
    setBusyBucket(bucket.id);
    try {
      await allocateToSharedBucket({ householdId: household.household.id, bucket, amount, memo });
      setAmounts((current) => ({ ...current, [bucket.id]: '' }));
      setMemos((current) => ({ ...current, [bucket.id]: '' }));
      setMessage('The shared bucket allocation was recorded.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The allocation could not be saved. Please try again.');
    } finally {
      setBusyBucket('');
    }
  }

  return (
    <section className="page-card shared-buckets-page">
      <p className="eyebrow">YOUR SHARED PLAN</p>
      <h1>Shared buckets</h1>
      <p className="page-description">A clear view of the plans your active household members share.</p>

      {loading && <p className="page-description" role="status">Loading shared household information…</p>}
      {error && <div className="shared-load-error" role="alert"><p>{error}</p><button className="secondary-button" type="button" onClick={() => void load()}>Try again</button></div>}
      {message && <p className="form-message" role="status">{message}</p>}

      {!loading && !error && views.length === 0 && (
        <div className="empty-state">
          <p className="page-description">There is no active household to show yet.</p>
          <Link className="primary-button inline-button" to="/onboarding">Create a household</Link>
        </div>
      )}

      {!loading && !error && views.map((view) => {
        const { item, members, buckets, activity, transactions } = view;
        const actorNames = new Map<string, string>(members.map((member) => [member.user_id, member.display_name] as const));
        const isOwner = item.membership.role === 'owner';
        return (
          <article className="shared-household-panel" key={item.household.id}>
            <div className="shared-household-heading">
              <div>
                <h2>{item.household.name}</h2>
                <p>{item.household.currency} · {isOwner ? 'Owner' : 'Member'}</p>
              </div>
              <Link className="subtle-link" to="/app/household">Household members</Link>
            </div>

            <div className="shared-bucket-grid">
              {BUCKETS.map((definition) => {
                const bucket = buckets.find((candidate) => candidate.bucket_type === definition.type);
                return (
                  <section className="shared-bucket-card" key={definition.type}>
                    <p className="shared-bucket-kind">{definition.title}</p>
                    {bucket ? (
                      <>
                        <h3>{bucket.label}</h3>
                        <p className="shared-bucket-balance">{formatAmount(bucket.balance, item.household.currency)}</p>
                        {Number(bucket.target_amount) > 0 && (
                          <p className="shared-bucket-target">Planned amount: {formatAmount(bucket.target_amount, item.household.currency)}</p>
                        )}
                        {isOwner && (
                          <form className="shared-allocation-form" onSubmit={(event) => void submitAllocation(event, item, bucket)}>
                            <h4>Record an allocation</h4>
                            <label>
                              Amount ({item.household.currency})
                              <input
                                type="number"
                                min="0.01"
                                step="0.01"
                                inputMode="decimal"
                                required
                                value={amounts[bucket.id] || ''}
                                onChange={(event) => setAmounts((current) => ({ ...current, [bucket.id]: event.target.value }))}
                                disabled={busyBucket === bucket.id}
                                placeholder="0.00"
                              />
                            </label>
                            <label>
                              Note (optional)
                              <input
                                type="text"
                                maxLength={240}
                                value={memos[bucket.id] || ''}
                                onChange={(event) => setMemos((current) => ({ ...current, [bucket.id]: event.target.value }))}
                                disabled={busyBucket === bucket.id}
                                placeholder="A short shared note"
                              />
                            </label>
                            <button className="secondary-button" type="submit" disabled={busyBucket === bucket.id}>
                              {busyBucket === bucket.id ? 'Saving…' : 'Record allocation'}
                            </button>
                          </form>
                        )}
                        <div className="shared-bucket-history">
                          <h4>Recent allocations and activity</h4>
                          {(transactions[bucket.id] || []).length === 0 ? (
                            <p className="shared-activity-empty">No ledger entries yet.</p>
                          ) : (
                            <ol>
                              {(transactions[bucket.id] || []).map((transaction) => (
                                <li key={transaction.id}>
                                  <span>{transaction.memo || transaction.transaction_type.replaceAll('_', ' ')}</span>
                                  <strong>{Number(transaction.amount) > 0 ? '+' : '−'}{formatAmount(Math.abs(Number(transaction.amount)), item.household.currency)}</strong>
                                  <time dateTime={transaction.created_at}>{formatDate(transaction.created_at)}</time>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <h3>Not set up yet</h3>
                        <p className="shared-bucket-description">{definition.description}</p>
                      </>
                    )}
                  </section>
                );
              })}
            </div>

            <section className="shared-activity">
              <div className="shared-activity-heading">
                <h3>Shared activity</h3>
                <span>Visible to active members</span>
              </div>
              {activity.length === 0 ? (
                <p className="shared-activity-empty">Shared updates will appear here as your household plan takes shape.</p>
              ) : (
                <ol className="shared-activity-list">
                  {activity.map((event) => (
                    <li key={event.id}>
                      <div>
                        <p>{event.summary}</p>
                        <span>{event.actor_user_id ? actorNames.get(event.actor_user_id) || 'Household member' : 'Household update'}</span>
                      </div>
                      <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </article>
        );
      })}

      <p className="scope-note">Shared allocations are recorded through the authorized ledger operation. Personal Allowance remains in its separate private area and is not included in shared buckets or shared activity.</p>
    </section>
  );
}
