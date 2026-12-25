import { useEffect, useState } from 'react';
import { Activity, CircleDot, Clock3 } from 'lucide-react';
import { useAuth } from '../auth/AuthProvider';
import { getActiveHouseholds, getActiveMembers, type HouseholdWithMembership } from '../lib/households';
import { getSharedActivity, type SharedActivityEvent } from '../lib/sharedBuckets';

type ActivityGroup = { household: HouseholdWithMembership['household']; events: SharedActivityEvent[]; names: Map<string, string> };

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function ActivityPage() {
  const { session } = useAuth();
  const [groups, setGroups] = useState<ActivityGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState<Record<string, number>>({});

  useEffect(() => {
    let active = true;
    async function load() {
      if (!session?.user.id) return;
      setLoading(true); setError('');
      try {
        const households = await getActiveHouseholds(session.user.id);
        const next = await Promise.all(households.map(async ({ household, membership }) => {
          const [events, members] = await Promise.all([getSharedActivity(household.id), getActiveMembers(household.id)]);
          return { household, membership, events, names: new Map(members.map((member) => [member.user_id, member.display_name] as const)) };
        }));
        if (active) setGroups(next.map(({ household, events, names }) => ({ household, events, names })));
      } catch (cause) {
        if (active) { setError(cause instanceof Error ? cause.message : 'Shared activity is temporarily unavailable.'); setGroups([]); }
      } finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [session?.user.id]);

  return <section className="page-card activity-page">
    <p className="eyebrow">YOUR HOUSEHOLD</p>
    <div className="activity-page-title"><span className="activity-page-icon"><Activity size={22} /></span><div><h1>Shared activity</h1><p className="page-description">A clear timeline of recent updates across your households.</p></div></div>
    {loading && <p className="page-description" role="status">Loading shared updates…</p>}
    {error && <div className="shared-load-error" role="alert"><p>{error}</p></div>}
    {!loading && !error && groups.length === 0 && <div className="empty-state"><p className="page-description">There are no active households to show yet.</p></div>}
    {!loading && !error && groups.map((group) => {
      const count = visible[group.household.id] || 5;
      return <section className="activity-household" key={group.household.id}>
        <div className="activity-household-heading"><div><h2>{group.household.name}</h2><p>{group.events.length} recent updates</p></div><span className="activity-household-icon"><Clock3 size={18} /></span></div>
        {group.events.length === 0 ? <p className="shared-activity-empty">New household updates will appear here.</p> : <>
          <ol className="shared-activity-list activity-full-list">
            {group.events.slice(0, count).map((event) => <li key={event.id}>
              <CircleDot className="activity-row-marker" size={13} strokeWidth={2} aria-hidden="true" />
              <div className="activity-row-content"><p>{event.summary}</p><span>{event.actor_user_id ? group.names.get(event.actor_user_id) || 'Household member' : 'Household update'}</span></div>
              <time dateTime={event.created_at}>{formatDate(event.created_at)}</time>
            </li>)}
          </ol>
          <div className="activity-pagination"><span>Showing {Math.min(count, group.events.length)} of {group.events.length}</span>
            {count < group.events.length && <button className="secondary-button" type="button" onClick={() => setVisible((current) => ({ ...current, [group.household.id]: count + 5 }))}>Load {Math.min(5, group.events.length - count)} more</button>}
          </div>
        </>}
      </section>;
    })}
  </section>;
}
