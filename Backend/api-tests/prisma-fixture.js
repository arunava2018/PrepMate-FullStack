import { randomUUID } from 'node:crypto';

const users = new Map();
const experiences = new Map();
const questions = new Map();
const questionProgress = new Map();

export function resetData() {
  users.clear();
  experiences.clear();
  questions.clear();
  questionProgress.clear();
}

export function seedQuestions(subjectId, ...questionIds) {
  for (const id of questionIds) {
    questions.set(id, { id, subject_id: subjectId });
  }
}

function matchesWhere(row, where) {
  return Object.entries(where).every(([field, value]) => row[field] === value);
}

function withAuthor(experience) {
  return {
    ...experience,
    users: { full_name: users.get(experience.user_id).full_name },
  };
}

export class PrismaClient {
  questions = {
    async count({ where }) {
      return [...questions.values()].filter((row) => matchesWhere(row, where))
        .length;
    },
    async findUnique({ where }) {
      return questions.get(where.id) ?? null;
    },
  };

  user_question_progress = {
    async findMany({ where }) {
      return [...questionProgress.values()].filter((row) =>
        matchesWhere(row, where)
      );
    },
    async upsert({ where, update, create }) {
      const { user_id, question_id } = where.user_id_question_id;
      const key = `${user_id}:${question_id}`;
      const existing = questionProgress.get(key);
      const row = existing ? { ...existing, ...update } : { ...create, id: 1n };
      questionProgress.set(key, row);
      return row;
    },
    async updateMany({ where, data }) {
      let count = 0;
      for (const row of questionProgress.values()) {
        if (matchesWhere(row, where)) {
          Object.assign(row, data);
          count++;
        }
      }
      return { count };
    },
  };

  users = {
    async findUnique({ where, select }) {
      const user = where.id
        ? users.get(where.id)
        : [...users.values()].find(({ email }) => email === where.email);
      if (!user) return null;
      if (!select) return { ...user };
      return Object.fromEntries(
        Object.keys(select).map((key) => [key, user[key]])
      );
    },
    async create({ data }) {
      const user = { id: randomUUID(), ...data };
      users.set(user.id, user);
      return { ...user };
    },
  };

  admin_users = { findUnique: async () => null };

  interview_experiences = {
    async create({ data }) {
      const experience = { id: randomUUID(), ...data };
      experiences.set(experience.id, experience);
      return withAuthor(experience);
    },
    async findUnique({ where }) {
      const experience = experiences.get(where.id);
      return experience ? withAuthor(experience) : null;
    },
  };
}
