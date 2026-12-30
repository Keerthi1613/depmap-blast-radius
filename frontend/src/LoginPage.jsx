
import { useState } from 'react';
import axios from 'axios';
import DepMapLogo from './DepMapLogo.jsx';
import ThemeToggle from './ThemeToggle.jsx';
import App from './App.jsx';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

axios.interceptors.request.use((config) => {
  const token = localStorage.getItem('depmap_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
axios.interceptors.response.use(undefined, (err) => {
  if (err.response?.status === 401 && !err.config.url.includes('/auth/')) {
    localStorage.clear();
    window.location.reload();
  }
  return Promise.reject(err);
});

export default function Gate() {
  const [signedIn, setSignedIn] = useState(() => Boolean(localStorage.getItem('depmap_token')) && localStorage.getItem('depmap_role') === 'admin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function signIn() {
    setBusy(true);
    setError('');
    try {
      const { data } = await axios.post(`${API}/auth/login`, { email, password });
      localStorage.setItem('depmap_token', data.token);
      localStorage.setItem('depmap_role', data.user.role);
      setSignedIn(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not reach the server.');
    } finally {
      setBusy(false);
    }
  }

  if (signedIn) return <App />;

  return (
    <main className="login">
      <div className="login-theme"><ThemeToggle /></div>
      <form className="login-card" onSubmit={(e) => { e.preventDefault(); signIn(); }}>
        <DepMapLogo size="lg" />
        <p>Trace service dependencies and blast radius</p>
        <label>
          Email
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in...' : 'Sign In'}</button>
      </form>
    </main>
  );
}


