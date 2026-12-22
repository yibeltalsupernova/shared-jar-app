import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { acceptHouseholdInvitation, invitationErrorMessage } from '../lib/households';

export function InvitationPage() {
  const { token = '' } = useParams();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(session?.user.email?.split('@')[0] || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (!/^[a-f0-9]{64}$/i.test(token)) {
        setMessage('This invitation link is incomplete or malformed. Ask the household owner for a new link.');
        return;
      }
      const householdId = await acceptHouseholdInvitation(token, displayName);
      navigate(`/app/household?joined=${encodeURIComponent(householdId)}`, { replace: true });
    } catch (error) {
      setMessage(invitationErrorMessage(error instanceof Error ? error.message : 'Invitation failed.'));
    } finally { setBusy(false); }
  }
  return <section className="page-card household-page">
    <p className="eyebrow">HOUSEHOLD INVITATION</p>
    <h1>Join a household</h1>
    <p className="page-description">Accept this invitation using your signed-in account. The database checks the link, expiry, single-use status, and any email restriction.</p>
    <form className="household-form" onSubmit={submit}>
      <label>Your display name<input required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
      {message && <p className="form-message error" role="alert">{message}</p>}
      <button className="primary-button" disabled={busy || !token}>{busy ? 'Checking invitation…' : 'Accept invitation'}</button>
    </form>
    <p className="scope-note">Your membership role is assigned by the database. This page does not read or write household balances or Personal Allowance details.</p>
  </section>;
}
