import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, CalendarClock, LayoutDashboard, MoreHorizontal, ReceiptText,
  Settings, ShieldCheck, Target, UserRound, Users, WalletCards, X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';

const primaryLinks = [
  { label: 'Home', to: '/app', icon: LayoutDashboard, end: true },
  { label: 'Shared', to: '/app/buckets', icon: WalletCards },
  { label: 'Activity', to: '/app/activity', icon: Activity },
  { label: 'Personal', to: '/app/allowance', icon: UserRound },
] as const;

const groups = [
  { label: 'Overview', links: [{ label: 'Dashboard', to: '/app', icon: LayoutDashboard, end: true }] },
  { label: 'Shared Money', links: [
    { label: 'Shared buckets', to: '/app/buckets', icon: WalletCards },
    { label: 'Activity', to: '/app/activity', icon: Activity },
    { label: 'Payday plan', to: '/app/payday', icon: CalendarClock },
    { label: 'Safety Reserve', to: '/app/safety-reserve', icon: ShieldCheck },
    { label: 'Future Goals', to: '/app/goals', icon: Target },
    { label: 'Fixed Obligations', to: '/app/commitments', icon: ReceiptText },
    { label: 'Renewals', to: '/app/renewals', icon: CalendarClock },
    { label: 'Household', to: '/app/household', icon: Users },
  ] },
  { label: 'Personal', links: [{ label: 'Personal Allowance', to: '/app/allowance', icon: UserRound }] },
  { label: 'Settings', links: [{ label: 'Profile', to: '/app/profile', icon: Settings }] },
] as const;

const moreLinks = [
  { label: 'Payday plan', to: '/app/payday', icon: CalendarClock },
  { label: 'Safety Reserve', to: '/app/safety-reserve', icon: ShieldCheck },
  { label: 'Future Goals', to: '/app/goals', icon: Target },
  { label: 'Fixed Obligations', to: '/app/commitments', icon: ReceiptText },
  { label: 'Renewals', to: '/app/renewals', icon: CalendarClock },
  { label: 'Household', to: '/app/household', icon: Users },
  { label: 'Profile', to: '/app/profile', icon: Settings },
] as const;

export function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const { session } = useAuth();
  const userMetadata = session?.user.user_metadata && typeof session.user.user_metadata === 'object'
    ? session.user.user_metadata as Record<string, unknown>
    : {};
  const signedInLabel = [userMetadata.full_name, userMetadata.name, userMetadata.display_name]
    .find((value): value is string => typeof value === 'string' && value.trim().length > 0)
    ?.trim() || session?.user.email || 'Signed in';

  useEffect(() => { setMoreOpen(false); }, [location.pathname, location.search, location.hash]);
  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  async function signOut() {
    try { await supabase.signOut(); navigate('/login', { replace: true }); }
    catch (error) { console.error('Sign out failed', error); }
  }

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <span className="brand-mark" aria-hidden="true">SJ</span>
      <span className="brand-name">Shared Jar</span>
      <span className="topbar-note">A calmer way to plan together</span>
      <span className="topbar-user" title={signedInLabel} aria-label={`Signed in as ${signedInLabel}`}>
        <span className="topbar-user-dot" aria-hidden="true" />
        <span className="topbar-user-label">{signedInLabel}</span>
      </span>
      <button className="text-button sign-out-button" type="button" onClick={signOut}>Sign out</button>
    </header>
    <div className="app-body">
      <aside className="sidebar" aria-label="Application sidebar">
        <nav className="desktop-navigation" aria-label="Main navigation">
          {groups.map((group) => <section className="nav-group" key={group.label}>
            <p className="nav-label">{group.label}</p>
            {group.links.map(({ label, to, icon: Icon, ...options }) =>
              <NavLink key={to} to={to} end={'end' in options ? options.end : false} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                <Icon size={18} strokeWidth={1.9} aria-hidden="true" /><span>{label}</span>
              </NavLink>
            )}
          </section>)}
        </nav>
      </aside>
      <main id="main-content" className="main-content" tabIndex={-1}><Outlet /></main>
    </div>

    <nav className="mobile-bottom-nav" aria-label="Primary navigation">
      {primaryLinks.map(({ label, to, icon: Icon, ...options }) =>
        <NavLink key={to} to={to} end={'end' in options ? options.end : false} className={({ isActive }) => isActive ? 'bottom-nav-item active' : 'bottom-nav-item'}>
          <Icon size={21} strokeWidth={1.9} aria-hidden="true" /><span>{label}</span>
        </NavLink>
      )}
      <button className={moreOpen ? 'bottom-nav-item more-trigger active' : 'bottom-nav-item more-trigger'} type="button" aria-expanded={moreOpen} aria-controls="more-navigation-sheet" onClick={() => setMoreOpen((open) => !open)}>
        {moreOpen ? <X size={21} aria-hidden="true" /> : <MoreHorizontal size={21} aria-hidden="true" />}<span>More</span>
      </button>
    </nav>

    {moreOpen && <div className="more-sheet-backdrop" role="presentation" onClick={() => setMoreOpen(false)}>
      <section id="more-navigation-sheet" className="more-sheet" role="dialog" aria-modal="true" aria-label="More destinations" onClick={(event) => event.stopPropagation()}>
        <div className="more-sheet-handle" aria-hidden="true" />
        <div className="more-sheet-heading"><h2>More</h2><button type="button" className="icon-button" aria-label="Close menu" onClick={() => setMoreOpen(false)}><X size={20} /></button></div>
        <nav className="more-sheet-links" aria-label="More destinations">
          {moreLinks.map(({ label, to, icon: Icon }) => <NavLink key={to} to={to} onClick={() => setMoreOpen(false)} className={({ isActive }) => isActive ? 'more-sheet-link active' : 'more-sheet-link'}>
            <Icon size={19} strokeWidth={1.9} aria-hidden="true" /><span>{label}</span>
          </NavLink>)}
        </nav>
        <button className="more-signout" type="button" onClick={() => { setMoreOpen(false); void signOut(); }}>Sign out</button>
      </section>
    </div>}
  </div>;
}
