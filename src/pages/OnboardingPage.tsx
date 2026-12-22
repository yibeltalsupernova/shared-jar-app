import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { createHousehold } from '../lib/households';

export function OnboardingPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState(session?.user.email?.split('@')[0] || '');
  const [currency, setCurrency] = useState('USD');
  const [payCadence, setPayCadence] = useState('monthly');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const id = await createHousehold({ name, currency, payCadence, displayName });
      navigate(`/app/household?created=${encodeURIComponent(id)}`, { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'We could not create the household. Please try again.');
    } finally { setBusy(false); }
  }
  return <section className="page-card household-page">
    <p className="eyebrow">GET STARTED TOGETHER</p>
    <h1>Create a household</h1>
    <p className="page-description">Give your shared plan a name. Your membership and owner role are created securely by the database.</p>
    <form className="household-form" onSubmit={submit}>
      <label>Household name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} placeholder="For example, Home" /></label>
      <label>Your display name<input required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></label>
      <div className="form-grid">
        <label>Currency<input required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={currency} onChange={(event) => setCurrency(event.target.value.toUpperCase())} /></label>
        <label>Pay schedule<select value={payCadence} onChange={(event) => setPayCadence(event.target.value)}><option value="weekly">Weekly</option><option value="biweekly">Every two weeks</option><option value="monthly">Monthly</option></select></label>
      </div>
      {message && <p className="form-message error" role="alert">{message}</p>}
      <button className="primary-button" disabled={busy}>{busy ? 'Creating household…' : 'Create household'}</button>
    </form>
    <p className="scope-note">You can invite other people after setup. No financial balances or private allowance details are accessed here.</p>
    <Link className="subtle-link" to="/app/household">View existing households</Link>
  </section>;
}
