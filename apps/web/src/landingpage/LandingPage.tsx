import './landingpage.css';

const logos = [
  'Chowdeck',
  'DoorDash',
  'eBay',
  'Notion',
  'Salesforce',
  'GitHub',
];

const brokerPoints = [
  {
    title: 'Broker, not blind token sharing',
    copy: 'Agents call AnyAuth with a connection handle. The provider token stays brokered, scoped, revocable, and out of the agent runtime.',
  },
  {
    title: 'User-owned approval flow',
    copy: 'Every connection starts in a hosted human-first flow where the user sees the target app, the scopes, the sensitive actions, and the approval moment.',
  },
  {
    title: 'Works across official auth and browser-backed apps',
    copy: 'Use OAuth where it exists. Fall back to browser-assisted session capture where it does not. One trust layer, one policy surface, many providers.',
  },
];

const securityRows = [
  'Provider tokens are encrypted at rest behind KMS-backed key management.',
  'Agents receive connection IDs and scoped broker access, not raw credentials.',
  'Sensitive actions can require fresh approval before execution.',
  'Revocation tears down brokered access without exposing token material.',
];

const openSourceRows = [
  'Inspect how auth is stored, brokered, and revoked.',
  'Self-host the trust layer if your team needs full custody.',
  'Add providers through a shared registry and browser adapters.',
];

export function LandingPage() {
  return (
    <div className="lp-shell">
      <div className="lp-frame">
        <header className="lp-nav">
          <a className="lp-brand" href="/landingpage">
            anyauth
          </a>
          <nav className="lp-links" aria-label="Primary">
            <a href="#features">Features</a>
            <a href="#broker">Broker model</a>
            <a href="#security">Security</a>
            <a href="#opensource">Open source</a>
            <a href="#start">Start</a>
          </nav>
          <div className="lp-actions">
            <a className="lp-btn lp-btn-dark" href="/?view=dashboard">
              Login
            </a>
            <a className="lp-btn lp-btn-primary" href="/?app=chowdeck">
              Get started
            </a>
          </div>
        </header>

        <main className="lp-main">
          <section className="lp-hero">
            <div className="lp-copy">
              <div className="lp-kicker">Agent auth infrastructure</div>
              <h1>
                Auth broker
                <span className="lp-brush"> platform</span> for AI agents
              </h1>
              <p className="lp-summary">
                Give agents access to user apps without leaking tokens into the
                model runtime. AnyAuth brokers auth, keeps the user in control,
                and turns risky app access into a visible, revocable flow.
              </p>
              <div className="lp-cta-row">
                <a className="lp-btn lp-btn-primary lp-btn-large" href="#start">
                  Talk to our team
                </a>
                <a className="lp-btn lp-btn-ghost lp-btn-large" href="#broker">
                  See how brokering works
                </a>
              </div>
              <ul className="lp-proof">
                <li>Human-first hosted approval</li>
                <li>KMS-backed secret management</li>
                <li>Open source and self-hostable</li>
              </ul>
            </div>

            <div className="lp-visual" aria-hidden="true">
              <div className="lp-orb lp-orb-main" />
              <div className="lp-card lp-card-console">
                <div className="lp-card-head">
                  <span>Unrecognized agent action</span>
                  <div className="lp-dots">
                    <i />
                    <i />
                  </div>
                </div>
                <div className="lp-card-user">
                  <div className="lp-avatar" />
                  <div className="lp-lines">
                    <span />
                    <span />
                  </div>
                </div>
                <p className="lp-card-title">
                  An AI agent wants access to your DoorDash account
                </p>
                <div className="lp-skeleton">
                  <span />
                  <span />
                  <span />
                </div>
                <button className="lp-inline-action">Review access</button>
                <div className="lp-powered">
                  powered by <strong>anyauth</strong>
                </div>
              </div>

              <div className="lp-lock-node">
                <div className="lp-lock-ring">
                  <span>⛨</span>
                </div>
              </div>

              <div className="lp-card lp-card-verify">
                <div className="lp-verify-title">
                  Verify the action before the broker executes it
                </div>
                <div className="lp-verify-bar" />
                <button className="lp-verify-primary">
                  Approve brokered connection
                </button>
                <button className="lp-verify-secondary">
                  Keep token hidden from agent
                </button>
              </div>

              <div className="lp-flow-lines">
                <span />
                <span />
                <span />
              </div>
            </div>
          </section>

          <section className="lp-logos">
            <p>Built for teams connecting agents to real user apps</p>
            <div className="lp-logo-row">
              {logos.map((logo) => (
                <span key={logo}>{logo}</span>
              ))}
            </div>
          </section>

          <section className="lp-section" id="features">
            <div className="lp-section-copy">
              <span className="lp-section-label">Why AnyAuth</span>
              <h2>
                The missing control layer between agents and user accounts
              </h2>
            </div>
            <div className="lp-grid-three">
              {brokerPoints.map((point) => (
                <article className="lp-panel" key={point.title}>
                  <h3>{point.title}</h3>
                  <p>{point.copy}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="lp-section lp-section-split" id="broker">
            <div className="lp-section-copy">
              <span className="lp-section-label">Broker problem</span>
              <h2>
                Apps were built for users, but agents need delegated access
              </h2>
              <p>
                The usual pattern is unsafe: fetch a token, hand it to the
                agent, hope nothing leaks. AnyAuth replaces that with a broker
                path where the user connects once, the token stays protected,
                and the agent operates through policy-aware delegated access.
              </p>
            </div>
            <div className="lp-broker-steps">
              <div className="lp-step">
                <span>01</span>
                <div>
                  <h3>User opens hosted AnyAuth link</h3>
                  <p>
                    The flow is app-aware, branded for the provider, and shows
                    exactly what the agent is requesting.
                  </p>
                </div>
              </div>
              <div className="lp-step">
                <span>02</span>
                <div>
                  <h3>AnyAuth stores and brokers credentials</h3>
                  <p>
                    Provider secrets stay inside the broker. The agent receives
                    a connection handle, never the provider token.
                  </p>
                </div>
              </div>
              <div className="lp-step">
                <span>03</span>
                <div>
                  <h3>Risky actions can pause for approval</h3>
                  <p>
                    Read calls can flow immediately, while writes like orders,
                    payouts, or account changes can require a fresh approval.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="lp-section lp-section-split" id="security">
            <div className="lp-section-copy">
              <span className="lp-section-label">Security model</span>
              <h2>Token safety without blocking useful automation</h2>
              <p>
                AnyAuth is designed so agents can be powerful without becoming
                credential holders. We separate caller identity, worker
                identity, and public user sessions, and we keep secret custody
                inside the broker.
              </p>
            </div>
            <div className="lp-security-card">
              <div className="lp-security-head">
                <div>
                  <strong>KMS-backed custody</strong>
                  <p>
                    Encrypted provider auth, controlled decryption, auditable
                    use
                  </p>
                </div>
                <div className="lp-kms-pill">KMS</div>
              </div>
              <ul className="lp-security-list">
                {securityRows.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="lp-section lp-section-split" id="opensource">
            <div className="lp-section-copy">
              <span className="lp-section-label">Open source</span>
              <h2>
                Transparent by default, self-hostable when trust matters most
              </h2>
              <p>
                Teams can inspect the broker, extend provider support, and run
                AnyAuth inside their own stack. That makes it easier to adopt in
                high-trust environments where “just trust our token vault” is
                not enough.
              </p>
            </div>
            <div className="lp-open-card">
              <div className="lp-open-terminal">
                <span />
                <span />
                <span />
              </div>
              <code className="lp-open-code">npm install anyauth-broker</code>
              <ul className="lp-open-list">
                {openSourceRows.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            </div>
          </section>

          <section className="lp-start" id="start">
            <div>
              <span className="lp-section-label">Get started</span>
              <h2>Connect one provider, then scale to many</h2>
              <p>
                Start with a brokered flow for a known provider, keep the user
                approval visible, and let the agent operate through AnyAuth
                instead of direct token possession.
              </p>
            </div>
            <div className="lp-start-actions">
              <a
                className="lp-btn lp-btn-primary lp-btn-large"
                href="/?app=chowdeck"
              >
                Launch a connect flow
              </a>
              <a
                className="lp-btn lp-btn-dark lp-btn-large"
                href="/?view=dashboard"
              >
                Open the dashboard
              </a>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
