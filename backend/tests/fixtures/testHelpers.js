import './initTestEnv.js';
import http from 'node:http';
import { createApp } from '../../src/app.js';
import { emailClient } from '../../src/integrations/emailClient.js';
import { _clearTestTelemetrySink } from '../../src/jobs/outboxWorker.js';
import { createAuthRateLimiter } from '../../src/middlewares/rateLimiters.js';
import { memoryDb } from '../../src/repositories/memoryStore.js';
import { seedPilotData } from '../../src/scripts/seedData.js';

export async function startTestServer() {
  process.env.NODE_ENV = 'test';
  process.env.DB_DRIVER = 'memory';

  memoryDb.reset();
  emailClient._clearTestSentEmails();
  _clearTestTelemetrySink();
  await seedPilotData();

  const app = createApp({ authLimiter: createAuthRateLimiter(1000) });
  const server = http.createServer(app);

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  return {
    baseUrl,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export class CookieClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = '';
  }

  _extractCookies(res) {
    const setCookieHeaders =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];

    for (const raw of setCookieHeaders) {
      const [pair] = raw.split(';');
      const eqIdx = pair.indexOf('=');
      if (eqIdx > 0) {
        const name = pair.slice(0, eqIdx).trim();
        const value = pair.slice(eqIdx + 1).trim();
        if (value === '') {
          this.cookies.delete(name);
        } else {
          this.cookies.set(name, value);
        }
      }
    }
  }

  async request(path, { method = 'GET', body, headers = {}, includeCsrf = true } = {}) {
    const cookieHeader = Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');

    const finalHeaders = {
      ...headers,
    };

    if (cookieHeader) {
      finalHeaders.Cookie = cookieHeader;
    }
    if (body !== undefined) {
      finalHeaders['Content-Type'] = 'application/json';
    }
    if (includeCsrf && this.csrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      finalHeaders['X-CSRF-Token'] = this.csrfToken;
    }

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    this._extractCookies(res);
    const json = await res.json();
    if (json?.data?.csrfToken) {
      this.csrfToken = json.data.csrfToken;
    }
    return { status: res.status, headers: res.headers, body: json };
  }

  async login(email, password = 'FarmEase@2026') {
    const res = await this.request('/auth/login', {
      method: 'POST',
      body: { email, password },
      includeCsrf: false,
    });
    return res;
  }
}
