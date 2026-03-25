export type PermissionGroup = 'read' | 'write' | 'sensitive';
export type ConnectionStatus = 'active' | 'expired' | 'revoked';
export type SessionStatus =
  | 'pending'
  | 'awaiting-otp'
  | 'awaiting-consent'
  | 'connected'
  | 'cancelled';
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
  approvalGrants?: SensitiveApprovalGrant[];
}

export interface ManagedAuthMaterial {
  type: 'bearer' | 'cookie';
  accessToken?: string;
  refreshToken?: string;
  cookies?: string[];
  revokeUrl?: string;
  logoutUrl?: string;
  issuedAt: string;
}

export interface AuditEntry {
  id: string;
  ownerId: string;
  time: string;
  title: string;
  detail: string;
  severity: 'info' | 'write' | 'sensitive' | 'warning';
}

export interface RiskApprovalRequest {
  action: string;
  reason: string;
}

export interface SensitiveApprovalGrant {
  action: string;
  reason: string;
  expiresAt: string;
  grantedAt: string;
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

export interface BrokerStore {
  connections: Connection[];
  audit: AuditEntry[];
  sessions: ConnectSession[];
  managedAuth: Record<string, EncryptedSecretEnvelope>;
  pendingBrowserAuth: Record<string, EncryptedSecretEnvelope>;
  browserJobs: BrowserJob[];
}

export interface EncryptedSecretEnvelope {
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface ProxyRequest {
  method: string;
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface ProxyResponse {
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
