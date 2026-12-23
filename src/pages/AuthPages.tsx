import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';

function AuthCard({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><span className="brand-mark">SJ</span><span className="brand-name">Shared Jar</span></div><p className="eyebrow">A CALMER WAY TO PLAN TOGETHER</p><h1>{title}</h1><p className="page-description">{intro}</p>{children}</section></main>;
}
function Message({ value, error = false }: { value: string; error?: boolean }) {
  return value ? <p className={error ? 'form-message error' : 'form-message'} role={error ? 'alert' : 'status'}>{value}</p> : null;
}
function friendlyRegistrationError(error: unknown) {
  const raw = error instanceof Error ? error.message : '';
  const normalized = raw.toLowerCase();
  if (normalized.includes('over_email_send_rate_limit') || normalized.includes('email rate limit') || normalized.includes('too many requests') || normalized.includes('429')) {
    return 'Email confirmations are temporarily being sent too frequently. Please wait before trying again. Check your inbox and spam folder for an earlier confirmation email; repeated attempts will not speed this up.';
  }
  if (normalized.includes('already registered') || normalized.includes('user already exists')) {
    return 'An account may already exist for this email. Try signing in or use “Forgot password?” if you need to reset its password.';
  }
  if (normalized.includes('password should be') || normalized.includes('password must')) {
    return 'Please choose a password that meets the password requirements.';
  }
  return raw || 'We could not create your account. Please check your details and try again later.';
}

export function LoginPage() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [message,setMessage]=useState(''); const [busy,setBusy]=useState(false); const navigate=useNavigate(); const location=useLocation();
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setMessage(''); try { await supabase.signInWithPassword(email.trim(),password); navigate((location.state as { from?: string } | null)?.from || '/app',{replace:true}); } catch(err) { setMessage(err instanceof Error ? err.message : 'Unable to sign in.'); } finally { setBusy(false); } }
  return <AuthCard title="Welcome back" intro="Sign in to continue planning with your household."><form onSubmit={submit} className="auth-form"><label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} /></label><Message value={message} error/><button className="primary-button" disabled={busy}>{busy?'Signing in…':'Sign in'}</button></form><div className="auth-links"><Link to="/reset-password">Forgot password?</Link><span>New to Shared Jar? <Link to="/register" state={location.state}>Create an account</Link></span></div></AuthCard>;
}

export function RegisterPage() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [message,setMessage]=useState(''); const [error,setError]=useState(false); const [busy,setBusy]=useState(false); const [confirmationPending,setConfirmationPending]=useState(false); const navigate=useNavigate(); const location=useLocation();
  const destination=(location.state as { from?: string } | null)?.from || '/app';
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || confirmationPending) return;
    setBusy(true); setMessage(''); setError(false);
    try {
      const result=await supabase.signUp(email.trim(),password,destination);
      if(result.access_token) navigate(destination,{replace:true});
      else {
        setConfirmationPending(true);
        setMessage('Your registration request was accepted. Check your email for the confirmation link, including your spam folder. Open the link on this same Preview site to finish setting up your account. You do not need to register again.');
      }
    } catch(err) {
      setError(true);
      setMessage(friendlyRegistrationError(err));
    } finally { setBusy(false); }
  }
  return <AuthCard title="Create your account" intro="Start with a private account. You can set up a household after signing in."><form onSubmit={submit} className="auth-form"><label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} disabled={busy || confirmationPending} /></label><label>Password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy || confirmationPending} /><small>Use at least 8 characters.</small></label><Message value={message} error={error}/>{!confirmationPending && <button className="primary-button" disabled={busy}>{busy?'Creating account…':'Create account'}</button>}</form><div className="auth-links"><Link to="/login" state={{ from: destination }}>Already have an account? Sign in</Link></div></AuthCard>;
}

export function ResetPasswordPage() {
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [message,setMessage]=useState(''); const [error,setError]=useState(false); const [busy,setBusy]=useState(false);
  const recovery = Boolean(window.location.hash.includes('access_token=') || supabase.getSession()?.access_token);
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setMessage(''); setError(false); try { if(recovery) { await supabase.updatePassword(password); setMessage('Your password has been updated. You can now sign in.'); } else { await supabase.resetPasswordForEmail(email.trim()); setMessage('If an account exists for that email, a recovery link has been sent.'); } } catch(err) { setError(true); setMessage(err instanceof Error ? err.message : 'Unable to complete password recovery.'); } finally { setBusy(false); } }
  return <AuthCard title={recovery?'Choose a new password':'Reset your password'} intro={recovery?'Set a new password for your account.':'We will email you a secure link to reset your password.'}><form onSubmit={submit} className="auth-form">{recovery?<label>New password<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={e=>setPassword(e.target.value)} /></label>:<label>Email<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>}<Message value={message} error={error}/><button className="primary-button" disabled={busy}>{busy?'Please wait…':recovery?'Update password':'Send recovery link'}</button></form><div className="auth-links"><Link to="/login">Back to sign in</Link></div></AuthCard>;
}
