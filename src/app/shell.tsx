import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
const links = [
  ['Overview', '/app'], ['Shared buckets', '/app/buckets'], ['Payday plan', '/app/payday'],
  ['Safety Reserve', '/app/safety-reserve'], ['Future Goals', '/app/goals'],
  ['Fixed Obligations', '/app/commitments'], ['Renewals', '/app/renewals'],
  ['Household', '/app/household'], ['Personal Allowance', '/app/allowance'], ['Profile', '/app/profile'],
] as const;
export function AppLayout() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  async function signOut() { try { await supabase.signOut(); navigate('/login',{replace:true}); } catch (error) { console.error('Sign out failed', error); } }
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="topbar">
      <button className="mobile-menu-toggle" type="button" aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="primary-navigation" onClick={() => setMenuOpen(open => !open)}>
        <span aria-hidden="true">{menuOpen ? '×' : '☰'}</span>
      </button>
      <span className="brand-mark" aria-hidden="true">SJ</span>
      <span className="brand-name">Shared Jar</span>
      <span className="topbar-note">A calmer way to plan together</span>
      <button className="text-button" onClick={signOut}>Sign out</button>
    </header>
    <div className="app-body">
      <aside className={menuOpen ? 'sidebar is-open' : 'sidebar'}>
        <nav id="primary-navigation" aria-label="Main navigation">
          <p className="nav-label">HOUSEHOLD</p>
          {links.map(([label,to])=><NavLink key={to} to={to} end={to==='/app'} onClick={()=>setMenuOpen(false)} className={({isActive})=>isActive?'nav-link active':'nav-link'}>{label}</NavLink>)}
        </nav>
      </aside>
      <main id="main-content" className="main-content" tabIndex={-1}><Outlet /></main>
    </div>
  </div>;
}
