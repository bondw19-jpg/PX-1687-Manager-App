import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, AlertTriangle } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { ADMIN_EMAIL, isShiftLeadUser } from '../lib/roles';
import { SHIFT_LEAD_FIRST_PATH } from '../lib/permissions';
import { loadOrCreateMemberProfile } from '../lib/memberRoles';

export default function Login() {
  const navigate = useNavigate();
  const { setUser, connectFirestore, enterDemoMode, user } = useAppStore();

  const [mode, setMode]         = useState('login');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [name, setName]         = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading]   = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [error, setError]       = useState('');
  const [info, setInfo]         = useState('');

  // ── Session lock: detect an existing active Firebase session ──────────────
  // If another user is already signed in on this device, show a warning so the
  // person about to sign in knows their session will replace it.
  const [activeSession, setActiveSession] = useState(null); // { email, name }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { getFirebaseModules } = await import('../lib/firebase');
        const { auth } = await getFirebaseModules();
        const current = auth.currentUser;
        if (!cancelled && current) {
          setActiveSession({
            email: current.email || '',
            name:  current.displayName || current.email?.split('@')[0] || 'Someone',
          });
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, []);

  const realSessionActive = !!(activeSession || (user && user.uid && user.uid !== 'demo_user'));

  const friendlyError = (code) => {
    switch (code) {
      case 'auth/user-not-found':
      case 'auth/wrong-password':
      case 'auth/invalid-credential':   return 'Invalid email or password.';
      case 'auth/email-already-in-use': return 'This email is already registered. Sign in instead.';
      case 'auth/weak-password':        return 'Password must be at least 6 characters.';
      case 'auth/invalid-email':        return 'Please enter a valid email address.';
      case 'auth/too-many-requests':    return 'Too many attempts. Please wait a moment.';
      case 'auth/not-configured':       return 'Firebase Auth not set up yet. Use Demo mode below.';
      case 'auth/network-request-failed': return 'No internet connection. Use Demo mode.';
      default: return 'Sign in failed. Use Demo mode to continue without an account.';
    }
  };

  // ── Lazy Firebase Auth ────────────────────────────────────────────────────
  const getAuth = async () => {
    const { getFirebaseModules } = await import('../lib/firebase');
    const { auth } = await getFirebaseModules();
    return auth;
  };

  // ── Session lock: sign out the current Firebase user before a new sign-in ─
  // This is the core of the session lock. By explicitly signing out first we:
  //  1. Ensure Firebase Auth's onAuthStateChanged fires with null (triggering
  //     setUser(null) and clearing all private cached data)
  //  2. Force a full auth-ready cache reset so the next connectFirestore()
  //     always picks up the new user's UID — never the previous user's
  //  3. Give the user visible feedback that the switch is happening safely
  const clearPreviousSession = async (auth) => {
    if (!auth.currentUser) return;
    try {
      setLoadingMsg('Clearing previous session…');
      const { signOut } = await import('firebase/auth');
      const { resetAuthReadyPromise } = await import('../lib/firebase');
      await signOut(auth);
      resetAuthReadyPromise();
      setUser(null);
      // Brief pause so Firebase Auth has time to propagate the sign-out before
      // we immediately call signInWithEmailAndPassword. Without this pause the
      // auth state listener in AuthSessionGate can see an intermediate null →
      // new-user transition before Zustand has finished clearing private data.
      await new Promise(r => setTimeout(r, 150));
    } catch {
      // Non-fatal — still attempt the new sign-in
    }
  };

  // ── Sign In ───────────────────────────────────────────────────────────────
  const handleLogin = async (e) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (!email || !password) { setError('Please enter email and password.'); return; }
    setLoading(true);
    setLoadingMsg('Signing in…');
    try {
      const { signInWithEmailAndPassword, signOut } = await import('firebase/auth');
      const auth = await getAuth();

      // ── SESSION LOCK: sign out any existing user before switching ─────────
      await clearPreviousSession(auth);

      setLoadingMsg('Verifying credentials…');
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const u    = cred.user;

      let memberProfile = null;
      setLoadingMsg('Loading your profile…');
      try {
        memberProfile = await loadOrCreateMemberProfile(u, {
          email: u.email,
          name: u.displayName || name || u.email.split('@')[0],
          role: u.email === ADMIN_EMAIL ? 'admin' : 'manager',
        });
      } catch (memberErr) {
        if (memberErr?.code === 'account-disabled' || memberErr?.message === 'account-disabled') {
          await signOut(auth);
          setError('Your account has been disabled. Please contact your manager.');
          setLoading(false);
          setLoadingMsg('');
          return;
        }
        if (memberErr?.code === 'account-pending' || memberErr?.message === 'account-pending') {
          await signOut(auth);
          setError('Your account is waiting for admin approval. Please contact your manager.');
          setLoading(false);
          setLoadingMsg('');
          return;
        }
        await signOut(auth);
        setError('Could not load your store profile. Please contact your manager.');
        setLoading(false);
        setLoadingMsg('');
        return;
      }

      if (!memberProfile) {
        await signOut(auth);
        setError('Could not load your store profile. Please contact your manager.');
        setLoading(false);
        setLoadingMsg('');
        return;
      }

      const finalUser = memberProfile;
      setUser(finalUser);
      setActiveSession(null);
      setTimeout(() => connectFirestore().catch(() => {}), 0);
      navigate(isShiftLeadUser(finalUser) ? SHIFT_LEAD_FIRST_PATH : '/');
    } catch (err) {
      setError(friendlyError(err.code || err.message));
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  // ── Register ──────────────────────────────────────────────────────────────
  const handleRegister = async (e) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (!email || !password || !name) { setError('Please fill in all fields.'); return; }
    setLoading(true);
    setLoadingMsg('Creating account…');
    try {
      const { createUserWithEmailAndPassword } = await import('firebase/auth');
      const auth = await getAuth();

      // ── SESSION LOCK: sign out any existing user before creating a new account
      await clearPreviousSession(auth);

      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const u    = cred.user;
      try {
        const memberProfile = await loadOrCreateMemberProfile(u, {
          email: u.email,
          name: name.trim(),
          role: 'manager',
        });
        setUser(memberProfile);
        setActiveSession(null);
        setTimeout(() => connectFirestore().catch(() => {}), 0);
        navigate('/');
      } catch (memberErr) {
        const { signOut } = await import('firebase/auth');
        await signOut(auth);
        if (memberErr?.code === 'account-pending' || memberErr?.message === 'account-pending') {
          setInfo('Account created. An admin must approve you before you can use Manager Hub.');
          setMode('login');
        } else if (memberErr?.code === 'account-disabled' || memberErr?.message === 'account-disabled') {
          setError('Your account has been disabled. Please contact your manager.');
        } else {
          setError('Account created, but store access could not be requested. Please contact your manager.');
        }
      }
    } catch (err) {
      setError(friendlyError(err.code || err.message));
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  };

  // ── Forgot Password ───────────────────────────────────────────────────────
  const handleForgotPassword = async () => {
    setError(''); setInfo('');
    if (!email) { setError('Enter your email first, then tap Forgot Password.'); return; }
    try {
      const { sendPasswordResetEmail } = await import('firebase/auth');
      const auth = await getAuth();
      await sendPasswordResetEmail(auth, email.trim());
      setInfo('Password reset email sent! Check your inbox.');
    } catch (err) {
      setError(friendlyError(err.code || err.message));
    }
  };

  // ── Demo Login (no account needed) ────────────────────────────────────────
  const handleDemoLogin = () => {
    if (realSessionActive) {
      setError('Sign out of the real account on this device before opening Demo mode.');
      return;
    }
    enterDemoMode();
    navigate('/');
  };

  return (
    <div className="min-h-screen bg-primary flex flex-col items-center justify-center p-6">

      {/* Logo */}
      <div className="flex flex-col items-center mb-8">
        <div className="w-20 h-20 bg-white rounded-2xl flex items-center justify-center shadow-lg mb-4">
          <img src="/panda-icon-192.png" alt="Panda Express" className="w-14 h-14 object-contain" />
        </div>
        <h1 className="text-white text-2xl font-bold">Manager Hub</h1>
        <p className="text-white/70 text-sm mt-1">Panda Express #1687 Operations</p>
      </div>

      {/* Card */}
      <div className="bg-white rounded-2xl p-6 w-full max-w-[380px] shadow-xl">
        <h2 className="text-xl font-bold text-gray-800 mb-1">
          {mode === 'login' ? 'Sign In' : 'Create Account'}
        </h2>
        <p className="text-sm text-gray-500 mb-5">
          {mode === 'login' ? 'Access your manager dashboard' : 'Register your manager account'}
        </p>

        {/* ── Active session warning ─────────────────────────────────────── */}
        {activeSession && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-3 mb-4 flex items-start gap-2.5">
            <AlertTriangle size={15} className="text-amber-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-amber-800">Active session detected</p>
              <p className="text-xs text-amber-700 mt-0.5">
                <strong>{activeSession.name}</strong> ({activeSession.email}) is currently signed in on this device.
                Signing in will end their session and clear their private data from this device.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="bg-red-50 text-red-600 text-sm px-3 py-2.5 rounded-xl mb-4 border border-red-100">
            {error}
          </div>
        )}
        {info && (
          <div className="bg-green-50 text-green-700 text-sm px-3 py-2.5 rounded-xl mb-4 border border-green-100">
            {info}
          </div>
        )}

        <form onSubmit={mode === 'login' ? handleLogin : handleRegister} className="space-y-4">

          {mode === 'register' && (
            <div>
              <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Your Name</label>
              <input
                type="text"
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm"
                placeholder="Bond W."
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Email</label>
            <div className="relative">
              <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="email"
                className="w-full pl-9 pr-4 py-3 border border-gray-200 rounded-xl text-sm"
                placeholder="your@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-gray-600 mb-1.5 block">Password</label>
            <div className="relative">
              <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type={showPass ? 'text' : 'password'}
                className="w-full pl-9 pr-10 py-3 border border-gray-200 rounded-xl text-sm"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button type="button" onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {showPass ? <EyeOff size={16}/> : <Eye size={16}/>}
              </button>
            </div>
          </div>

          {mode === 'login' && (
            <button type="button" onClick={handleForgotPassword}
              className="text-xs text-primary font-medium text-right w-full hover:underline">
              Forgot Password?
            </button>
          )}

          <button type="submit" disabled={loading}
            className="w-full bg-primary text-white py-3.5 rounded-xl font-bold text-sm disabled:opacity-70 flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors">
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin flex-shrink-0"/>
                <span className="text-sm font-medium">{loadingMsg || 'Signing in…'}</span>
              </>
            ) : (
              mode === 'login' ? 'Sign In' : 'Create Account'
            )}
          </button>
        </form>

        {/* Switch mode */}
        <p className="text-center text-xs text-gray-500 mt-4">
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setInfo(''); }}
            className="text-primary font-semibold hover:underline">
            {mode === 'login' ? 'Create one' : 'Sign In'}
          </button>
        </p>

        <div className="flex items-center gap-3 my-4">
          <div className="flex-1 h-px bg-gray-100"/>
          <span className="text-xs text-gray-400">or</span>
          <div className="flex-1 h-px bg-gray-100"/>
        </div>

        <button onClick={handleDemoLogin}
          disabled={realSessionActive}
          className="w-full border-2 border-primary text-primary py-3 rounded-xl font-semibold text-sm hover:bg-red-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
          Try Demo
        </button>
        <p className="text-[11px] text-gray-400 text-center mt-2">
          {realSessionActive
            ? 'Sign out first. Demo cannot open while a real account is signed in on this device.'
            : 'Sample data only. Demo never opens the live store records.'}
        </p>
      </div>

      <p className="text-white/50 text-xs mt-6 text-center">
        Panda Express Manager Hub · Store #1687<br/>Internal Operations Tool
      </p>
    </div>
  );
}
