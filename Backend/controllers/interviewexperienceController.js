import { PrismaClient } from '@prisma/client';
import { isAdminUser } from '../middleware/adminMiddleware.js';
import { cacheClient } from '../utils/cacheClient.js';

const prisma = new PrismaClient();
export const PUBLIC_INTERVIEW_CACHE_KEY = 'interview:public:v2';

/**
 * Helper: Invalidate interview experience caches
 */
const invalidateInterviewExperienceCache = async () => {
  try {
    await cacheClient.del(PUBLIC_INTERVIEW_CACHE_KEY);
    console.log('Interview experience caches invalidated');
  } catch (e) {
    console.error('Cache invalidation error:', e?.message || e);
  }
};

function editableExperienceFields({
  company_name,
  role,
  linkedin_url,
  github_url,
  content,
  offer_type,
  opportunity_type,
  is_anonymous,
}) {
  return {
    company_name,
    role,
    linkedin_url,
    github_url,
    content,
    offer_type,
    opportunity_type,
    is_anonymous,
  };
}

async function canManageExperiences(userId, ownerId) {
  return userId === ownerId || (await isAdminUser(userId));
}

function toPublicExperience(experience) {
  const response = {
    id: experience.id,
    company_name: experience.company_name,
    content: experience.content,
    is_public: experience.is_public,
    is_anonymous: experience.is_anonymous,
    created_at: experience.created_at,
    role: experience.role,
    opportunity_type: experience.opportunity_type,
    offer_type: experience.offer_type,
    users: {
      full_name: experience.is_anonymous
        ? 'Anonymous'
        : experience.users.full_name,
    },
  };

  if (!experience.is_anonymous) {
    response.linkedin_url = experience.linkedin_url;
    response.github_url = experience.github_url;
  }

  return response;
}

/**
 * ➕ Add Interview Experience
 */
export const addInterviewExperience = async (req, res) => {
  try {
    const experience = await prisma.interview_experiences.create({
      data: {
        ...editableExperienceFields(req.body),
        user_id: req.user.id,
        is_public: false,
      },
      include: {
        users: { select: { full_name: true } },
      },
    });

    // Mask if anonymous
    if (experience.is_anonymous) {
      experience.users.full_name = 'Anonymous';
    }

    res.status(201).json(experience);
  } catch (err) {
    console.error('Error adding experience:', err);
    res.status(500).json({ error: 'Failed to add Interview Experience' });
  }
};

/**
 * 👁️ Fetch a single interview experience by ID
 */
export const fetchExperienceById = async (req, res) => {
  try {
    const { id } = req.params;

    const experience = await prisma.interview_experiences.findUnique({
      where: { id },
      include: {
        users: { select: { full_name: true } },
      },
    });

    if (!experience) {
      return res.status(404).json({ error: 'Experience not found' });
    }

    if (
      !experience.is_public &&
      !(await canManageExperiences(req.user.id, experience.user_id))
    ) {
      return res
        .status(403)
        .json({ error: 'Unauthorized to view this experience' });
    }

    res.set('Cache-Control', 'private, no-store');
    if (experience.is_public) {
      return res.json(toPublicExperience(experience));
    }

    // Mask name if anonymous
    if (experience.is_anonymous) {
      experience.users.full_name = 'Anonymous';
    }

    res.json(experience);
  } catch (err) {
    console.error('Error fetching experience by ID:', err);
    res.status(500).json({ error: 'Failed to fetch experience' });
  }
};

/**
 * 📥 Fetch unpublished interview experiences
 */
export const fetchUnpublishedInterviewExperiences = async (req, res) => {
  try {
    const { id } = req.user;
    if (!id) return res.status(401).json({ error: 'Authentication required' });
    const isAdmin = await isAdminUser(id);

    const whereClause = {
      is_public: false,
      ...(isAdmin ? {} : { user_id: id }),
    };

    const experiences = await prisma.interview_experiences.findMany({
      where: whereClause,
      orderBy: { created_at: 'desc' },
      include: {
        users: { select: { full_name: true } },
      },
    });

    // Mask names for anonymous ones
    experiences.forEach((exp) => {
      if (exp.is_anonymous) exp.users.full_name = 'Anonymous';
    });

    res.set('Cache-Control', 'private, no-store').json(experiences);
  } catch (err) {
    console.error('Error fetching unpublished experiences:', err);
    res.status(500).json({ error: 'Failed to fetch unpublished experiences' });
  }
};

/**
 * ❌ Delete interview experience
 */
export const deleteExperience = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId } = req.user;

    const exp = await prisma.interview_experiences.findUnique({
      where: { id },
    });
    if (!exp) {
      return res.status(404).json({ error: 'Experience not found' });
    }

    if (!(await canManageExperiences(userId, exp.user_id))) {
      return res
        .status(403)
        .json({ error: 'Unauthorized to delete this experience' });
    }

    const deleted = await prisma.interview_experiences.delete({
      where: { id },
    });
    await invalidateInterviewExperienceCache();
    res.json(deleted);
  } catch (err) {
    console.error('Error deleting experience:', err);
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Experience not found' });
    }
    res.status(500).json({ error: 'Failed to delete interview experience' });
  }
};

/**
 * ✏️ Update interview experience
 */
export const updateExperience = async (req, res) => {
  try {
    const { id } = req.params;
    const { id: userId } = req.user;

    const exp = await prisma.interview_experiences.findUnique({
      where: { id },
    });
    if (!exp) {
      return res.status(404).json({ error: 'Experience not found' });
    }

    if (!(await canManageExperiences(userId, exp.user_id))) {
      return res
        .status(403)
        .json({ error: 'Unauthorized to update this experience' });
    }

    if (exp.is_public) {
      return res
        .status(400)
        .json({ error: 'Published experiences cannot be edited' });
    }

    const updated = await prisma.interview_experiences.update({
      // If approval wins the race, the draft edit must no longer apply.
      where: { id, is_public: exp.is_public },
      data: editableExperienceFields(req.body),
      include: { users: { select: { full_name: true } } },
    });

    // Mask if anonymous
    if (updated.is_anonymous) {
      updated.users.full_name = 'Anonymous';
    }

    res.json(updated);
  } catch (err) {
    if (err.code === 'P2025') {
      return res.status(409).json({ error: 'Experience changed before the update' });
    }
    console.error('Error updating experience:', err);
    res.status(500).json({ error: 'Failed to update interview experience' });
  }
};

/**
 * ✅ Approve interview experience
 */
export const approveExperience = async (req, res) => {
  try {
    const { id } = req.params;
    const updatedData = req.body ?? {};

    const payload = {
      ...editableExperienceFields(updatedData),
      content: updatedData.content ?? updatedData.experience ?? undefined,
      is_public: true,
    };

    const updated = await prisma.interview_experiences.update({
      where: { id },
      data: payload,
      include: { users: { select: { full_name: true } } },
    });

    await invalidateInterviewExperienceCache();

    if (updated.is_anonymous) {
      updated.users.full_name = 'Anonymous';
    }

    res.json(updated);
  } catch (err) {
    console.error('Error approving experience:', err);
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Experience not found' });
    }
    res.status(500).json({ error: 'Failed to approve interview experience' });
  }
};

/**
 * 🌍 Fetch all public interview experiences
 */
export const fetchPublicInterviewExperiences = async (req, res) => {
  try {
    const experiences = await prisma.interview_experiences.findMany({
      where: { is_public: true },
      orderBy: { company_name: 'asc' },
      include: { users: { select: { full_name: true } } },
    });

    res.json(experiences.map(toPublicExperience));
  } catch (err) {
    console.error('Error fetching public experiences:', err);
    res
      .status(500)
      .json({ error: 'Failed to fetch public interview experiences' });
  }
};

/**
 *Fetch interview experiences for a specific user
 */
export const fetchUserInterviewExperiences = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!(await canManageExperiences(req.user.id, userId))) {
      return res.status(403).json({ error: 'Unauthorized to view these experiences' });
    }

    const experiences = await prisma.interview_experiences.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      include: {
        users: { select: { full_name: true } },
      },
    });

    experiences.forEach((exp) => {
      if (exp.is_anonymous) exp.users.full_name = 'Anonymous';
    });

    res.set('Cache-Control', 'private, no-store').json(experiences);
  } catch (err) {
    console.error('Error fetching user experiences:', err);
    res.status(500).json({ error: 'Failed to fetch user experiences' });
  }
};
