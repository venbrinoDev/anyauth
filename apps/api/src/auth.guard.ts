import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

export type AnyAuthIdentity = {
  id: string;
  kind: 'caller' | 'worker';
  token: string;
  workerPools: string[];
};

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      anyauthIdentity?: AnyAuthIdentity;
    }>();
    const authHeader = request.headers.authorization ?? '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length)
      : '';
    const identity = resolveIdentity(token);

    if (!identity) {
      throw new UnauthorizedException('Missing or invalid API token');
    }

    request.anyauthIdentity = identity;
    return true;
  }
}

function resolveIdentity(token: string): AnyAuthIdentity | null {
  if (!token) {
    return null;
  }

  const configuredClients = process.env.ANYAUTH_API_CLIENTS;
  if (configuredClients) {
    try {
      const parsed = JSON.parse(configuredClients) as Record<
        string,
        | string
        | { token: string; kind?: 'caller' | 'worker'; workerPools?: string[] }
      >;
      for (const [id, value] of Object.entries(parsed)) {
        if (typeof value === 'string' && value === token) {
          return {
            id,
            kind: 'caller',
            token,
            workerPools: [],
          };
        }
        if (typeof value === 'object' && value && value.token === token) {
          return {
            id,
            kind: value.kind ?? 'caller',
            token,
            workerPools: value.workerPools ?? [],
          };
        }
      }
    } catch {
      // Fall through to the default development mapping.
    }
  }

  const expectedToken = process.env.ANYAUTH_API_TOKEN ?? 'dev-local-token';
  if (token === expectedToken) {
    return {
      id: 'local-dev',
      kind: 'caller',
      token,
      workerPools: ['tenant:local-dev'],
    };
  }

  return null;
}
