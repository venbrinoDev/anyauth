import type { BrowserChallengeType } from './broker.types';

export interface BrowserProviderAdapter {
  providerId: string;
  loginUrl?: string;
  allowedDomains: string[];
  revokeUrl?: string;
  logoutUrl?: string;
  allowedRequestPatterns: Array<{
    methods: string[];
    pattern: RegExp;
    risk: 'read' | 'write' | 'sensitive';
    label: string;
  }>;
  successUrlPatterns: RegExp[];
  successSelectors: string[];
  postLoginSelectors: string[];
  challengeSelectors: Record<BrowserChallengeType, string[]>;
  cookieDomainHints: string[];
  sessionCookieNames: string[];
  storageKeyHints: string[];
  loginSettledTimeoutMs: number;
}

const adapters: Record<string, BrowserProviderAdapter> = {
  chowdeck: {
    providerId: 'chowdeck',
    loginUrl: 'https://chowdeck.com/login',
    allowedDomains: ['chowdeck.com', 'www.chowdeck.com', 'api.chowdeck.com'],
    revokeUrl: 'https://api.chowdeck.com/api/logout',
    logoutUrl: 'https://chowdeck.com/logout',
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(account|me|user|profile|orders)/i,
        risk: 'read',
        label: 'Read account and orders',
      },
      {
        methods: ['POST', 'PATCH'],
        pattern: /^\/(api\/)?(cart|checkout|orders)/i,
        risk: 'sensitive',
        label: 'Place or modify orders',
      },
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(restaurants|menu|vendors)/i,
        risk: 'read',
        label: 'Browse restaurants and menus',
      },
    ],
    successUrlPatterns: [
      /chowdeck\.com\/(account|orders|checkout|restaurants)/i,
    ],
    successSelectors: [
      '[data-testid="profile-menu"]',
      '[data-testid="address-card"]',
      'button[aria-label*="account" i]',
    ],
    postLoginSelectors: [
      'input[name="otp"]',
      'input[autocomplete="one-time-code"]',
    ],
    challengeSelectors: {
      otp: ['input[name="otp"]', 'input[autocomplete="one-time-code"]'],
      captcha: ['iframe[src*="captcha"]', '[data-sitekey]'],
      'manual-review': ['button[type="submit"]'],
    },
    cookieDomainHints: ['chowdeck.com'],
    sessionCookieNames: ['session', 'auth', 'token'],
    storageKeyHints: ['auth', 'user', 'session', 'chowdeck'],
    loginSettledTimeoutMs: 120000,
  },
  ebay: {
    providerId: 'ebay',
    loginUrl: 'https://signin.ebay.com/',
    allowedDomains: ['ebay.com', 'www.ebay.com', 'signin.ebay.com'],
    revokeUrl: 'https://signin.ebay.com/ws/eBayISAPI.dll?SignIn',
    logoutUrl: 'https://signin.ebay.com/ws/eBayISAPI.dll?SignIn&lgout=1',
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(mys|myb|purchasehistory|orders|cart)/i,
        risk: 'read',
        label: 'Read purchase and cart data',
      },
      {
        methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
        pattern: /^\/(api\/)?(cart|checkout|bidding|purchase)/i,
        risk: 'sensitive',
        label: 'Checkout or bidding actions',
      },
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(itm|sch|search)/i,
        risk: 'read',
        label: 'Browse listings',
      },
    ],
    successUrlPatterns: [
      /ebay\.com\/(mys|myb|b\/PurchaseHistory)/i,
      /www\.ebay\.com\/$/i,
    ],
    successSelectors: [
      '#gh-ug',
      'a[title*="My eBay"]',
      '[data-test-id="x-accounts-menu"]',
    ],
    postLoginSelectors: ['input#pass', 'input#userid'],
    challengeSelectors: {
      otp: ['input[name="otp"]', 'input#passcode'],
      captcha: ['iframe[src*="captcha"]', '#captcha'],
      'manual-review': ['button#sgnBt'],
    },
    cookieDomainHints: ['ebay.com'],
    sessionCookieNames: ['nonsession', 'dp1', 'ebay', 'sess'],
    storageKeyHints: ['ebay', 'userid', 'bullseye'],
    loginSettledTimeoutMs: 120000,
  },
  doordash: {
    providerId: 'doordash',
    loginUrl: 'https://www.doordash.com/consumer/login/',
    allowedDomains: ['doordash.com', 'www.doordash.com', 'api.doordash.com'],
    revokeUrl: 'https://api.doordash.com/consumer/v1/auth/logout',
    logoutUrl: 'https://www.doordash.com/logout/',
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\/(consumer\/v1\/)?(me|orders|stores|search|address)/i,
        risk: 'read',
        label: 'Read profile, stores, and orders',
      },
      {
        methods: ['POST', 'PATCH'],
        pattern: /^\/(consumer\/v1\/)?(cart|checkout|orders)/i,
        risk: 'sensitive',
        label: 'Place or modify orders',
      },
    ],
    successUrlPatterns: [/doordash\.com\/(consumer\/home|orders|store)/i],
    successSelectors: [
      '[data-anchor-id="AccountMenu"]',
      '[data-testid="order-cart-button"]',
    ],
    postLoginSelectors: [
      'input[autocomplete="one-time-code"]',
      'input[name="code"]',
    ],
    challengeSelectors: {
      otp: ['input[autocomplete="one-time-code"]', 'input[name="code"]'],
      captcha: ['iframe[src*="captcha"]', '[data-testid="captcha-container"]'],
      'manual-review': ['button[type="submit"]'],
    },
    cookieDomainHints: ['doordash.com'],
    sessionCookieNames: ['session', 'auth', 'dd_session'],
    storageKeyHints: ['doordash', 'consumer', 'session'],
    loginSettledTimeoutMs: 120000,
  },
  ubereats: {
    providerId: 'ubereats',
    loginUrl: 'https://www.ubereats.com/login-redirect/',
    allowedDomains: ['ubereats.com', 'www.ubereats.com', 'auth.uber.com'],
    revokeUrl: 'https://auth.uber.com/logout',
    logoutUrl: 'https://www.ubereats.com/logout',
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(orders|stores|feed|me|addresses)/i,
        risk: 'read',
        label: 'Read feed, profile, and orders',
      },
      {
        methods: ['POST', 'PATCH'],
        pattern: /^\/(api\/)?(cart|checkout|orders)/i,
        risk: 'sensitive',
        label: 'Place or modify orders',
      },
    ],
    successUrlPatterns: [
      /ubereats\.com\/[A-Za-z-]+\/?/i,
      /ubereats\.com\/orders/i,
    ],
    successSelectors: ['a[href*="orders"]', '[data-testid="account-link"]'],
    postLoginSelectors: [
      'input#PHONE_NUMBER_or_EMAIL_ADDRESS',
      'input#forward-button',
    ],
    challengeSelectors: {
      otp: ['input#PHONE_NUMBER_or_EMAIL_ADDRESS', 'input[name="code"]'],
      captcha: ['iframe[src*="captcha"]', 'iframe[title*="challenge"]'],
      'manual-review': ['button[type="submit"]'],
    },
    cookieDomainHints: ['ubereats.com', 'uber.com'],
    sessionCookieNames: ['session', 'sid', 'uber'],
    storageKeyHints: ['uber', 'eats', 'session'],
    loginSettledTimeoutMs: 120000,
  },
  glovo: {
    providerId: 'glovo',
    loginUrl: 'https://glovoapp.com/ng/en/login/',
    allowedDomains: ['glovoapp.com', 'glovoapp.com.ng', 'api.glovoapp.com'],
    revokeUrl: 'https://api.glovoapp.com/logout',
    logoutUrl: 'https://glovoapp.com/logout',
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\/(api\/)?(profile|orders|addresses|stores|search)/i,
        risk: 'read',
        label: 'Read profile and orders',
      },
      {
        methods: ['POST', 'PATCH'],
        pattern: /^\/(api\/)?(cart|checkout|orders)/i,
        risk: 'sensitive',
        label: 'Place or modify orders',
      },
    ],
    successUrlPatterns: [
      /glovoapp\.com\/[a-z]{2}\/(en|ng)\/?/i,
      /glovoapp\.com\/profile/i,
    ],
    successSelectors: ['[data-test-id="profile-button"]', 'a[href*="profile"]'],
    postLoginSelectors: ['input[type="tel"]', 'input[name="verificationCode"]'],
    challengeSelectors: {
      otp: ['input[name="verificationCode"]', 'input[type="tel"]'],
      captcha: ['iframe[src*="captcha"]', '[data-sitekey]'],
      'manual-review': ['button[type="submit"]'],
    },
    cookieDomainHints: ['glovoapp.com'],
    sessionCookieNames: ['glovo', 'session', 'auth'],
    storageKeyHints: ['glovo', 'session', 'user'],
    loginSettledTimeoutMs: 120000,
  },
};

export function getBrowserProviderAdapter(
  providerId: string,
  fallbackLoginUrl?: string,
): BrowserProviderAdapter {
  const adapter = adapters[providerId];
  if (adapter) {
    return adapter;
  }

  const fallbackHost = fallbackLoginUrl
    ? new URL(fallbackLoginUrl).hostname
    : providerId;
  return {
    providerId,
    loginUrl: fallbackLoginUrl,
    allowedDomains: [fallbackHost],
    revokeUrl: fallbackLoginUrl
      ? new URL('/logout', fallbackLoginUrl).toString()
      : undefined,
    logoutUrl: fallbackLoginUrl
      ? new URL('/logout', fallbackLoginUrl).toString()
      : undefined,
    allowedRequestPatterns: [
      {
        methods: ['GET'],
        pattern: /^\//,
        risk: 'read',
        label: 'Generic read access',
      },
      {
        methods: ['POST', 'PUT', 'PATCH', 'DELETE'],
        pattern: /^\//,
        risk: 'sensitive',
        label: 'Generic write access',
      },
    ],
    successUrlPatterns: [],
    successSelectors: [],
    postLoginSelectors: [],
    challengeSelectors: {
      otp: [],
      captcha: [],
      'manual-review': [],
    },
    cookieDomainHints: [fallbackHost.replace(/^www\./, '')],
    sessionCookieNames: ['session', 'auth', 'token'],
    storageKeyHints: ['auth', 'session', 'user'],
    loginSettledTimeoutMs: 120000,
  };
}
