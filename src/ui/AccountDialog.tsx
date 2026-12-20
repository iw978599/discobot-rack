import { useState } from 'react';
import { account, said, useUser } from '../account/start.ts';
import { Dialog } from './Dialog.tsx';
import { store } from './store.ts';

export const STUDIO = 'https://iw978599.github.io/discobot/';

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const user = useUser(), [username, setUsername] = useState(''), [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const signIn = async () => {
    setBusy(true); setError('');
    try { await account.signIn(username.trim(), password); store.say('Signed in. Save and Open now use your account too.'); onClose(); } catch (problem) { setError(said(problem)); setBusy(false); }
  };
  return (
    <Dialog title="Discobot account" onClose={onClose}>
      {user ? <>
        <p>Signed in as <strong className="username">{user.username}</strong>, here and in Discobot Studio.</p>
        <p>Save as can keep a rack in your account, and Open finds it in any browser you sign in on. Share a rack from Open.</p>
        <div className="dialog-buttons"><button type="button" onClick={() => { void account.signOut(); onClose(); }}>Sign out</button></div>
      </> : <form onSubmit={event => { event.preventDefault(); void signIn(); }}>
        <p>Use your Discobot Studio account. You are then signed in to both.</p>
        <label>Username<input autoFocus required autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={event => setUsername(event.target.value)} /></label>
        <label>Password<input required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} /></label>
        {error && <p role="alert" className="problem">{error}</p>}
        <p>An account is optional. To make one, or if you forgot your password, go to <a href={STUDIO} target="_blank" rel="noreferrer">Discobot Studio</a>.</p>
        <div className="dialog-buttons"><button type="submit" className="main" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button></div>
      </form>}
    </Dialog>
  );
}
