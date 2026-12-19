import { expect } from 'playwright/test';
import { account, bearer, signup, test } from './api-fixture.js';

const experience = {
  company_name: 'Example Company',
  role: 'Software Engineer',
  content: 'The interview included a coding exercise.',
  opportunity_type: 'Full Time',
  offer_type: 'Offer',
  is_anonymous: false,
};

test('signup creates a regular account and omits the password', async ({
  api,
}) => {
  const result = await signup(api);

  expect(result.token).toEqual(expect.any(String));
  expect(result.user).toMatchObject({
    id: expect.any(String),
    email: account.email,
    role: 'user',
    isAdmin: false,
  });
  expect(result.user).not.toHaveProperty('password');
});

test('signup rejects an email that is already registered', async ({ api }) => {
  await signup(api);

  const response = await api.post('/auth/signup', { data: account });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: 'User already exists' });
});

test('login issues a token accepted by the current-user endpoint', async ({
  api,
}) => {
  const { user } = await signup(api);
  const login = await api.post('/auth/login', {
    data: { email: account.email, password: account.password },
  });
  expect(login.status()).toBe(200);
  const session = await login.json();

  const me = await api.get('/auth/me', { headers: bearer(session.token) });

  expect(me.status()).toBe(200);
  expect(await me.json()).toMatchObject({ id: user.id, email: account.email });
});

test('login rejects a wrong password', async ({ api }) => {
  await signup(api);

  const response = await api.post('/auth/login', {
    data: { email: account.email, password: 'wrong-password' },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: 'Invalid credentials' });
});

test('login rejects an email with no account', async ({ api }) => {
  const response = await api.post('/auth/login', {
    data: { email: 'unknown@example.test', password: account.password },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: 'Invalid credentials' });
});

test('the current-user endpoint requires authentication', async ({ api }) => {
  const response = await api.get('/auth/me');

  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ message: 'No token provided' });
});

test('a signed-in user can read their profile but not another user’s', async ({
  api,
}) => {
  const owner = await signup(api);
  const other = await signup(api, 'other@example.test');
  const headers = bearer(owner.token);

  const ownProfile = await api.get(`/auth/user/${owner.user.id}`, { headers });
  expect(ownProfile.status()).toBe(200);
  expect(await ownProfile.json()).toMatchObject({ id: owner.user.id });

  const otherProfile = await api.get(`/auth/user/${other.user.id}`, {
    headers,
  });
  expect(otherProfile.status()).toBe(403);
  expect(await otherProfile.json()).toEqual({ error: 'Forbidden' });
});

test('an interview submission requires authentication', async ({ api }) => {
  const response = await api.post('/interview/add', { data: experience });

  expect(response.status()).toBe(401);
});

test('an interview submission is private and belongs to its author', async ({
  api,
}) => {
  const author = await signup(api);
  const other = await signup(api, 'other@example.test');
  const headers = bearer(author.token);

  const response = await api.post('/interview/add', {
    headers,
    data: experience,
  });
  expect(response.status()).toBe(201);
  const draft = await response.json();
  expect(draft).toMatchObject({
    id: expect.any(String),
    company_name: experience.company_name,
    user_id: author.user.id,
    is_public: false,
  });

  const ownDraft = await api.get(`/interview/${draft.id}`, { headers });
  expect(ownDraft.status()).toBe(200);
  expect(await ownDraft.json()).toMatchObject({
    id: draft.id,
    is_public: false,
  });

  const privateDraft = await api.get(`/interview/${draft.id}`, {
    headers: bearer(other.token),
  });
  expect(privateDraft.status()).toBe(403);
});

test('a regular user cannot approve an interview draft', async ({ api }) => {
  const { token } = await signup(api);
  const headers = bearer(token);
  const submission = await api.post('/interview/add', {
    headers,
    data: experience,
  });
  expect(submission.status()).toBe(201);
  const draft = await submission.json();

  const response = await api.put(`/interview/approve/${draft.id}`, { headers });

  expect(response.status()).toBe(403);
  expect(await response.json()).toEqual({
    error: 'Forbidden: admin access required',
  });
});

test('an anonymous interview draft masks the author name', async ({ api }) => {
  const { token } = await signup(api);
  const headers = bearer(token);
  const response = await api.post('/interview/add', {
    headers,
    data: { ...experience, is_anonymous: true },
  });

  expect(response.status()).toBe(201);
  const draft = await response.json();
  expect(draft).toMatchObject({
    is_anonymous: true,
    is_public: false,
    users: { full_name: 'Anonymous' },
  });

  const saved = await api.get(`/interview/${draft.id}`, { headers });
  expect(saved.status()).toBe(200);
  expect(await saved.json()).toMatchObject({
    users: { full_name: 'Anonymous' },
  });
});
