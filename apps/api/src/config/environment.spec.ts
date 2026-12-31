import { validateEnvironment } from './environment';

const baseEnvironment = {
  DATABASE_URL: 'postgresql://pchat:secret@localhost:5432/pchat',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3001',
  FRONTEND_URL: 'http://localhost:3000',
};

describe('validateEnvironment', () => {
  it('accepts local configuration and supplies safe listener defaults', () => {
    expect(validateEnvironment(baseEnvironment)).toMatchObject({
      host: '127.0.0.1',
      port: 3001,
      isProduction: false,
    });
  });

  it('requires each authentication, database, and origin setting', () => {
    expect(() => validateEnvironment({})).toThrow(/DATABASE_URL is required/);
    expect(() => validateEnvironment({ ...baseEnvironment, BETTER_AUTH_SECRET: 'short' }))
      .toThrow(/BETTER_AUTH_SECRET/);
  });

  it('requires HTTPS, TLS to PostgreSQL, and a loopback listener in production', () => {
    expect(() => validateEnvironment({
      ...baseEnvironment,
      NODE_ENV: 'production',
      API_HOST: '0.0.0.0',
    })).toThrow(/sslmode=require.*HTTPS.*loopback/s);

    expect(validateEnvironment({
      ...baseEnvironment,
      NODE_ENV: 'production',
      DATABASE_URL: `${baseEnvironment.DATABASE_URL}?sslmode=require`,
      BETTER_AUTH_URL: 'https://api.example.test',
      FRONTEND_URL: 'https://pchat.example.test',
    })).toMatchObject({ isProduction: true, host: '127.0.0.1' });
  });

  it('rejects non-origin URLs and invalid ports', () => {
    expect(() => validateEnvironment({
      ...baseEnvironment,
      FRONTEND_URL: 'http://localhost:3000/path',
      PORT: '70000',
    })).toThrow(/FRONTEND_URL.*PORT/);
  });
});
