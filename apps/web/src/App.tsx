import { useEffect, useRef, useState } from 'react';
import { LandingPage } from './landingpage/LandingPage';
import {
  api,
  type AppCatalogItem,
  type AuditEntry,
  type BrowserJob,
  type Connection,
  type ConnectSession,
} from './api';

// ── Router ────────────────────────────────────────────────────────────────────

type View =
  | 'connect-splash'
  | 'login'
  | 'otp'
  | 'consent'
  | 'success'
  | 'dashboard'
  | 'details';

function getInitialView(): {
  view: View;
  token: string | null;
  appId: string | null;
  url: string | null;
} {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  const appId = params.get('app');
  const url = params.get('url');
  const view = params.get('view') as View | null;
  const tokenView =
    view === 'login' ||
    view === 'otp' ||
    view === 'consent' ||
    view === 'success' ||
    view === 'connect-splash'
      ? view
      : 'connect-splash';

  if (token) return { view: tokenView, token, appId: null, url: null };
  if (appId || url) return { view: 'login', token: null, appId, url };
  if (view === 'dashboard' || view === 'details')
    return { view, token: null, appId: null, url: null };
  return { view: 'dashboard', token: null, appId: null, url: null };
}

// ── Shared Components ─────────────────────────────────────────────────────────

function SocialLogins() {
  return (
    <div className="social-list">
      <button className="social-btn">
        <span className="social-icon">G</span> Continue with Google
      </button>
      <button className="social-btn">
        <span className="social-icon">A</span> Continue with Apple
      </button>
      <button className="social-btn">
        <span className="social-icon">B</span> Continue with Binance
      </button>
      <button className="social-btn">
        <span className="social-icon">W</span> Continue with Wallet
      </button>
    </div>
  );
}

function CheckoutCard({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="checkout-wrap">
      <div className="checkout-card">
        <div className="checkout-header">
          <div className="anyauth-brand-mini">🔒 AnyAuth</div>
        </div>
        <div className="checkout-body">{children}</div>
        {footer && <div className="checkout-footer">{footer}</div>}
      </div>
    </div>
  );
}

// ── Top-level app ─────────────────────────────────────────────────────────────

export default function App() {
  if (window.location.pathname.startsWith('/landingpage')) {
    return <LandingPage />;
  }

  const {
    view: initialView,
    token: initialToken,
    appId: initialAppId,
    url: initialUrl,
  } = getInitialView();
  const [view, setView] = useState<View>(initialView);
  const [token, setToken] = useState<string | null>(initialToken);
  const [appId, setAppId] = useState<string | null>(initialAppId);
  const [url, setUrl] = useState<string | null>(initialUrl);
  const [session, setSession] = useState<ConnectSession | null>(null);
  const [sessionError, setSessionError] = useState('');
  const [email, setEmail] = useState('');
  const [selectedConnectionId, setSelectedConnectionId] = useState<
    string | null
  >(null);

  function goTo(v: View) {
    setView(v);
    const params = new URLSearchParams(window.location.search);
    if (v === 'dashboard') {
      window.history.replaceState({}, '', '/?view=dashboard');
    } else if (token) {
      window.history.replaceState({}, '', `/?token=${token}`);
    } else if (appId) {
      window.history.replaceState({}, '', `/?app=${appId}`);
    } else if (url) {
      window.history.replaceState({}, '', `/?url=${url}`);
    }
  }

  // Effect to load session if we have a token
  useEffect(() => {
    if (token && !session) {
      api.getSession(token).then(setSession).catch(console.error);
    }
  }, [token, session]);

  // Effect to mock a session if we have an appId or url (direct login flow)
  useEffect(() => {
    if ((appId || url) && !session) {
      api
        .createSession({
          appId: appId ?? undefined,
          targetUrl: url ?? undefined,
          requestedBy: url ? 'Dynamic Agent Request' : 'Direct Auth',
          requesterHandle: url ? 'dynamic' : 'direct',
        })
        .then((createdSession) => {
          setSession(createdSession);
          setToken(createdSession.token);
          setSessionError('');
        })
        .catch(() => {
          setSessionError(
            'We could not resolve that app into a safe AnyAuth flow.',
          );
        });
    }
  }, [appId, url, session]);

  if (sessionError) {
    return (
      <CheckoutCard>
        <h2 className="section-title">Connection unavailable</h2>
        <p className="section-sub">{sessionError}</p>
      </CheckoutCard>
    );
  }

  if (view === 'connect-splash' && session) {
    return <ConnectSplash session={session} onContinue={() => goTo('login')} />;
  }
  if (view === 'login' && session) {
    return (
      <LoginPage
        session={session}
        email={email}
        setEmail={setEmail}
        onSubmit={(needsOtp) => goTo(needsOtp ? 'otp' : 'consent')}
        token={session.token}
        setSession={setSession}
      />
    );
  }
  if (view === 'otp' && session) {
    return (
      <OtpPage
        session={session}
        token={session.token}
        email={email}
        setSession={setSession}
        onSubmit={() => goTo('consent')}
        onBack={() => goTo('login')}
      />
    );
  }
  if (view === 'consent' && session) {
    return (
      <ConsentPage
        session={session}
        token={session.token}
        email={email}
        setSession={setSession}
        onApprove={() => goTo('success')}
        onDeny={() => setView('dashboard')}
      />
    );
  }
  if (view === 'success' && session) {
    return (
      <SuccessPage session={session} onDashboard={() => goTo('dashboard')} />
    );
  }
  if (view === 'details' && selectedConnectionId) {
    return (
      <DetailsPage
        connectionId={selectedConnectionId}
        onBack={() => goTo('dashboard')}
      />
    );
  }
  return (
    <DashboardPage
      onDetails={(id) => {
        setSelectedConnectionId(id);
        goTo('details');
      }}
    />
  );
}

// ── ConnectSplash ─────────────────────────────────────────────────────────────

function ConnectSplash({
  session,
  onContinue,
}: {
  session: ConnectSession;
  onContinue: () => void;
}) {
  return (
    <CheckoutCard
      footer={
        <span>
          Secured by <b>AnyAuth</b>
        </span>
      }
    >
      <div style={{ textAlign: 'center', marginBottom: '24px' }}>
        <div className="app-logo-large" style={{ margin: '0 auto 16px' }}>
          {session.appLogoLabel}
        </div>
        <h2 className="section-title">Connect to {session.appName}</h2>
        <p className="section-sub">
          {session.requestedBy} is asking for delegated access to your account.
        </p>
        <p className="section-sub" style={{ marginTop: '12px' }}>
          {session.loginHint}
        </p>
        <div style={{ marginTop: '18px', textAlign: 'left' }}>
          {session.brokerSteps.map((step, index) => (
            <p
              key={step}
              className="section-sub"
              style={{ margin: '6px 0', fontSize: '0.88rem' }}
            >
              {index + 1}. {step}
            </p>
          ))}
        </div>
      </div>
      <div className="btn-group">
        <button className="btn primary full" onClick={onContinue}>
          Continue to sign in →
        </button>
      </div>
    </CheckoutCard>
  );
}

// ── LoginPage ─────────────────────────────────────────────────────────────────

function LoginPage({
  session,
  email,
  setEmail,
  token,
  setSession,
  onSubmit,
}: {
  session: ConnectSession;
  email: string;
  setEmail: (e: string) => void;
  token: string;
  setSession: (s: ConnectSession) => void;
  onSubmit: (needsOtp: boolean) => void;
}) {
  const [password, setPassword] = useState('');
  const [browserSessionId, setBrowserSessionId] = useState('');
  const [browserJob, setBrowserJob] = useState<BrowserJob | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(ev: React.FormEvent) {
    ev.preventDefault();
    setLoading(true);
    setError('');
    try {
      const updated = await api.submitLogin(token, { email, password });
      setSession(updated);
      onSubmit(updated.status === 'awaiting-otp');
    } catch {
      setError('Check your credentials and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleBrowserCapture() {
    setLoading(true);
    setError('');
    try {
      const activeJob = browserJob ?? (await api.createBrowserJob(token));
      setBrowserJob(activeJob);
      const sessionId = browserSessionId || `capture_${activeJob.id}`;
      const { session: updated, job } = await api.completeBrowserJob(
        token,
        activeJob.id,
        {
          browserSessionId: sessionId,
          cookies: [
            `anyauth_browser_session=${sessionId}`,
            `anyauth_provider=${session.appId}`,
          ],
        },
      );
      setBrowserJob(job);
      setSession(updated);
      onSubmit(false);
    } catch {
      setError('Browser capture could not be finalized.');
    } finally {
      setLoading(false);
    }
  }

  async function handleStartBrowserJob() {
    setLoading(true);
    setError('');
    try {
      const job = await api.createBrowserJob(token);
      setBrowserJob(job);
      setBrowserSessionId((current) => current || `capture_${job.id}`);
    } catch {
      setError('AnyAuth could not start a browser worker job.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CheckoutCard
      footer={
        <span>
          Securely bridge your account with <b>AnyAuth</b>
        </span>
      }
    >
      <div style={{ marginBottom: '24px' }}>
        <h2
          className="section-title"
          style={{ fontSize: '1.2rem', textAlign: 'center' }}
        >
          Sign in to {session.appName}
        </h2>
      </div>

      {session.authStrategy === 'official-oauth' ? (
        <div>
          <p className="section-sub" style={{ marginBottom: '24px' }}>
            AnyAuth will redirect you through the provider's official login and
            bring you back here for consent.
          </p>
          <div className="btn-group">
            <a
              className="btn primary full"
              href={session.brokerStartUrl}
              style={{
                background: '#111827',
                textDecoration: 'none',
                textAlign: 'center',
              }}
            >
              Continue to {session.appName}
            </a>
          </div>
        </div>
      ) : session.authStrategy === 'browser-session' ? (
        <div>
          {session.loginUrl && (
            <p className="section-sub" style={{ marginBottom: '16px' }}>
              Target login: {session.loginUrl}
            </p>
          )}
          {error && <div className="inline-error">{error}</div>}
          <div className="btn-group">
            <button
              type="button"
              className="btn primary full"
              disabled={loading}
              onClick={handleStartBrowserJob}
              style={{ background: '#111827' }}
            >
              {loading && !browserJob
                ? 'Starting AnyAuth browser...'
                : browserJob
                  ? 'AnyAuth browser ready'
                  : 'Start AnyAuth browser'}
            </button>
            <a
              className="btn secondary"
              href={session.loginUrl ?? session.brokerStartUrl}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none', textAlign: 'center' }}
            >
              Open {session.appName} login
            </a>
          </div>
          {browserJob && (
            <div style={{ marginTop: '16px' }}>
              <p className="section-sub">
                Browser job `{browserJob.id}` is {browserJob.status}.
              </p>
              {browserJob.challengeType && (
                <p className="section-sub" style={{ marginTop: '6px' }}>
                  Challenge detected: {browserJob.challengeType}
                </p>
              )}
              {browserJob.artifacts.length > 0 && (
                <div style={{ marginTop: '6px' }}>
                  {browserJob.artifacts.map((artifact) => (
                    <p
                      key={`${artifact.label}-${artifact.createdAt}`}
                      className="section-sub"
                    >
                      Artifact: {artifact.label}
                      {artifact.path ? ` (${artifact.path})` : ''}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="form-group" style={{ marginTop: '16px' }}>
            <label className="form-label">Browser session id</label>
            <input
              className="form-input"
              type="text"
              placeholder="Optional captured browser session id"
              value={browserSessionId}
              onChange={(e) => setBrowserSessionId(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn primary full"
            disabled={loading || !browserJob}
            onClick={handleBrowserCapture}
            style={{ background: '#111827', marginTop: '12px' }}
          >
            {loading
              ? 'Finalizing browser capture...'
              : "I've completed login in AnyAuth"}
          </button>
        </div>
      ) : (
        <>
          {session.loginUrl && (
            <p className="section-sub" style={{ marginBottom: '16px' }}>
              Target login: {session.loginUrl}
            </p>
          )}

          {error && <div className="inline-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Email address</label>
              <input
                className="form-input"
                type="email"
                placeholder="Enter your email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '6px',
                }}
              >
                <label className="form-label" style={{ marginBottom: 0 }}>
                  Password
                </label>
                <a
                  href="#"
                  style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-soft)',
                    textDecoration: 'none',
                  }}
                >
                  Forgot password?
                </a>
              </div>
              <input
                className="form-input"
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <button
              type="submit"
              className="btn primary full"
              disabled={loading}
              style={{ background: '#111827', marginTop: '12px' }}
            >
              {loading ? 'Authenticating...' : 'Log In'}
            </button>
          </form>

          <div className="checkout-divider">OR</div>

          <SocialLogins />
        </>
      )}
    </CheckoutCard>
  );
}

// ── OtpPage ───────────────────────────────────────────────────────────────────

function OtpPage({
  session,
  token,
  email,
  setSession,
  onSubmit,
  onBack,
}: {
  session: ConnectSession;
  token: string;
  email: string;
  setSession: (s: ConnectSession) => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const boxRefs = useRef<(HTMLInputElement | null)[]>([]);

  function handleDigit(value: string, index: number) {
    const clean = value.replace(/\D/g, '').slice(-1);
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (clean && index < 5) boxRefs.current[index + 1]?.focus();
  }

  function handleKeyDown(ev: React.KeyboardEvent, index: number) {
    if (ev.key === 'Backspace' && !digits[index] && index > 0)
      boxRefs.current[index - 1]?.focus();
  }

  async function handleVerify() {
    const otp = digits.join('');
    if (otp.length < 6) return;
    setLoading(true);
    try {
      const updated = await api.submitLogin(token, {
        email,
        password: '__otp__',
        otp,
      });
      setSession(updated);
      onSubmit();
    } catch {
      setError('Invalid code');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CheckoutCard>
      <h2 className="section-title">Verification Code</h2>
      <p className="section-sub">Enter the 6-digit code sent to your device.</p>
      {error && <div className="inline-error">{error}</div>}
      <div className="otp-grid" style={{ justifyContent: 'center' }}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              boxRefs.current[i] = el;
            }}
            className="otp-box"
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={d}
            onChange={(e) => handleDigit(e.target.value, i)}
            onKeyDown={(e) => handleKeyDown(e, i)}
          />
        ))}
      </div>
      <div className="btn-group">
        <button className="btn secondary" onClick={onBack} disabled={loading}>
          Back
        </button>
        <button
          className="btn primary full"
          onClick={handleVerify}
          disabled={loading}
        >
          Verify code
        </button>
      </div>
    </CheckoutCard>
  );
}

// ── ConsentPage ───────────────────────────────────────────────────────────────

function ConsentPage({
  session,
  token,
  email,
  setSession,
  onApprove,
  onDeny,
}: {
  session: ConnectSession;
  token: string;
  email: string;
  setSession: (s: ConnectSession) => void;
  onApprove: () => void;
  onDeny: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const SCOPES = [
    { group: 'read', label: 'Read access', desc: 'View records and files' },
    { group: 'write', label: 'Write access', desc: 'Create and update data' },
  ];

  async function handleApprove() {
    setLoading(true);
    try {
      const updated = await api.approveConsent(token, email);
      setSession(updated);
      onApprove();
    } catch {
      setError('Failed to connect');
    } finally {
      setLoading(false);
    }
  }

  return (
    <CheckoutCard>
      <h2 className="section-title">Review Permissions</h2>
      <p className="section-sub" style={{ marginBottom: '24px' }}>
        AnyAuth will bridge the following access to {session.appName}.
      </p>
      <div style={{ marginBottom: '32px' }}>
        {SCOPES.map((s) => (
          <div className="scope-card" key={s.group}>
            <div className="scope-header">
              <span className="scope-label">{s.label}</span>
              <span className={`scope-badge ${s.group}`}>{s.group}</span>
            </div>
            <p className="scope-desc">{s.desc}</p>
          </div>
        ))}
      </div>
      <div className="btn-group">
        <button className="btn secondary" onClick={onDeny} disabled={loading}>
          Cancel
        </button>
        <button
          className="btn primary full"
          onClick={handleApprove}
          disabled={loading}
        >
          Confirm & Bridge
        </button>
      </div>
    </CheckoutCard>
  );
}

// ── SuccessPage ───────────────────────────────────────────────────────────────

function SuccessPage({
  session,
  onDashboard,
}: {
  session: ConnectSession;
  onDashboard: () => void;
}) {
  return (
    <CheckoutCard>
      <div className="success-hero">
        <div className="success-check">✓</div>
        <h1 className="section-title">Success!</h1>
        <p className="section-sub">
          Your {session.appName} account is now connected via AnyAuth.
        </p>
        <button className="btn primary full" onClick={onDashboard}>
          Go to Dashboard
        </button>
      </div>
    </CheckoutCard>
  );
}

// ── DashboardPage (Unchanged but ensuring it still works) ─────────────────────

function DashboardPage({ onDetails }: { onDetails: (id: string) => void }) {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [apps, setApps] = useState<AppCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [c, a] = await Promise.all([api.getConnections(), api.getApps()]);
      setConnections(c);
      setApps(a);
    } catch {
      setError('Connection error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const active = connections.filter((c) => c.status === 'active').length;

  return (
    <div className="dash-layout">
      <nav
        className="dash-nav"
        style={{ background: 'transparent', borderBottom: 'none' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontWeight: 700,
            fontSize: '1.2rem',
            letterSpacing: '-0.04em',
          }}
        >
          <span style={{ color: 'var(--blue)' }}>A</span> AnyAuth
        </div>
      </nav>

      <main className="dash-container">
        <header className="dash-header">
          <h1 className="dash-title">Connections</h1>
        </header>

        <div className="stat-grid">
          <div className="stat-card">
            <div className="stat-label">Active connections</div>
            <div className="stat-value">{active}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Total requests</div>
            <div className="stat-value">{connections.length}</div>
          </div>
        </div>

        {loading ? (
          <div className="loading-text">Loading...</div>
        ) : (
          <div>
            {connections.map((conn) => (
              <div key={conn.id} className="conn-item">
                <div className="conn-logo">
                  {apps.find((a) => a.id === conn.appId)?.logoLabel || 'A'}
                </div>
                <div className="conn-info">
                  <div className="conn-name">{conn.appName}</div>
                  <div className="conn-sub">
                    {conn.requestedBy} · {conn.lastUsed}
                  </div>
                </div>
                <button
                  className="btn secondary"
                  onClick={() => onDetails(conn.id)}
                >
                  Details
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

// ── DetailsPage (Placeholder for completeness) ───────────────────────────────

function DetailsPage({
  connectionId,
  onBack,
}: {
  connectionId: string;
  onBack: () => void;
}) {
  const [connection, setConnection] = useState<Connection | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getConnection(connectionId)
      .then(setConnection)
      .finally(() => setLoading(false));
  }, [connectionId]);

  if (loading || !connection)
    return (
      <div className="dash-container">
        <div className="loading-text">Loading...</div>
      </div>
    );

  return (
    <div className="dash-container">
      <button
        className="back-btn"
        onClick={onBack}
        style={{
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          padding: 0,
          marginBottom: '24px',
          opacity: 0.6,
        }}
      >
        ← Back
      </button>
      <div className="stat-card">
        <h1 className="dash-title">{connection.appName}</h1>
        <p className="section-sub">Requested by {connection.requestedBy}</p>
        <div style={{ marginTop: '24px' }}>
          <button
            className="btn primary"
            style={{ background: 'var(--red)' }}
            onClick={() => api.revoke(connection.id).then(onBack)}
          >
            Revoke connection
          </button>
        </div>
      </div>
    </div>
  );
}
