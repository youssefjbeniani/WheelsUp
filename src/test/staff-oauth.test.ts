import { describe, expect, it } from 'vitest';
import { readOAuthFailure, safeAuthReturnPath } from '@/lib/staffOAuth';

describe('Staff OAuth callbacks', () => {
  const origin = 'http://127.0.0.1:8081';

  it('returns staff to the requested in-app page', () => {
    expect(safeAuthReturnPath('/expenses?month=11#results', origin)).toBe('/expenses?month=11#results');
  });

  it('rejects external destinations and authentication loops', () => {
    for (const path of ['//outside.test', 'https://outside.test', '/\\outside.test', '/a/..//outside.test', '/AUTH/callback/']) {
      expect(safeAuthReturnPath(path, origin)).toBe('/');
    }
  });

  it('handles known failures from either part of the callback URL', () => {
    expect(readOAuthFailure('?error=access_denied', '')).toBe('cancelled');
    expect(readOAuthFailure('', '#error=access_denied&error_code=signup_disabled')).toBe('approval-required');
    expect(readOAuthFailure('', '#error_description=detail')).toBe('failed');
    expect(readOAuthFailure('', '')).toBeNull();
  });
});
