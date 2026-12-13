import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api, logout, staffSession, memberSession, setMemberSession, startMemberSession } from '../api.js';
import { installRuntime } from '../runtime.js';
import '../sidebar.css';

// Each dashboard engine is loaded on demand from src/legacy (generated from legacy-src/*.html).
const LOADERS = {
  neighborhood: () => Promise.all([import('../legacy/neighborhood.css?raw'), import('../legacy/neighborhood.body.html?raw'), import('../legacy/neighborhood.js?raw'), import('../legacy/neighborhood.title.txt?raw')]),
};

export default function LedgerHost() {
  const { app } = useParams();
  const [state, setState] = useState('loading');
  const [role, setRole] = useState('');
  const mount = useRef(null);

  useEffect(() => {
    if (!LOADERS[app]) { setState('missing'); return undefined; }
    if (window.__ledgerMounted) { window.location.reload(); return undefined; }
    let cancelled = false;
    (async () => {
      let session = staffSession();
      if (session) {
        try { await api('/auth/me'); } catch { session = null; }
      }
      if (!session) {
        try { const m = memberSession() && memberSession().token ? memberSession() : await startMemberSession(); session = m; }
        catch { setState('error'); return; }
      }
      const user = session.user;
      const [css, html, js, title] = (await LOADERS[app]()).map((m) => m.default);
      if (cancelled) return;
      window.__ledgerMounted = true;
      setRole(user.role);
      installRuntime({ app, token: session.token, user });
      document.title = title.trim();
      const st = document.createElement('style');
      st.id = 'ledger-engine-css'; st.textContent = css; document.head.appendChild(st);
      mount.current.innerHTML = html;
      const sc = document.createElement('script');
      sc.textContent = js; document.body.appendChild(sc);
      setState('ready');
    })().catch(() => setState('error'));
    return () => { cancelled = true; };
  }, [app]);

  const staff = ['owner', 'admin', 'treasurer'].includes(role);
  return (
    <>
      {state === 'ready' && <div className="sb-brand"><i>₭</i><span>{(document.title || '').split(' · ')[0]}</span></div>}
      <div ref={mount} />
      {state === 'missing' && <div className="shell"><div className="wrap"><p>Unknown dashboard.</p></div></div>}
      {state === 'error' && <div className="shell"><div className="wrap"><div className="alert">Could not open the dashboard. <a href="/login">Back to sign-in</a></div></div></div>}
      {state === 'loading' && <div className="shell"><div className="wrap"><p className="muted">Opening…</p></div></div>}
      {state === 'ready' && (
        <div className="host-bar">
          {staff ? <><a href="/account">Account</a>{role === 'owner' && <a href="/admin">Users</a>}<button onClick={async () => { await logout(); window.location.href = '/login'; }}>Sign out</button></> : <button onClick={() => { setMemberSession(null); window.location.href = '/login'; }}>Leave</button>}
        </div>
      )}
    </>
  );
}
