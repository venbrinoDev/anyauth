import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createServer, type Server } from 'node:http';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { AppModule } from './../src/app.module';

describe('Broker API (e2e)', () => {
  let app: INestApplication<App>;
  let upstreamServer: Server;
  let upstreamBaseUrl = '';
  const token = process.env.ANYAUTH_API_TOKEN ?? 'dev-local-token';
  const storePath = join(process.cwd(), 'data', 'broker-store.json');

  beforeEach(async () => {
    await rm(storePath, { force: true });
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    upstreamServer = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk.toString();
      });
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            method: req.method,
            url: req.url,
            authorization: req.headers.authorization ?? null,
            cookie: req.headers.cookie ?? null,
            body: body ? JSON.parse(body) : null,
          }),
        );
      });
    });
    await new Promise<void>((resolve) => {
      upstreamServer.listen(0, '127.0.0.1', () => {
        const address = upstreamServer.address();
        if (!address || typeof address === 'string') {
          throw new Error('Failed to start upstream test server');
        }
        upstreamBaseUrl = `http://127.0.0.1:${address.port}`;
        resolve();
      });
    });
  });

  afterEach(async () => {
    delete process.env.ANYAUTH_API_CLIENTS;
    await new Promise<void>((resolve, reject) => {
      upstreamServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
    await app.close();
    await rm(storePath, { force: true });
  });

  it('/api/health (GET) is public', () => {
    return request(app.getHttpServer()).get('/api/health').expect(200);
  });

  it('/api/connections (GET) rejects without token', () => {
    return request(app.getHttpServer()).get('/api/connections').expect(401);
  });

  it('/api/connections (GET) works with token', () => {
    return request(app.getHttpServer())
      .get('/api/connections')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('/api/connections/connect (POST) validates payload', () => {
    return request(app.getHttpServer())
      .post('/api/connections/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appId: 'github',
        userEmail: 'not-an-email',
        requestedBy: 'A',
      })
      .expect(400);
  });

  it('creates a dynamic session from targetUrl and proxies with managed auth', async () => {
    const createSessionResponse = await request(app.getHttpServer())
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        targetUrl: `${upstreamBaseUrl}/login`,
        requestedBy: 'CLI Agent',
        requesterHandle: 'cli-agent',
      })
      .expect(201);

    expect(createSessionResponse.body.appId).toBe('127.0.0.1');
    expect(createSessionResponse.body.allowedHosts).toContain('127.0.0.1');
    expect(createSessionResponse.body.requiresOtp).toBe(true);
    expect(createSessionResponse.body.hostedLink).toContain(
      `token=${createSessionResponse.body.token}`,
    );
    expect(createSessionResponse.body.brokerStartUrl).toContain(
      `/api/sessions/${createSessionResponse.body.token}/start`,
    );
    expect(createSessionResponse.body.callbackUrl).toContain(
      `/api/sessions/${createSessionResponse.body.token}/callback`,
    );
    const captureResponse = await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/browser-capture`)
      .send({
        browserSessionId: 'capture_localhost_demo',
        cookies: ['local_session=abc123', 'local_region=lagos'],
      })
      .expect(201);

    expect(captureResponse.body.status).toBe('awaiting-consent');
    expect(captureResponse.body.browserSessionId).toBe(
      'capture_localhost_demo',
    );

    const consentResponse = await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/consent`)
      .send({ email: 'user@example.com' })
      .expect(201);

    await request(app.getHttpServer())
      .post(
        `/api/connections/${consentResponse.body.connectionId}/approve-risk`,
      )
      .set('Authorization', `Bearer ${token}`)
      .send({
        action: 'Generic write access',
        reason: 'User approved write access for this dynamic provider test',
      })
      .expect(201);

    const proxyResponse = await request(app.getHttpServer())
      .post(`/api/connections/${consentResponse.body.connectionId}/proxy`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'POST',
        url: `${upstreamBaseUrl}/api/orders`,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer should-be-ignored',
        },
        body: {
          itemId: 'abc',
        },
      })
      .expect(201);

    expect(proxyResponse.body.status).toBe('completed');
    expect(proxyResponse.body.outboundRequest.forwardedHeaders).toContain(
      'content-type',
    );
    expect(proxyResponse.body.outboundRequest.forwardedHeaders).toContain(
      'cookie',
    );
    expect(proxyResponse.body.upstreamResponse.status).toBe(200);
    expect(proxyResponse.body.upstreamResponse.body.cookie).toContain(
      'local_session=abc123',
    );
    expect(proxyResponse.body.upstreamResponse.body.authorization).toBeNull();
    expect(proxyResponse.body.upstreamResponse.body.body).toEqual({
      itemId: 'abc',
    });
  });

  it('returns browser-provider metadata and broker start redirect for chowdeck', async () => {
    process.env.ANYAUTH_API_CLIENTS = JSON.stringify({
      'local-dev': 'dev-local-token',
      'worker-local': {
        token: 'worker-local-token',
        kind: 'worker',
        workerPools: ['tenant:local-dev'],
      },
    });

    const createSessionResponse = await request(app.getHttpServer())
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appId: 'chowdeck',
        requestedBy: 'CLI Agent',
        requesterHandle: 'cli-agent',
      })
      .expect(201);

    expect(createSessionResponse.body.authStrategy).toBe('browser-session');
    expect(createSessionResponse.body.browserCaptureMode).toBe('otp-assisted');
    expect(createSessionResponse.body.loginUrl).toBe(
      'https://chowdeck.com/login',
    );
    expect(createSessionResponse.body.brokerSteps).toContain(
      'Sign in on Chowdeck and complete OTP if requested',
    );

    const startResponse = await request(app.getHttpServer())
      .get(`/api/sessions/${createSessionResponse.body.token}/start`)
      .redirects(0)
      .expect(302);

    expect(startResponse.headers.location).toBe(
      createSessionResponse.body.hostedLink,
    );

    const jobResponse = await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/browser-jobs`)
      .send({})
      .expect(201);

    expect(jobResponse.body.status).toBe('in-progress');
    expect(jobResponse.body.providerId).toBe('chowdeck');
    expect(jobResponse.body.logs).toContain(
      'Job created by hosted AnyAuth flow',
    );
    expect(jobResponse.body.artifacts).toEqual([]);

    const claimResponse = await request(app.getHttpServer())
      .post('/api/worker/browser-jobs/claim')
      .set('Authorization', 'Bearer worker-local-token')
      .send({
        workerId: 'worker-chowdeck-1',
        note: 'Picking up chowdeck capture',
      })
      .expect(201);

    expect(claimResponse.body.id).toBe(jobResponse.body.id);
    expect(claimResponse.body.claimedBy).toBe('worker-local');
    expect(claimResponse.body.attempts).toBe(1);

    const heartbeatResponse = await request(app.getHttpServer())
      .post(`/api/worker/browser-jobs/${jobResponse.body.id}`)
      .set('Authorization', 'Bearer worker-local-token')
      .send({
        workerId: 'worker-chowdeck-1',
        status: 'in-progress',
        note: 'Waiting for OTP completion',
        challengeType: 'otp',
        artifacts: [
          {
            type: 'screenshot',
            path: 'data/browser-worker/mock-otp.png',
            label: 'otp challenge screenshot',
            createdAt: new Date().toISOString(),
          },
        ],
      })
      .expect(201);

    expect(heartbeatResponse.body.logs.at(-1)).toContain(
      'Waiting for OTP completion',
    );
    expect(heartbeatResponse.body.challengeType).toBe('otp');
    expect(heartbeatResponse.body.artifacts[0].label).toBe(
      'otp challenge screenshot',
    );
    delete process.env.ANYAUTH_API_CLIENTS;

    await request(app.getHttpServer())
      .get(
        `/api/sessions/${createSessionResponse.body.token}/browser-jobs/${jobResponse.body.id}`,
      )
      .expect(200);

    const completionResponse = await request(app.getHttpServer())
      .post(
        `/api/sessions/${createSessionResponse.body.token}/browser-jobs/${jobResponse.body.id}/complete`,
      )
      .send({
        browserSessionId: 'capture_chowdeck_demo',
        cookies: ['chowdeck_session=abc123', 'chowdeck_region=lagos'],
      })
      .expect(201);

    expect(completionResponse.body.job.status).toBe('captured');
    expect(completionResponse.body.session.status).toBe('awaiting-consent');
    expect(completionResponse.body.session.browserSessionId).toBe(
      'capture_chowdeck_demo',
    );

    const consentResponse = await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/consent`)
      .send({ email: 'user@example.com' })
      .expect(201);

    const proxyResponse = await request(app.getHttpServer())
      .post(`/api/connections/${consentResponse.body.connectionId}/proxy`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'POST',
        url: `${upstreamBaseUrl}/api/orders`,
        headers: {
          'content-type': 'application/json',
        },
        body: {
          itemId: 'jollof-rice',
        },
      })
      .expect(400);

    expect(proxyResponse.body.message).toContain('not allowed');
  });

  it('starts and finalizes an official provider redirect flow', async () => {
    const createSessionResponse = await request(app.getHttpServer())
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appId: 'github',
        requestedBy: 'CLI Agent',
        requesterHandle: 'cli-agent',
      })
      .expect(201);

    expect(createSessionResponse.body.requiresOtp).toBe(false);
    expect(createSessionResponse.body.loginHint).toContain('official sign-in');

    const startResponse = await request(app.getHttpServer())
      .get(`/api/sessions/${createSessionResponse.body.token}/start`)
      .redirects(0)
      .expect(302);

    expect(startResponse.headers.location).toContain(
      `/api/sessions/${createSessionResponse.body.token}/callback?code=mock_code_github_${createSessionResponse.body.token}`,
    );

    const callbackResponse = await request(app.getHttpServer())
      .get(`/api/sessions/${createSessionResponse.body.token}/callback`)
      .query({
        code: `mock_code_github_${createSessionResponse.body.token}`,
        state: createSessionResponse.body.token,
      })
      .redirects(0)
      .expect(302);

    expect(callbackResponse.headers.location).toContain(
      `token=${createSessionResponse.body.token}`,
    );
    expect(callbackResponse.headers.location).toContain('view=consent');

    const sessionResponse = await request(app.getHttpServer())
      .get(`/api/sessions/${createSessionResponse.body.token}`)
      .expect(200);

    expect(sessionResponse.body.status).toBe('awaiting-consent');
  });

  it('blocks proxy routes that are outside the provider policy for chowdeck', async () => {
    const connectionResponse = await request(app.getHttpServer())
      .post('/api/connections/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appId: 'chowdeck',
        userEmail: 'user@example.com',
        requestedBy: 'CLI Agent',
      })
      .expect(201);

    const blockedResponse = await request(app.getHttpServer())
      .post(`/api/connections/${connectionResponse.body.id}/proxy`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'GET',
        url: 'https://api.chowdeck.com/admin/delete-all-orders',
        headers: {
          'content-type': 'application/json',
        },
      })
      .expect(400);

    expect(blockedResponse.body.message).toContain('not allowed');
    expect(blockedResponse.body.message).toContain('chowdeck');
  });

  it('requires approval before sensitive chowdeck proxy actions and allows them after approval', async () => {
    const connectionResponse = await request(app.getHttpServer())
      .post('/api/connections/connect')
      .set('Authorization', `Bearer ${token}`)
      .send({
        appId: 'chowdeck',
        userEmail: 'user@example.com',
        requestedBy: 'CLI Agent',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/connections/${connectionResponse.body.id}/proxy`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'POST',
        url: `${upstreamBaseUrl}/api/orders`,
        headers: {
          'content-type': 'application/json',
        },
        body: {
          itemId: 'suya-bowl',
        },
      })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/connections/${connectionResponse.body.id}/approve-risk`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        action: 'Place or modify orders',
        reason: 'User explicitly approved order placement',
      })
      .expect(201);

    const approvedProxyResponse = await request(app.getHttpServer())
      .post(`/api/connections/${connectionResponse.body.id}/proxy`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        method: 'POST',
        url: 'https://api.chowdeck.com/api/orders',
        headers: {
          'content-type': 'application/json',
        },
        body: {
          itemId: 'suya-bowl',
        },
      })
      .expect(201);

    expect(approvedProxyResponse.body.status).toBe('completed');
    expect(approvedProxyResponse.body.outboundRequest.url).toContain(
      'api.chowdeck.com/api/orders',
    );
  });

  it('persists managed auth encrypted at rest', async () => {
    const createSessionResponse = await request(app.getHttpServer())
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        targetUrl: `${upstreamBaseUrl}/login`,
        requestedBy: 'CLI Agent',
        requesterHandle: 'cli-agent',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/browser-capture`)
      .send({
        browserSessionId: 'capture_encrypted_demo',
        cookies: ['secret_cookie=value123', 'another_cookie=value456'],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/sessions/${createSessionResponse.body.token}/consent`)
      .send({ email: 'user@example.com' })
      .expect(201);

    const storeContents = await readFile(storePath, 'utf-8');
    expect(storeContents).toContain('"ciphertext"');
    expect(storeContents).toContain('"authTag"');
    expect(storeContents).not.toContain('secret_cookie=value123');
    expect(storeContents).not.toContain('another_cookie=value456');
  });

  it('isolates connections by caller identity', async () => {
    process.env.ANYAUTH_API_CLIENTS = JSON.stringify({
      'tenant-a': 'token-a',
      'tenant-b': 'token-b',
    });

    const tenantAConnection = await request(app.getHttpServer())
      .post('/api/connections/connect')
      .set('Authorization', 'Bearer token-a')
      .send({
        appId: 'chowdeck',
        userEmail: 'tenant-a@example.com',
        requestedBy: 'Tenant A Agent',
      })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/connections/${tenantAConnection.body.id}`)
      .set('Authorization', 'Bearer token-b')
      .expect(404);

    const tenantBConnections = await request(app.getHttpServer())
      .get('/api/connections')
      .set('Authorization', 'Bearer token-b')
      .expect(200);

    expect(tenantBConnections.body).toEqual([]);
  });

  it('expires hosted sessions after the configured ttl', async () => {
    process.env.ANYAUTH_SESSION_TTL_MS = '1';
    try {
      const sessionResponse = await request(app.getHttpServer())
        .post('/api/sessions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          appId: 'chowdeck',
          requestedBy: 'CLI Agent',
          requesterHandle: 'cli-agent',
        })
        .expect(201);

      await new Promise((resolve) => setTimeout(resolve, 5));

      await request(app.getHttpServer())
        .get(`/api/sessions/${sessionResponse.body.token}`)
        .expect(404);
    } finally {
      delete process.env.ANYAUTH_SESSION_TTL_MS;
    }
  });

  it('restricts worker job claims to authorized worker pools', async () => {
    process.env.ANYAUTH_API_CLIENTS = JSON.stringify({
      'tenant-a': { token: 'token-a', kind: 'caller' },
      'worker-a': {
        token: 'worker-token-a',
        kind: 'worker',
        workerPools: ['tenant:tenant-a'],
      },
      'worker-b': {
        token: 'worker-token-b',
        kind: 'worker',
        workerPools: ['tenant:tenant-b'],
      },
    });
    try {
      const sessionResponse = await request(app.getHttpServer())
        .post('/api/sessions')
        .set('Authorization', 'Bearer token-a')
        .send({
          appId: 'chowdeck',
          requestedBy: 'Tenant A Agent',
          requesterHandle: 'tenant-a-agent',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post(`/api/sessions/${sessionResponse.body.token}/browser-jobs`)
        .send({})
        .expect(201);

      const unauthorizedClaim = await request(app.getHttpServer())
        .post('/api/worker/browser-jobs/claim')
        .set('Authorization', 'Bearer worker-token-b')
        .send({
          workerId: 'worker-b-process',
        })
        .expect(201);

      expect(unauthorizedClaim.body.id).toBeUndefined();

      const authorizedClaim = await request(app.getHttpServer())
        .post('/api/worker/browser-jobs/claim')
        .set('Authorization', 'Bearer worker-token-a')
        .send({
          workerId: 'worker-a-process',
        })
        .expect(201);

      expect(authorizedClaim.body.workerPoolId).toBe('tenant:tenant-a');
      expect(authorizedClaim.body.ownerId).toBe('tenant-a');
    } finally {
      delete process.env.ANYAUTH_API_CLIENTS;
    }
  });
});
