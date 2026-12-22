import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { getActiveHouseholds, getActiveMembers, type HouseholdWithMembership, type Membership } from '../lib/households';
import { getSharedActivity, getSharedBuckets, type SharedActivityEvent, type SharedBucket, type SharedBucketType } from '../lib/sharedBuckets';

type HouseholdSharedView = {
  item: HouseholdWithMembership;
  members: Membership[];
  buckets: SharedBucket[];
  activity: SharedActivityEvent[];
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
  const [error, setError] = useState('');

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
        return { item, members, buckets, activity };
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

  return (
    <section className="page-card shared-buckets-page">
      <p className="eyebrow">YOUR SHARED PLAN</p>
      <h1>Shared buckets</h1>
      <p className="page-description">A clear view of the plans your active household members share.</p>

      {loading && <p className="page-description" role="status">Loading shared household information…</p>}
      {error && <div className="shared-load-error" role="alert"><p>{error}</p><button className="secondary-button" type="button" onClick={() => void load()}>Try again</button></div>}

      {!loading && !error && views.length === 0 && (
        <div className="empty-state">
          <p className="page-description">There is no active household to show yet.</p>
          <Link className="primary-button inline-button" to="/onboarding">Create a household</Link>
        </div>
      )}

      {!loading && !error && views.map(({ item, members, buckets, activity }) => {
        const actorNames = new Map<string, string>(members.map((member) => [member.user_id, member.display_name] as const));
        return (
          <article className="shared-household-panel" key={item.household.id}>
            <div className="shared-household-heading">
              <div>
                <h2>{item.household.name}</h2>
                <p>{item.household.currency} · {item.membership.role === 'owner' ? 'Owner' : 'Member'}</p>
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

      <p className="scope-note">This view is read-only. Personal Allowance remains in its separate private area and is not included in shared buckets or shared activity.</p>
    </section>
  );
}
