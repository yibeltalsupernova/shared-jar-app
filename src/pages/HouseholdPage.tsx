import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { createHouseholdInvitation, getActiveHouseholds, getActiveMembers, type HouseholdWithMembership, type Membership } from '../lib/households';

export function HouseholdPage() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<HouseholdWithMembership[]>([]);
  const [members, setMembers] = useState<Record<string, Membership[]>>({});
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    setBusy(true); setMessage('');
    try {
      const active = await getActiveHouseholds(session.user.id);
      setItems(active);
      const entries = await Promise.all(active.map(async ({ household }) => [household.id, await getActiveMembers(household.id)] as const));
      setMembers(Object.fromEntries(entries));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Household information is temporarily unavailable.');
    } finally { setBusy(false); }
  }, [session?.user.id]);
  useEffect(() => { void load(); }, [load]);
  async function invite(event: FormEvent, householdId: string) {
    event.preventDefault(); setMessage('');
    try {
      const token = await createHouseholdInvitation(householdId, emails[householdId] || '');
      const link = `${window.location.origin}/invite/${token}`;
      setLinks((current) => ({ ...current, [householdId]: link }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'An invitation could not be created.');
    }
  }
  async function copyLink(link: string) {
    try { await navigator.clipboard.writeText(link); setMessage('Invitation link copied. Share it only with the intended person.'); }
    catch { setMessage('Copy was unavailable in this browser. Select the invitation link to copy it.'); }
  }
  return <section className="page-card household-page">
    <p className="eyebrow">YOUR SHARED SPACE</p>
    <h1>Household members</h1>
    {searchParams.has('created') && <p className="form-message">Your household is ready. You are its owner.</p>}
    {searchParams.has('joined') && <p className="form-message">You joined the household. Your membership is active.</p>}
    {message && <p className="form-message error" role="alert">{message}</p>}
    {busy && <p className="page-description" role="status">Loading household memberships…</p>}
    {!busy && items.length === 0 && <div className="empty-state"><p className="page-description">You are not an active member of a household yet.</p><Link className="primary-button inline-button" to="/onboarding">Create a household</Link></div>}
    <div className="household-list">
      {items.map(({ household, membership }) => <article className="household-panel" key={household.id}>
        <div className="household-heading"><div><h2>{household.name}</h2><p>{household.currency} · {household.pay_cadence === 'biweekly' ? 'Every two weeks' : household.pay_cadence}</p></div><span className="role-pill">{membership.role === 'owner' ? 'Owner' : 'Member'}</span></div>
        <h3>Active members</h3>
        <ul className="member-list">{(members[household.id] || []).map((member) => <li key={member.id}><span>{member.display_name}{member.user_id === session?.user.id ? ' (you)' : ''}</span><span className="member-role">{member.role === 'owner' ? 'Owner' : 'Member'}</span></li>)}</ul>
        {membership.role === 'owner' && <div className="invite-area"><h3>Invite someone</h3><p className="page-description">Create a single-use link that expires after seven days. The database assigns the invited person's member role.</p><form className="invite-form" onSubmit={(event) => void invite(event, household.id)}><label className="sr-only" htmlFor={`invite-${household.id}`}>Invitee email (optional)</label><input id={`invite-${household.id}`} type="email" placeholder="Email address (optional)" value={emails[household.id] || ''} onChange={(event) => setEmails((current) => ({ ...current, [household.id]: event.target.value }))} /><button className="secondary-button">Create invitation link</button></form>{links[household.id] && <div className="invite-link"><input aria-label="Invitation link" readOnly value={links[household.id]} onFocus={(event) => event.currentTarget.select()} /><button className="secondary-button" type="button" onClick={() => void copyLink(links[household.id])}>Copy link</button><p className="scope-note">This link is shown once in this browser session. Treat it like a key and share it privately.</p></div>}</div>}
      </article>)}
    </div>
    <p className="scope-note">Only active membership details are shown. Personal Allowance balances, entries, and ledger activity are not queried by this screen.</p>
  </section>;
}
