import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { getActiveHouseholds, type HouseholdWithMembership } from '../lib/households';
import {
  getOrCreatePrivateAllowance,
  getPrivateAllowanceTransactions,
  postPrivateAllowanceTransaction,
  type PersonalAllowanceBucket,
  type PersonalAllowanceTransaction,
} from '../lib/personalAllowance';

type AllowanceView = {
  household: HouseholdWithMembership['household'];
  bucket: PersonalAllowanceBucket;
  transactions: PersonalAllowanceTransaction[];
};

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
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function AllowanceBoundaryPage() {
  const { session } = useAuth();
  const [views, setViews] = useState<AllowanceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyHousehold, setBusyHousehold] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [kinds, setKinds] = useState<Record<string, 'add' | 'spend'>>({});
  const [memos, setMemos] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    setLoading(true);
    setError('');
    try {
      const households = await getActiveHouseholds(session.user.id);
      const nextViews = await Promise.all(households.map(async (item) => {
        const bucket = await getOrCreatePrivateAllowance(item.household.id, session.user.id);
        const transactions = await getPrivateAllowanceTransactions(
          item.household.id,
          bucket.id,
          session.user.id,
        );
        return { household: item.household, bucket, transactions };
      }));
      setViews(nextViews);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your private allowance is temporarily unavailable.');
      setViews([]);
    } finally {
      setLoading(false);
    }
  }, [session?.user.id]);

  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent, view: AllowanceView) {
    event.preventDefault();
    setError('');
    setMessage('');
    const rawAmount = amounts[view.household.id] || '';
    const amount = Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    const memo = memos[view.household.id] || '';
    if (memo.length > 240) {
      setError('Keep the note to 240 characters or fewer.');
      return;
    }
    setBusyHousehold(view.household.id);
    try {
      await postPrivateAllowanceTransaction({
        householdId: view.household.id,
        bucketId: view.bucket.id,
        amount,
        kind: kinds[view.household.id] || 'add',
        memo,
      });
      setAmounts((current) => ({ ...current, [view.household.id]: '' }));
      setMemos((current) => ({ ...current, [view.household.id]: '' }));
      setMessage('Your private allowance was updated.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The entry could not be saved. Please try again.');
    } finally {
      setBusyHousehold('');
    }
  }

  return (
    <section className="page-card private-card allowance-page">
      <p className="eyebrow">YOUR PRIVATE SPACE</p>
      <h1>Personal Allowance</h1>
      <p className="page-description">A personal view of the money you have set aside. Only you can see these amounts and entries.</p>

      {loading && <p className="page-description" role="status">Loading your private allowance…</p>}
      {error && <p className="form-message error" role="alert">{error}</p>}
      {message && <p className="form-message" role="status">{message}</p>}

      {!loading && !error && views.length === 0 && (
        <div className="empty-state">
          <p className="page-description">Your private allowance will be available when you are an active member of a household.</p>
        </div>
      )}

      {!loading && views.map((view) => {
        const busy = busyHousehold === view.household.id;
        return (
          <article className="allowance-household" key={view.household.id}>
            <div className="allowance-heading">
              <div>
                <h2>{view.household.name}</h2>
                <p>Your Personal Allowance</p>
              </div>
              <p className="allowance-balance">{formatAmount(view.bucket.balance, view.household.currency)}</p>
            </div>

            <form className="allowance-entry-form" onSubmit={(event) => void submit(event, view)}>
              <h3>Add a private entry</h3>
              <label>
                Entry type
                <select
                  value={kinds[view.household.id] || 'add'}
                  onChange={(event) => setKinds((current) => ({
                    ...current,
                    [view.household.id]: event.target.value as 'add' | 'spend',
                  }))}
                  disabled={busy}
                >
                  <option value="add">Add money</option>
                  <option value="spend">Spend</option>
                </select>
              </label>
              <label>
                Amount ({view.household.currency})
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  inputMode="decimal"
                  required
                  value={amounts[view.household.id] || ''}
                  onChange={(event) => setAmounts((current) => ({
                    ...current,
                    [view.household.id]: event.target.value,
                  }))}
                  disabled={busy}
                  placeholder="0.00"
                />
              </label>
              <label>
                Note (optional)
                <input
                  type="text"
                  maxLength={240}
                  value={memos[view.household.id] || ''}
                  onChange={(event) => setMemos((current) => ({
                    ...current,
                    [view.household.id]: event.target.value,
                  }))}
                  disabled={busy}
                  placeholder="A note only you can see"
                />
              </label>
              <button className="primary-button" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save private entry'}
              </button>
            </form>

            <section className="allowance-history">
              <h3>Private entries</h3>
              {view.transactions.length === 0 ? (
                <p className="allowance-empty">Your entries will appear here. This list is private to your account.</p>
              ) : (
                <ol>
                  {view.transactions.map((transaction) => (
                    <li key={transaction.id}>
                      <div>
                        <p>{transaction.memo || (Number(transaction.amount) < 0 ? 'Personal spending' : 'Money added')}</p>
                        <time dateTime={transaction.created_at}>{formatDate(transaction.created_at)}</time>
                      </div>
                      <strong>{Number(transaction.amount) > 0 ? '+' : '−'}{formatAmount(Math.abs(Number(transaction.amount)), view.household.currency)}</strong>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </article>
        );
      })}

      <p className="scope-note">Personal Allowance entries do not appear in shared household activity or shared bucket views.</p>
    </section>
  );
}
