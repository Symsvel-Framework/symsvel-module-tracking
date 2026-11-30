import { describe, expect, it } from 'vitest';
import { TrackingRoutes } from './tracking-routes';

describe('public tracking route gate', () => {
  it('defaults to the public Front root and no App tracking', () => {
    expect(new TrackingRoutes('front').allows('/', new URL('https://front.example.test/'))).toBe(true);
    expect(new TrackingRoutes('app').allows('/', new URL('https://app.example.test/'))).toBe(false);
    expect(new TrackingRoutes('front', '').allows('/', new URL('https://front.example.test/'))).toBe(false);
  });
  it('requires an explicit audited static path and the exact actual URL', () => {
    const gate = new TrackingRoutes('app', '/,/about,/products');
    expect(gate.allows('/about', new URL('https://app.example.test/about'))).toBe(true);
    for (const path of ['/about?token=secret', '/about#private', '/about/', '/products/42', '/profile']) {
      expect(gate.allows('/about', new URL('https://app.example.test' + path))).toBe(false);
    }
    expect(gate.allows('/products/[id]', new URL('https://app.example.test/products/42'))).toBe(false);
  });
  it('never authorizes external authentication callbacks, even after URL cleanup', () => {
    for (const scope of ['app', 'front'] as const) {
      for (const route of ['/google-login/callback', '/GOOGLE-LOGIN/CALLBACK', '/google-login', '/facebook-login/callback', '/FACEBOOK-LOGIN/CALLBACK', '/facebook-login', '/FACEBOOK-LOGIN', '/facebook-login/private', '/oauth/callback', '/callback']) {
        expect(() => new TrackingRoutes(scope, '/about,' + route)).toThrow();
        const gate = new TrackingRoutes(scope, '/about');
        expect(gate.allows(route, new URL('https://example.test' + route))).toBe(false);
        expect(gate.allows(route, new URL('https://example.test' + route + '?code=fixture&state=fixture'))).toBe(false);
      }
    }
  });
  it('rejects known private and authentication routes and invalid syntax', () => {
    for (const route of ['/login','/dashboard','/account/orders','/reset-password','/products/[id]','//other.example.test','/about?x=1','/profile/edit','/privacy','/cookies','/privacy/requests']) {
      expect(() => new TrackingRoutes('front', route)).toThrow();
    }
  });
});
