import 'dotenv/config';

export interface ApiEnvironment {
  databaseUrl: string;
  authSecret: string;
  authUrl: string;
  frontendUrl: string;
  host: string;
  port: number;
  isProduction: boolean;
}

function isOrigin(value: string | undefined): value is string {
  if (!value) return false;

  try {
    const url = new URL(value);
    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.origin === value &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

export function validateEnvironment(
  values: NodeJS.ProcessEnv = process.env,
): ApiEnvironment {
  const problems: string[] = [];
  const databaseUrl = values.DATABASE_URL;
  const authSecret = values.BETTER_AUTH_SECRET;
  const authUrl = values.BETTER_AUTH_URL;
  const frontendUrl = values.FRONTEND_URL;
  const host = values.API_HOST || '127.0.0.1';
  const rawPort = values.PORT || '3001';
  const port = Number(rawPort);
  const isProduction = values.NODE_ENV === 'production';

  if (!databaseUrl) {
    problems.push('DATABASE_URL is required.');
  } else {
    try {
      const parsed = new URL(databaseUrl);
      if (
        !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
        !parsed.hostname ||
        parsed.pathname.length < 2
      ) {
        problems.push('DATABASE_URL must be a PostgreSQL connection URL.');
      } else if (
        isProduction &&
        !['require', 'verify-ca', 'verify-full'].includes(
          parsed.searchParams.get('sslmode') || '',
        )
      ) {
        problems.push('Production DATABASE_URL must require TLS with sslmode=require or stronger.');
      }
    } catch {
      problems.push('DATABASE_URL must be a valid PostgreSQL connection URL.');
    }
  }

  if (!authSecret || authSecret.length < 32) {
    problems.push('BETTER_AUTH_SECRET must contain at least 32 characters.');
  }
  if (!isOrigin(authUrl)) {
    problems.push('BETTER_AUTH_URL must be an HTTP or HTTPS origin without a path.');
  }
  if (!isOrigin(frontendUrl)) {
    problems.push('FRONTEND_URL must be an HTTP or HTTPS origin without a path.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    problems.push('PORT must be an integer between 1 and 65535.');
  }
  if (isProduction) {
    if (authUrl && !authUrl.startsWith('https://')) {
      problems.push('Production BETTER_AUTH_URL must use HTTPS.');
    }
    if (frontendUrl && !frontendUrl.startsWith('https://')) {
      problems.push('Production FRONTEND_URL must use HTTPS.');
    }
    if (host !== '127.0.0.1' && host !== '::1') {
      problems.push('Production API_HOST must be a loopback address behind the local HTTPS reverse proxy.');
    }
  }

  if (problems.length > 0) {
    throw new Error(`Invalid PChat API environment: ${problems.join(' ')}`);
  }

  return {
    databaseUrl: databaseUrl!,
    authSecret: authSecret!,
    authUrl: authUrl!,
    frontendUrl: frontendUrl!,
    host,
    port,
    isProduction,
  };
}
