import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ThemeButton } from '../components/ThemeButton';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ThemeMode } from '../lib/theme';

interface StaffLoginPageProps {
  area: 'admin' | 'shop';
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export const StaffLoginPage: React.FC<StaffLoginPageProps> = ({ area, theme, onToggleTheme }) => {
  const navigate = useNavigate();
  const { session, role, loading, refreshRole, signOut } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isAdminArea = area === 'admin';
  const targetRoute = isAdminArea ? '/admin' : '/shop';
  const heading = isAdminArea ? 'Admin login' : 'Shop login';
  const subtitle = isAdminArea
    ? 'Sign in with the admin account created in your Supabase dashboard.'
    : 'Sign in with the shop owner account assigned by the admin.';

  useEffect(() => {
    if (loading || !session) return;
    if (isAdminArea && role === 'admin') {
      navigate(targetRoute, { replace: true });
    } else if (!isAdminArea && (role === 'shop' || role === 'admin')) {
      navigate(targetRoute, { replace: true });
    }
  }, [loading, session, role, isAdminArea, targetRoute, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg('Supabase is not configured in .env yet.');
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('Enter both email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (error || !data.user) {
        setErrorMsg(error?.message || 'Sign in failed.');
        return;
      }

      const nextRole = await refreshRole(data.user.id);
      if (isAdminArea && nextRole !== 'admin') {
        await supabase.auth.signOut();
        setErrorMsg('This account does not have admin access.');
        return;
      }
      if (!isAdminArea && nextRole !== 'shop' && nextRole !== 'admin') {
        await supabase.auth.signOut();
        setErrorMsg('This account does not have shop access.');
        return;
      }

      navigate(targetRoute, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <nav className="topnav">
        <Link to="/" className="brand">
          <BrandMark small />
          CampusCart
        </Link>
        <div className="search-wrap" />
        <ThemeButton theme={theme} onToggle={onToggleTheme} />
        <Link className="btn ghost" to="/">
          Storefront
        </Link>
      </nav>

      <main className="page-card">
        <section className="card stack">
          <div>
            <h1 style={{ margin: '0 0 6px', fontSize: '1.45rem' }}>{heading}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {subtitle}
            </p>
          </div>

          {session && !loading ? (
            <div className="notice error">
              Signed in as <b>{session.user.email}</b>, which does not have access to this page.
              <div className="form-actions">
                <button type="button" className="ghost sm" onClick={() => void signOut()}>
                  Sign out
                </button>
              </div>
            </div>
          ) : null}

          <form className="stack" onSubmit={handleSubmit} noValidate>
            <label>
              Email
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>

            <button type="submit" disabled={submitting || !isSupabaseConfigured}>
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>

            {errorMsg ? (
              <p className="notice error" role="alert" style={{ margin: 0 }}>
                {errorMsg}
              </p>
            ) : null}
          </form>

          {!isSupabaseConfigured ? (
            <p className="notice" style={{ margin: 0 }}>
              Configure <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code>.env</code> first.
            </p>
          ) : null}
        </section>
      </main>
    </>
  );
};
