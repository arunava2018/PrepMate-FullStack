import { expect } from 'playwright/test';
import { bearer, signup, test } from './api-fixture.js';
import { seedQuestions } from './prisma-fixture.js';

const subjectId = 'subject-1';
const questionId = 'question-1';

async function mark(api, headers, data) {
  const response = await api.post('/progress/mark', { headers, data });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ success: true });
}

test('getting progress requires authentication', async ({ api }) => {
  const response = await api.get(`/progress/user-1/${subjectId}`);

  expect(response.status()).toBe(401);
});

test('the progress read route requires a subject in the URL', async ({
  api,
}) => {
  const { user, token } = await signup(api);
  const response = await api.get(`/progress/${user.id}`, {
    headers: bearer(token),
  });

  expect(response.status()).toBe(404);
});

test('mark rejects a request body without a subject', async ({ api }) => {
  const { user, token } = await signup(api);
  const response = await api.post('/progress/mark', {
    headers: bearer(token),
    data: { userId: user.id, questionId },
  });

  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({
    error: 'userId, subjectId, and questionId are required',
  });
});

test('a signed-in user cannot read or mark another user’s progress', async ({
  api,
}) => {
  seedQuestions(subjectId, questionId);
  const owner = await signup(api);
  const other = await signup(api, 'other@example.test');
  const headers = bearer(other.token);
  const url = `/progress/${owner.user.id}/${subjectId}`;

  const read = await api.get(url, { headers });
  expect(read.status()).toBe(403);
  expect(await read.json()).toEqual({ error: 'Forbidden' });

  const write = await api.post('/progress/mark', {
    headers,
    data: { userId: owner.user.id, subjectId, questionId },
  });
  expect(write.status()).toBe(403);
  expect(await write.json()).toEqual({ error: 'Forbidden' });

  const ownerProgress = await api.get(url, { headers: bearer(owner.token) });
  expect(ownerProgress.status()).toBe(200);
  expect(await ownerProgress.json()).toMatchObject({ completedQ: 0 });
});

test('progress reports zero percent for a subject with no questions', async ({
  api,
}) => {
  const { user, token } = await signup(api);
  const response = await api.get(`/progress/${user.id}/${subjectId}`, {
    headers: bearer(token),
  });

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    completedQ: 0,
    totalQ: 0,
    progress: 0,
    completed_questions: [],
  });
});

test('mark rejects a question from a different subject', async ({ api }) => {
  seedQuestions('another-subject', questionId);
  const { user, token } = await signup(api);
  const response = await api.post('/progress/mark', {
    headers: bearer(token),
    data: { userId: user.id, subjectId, questionId },
  });

  expect(response.status()).toBe(404);
  expect(await response.json()).toEqual({
    error: 'Question not found for this subject',
  });
});

test('mark updates the subject percentage without counting a question twice', async ({
  api,
}) => {
  seedQuestions(
    subjectId,
    questionId,
    'question-2',
    'question-3',
    'question-4'
  );
  seedQuestions('another-subject', 'question-5');
  const { user, token } = await signup(api);
  const headers = bearer(token);
  const data = { userId: user.id, subjectId, questionId };

  await mark(api, headers, data);
  await mark(api, headers, data);
  await mark(api, headers, {
    ...data,
    subjectId: 'another-subject',
    questionId: 'question-5',
  });

  const response = await api.get(`/progress/${user.id}/${subjectId}`, {
    headers,
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    completedQ: 1,
    totalQ: 4,
    progress: 25,
    completed_questions: [questionId],
  });
});

test('unmark clears only the selected question for the signed-in user', async ({
  api,
}) => {
  const secondQuestion = 'question-2';
  seedQuestions(subjectId, questionId, secondQuestion);
  const owner = await signup(api);
  const other = await signup(api, 'other@example.test');
  const headers = bearer(owner.token);
  const otherHeaders = bearer(other.token);
  const data = { userId: owner.user.id, subjectId, questionId };

  await mark(api, headers, data);
  await mark(api, headers, { ...data, questionId: secondQuestion });
  await mark(api, otherHeaders, { ...data, userId: other.user.id });

  const unmark = await api.post('/progress/unmark', { headers, data });
  expect(unmark.status()).toBe(200);
  expect(await unmark.json()).toEqual({ count: 1 });

  const ownerProgress = await api.get(
    `/progress/${owner.user.id}/${subjectId}`,
    { headers }
  );
  expect(ownerProgress.status()).toBe(200);
  expect(await ownerProgress.json()).toMatchObject({
    progress: 50,
    completed_questions: [secondQuestion],
  });

  const otherProgress = await api.get(
    `/progress/${other.user.id}/${subjectId}`,
    { headers: otherHeaders }
  );
  expect(otherProgress.status()).toBe(200);
  expect(await otherProgress.json()).toMatchObject({
    completed_questions: [questionId],
  });
});
