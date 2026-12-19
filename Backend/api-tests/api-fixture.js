import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { registerHooks } from 'node:module';
import express from 'express';
import { expect, test as base } from 'playwright/test';
import { resetData } from './prisma-fixture.js';

export const test = base.extend({
  apiServerUrl: [
    async ({}, use) => {
      process.env.JWT_SECRET = randomUUID();
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;

      // The controllers instantiate Prisma while the route modules load.
      const fixtureUrl = new URL('./prisma-fixture.js', import.meta.url).href;
      const hooks = registerHooks({
        resolve(specifier, context, nextResolve) {
          return nextResolve(
            specifier === '@prisma/client' ? fixtureUrl : specifier,
            context
          );
        },
      });

      const app = express();
      app.use(express.json());
      try {
        const { default: authRoutes } = await import('../routes/apiAuth.js');
        const { default: interviewRoutes } = await import(
          '../routes/apiInterviewExperience.js'
        );
        const { default: progressRoutes } = await import(
          '../routes/apiProgress.js'
        );
        app.use('/auth', authRoutes);
        app.use('/interview', interviewRoutes);
        app.use('/progress', progressRoutes);
      } finally {
        hooks.deregister();
      }

      const server = app.listen(0, '127.0.0.1');
      await once(server, 'listening');
      try {
        await use(`http://127.0.0.1:${server.address().port}`);
      } finally {
        const closed = once(server, 'close');
        server.close();
        await closed;
      }
    },
    { scope: 'worker' },
  ],
  api: async ({ playwright, apiServerUrl }, use) => {
    resetData();
    const api = await playwright.request.newContext({ baseURL: apiServerUrl });
    try {
      await use(api);
    } finally {
      await api.dispose();
    }
  },
});

export const account = {
  full_name: 'Test Candidate',
  email: 'candidate@example.test',
  password: 'Playwright-test-password',
};

export async function signup(api, email = account.email) {
  const response = await api.post('/auth/signup', {
    data: { ...account, email },
  });
  expect(response.status()).toBe(201);
  return response.json();
}

export function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}
