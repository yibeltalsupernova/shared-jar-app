import { NavLink, Outlet } from 'react-router-dom';

const links = [
  ['Overview', '/app'], ['Shared buckets', '/app/buckets'], ['Payday plan', '/app/payday'],
  ['Safety Reserve', '/app/safety-reserve'], ['Future Goals', '/app/goals'],
  ['Fixed Obligations', '/app/commitments'], ['Renewals', '/app/renewals'],
  ['Household', '/app/household'], ['Personal Allowance', '/app/allowance'], ['Profile', '/app/profile'],
] as const;

export function AppLayout() {
  return (
    <div className="app-shell">
      <header className="topbar"><span className="brand-mark">SJ</span><span className="brand-name">Shared Jar</span><span className="topbar-note">Static application scaffold</span></header>
      <div className="app-body">
        <aside className="sidebar" aria-label="Main navigation">
          <p className="nav-label">HOUSEHOLD</p>
          {links.map(([label, to]) => <NavLink key={to} to={to} end={to === '/app'} className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>{label}</NavLink>)}
        </aside>
        <main className="main-content"><Outlet /></main>
      </div>
    </div>
  );
}
