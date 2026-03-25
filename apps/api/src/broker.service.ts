import {
  Injectable,
  NotFoundException,
  BadRequestException,
  OnModuleInit,
} from '@nestjs/common';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { getBrowserProviderAdapter } from './browser-provider.adapters';
import { EncryptedFileSecretStore } from './secret-store';
import type {
  AppCatalogItem,
  AuditEntry,
  BrowserJob,
  ManagedAuthMaterial,
  ProxyRequest,
  ProxyResponse,
  BrokerStore,
  ConnectSession,
  Connection,
  Permission,
  RiskApprovalRequest,
} from './broker.types';

interface ConnectPayload {
  appId: string;
  userEmail: string;
  requestedBy: string;
}

interface CreateSessionPayload {
  appId?: string;
  targetUrl?: string;
  requestedBy: string;
  requesterHandle: string;
  requiresOtp?: boolean;
}

interface SubmitLoginPayload {
  email: string;
  password: string;
  otp?: string;
}

interface BrowserCapturePayload {
  browserSessionId: string;
  cookies?: string[];
}

@Injectable()
export class BrokerService implements OnModuleInit {
  private readonly apiBaseUrl =
    process.env.ANYAUTH_PUBLIC_URL ?? 'http://127.0.0.1:4001';
  private readonly webBaseUrl =
    process.env.ANYAUTH_WEB_PUBLIC_URL ?? 'http://127.0.0.1:5173';
  private readonly secretStore = new EncryptedFileSecretStore();
  private readonly catalog: AppCatalogItem[] = [
    {
      id: 'github',
      name: 'GitHub Enterprise',
      vendor: 'GitHub',
      loginFlow: 'official',
      authStrategy: 'official-oauth',
      logoLabel: 'GH',
      description: 'Code repositories, pull requests, and CI/CD workflows',
      allowedHosts: ['github.com', 'api.github.com'],
      loginUrl: 'https://github.com/login',
      brokerSteps: [
        'Open the provider login page',
        'Complete sign-in',
        'Return to AnyAuth to approve scopes',
      ],
    },
    {
      id: 'notion',
      name: 'Notion Workspace',
      vendor: 'Notion',
      loginFlow: 'official',
      authStrategy: 'official-oauth',
      logoLabel: 'NO',
      description: 'Documents, wikis, databases, and project pages',
      allowedHosts: ['notion.so', 'www.notion.so', 'api.notion.com'],
      loginUrl: 'https://www.notion.so/login',
      brokerSteps: [
        'Open the provider login page',
        'Complete sign-in',
        'Return to AnyAuth to approve scopes',
      ],
    },
    {
      id: 'salesforce',
      name: 'Salesforce',
      vendor: 'Salesforce',
      loginFlow: 'official',
      authStrategy: 'official-oauth',
      logoLabel: 'SF',
      description: 'CRM, customer data, pipelines, and sales workflows',
      allowedHosts: [
        'salesforce.com',
        'login.salesforce.com',
        'my.salesforce.com',
      ],
      loginUrl: 'https://login.salesforce.com/',
      brokerSteps: [
        'Open the provider login page',
        'Complete sign-in',
        'Return to AnyAuth to approve scopes',
      ],
    },
    {
      id: 'chowdeck',
      name: 'Chowdeck',
      vendor: 'Chowdeck',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'CD',
      description: 'Food delivery orders, history, and account management',
      allowedHosts: ['chowdeck.com', 'www.chowdeck.com', 'api.chowdeck.com'],
      loginUrl: 'https://chowdeck.com/login',
      browserCaptureMode: 'otp-assisted',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on Chowdeck and complete OTP if requested',
        'Return to AnyAuth to confirm delegated access',
      ],
    },
    {
      id: 'glovo',
      name: 'Glovo',
      vendor: 'Glovo',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'GL',
      description: 'Multi-category delivery platform for food and more',
      allowedHosts: ['glovoapp.com', 'glovoapp.com.ng', 'api.glovoapp.com'],
      loginUrl: 'https://glovoapp.com/ng/en/login/',
      browserCaptureMode: 'otp-assisted',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on Glovo and complete OTP if requested',
        'Return to AnyAuth to confirm delegated access',
      ],
    },
    {
      id: 'ebay',
      name: 'eBay',
      vendor: 'eBay',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'EB',
      description: 'Global marketplace for buying and selling anything',
      allowedHosts: ['ebay.com', 'www.ebay.com', 'api.ebay.com'],
      loginUrl: 'https://signin.ebay.com/',
      browserCaptureMode: 'cookie-session',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on eBay',
        'Return to AnyAuth to confirm delegated access',
      ],
    },
    {
      id: 'doordash',
      name: 'DoorDash',
      vendor: 'DoorDash',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'DD',
      description:
        'Food delivery orders, checkout, addresses, and account activity',
      allowedHosts: ['doordash.com', 'www.doordash.com', 'api.doordash.com'],
      loginUrl: 'https://www.doordash.com/consumer/login/',
      browserCaptureMode: 'otp-assisted',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on DoorDash and complete any OTP challenge',
        'Return to AnyAuth to confirm delegated access',
      ],
    },
    {
      id: 'ubereats',
      name: 'Uber Eats',
      vendor: 'Uber',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'UE',
      description:
        'Food delivery browsing, ordering, and saved account preferences',
      allowedHosts: ['ubereats.com', 'www.ubereats.com'],
      loginUrl: 'https://www.ubereats.com/login-redirect/',
      browserCaptureMode: 'otp-assisted',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on Uber Eats and complete phone or email verification',
        'Return to AnyAuth to confirm delegated access',
      ],
    },
    {
      id: 'legacy-crm',
      name: 'Legacy CRM',
      vendor: 'Private',
      loginFlow: 'browser-fallback',
      authStrategy: 'browser-session',
      logoLabel: 'LC',
      description: 'Internal customer relationship management system',
      allowedHosts: ['legacy-crm.local', 'crm.internal'],
      loginUrl: 'https://legacy-crm.local/login',
      browserCaptureMode: 'manual-review',
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        'Sign in on the internal system',
        'Have an operator review the session before delegated access is enabled',
      ],
    },
  ];

  private readonly defaultScopes: Permission[] = [
    {
      group: 'read',
      label: 'Read records',
      description: 'Read issues, tasks, or customer records for analysis.',
    },
    {
      group: 'write',
      label: 'Write updates',
      description: 'Create comments, update statuses, and draft changes.',
    },
    {
      group: 'sensitive',
      label: 'Sensitive actions',
      description:
        'High-risk operations require explicit user approval each time.',
      requiresApproval: true,
    },
  ];

  private readonly seedConnections: Connection[] = [
    {
      id: 'conn_gh_1',
      appId: 'github',
      appName: 'GitHub Enterprise',
      ownerId: 'local-dev',
      authStrategy: 'official-oauth',
      loginFlow: 'official',
      allowedHosts: ['github.com', 'api.github.com'],
      userEmail: 'mina@northstar.io',
      requestedBy: 'Northstar Support Agent',
      status: 'active',
      sessionType: 'OAuth delegated token',
      lastUsed: '4 minutes ago',
      createdAt: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
      scopes: this.defaultScopes,
      approvalGrants: [],
    },
    {
      id: 'conn_notion_1',
      appId: 'notion',
      appName: 'Notion Workspace',
      ownerId: 'local-dev',
      authStrategy: 'official-oauth',
      loginFlow: 'official',
      allowedHosts: ['notion.so', 'www.notion.so', 'api.notion.com'],
      userEmail: 'mina@northstar.io',
      requestedBy: 'Research Copilot',
      status: 'active',
      sessionType: 'Scoped session proxy',
      lastUsed: '19 minutes ago',
      createdAt: new Date(Date.now() - 1000 * 60 * 125).toISOString(),
      scopes: this.defaultScopes,
      approvalGrants: [],
    },
    {
      id: 'conn_sf_1',
      appId: 'salesforce',
      appName: 'Salesforce',
      ownerId: 'local-dev',
      authStrategy: 'official-oauth',
      loginFlow: 'official',
      allowedHosts: [
        'salesforce.com',
        'login.salesforce.com',
        'my.salesforce.com',
      ],
      userEmail: 'mina@northstar.io',
      requestedBy: 'Sales Copilot',
      status: 'revoked',
      sessionType: 'OAuth delegated token',
      lastUsed: '2 hours ago',
      createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString(),
      scopes: this.defaultScopes,
      approvalGrants: [],
    },
  ];

  private readonly seedAudit: AuditEntry[] = [
    {
      id: 'audit_1',
      ownerId: 'local-dev',
      time: '15:14',
      title: 'GitHub connection authorized',
      detail:
        'User completed the official login flow and approved scoped agent access.',
      severity: 'info',
    },
    {
      id: 'audit_2',
      ownerId: 'local-dev',
      time: '15:03',
      title: 'Sensitive action approval requested',
      detail:
        'Agent paused before protected branch merge and asked for explicit user approval.',
      severity: 'sensitive',
    },
    {
      id: 'audit_3',
      ownerId: 'local-dev',
      time: '14:48',
      title: 'Notion write action completed',
      detail:
        'Agent created a launch checklist via delegated token, without raw credentials.',
      severity: 'write',
    },
    {
      id: 'audit_4',
      ownerId: 'local-dev',
      time: '13:30',
      title: 'Salesforce access revoked',
      detail:
        'User manually revoked access from the dashboard. Agent token invalidated immediately.',
      severity: 'warning',
    },
  ];

  private readonly storePath = join(process.cwd(), 'data', 'broker-store.json');
  private connections: Connection[] = [];
  private audit: AuditEntry[] = [];
  private sessions: ConnectSession[] = [];
  private managedAuth: Record<string, ManagedAuthMaterial> = {};
  private pendingBrowserAuth: Record<string, ManagedAuthMaterial> = {};
  private browserJobs: BrowserJob[] = [];

  async onModuleInit() {
    await this.loadStore();
  }

  getCatalog() {
    return this.catalog;
  }

  getConnections(callerId: string) {
    return this.connections.filter(
      (connection) => connection.ownerId === callerId,
    );
  }

  getConnection(callerId: string, id: string) {
    return this.findConnection(callerId, id);
  }

  getAuditLog(callerId: string) {
    return this.audit.filter((entry) => entry.ownerId === callerId);
  }

  // ── Session token flow ────────────────────────────────────────────────────

  async createSession(
    callerId: string,
    payload: CreateSessionPayload,
  ): Promise<ConnectSession> {
    const catalogItem = this.resolveCatalogItem(payload);
    if (!catalogItem) {
      throw new NotFoundException(
        'App could not be resolved from appId or targetUrl',
      );
    }

    const token = randomBytes(8).toString('hex');
    const launchUrls = this.buildLaunchUrls(token, catalogItem.id);

    const session: ConnectSession = {
      token,
      appId: catalogItem.id,
      appName: catalogItem.name,
      ownerId: callerId,
      workerPoolId: `tenant:${callerId}`,
      appLogoLabel: catalogItem.logoLabel,
      appDescription: catalogItem.description ?? '',
      authStrategy: catalogItem.authStrategy,
      loginFlow: catalogItem.loginFlow,
      allowedHosts: catalogItem.allowedHosts,
      targetUrl: payload.targetUrl,
      loginUrl: catalogItem.loginUrl,
      browserCaptureMode: catalogItem.browserCaptureMode,
      brokerSteps:
        catalogItem.brokerSteps ?? this.defaultBrokerSteps(catalogItem),
      requestedBy: payload.requestedBy,
      requesterHandle: payload.requesterHandle,
      status: 'pending',
      requiresOtp:
        payload.requiresOtp ?? catalogItem.loginFlow === 'browser-fallback',
      hostedLink: launchUrls.hostedLink,
      brokerStartUrl: launchUrls.brokerStartUrl,
      callbackUrl: launchUrls.callbackUrl,
      loginHint: this.buildLoginHint(catalogItem),
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + this.getSessionTtlMs()).toISOString(),
    };

    this.sessions = [session, ...this.sessions];
    await this.saveStore();
    return session;
  }

  getSession(token: string): ConnectSession {
    const session = this.sessions.find((s) => s.token === token);
    if (!session) {
      throw new NotFoundException('Connect session not found or expired');
    }
    this.assertSessionNotExpired(session);
    return session;
  }

  async submitLogin(
    token: string,
    payload: SubmitLoginPayload,
  ): Promise<ConnectSession> {
    const session = this.sessions.find((s) => s.token === token);
    if (!session) {
      throw new NotFoundException('Connect session not found');
    }
    if (session.authStrategy === 'browser-session') {
      throw new BadRequestException(
        'Browser-session providers must finalize through browser capture',
      );
    }
    if (session.status === 'connected' || session.status === 'cancelled') {
      throw new BadRequestException(
        'Session is already completed or cancelled',
      );
    }

    // Simulate OTP gate for apps that require it
    if (session.requiresOtp && !payload.otp) {
      session.status = 'awaiting-otp';
      await this.saveStore();
      return session;
    }

    // Mark as awaiting consent
    session.status = 'awaiting-consent';
    await this.saveStore();
    return session;
  }

  async captureBrowserSession(
    token: string,
    payload: BrowserCapturePayload,
  ): Promise<ConnectSession> {
    const session = this.sessions.find((s) => s.token === token);
    if (!session) {
      throw new NotFoundException('Connect session not found');
    }
    if (session.authStrategy !== 'browser-session') {
      throw new BadRequestException(
        'Browser capture is only available for browser-session providers',
      );
    }
    if (session.status === 'connected' || session.status === 'cancelled') {
      throw new BadRequestException(
        'Session is already completed or cancelled',
      );
    }

    session.browserSessionId = payload.browserSessionId;
    session.capturedAt = new Date().toISOString();
    session.status = 'awaiting-consent';
    this.pendingBrowserAuth[token] = {
      type: 'cookie',
      cookies: payload.cookies?.length
        ? payload.cookies
        : [
            `anyauth_browser_session=${payload.browserSessionId}`,
            `anyauth_provider=${session.appId}`,
          ],
      issuedAt: session.capturedAt,
    };

    await this.saveStore();
    return session;
  }

  async createBrowserJob(token: string): Promise<BrowserJob> {
    const session = this.getSession(token);
    if (session.authStrategy !== 'browser-session') {
      throw new BadRequestException(
        'Browser jobs are only available for browser-session providers',
      );
    }

    const existingActiveJob = this.browserJobs.find(
      (job) =>
        job.sessionToken === token &&
        ['pending', 'in-progress'].includes(job.status),
    );
    if (existingActiveJob) {
      return existingActiveJob;
    }

    const now = new Date().toISOString();
    const job: BrowserJob = {
      id: `job_${randomBytes(6).toString('hex')}`,
      sessionToken: token,
      providerId: session.appId,
      ownerId: session.ownerId,
      workerPoolId: session.workerPoolId,
      loginUrl: session.loginUrl,
      captureMode: session.browserCaptureMode ?? 'manual-review',
      status: 'in-progress',
      startedAt: now,
      updatedAt: now,
      attempts: 0,
      logs: ['Job created by hosted AnyAuth flow'],
      artifacts: [],
    };

    this.browserJobs = [job, ...this.browserJobs];
    await this.saveStore();
    return job;
  }

  getBrowserJob(token: string, jobId: string): BrowserJob {
    this.getSession(token);
    const job = this.browserJobs.find(
      (item) => item.id === jobId && item.sessionToken === token,
    );
    if (!job) {
      throw new NotFoundException('Browser job not found');
    }
    return job;
  }

  async completeBrowserJob(
    token: string,
    jobId: string,
    payload: BrowserCapturePayload,
  ) {
    const job = this.getBrowserJob(token, jobId);
    if (job.status === 'captured') {
      return { session: this.getSession(token), job };
    }

    job.status = 'captured';
    job.browserSessionId = payload.browserSessionId;
    job.cookies = payload.cookies;
    job.updatedAt = new Date().toISOString();
    job.logs = [
      ...job.logs,
      `Browser capture completed for session ${payload.browserSessionId}`,
    ];

    const session = await this.captureBrowserSession(token, payload);
    await this.saveStore();
    return { session, job };
  }

  async claimNextBrowserJob(
    identityId: string,
    workerPools: string[],
    workerId: string,
    note?: string,
  ) {
    const now = new Date();
    const nowIso = now.toISOString();
    const availableJob = this.browserJobs.find((job) => {
      if (job.status === 'captured' || job.status === 'failed') {
        return false;
      }
      if (!workerPools.includes(job.workerPoolId)) {
        return false;
      }
      if (!job.claimExpiresAt) {
        return true;
      }
      return new Date(job.claimExpiresAt).getTime() <= now.getTime();
    });

    if (!availableJob) {
      return null;
    }

    availableJob.claimedBy = identityId;
    availableJob.claimExpiresAt = new Date(
      now.getTime() + 30_000,
    ).toISOString();
    availableJob.updatedAt = nowIso;
    availableJob.attempts += 1;
    availableJob.logs = [
      ...availableJob.logs,
      `${nowIso} claimed by worker identity ${identityId} (${workerId})${note ? `: ${note}` : ''}`,
    ];
    await this.saveStore();
    return availableJob;
  }

  async updateBrowserJob(
    jobId: string,
    identityId: string,
    workerPools: string[],
    workerId: string,
    payload: {
      status?: 'in-progress' | 'failed' | 'captured';
      note?: string;
      error?: string;
      challengeType?: 'otp' | 'captcha' | 'manual-review';
      challengeDetectedAt?: string;
      artifacts?: BrowserJob['artifacts'];
    },
  ) {
    const job = this.browserJobs.find((item) => item.id === jobId);
    if (!job) {
      throw new NotFoundException('Browser job not found');
    }
    if (!workerPools.includes(job.workerPoolId)) {
      throw new BadRequestException(
        'Worker is not authorized for this browser job pool',
      );
    }
    if (job.claimedBy && job.claimedBy !== identityId) {
      throw new BadRequestException('Browser job is claimed by another worker');
    }

    const nowIso = new Date().toISOString();
    job.claimedBy = identityId;
    job.claimExpiresAt = new Date(Date.now() + 30_000).toISOString();
    job.updatedAt = nowIso;
    if (payload.status) {
      job.status = payload.status;
    }
    if (payload.error) {
      job.error = payload.error;
    }
    if (payload.challengeType) {
      job.challengeType = payload.challengeType;
      job.challengeDetectedAt = payload.challengeDetectedAt ?? nowIso;
    }
    if (payload.artifacts?.length) {
      job.artifacts = [...job.artifacts, ...payload.artifacts];
    }
    if (payload.note) {
      job.logs = [...job.logs, `${nowIso} ${payload.note}`];
    }
    await this.saveStore();
    return job;
  }

  getBrokerStartUrl(token: string) {
    const session = this.getSession(token);
    return session.brokerStartUrl;
  }

  beginBrokerAuth(token: string) {
    const session = this.getSession(token);

    if (session.authStrategy === 'official-oauth') {
      const callback = new URL(session.callbackUrl);
      callback.searchParams.set('code', `mock_code_${session.appId}_${token}`);
      callback.searchParams.set('state', token);
      return callback.toString();
    }

    return session.hostedLink;
  }

  async finalizeBrokerCallback(
    token: string,
    query: Record<string, string | undefined>,
  ) {
    const session = this.getSession(token);
    if (session.status === 'connected' || session.status === 'cancelled') {
      throw new BadRequestException(
        'Session is already completed or cancelled',
      );
    }

    if (session.authStrategy === 'official-oauth') {
      if (!query.code) {
        throw new BadRequestException('Missing OAuth code');
      }
      session.status = 'awaiting-consent';
    } else {
      if (!query.browserSessionId && !query.code) {
        throw new BadRequestException('Missing browser session confirmation');
      }
      session.status = 'awaiting-consent';
    }

    await this.saveStore();
    const redirect = new URL(`${this.webBaseUrl}/`);
    redirect.searchParams.set('token', token);
    redirect.searchParams.set('view', 'consent');
    return redirect.toString();
  }

  async approveConsent(token: string, email: string): Promise<ConnectSession> {
    const session = this.sessions.find((s) => s.token === token);
    if (!session) {
      throw new NotFoundException('Connect session not found');
    }

    const catalogItem = this.catalog.find((item) => item.id === session.appId);

    const connection: Connection = {
      id: `conn_${session.appId}_${Math.random().toString(36).slice(2, 8)}`,
      appId: session.appId,
      appName: session.appName,
      ownerId: session.ownerId,
      authStrategy: session.authStrategy,
      loginFlow: session.loginFlow,
      allowedHosts: session.allowedHosts,
      userEmail: email,
      requestedBy: session.requestedBy,
      status: 'active',
      sessionType:
        catalogItem?.loginFlow === 'official'
          ? 'OAuth delegated token'
          : 'Browser-captured managed session',
      lastUsed: 'Just now',
      createdAt: new Date().toISOString(),
      scopes: this.defaultScopes,
      approvalGrants: [],
    };

    this.connections = [connection, ...this.connections];
    this.managedAuth[connection.id] =
      this.pendingBrowserAuth[token] ??
      this.issueManagedAuth(
        session.appId,
        catalogItem?.loginFlow ?? session.loginFlow,
      );
    delete this.pendingBrowserAuth[token];
    session.status = 'connected';
    session.connectionId = connection.id;

    this.audit = [
      {
        id: `audit_${Date.now()}`,
        ownerId: session.ownerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${session.appName} connected`,
        detail: `Connection created via AnyAuth link. Requested by "${session.requestedBy}". Agent receives only scoped delegated access.`,
        severity: 'info',
      },
      ...this.audit,
    ];

    await this.saveStore();
    return session;
  }

  // ── Legacy direct connect (kept for compatibility) ────────────────────────

  async connectApp(callerId: string, payload: ConnectPayload) {
    const catalogItem = this.catalog.find((item) => item.id === payload.appId);
    if (!catalogItem) {
      throw new NotFoundException('App not found');
    }

    const connection: Connection = {
      id: `conn_${payload.appId}_${Math.random().toString(36).slice(2, 8)}`,
      appId: catalogItem.id,
      appName: catalogItem.name,
      ownerId: callerId,
      authStrategy: catalogItem.authStrategy,
      loginFlow: catalogItem.loginFlow,
      allowedHosts: catalogItem.allowedHosts,
      userEmail: payload.userEmail,
      requestedBy: payload.requestedBy,
      status: 'active',
      sessionType:
        catalogItem.loginFlow === 'official'
          ? 'OAuth delegated token'
          : 'Browser-captured managed session',
      lastUsed: 'Just now',
      createdAt: new Date().toISOString(),
      scopes: this.defaultScopes,
      approvalGrants: [],
    };

    this.connections = [connection, ...this.connections];
    this.managedAuth[connection.id] = this.issueManagedAuth(
      catalogItem.id,
      catalogItem.loginFlow,
    );
    this.audit = [
      {
        id: `audit_${Date.now()}`,
        ownerId: callerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${catalogItem.name} connected`,
        detail:
          catalogItem.loginFlow === 'official'
            ? 'Connection created through official app auth flow. Raw credentials were never shared with the agent.'
            : 'Connection created through controlled browser fallback after user login. Agent receives only managed delegated access.',
        severity: 'info',
      },
      ...this.audit,
    ];

    await this.saveStore();
    return connection;
  }

  async revokeConnection(callerId: string, id: string) {
    const connection = this.findConnection(callerId, id);
    const managedAuth = this.managedAuth[connection.id];
    const upstreamRevoke = await this.performRemoteRevoke(managedAuth);
    connection.status = 'revoked';
    connection.lastUsed = 'Revoked now';
    delete this.managedAuth[connection.id];

    this.audit = [
      {
        id: `audit_${Date.now()}`,
        ownerId: callerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${connection.appName} access revoked`,
        detail: upstreamRevoke
          ? 'Delegated session invalidated instantly and upstream revoke/logout was attempted.'
          : 'Delegated session invalidated instantly. Agent can no longer operate on this app.',
        severity: 'warning',
      },
      ...this.audit,
    ];

    await this.saveStore();
    return connection;
  }

  async reauthorizeConnection(callerId: string, id: string) {
    const connection = this.findConnection(callerId, id);
    connection.status = 'active';
    connection.lastUsed = 'Reauthorized now';

    this.audit = [
      {
        id: `audit_${Date.now()}`,
        ownerId: callerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${connection.appName} reauthorized`,
        detail:
          'User completed a fresh login flow and replaced the delegated access token.',
        severity: 'info',
      },
      ...this.audit,
    ];

    await this.saveStore();
    return connection;
  }

  async approveRiskAction(
    callerId: string,
    id: string,
    payload: RiskApprovalRequest,
  ) {
    const connection = this.findConnection(callerId, id);
    connection.lastUsed = 'Just now';
    connection.approvalGrants = [
      ...(connection.approvalGrants ?? []).filter(
        (grant) =>
          grant.action !== payload.action &&
          new Date(grant.expiresAt).getTime() > Date.now(),
      ),
      {
        action: payload.action,
        reason: payload.reason,
        grantedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      },
    ];

    this.audit = [
      {
        id: `audit_${Date.now()}`,
        ownerId: callerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${connection.appName} sensitive action approved`,
        detail: `${payload.action} approved by user. Reason: ${payload.reason}`,
        severity: 'sensitive',
      },
      ...this.audit,
    ];

    await this.saveStore();
    return {
      approved: true,
      connectionId: id,
      message: 'Sensitive action approved by user',
    };
  }

  async proxyConnection(
    callerId: string,
    id: string,
    payload: ProxyRequest,
  ): Promise<ProxyResponse> {
    const connection = this.findConnection(callerId, id);
    if (connection.status !== 'active') {
      throw new BadRequestException(
        'Connection must be active before proxy requests are allowed',
      );
    }

    const managedAuth = this.managedAuth[connection.id];
    if (!managedAuth) {
      throw new BadRequestException(
        'Managed auth material not found for this connection',
      );
    }

    const target = this.parseAndValidateProxyUrl(
      payload.url,
      connection.allowedHosts,
    );
    const proxyPolicy = this.validateProxyPolicy(
      connection.appId,
      payload.method,
      target,
    );
    this.assertApprovalForPolicy(connection, proxyPolicy);
    const forwardedHeaders = this.sanitizeProxyHeaders(payload.headers ?? {});
    const outboundHeaders = this.attachManagedAuth(
      forwardedHeaders,
      managedAuth,
    );
    const upstreamResponse = await fetch(target, {
      method: payload.method.toUpperCase(),
      headers: outboundHeaders,
      body: this.prepareProxyBody(payload.body),
      redirect: 'manual',
    });
    const parsedResponseBody =
      await this.parseProxyResponseBody(upstreamResponse);
    connection.lastUsed = 'Just now';

    const auditId = `audit_${Date.now()}`;
    this.audit = [
      {
        id: auditId,
        ownerId: callerId,
        time: new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        title: `${connection.appName} proxy request forwarded`,
        detail: `${payload.method.toUpperCase()} ${target.origin}${target.pathname} via AnyAuth broker. Policy: ${proxyPolicy.label}. Auth credentials remained managed by the connection.`,
        severity:
          proxyPolicy.risk === 'read'
            ? 'info'
            : proxyPolicy.risk === 'write'
              ? 'write'
              : 'sensitive',
      },
      ...this.audit,
    ];

    await this.saveStore();

    return {
      connectionId: connection.id,
      providerId: connection.appId,
      outboundRequest: {
        method: payload.method.toUpperCase(),
        url: target.toString(),
        forwardedHeaders: Object.keys(outboundHeaders),
      },
      auditId,
      upstreamResponse: {
        status: upstreamResponse.status,
        headers: Object.fromEntries(upstreamResponse.headers.entries()),
        body: parsedResponseBody,
      },
      status: 'completed',
    };
  }

  private validateProxyPolicy(appId: string, method: string, target: URL) {
    const adapter = getBrowserProviderAdapter(appId);
    const normalizedMethod = method.toUpperCase();
    const normalizedPath = target.pathname.startsWith('/')
      ? target.pathname
      : `/${target.pathname}`;
    const matchedRule = adapter.allowedRequestPatterns.find(
      (rule) =>
        rule.methods
          .map((item) => item.toUpperCase())
          .includes(normalizedMethod) && rule.pattern.test(normalizedPath),
    );

    if (!matchedRule) {
      throw new BadRequestException(
        `Path "${normalizedPath}" is not allowed for provider "${appId}" with method ${normalizedMethod}`,
      );
    }

    return matchedRule;
  }

  private assertApprovalForPolicy(
    connection: Connection,
    policy: { risk: 'read' | 'write' | 'sensitive'; label: string },
  ) {
    if (policy.risk !== 'sensitive') {
      return;
    }

    const matchingGrant = (connection.approvalGrants ?? []).find(
      (grant) =>
        grant.action === policy.label &&
        new Date(grant.expiresAt).getTime() > Date.now(),
    );

    if (!matchingGrant) {
      throw new BadRequestException(
        `Sensitive route requires prior approval for action "${policy.label}"`,
      );
    }
  }

  private findConnection(callerId: string, id: string) {
    const connection = this.connections.find(
      (item) => item.id === id && item.ownerId === callerId,
    );
    if (!connection) {
      throw new NotFoundException('Connection not found');
    }
    return connection;
  }

  private resolveCatalogItem(payload: CreateSessionPayload) {
    if (payload.appId) {
      return this.catalog.find(
        (item) => item.id.toLowerCase() === payload.appId?.toLowerCase(),
      );
    }

    if (!payload.targetUrl) {
      return null;
    }

    const parsed = new URL(payload.targetUrl);
    const host = parsed.hostname.toLowerCase();

    return (
      this.catalog.find((item) =>
        item.allowedHosts.some((allowedHost) =>
          this.hostMatches(host, allowedHost),
        ),
      ) ?? this.buildDynamicCatalogItem(host)
    );
  }

  private buildLaunchUrls(token: string, appId: string) {
    const hostedLink = new URL(`${this.webBaseUrl}/`);
    hostedLink.searchParams.set('token', token);

    const brokerStartUrl = new URL(
      `${this.apiBaseUrl}/api/sessions/${token}/start`,
    );
    brokerStartUrl.searchParams.set('provider', appId);

    const callbackUrl = new URL(
      `${this.apiBaseUrl}/api/sessions/${token}/callback`,
    );

    return {
      hostedLink: hostedLink.toString(),
      brokerStartUrl: brokerStartUrl.toString(),
      callbackUrl: callbackUrl.toString(),
    };
  }

  private buildLoginHint(catalogItem: AppCatalogItem) {
    return catalogItem.authStrategy === 'official-oauth'
      ? `Continue through ${catalogItem.name}'s official sign-in and return to AnyAuth for consent.`
      : `Use AnyAuth's hosted browser-assisted login flow for ${catalogItem.name}${catalogItem.loginUrl ? ` at ${catalogItem.loginUrl}` : ''}.`;
  }

  private defaultBrokerSteps(catalogItem: AppCatalogItem) {
    if (catalogItem.authStrategy === 'official-oauth') {
      return [
        'Open the provider login page',
        'Complete sign-in',
        'Return to AnyAuth to approve scopes',
      ];
    }

    return [
      'Open the hosted AnyAuth browser session',
      `Sign in on ${catalogItem.name}`,
      'Return to AnyAuth to confirm delegated access',
    ];
  }

  private buildDynamicCatalogItem(host: string) {
    const normalizedHost = host.replace(/^www\./, '');
    const labelSource = normalizedHost.split('.')[0] || 'Any';
    const appName = labelSource.charAt(0).toUpperCase() + labelSource.slice(1);

    return {
      id: normalizedHost,
      name: appName,
      vendor: appName,
      loginFlow: 'browser-fallback' as const,
      authStrategy: 'browser-session' as const,
      logoLabel: appName.slice(0, 2).toUpperCase(),
      description: `Dynamic browser-assisted connection to ${normalizedHost}`,
      allowedHosts: [host, normalizedHost],
      loginUrl: `https://${normalizedHost}/login`,
      browserCaptureMode: 'manual-review' as const,
      brokerSteps: [
        'Open the hosted AnyAuth browser session',
        `Sign in on ${appName}`,
        'Return to AnyAuth to confirm delegated access',
      ],
    };
  }

  private parseAndValidateProxyUrl(rawUrl: string, allowedHosts: string[]) {
    let target: URL;
    try {
      target = new URL(rawUrl);
    } catch {
      throw new BadRequestException('Proxy url must be a valid absolute URL');
    }

    if (!['http:', 'https:'].includes(target.protocol)) {
      throw new BadRequestException('Proxy only supports http and https URLs');
    }

    const host = target.hostname.toLowerCase();
    const isAllowed = allowedHosts.some((allowedHost) =>
      this.hostMatches(host, allowedHost),
    );
    if (!isAllowed) {
      throw new BadRequestException(
        `Host "${host}" is not allowed for this connection`,
      );
    }

    return target;
  }

  private sanitizeProxyHeaders(headers: Record<string, string>) {
    const blockedHeaders = new Set([
      'authorization',
      'cookie',
      'host',
      'origin',
      'referer',
    ]);
    return Object.fromEntries(
      Object.entries(headers).filter(
        ([key]) => !blockedHeaders.has(key.toLowerCase()),
      ),
    );
  }

  private hostMatches(host: string, allowedHost: string) {
    const normalizedAllowedHost = allowedHost
      .toLowerCase()
      .replace(/^\*\./, '');
    return (
      host === normalizedAllowedHost ||
      host.endsWith(`.${normalizedAllowedHost}`)
    );
  }

  private async loadStore() {
    try {
      const raw = await readFile(this.storePath, 'utf-8');
      const parsed = JSON.parse(raw) as BrokerStore;
      this.connections = Array.isArray(parsed.connections)
        ? parsed.connections
        : this.seedConnections;
      this.audit = Array.isArray(parsed.audit) ? parsed.audit : this.seedAudit;
      this.sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
      this.managedAuth = this.secretStore.decryptSecretMap(parsed.managedAuth);
      this.pendingBrowserAuth = this.secretStore.decryptSecretMap(
        parsed.pendingBrowserAuth,
      );
      this.browserJobs = Array.isArray(parsed.browserJobs)
        ? parsed.browserJobs
        : [];
      this.ensureSessionMetadata();
      this.ensureBrowserJobMetadata();
      this.ensureManagedAuthMaterial();
    } catch {
      this.connections = this.seedConnections;
      this.audit = this.seedAudit;
      this.sessions = [];
      this.managedAuth = {};
      this.pendingBrowserAuth = {};
      this.browserJobs = [];
      this.ensureSessionMetadata();
      this.ensureBrowserJobMetadata();
      this.ensureManagedAuthMaterial();
      await this.saveStore();
    }
  }

  private async saveStore() {
    const dir = join(process.cwd(), 'data');
    await mkdir(dir, { recursive: true });
    const payload: BrokerStore = {
      connections: this.connections,
      audit: this.audit,
      sessions: this.sessions,
      managedAuth: this.secretStore.encryptSecretMap(this.managedAuth),
      pendingBrowserAuth: this.secretStore.encryptSecretMap(
        this.pendingBrowserAuth,
      ),
      browserJobs: this.browserJobs,
    };
    await writeFile(this.storePath, JSON.stringify(payload, null, 2), 'utf-8');
  }

  private ensureManagedAuthMaterial() {
    for (const connection of this.connections) {
      this.ensureConnectionMetadata(connection);
      if (this.managedAuth[connection.id]) {
        continue;
      }
      this.managedAuth[connection.id] = this.issueManagedAuth(
        connection.appId,
        connection.loginFlow,
      );
    }
  }

  private ensureConnectionMetadata(connection: Connection) {
    if (
      connection.ownerId &&
      connection.authStrategy &&
      connection.loginFlow &&
      connection.allowedHosts?.length
    ) {
      connection.approvalGrants = connection.approvalGrants ?? [];
      return;
    }

    const catalogItem = this.catalog.find(
      (item) => item.id === connection.appId,
    );
    connection.ownerId = connection.ownerId ?? 'local-dev';
    connection.authStrategy =
      connection.authStrategy ?? catalogItem?.authStrategy ?? 'browser-session';
    connection.loginFlow =
      connection.loginFlow ?? catalogItem?.loginFlow ?? 'browser-fallback';
    connection.allowedHosts = connection.allowedHosts?.length
      ? connection.allowedHosts
      : (catalogItem?.allowedHosts ?? [connection.appId]);
    connection.approvalGrants = connection.approvalGrants ?? [];
  }

  private ensureSessionMetadata() {
    for (const session of this.sessions) {
      session.ownerId = session.ownerId ?? 'local-dev';
      session.workerPoolId =
        session.workerPoolId ?? `tenant:${session.ownerId}`;
      session.expiresAt =
        session.expiresAt ??
        new Date(
          new Date(session.createdAt).getTime() + this.getSessionTtlMs(),
        ).toISOString();
    }
  }

  private ensureBrowserJobMetadata() {
    for (const job of this.browserJobs) {
      const session = this.sessions.find(
        (item) => item.token === job.sessionToken,
      );
      job.ownerId = job.ownerId ?? session?.ownerId ?? 'local-dev';
      job.workerPoolId =
        job.workerPoolId ?? session?.workerPoolId ?? `tenant:${job.ownerId}`;
      job.logs = job.logs ?? [];
      job.artifacts = job.artifacts ?? [];
    }
  }

  private assertSessionNotExpired(session: ConnectSession) {
    if (new Date(session.expiresAt).getTime() <= Date.now()) {
      throw new NotFoundException('Connect session not found or expired');
    }
  }

  private getSessionTtlMs() {
    return Number(process.env.ANYAUTH_SESSION_TTL_MS ?? 15 * 60 * 1000);
  }

  private issueManagedAuth(
    appId: string,
    loginFlow: ConnectSession['loginFlow'],
  ) {
    const issuedAt = new Date().toISOString();
    if (loginFlow === 'official') {
      return {
        type: 'bearer' as const,
        accessToken: `anyauth_${appId}_${randomBytes(12).toString('hex')}`,
        refreshToken: `refresh_${appId}_${randomBytes(12).toString('hex')}`,
        revokeUrl: undefined,
        logoutUrl: undefined,
        issuedAt,
      };
    }

    const browserAdapter = getBrowserProviderAdapter(appId);
    const primaryCookieName = browserAdapter.sessionCookieNames[0] ?? 'session';
    return {
      type: 'cookie' as const,
      cookies: [
        `${primaryCookieName}=${randomBytes(12).toString('hex')}`,
        `anyauth_provider=${appId}`,
      ],
      revokeUrl: browserAdapter.revokeUrl,
      logoutUrl: browserAdapter.logoutUrl,
      issuedAt,
    };
  }

  private attachManagedAuth(
    headers: Record<string, string>,
    managedAuth: ManagedAuthMaterial,
  ) {
    const nextHeaders = { ...headers };
    if (managedAuth.type === 'bearer' && managedAuth.accessToken) {
      nextHeaders.authorization = `Bearer ${managedAuth.accessToken}`;
    }
    if (managedAuth.type === 'cookie' && managedAuth.cookies?.length) {
      nextHeaders.cookie = managedAuth.cookies.join('; ');
    }
    return nextHeaders;
  }

  private async performRemoteRevoke(
    managedAuth: ManagedAuthMaterial | undefined,
  ) {
    if (!managedAuth?.revokeUrl && !managedAuth?.logoutUrl) {
      return false;
    }

    const targetUrl = managedAuth.revokeUrl ?? managedAuth.logoutUrl;
    if (!targetUrl) {
      return false;
    }

    try {
      const headers = this.attachManagedAuth({}, managedAuth);
      await fetch(targetUrl, {
        method: 'POST',
        headers,
        redirect: 'manual',
      });
      return true;
    } catch {
      return false;
    }
  }

  private prepareProxyBody(body: unknown) {
    if (body == null) {
      return undefined;
    }
    if (
      typeof body === 'string' ||
      body instanceof URLSearchParams ||
      body instanceof FormData
    ) {
      return body;
    }
    return JSON.stringify(body);
  }

  private async parseProxyResponseBody(response: Response) {
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      const text = await response.text();
      return text ? (JSON.parse(text) as unknown) : null;
    }
    return response.text();
  }
}
