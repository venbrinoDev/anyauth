export type LoginFlow = 'official' | 'browser-fallback';
export type AuthStrategy = 'official-oauth' | 'browser-session';
export type BrowserCaptureMode =
  | 'cookie-session'
  | 'otp-assisted'
  | 'manual-review';
export type BrowserJobStatus =
  | 'pending'
  | 'in-progress'
  | 'captured'
  | 'failed';
export type BrowserChallengeType = 'otp' | 'captcha' | 'manual-review';
export type PermissionGroup = 'read' | 'write' | 'sensitive';
export type ConnectionStatus = 'active' | 'expired' | 'revoked';
export type SessionStatus =
  | 'pending'
  | 'awaiting-otp'
  | 'awaiting-consent'
  | 'connected'
  | 'cancelled';

export interface AppCatalogItem {
  id: string;
  name: string;
  vendor: string;
  loginFlow: LoginFlow;
  authStrategy: AuthStrategy;
  logoLabel: string;
  description?: string;
  allowedHosts: string[];
  loginUrl?: string;
  browserCaptureMode?: BrowserCaptureMode;
  brokerSteps?: string[];
}

export interface Permission {
  group: PermissionGroup;
  label: string;
  description: string;
  requiresApproval?: boolean;
}

export interface Connection {
  id: string;
  appId: string;
  appName: string;
  ownerId: string;
  authStrategy: AuthStrategy;
  loginFlow: LoginFlow;
  allowedHosts: string[];
  userEmail: string;
  requestedBy: string;
  status: ConnectionStatus;
  sessionType: string;
  lastUsed: string;
  createdAt: string;
  scopes: Permission[];
  approvalGrants?: Array<{
    action: string;
    reason: string;
    expiresAt: string;
    grantedAt: string;
  }>;
}

export interface ConnectSession {
  token: string;
  appId: string;
  appName: string;
  ownerId: string;
  workerPoolId: string;
  appLogoLabel: string;
  appDescription: string;
  authStrategy: AuthStrategy;
  loginFlow: LoginFlow;
  allowedHosts: string[];
  targetUrl?: string;
  loginUrl?: string;
  browserCaptureMode?: BrowserCaptureMode;
  brokerSteps: string[];
  browserSessionId?: string;
  capturedAt?: string;
  requestedBy: string;
  requesterHandle: string;
  status: SessionStatus;
  requiresOtp: boolean;
  connectionId?: string;
  hostedLink: string;
  brokerStartUrl: string;
  callbackUrl: string;
  loginHint: string;
  createdAt: string;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  ownerId: string;
  time: string;
  title: string;
  detail: string;
  severity: 'info' | 'write' | 'sensitive' | 'warning';
}

export interface ConnectPayload {
  appId: string;
  userEmail: string;
  requestedBy: string;
}

export interface CreateSessionPayload {
  appId?: string;
  targetUrl?: string;
  requestedBy: string;
  requesterHandle: string;
  requiresOtp?: boolean;
}

export interface ProxyPayload {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface ProxyResult {
  connectionId: string;
  providerId: string;
  outboundRequest: {
    method: string;
    url: string;
    forwardedHeaders: string[];
  };
  auditId: string;
  upstreamResponse: {
    status: number;
    headers: Record<string, string>;
    body: unknown;
  };
  status: 'completed';
}

export interface SubmitLoginPayload {
  email: string;
  password: string;
  otp?: string;
}

export interface BrowserCapturePayload {
  browserSessionId: string;
  cookies?: string[];
}

export interface BrowserJob {
  id: string;
  sessionToken: string;
  providerId: string;
  ownerId: string;
  workerPoolId: string;
  loginUrl?: string;
  captureMode: BrowserCaptureMode;
  status: BrowserJobStatus;
  startedAt: string;
  updatedAt: string;
  attempts: number;
  claimedBy?: string;
  claimExpiresAt?: string;
  challengeType?: BrowserChallengeType;
  challengeDetectedAt?: string;
  browserSessionId?: string;
  cookies?: string[];
  error?: string;
  logs: string[];
  artifacts: BrowserJobArtifact[];
}

export interface BrowserJobArtifact {
  type: 'screenshot' | 'html-snapshot' | 'log';
  path?: string;
  label: string;
  createdAt: string;
}

const JSON_HEADERS: HeadersInit = {
  'Content-Type': 'application/json',
};
const API_TOKEN = import.meta.env.VITE_ANYAUTH_API_TOKEN ?? 'dev-local-token';
const AUTH_HEADERS: HeadersInit = {
  Authorization: `Bearer ${API_TOKEN}`,
};

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const mergedHeaders: HeadersInit = {
    ...AUTH_HEADERS,
    ...(options.headers ?? {}),
  };
  const response = await fetch(path, {
    ...options,
    headers: mergedHeaders,
  });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

// Public request – no auth header (used by connect flow)
async function publicRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const mergedHeaders: HeadersInit = {
    ...JSON_HEADERS,
    ...(options.headers ?? {}),
  };
  const response = await fetch(path, { ...options, headers: mergedHeaders });
  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  getHealth() {
    return request<{ status: string; service: string; time: string }>(
      '/api/health',
    );
  },
  getApps() {
    return request<AppCatalogItem[]>('/api/apps');
  },
  getConnections() {
    return request<Connection[]>('/api/connections');
  },
  getConnection(id: string) {
    return request<Connection>(`/api/connections/${id}`);
  },
  getAuditLog() {
    return request<AuditEntry[]>('/api/audit');
  },
  connect(payload: ConnectPayload) {
    return request<Connection>('/api/connections/connect', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });
  },
  revoke(id: string) {
    return request<Connection>(`/api/connections/${id}/revoke`, {
      method: 'POST',
    });
  },
  reauthorize(id: string) {
    return request<Connection>(`/api/connections/${id}/reauthorize`, {
      method: 'POST',
    });
  },
  approveRisk(id: string, payload: { action: string; reason: string }) {
    return request<{
      approved: boolean;
      connectionId: string;
      message: string;
    }>(`/api/connections/${id}/approve-risk`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });
  },
  proxyConnection(id: string, payload: ProxyPayload) {
    return request<ProxyResult>(`/api/connections/${id}/proxy`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });
  },

  // Session token flow (public endpoints)
  getSession(token: string) {
    return publicRequest<ConnectSession>(`/api/sessions/${token}`);
  },
  submitLogin(token: string, payload: SubmitLoginPayload) {
    return publicRequest<ConnectSession>(`/api/sessions/${token}/login`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  captureBrowserSession(token: string, payload: BrowserCapturePayload) {
    return publicRequest<ConnectSession>(
      `/api/sessions/${token}/browser-capture`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  createBrowserJob(token: string) {
    return publicRequest<BrowserJob>(`/api/sessions/${token}/browser-jobs`, {
      method: 'POST',
    });
  },
  getBrowserJob(token: string, jobId: string) {
    return publicRequest<BrowserJob>(
      `/api/sessions/${token}/browser-jobs/${jobId}`,
    );
  },
  completeBrowserJob(
    token: string,
    jobId: string,
    payload: BrowserCapturePayload,
  ) {
    return publicRequest<{ session: ConnectSession; job: BrowserJob }>(
      `/api/sessions/${token}/browser-jobs/${jobId}/complete`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
  approveConsent(token: string, email: string) {
    return publicRequest<ConnectSession>(`/api/sessions/${token}/consent`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },
  createSession(payload: CreateSessionPayload) {
    return request<ConnectSession>('/api/sessions', {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(payload),
    });
  },
};
