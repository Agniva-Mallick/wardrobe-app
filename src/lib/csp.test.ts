import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, withCspHeader } from './csp';

const directives = (policy: string) =>
  new Map(
    policy.split('; ').map((part) => {
      const [name = '', ...values] = part.split(' ');
      return [name, values];
    }),
  );

describe('contentSecurityPolicy', () => {
  const policy = directives(contentSecurityPolicy('https://abcd.supabase.co/'));

  it('allows only our own scripts: no inline code, no other hosts', () => {
    expect(policy.get('script-src')).toEqual(["'self'"]);
    expect(policy.get('default-src')).toEqual(["'self'"]);
    expect(policy.get('object-src')).toEqual(["'none'"]);
  });

  it('lets photos come from Supabase and previews from data:/blob: URLs', () => {
    expect(policy.get('img-src')).toEqual(["'self'", 'data:', 'blob:', 'https://abcd.supabase.co']);
  });

  it('lets the app talk to Supabase (HTTPS + realtime socket) and the weather APIs only', () => {
    expect(policy.get('connect-src')).toEqual([
      "'self'",
      'https://abcd.supabase.co',
      'wss://abcd.supabase.co',
      'https://api.open-meteo.com',
      'https://geocoding-api.open-meteo.com',
      'https://archive-api.open-meteo.com',
    ]);
  });

  it('refuses to be framed', () => {
    expect(policy.get('frame-ancestors')).toEqual(["'none'"]);
  });

  it('uses the local stack as it is (http/ws) for a local build', () => {
    const local = directives(contentSecurityPolicy('http://127.0.0.1:54321'));
    expect(local.get('connect-src')).toContain('http://127.0.0.1:54321');
    expect(local.get('connect-src')).toContain('ws://127.0.0.1:54321');
  });

  it('rejects a value that is not a URL (a broken build setting fails the build)', () => {
    expect(() => contentSecurityPolicy('not a url')).toThrow();
  });
});

describe('withCspHeader', () => {
  const file = [
    '# comment',
    '/*',
    '  X-Frame-Options: DENY',
    '',
    '/assets/*',
    '  Cache-Control: immutable',
  ].join('\n');

  it('adds the policy as the first header of the /* block, keeping the rest', () => {
    expect(withCspHeader(file, "default-src 'self'").split('\n')).toEqual([
      '# comment',
      '/*',
      "  Content-Security-Policy: default-src 'self'",
      '  X-Frame-Options: DENY',
      '',
      '/assets/*',
      '  Cache-Control: immutable',
    ]);
  });

  it('refuses a file without a /* block or with a policy already', () => {
    expect(() => withCspHeader('/assets/*\n  A: b', 'x')).toThrow(/no "\/\*" block/);
    expect(() => withCspHeader(withCspHeader(file, 'x'), 'x')).toThrow(/already/);
  });
});
