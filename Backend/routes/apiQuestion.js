import express from 'express';
import {
  addQuestion,
  fetchQuestions,
  updateQuestion,
  deleteQuestion,
} from '../controllers/questionController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { requireAdmin } from '../middleware/adminMiddleware.js';

const router = express.Router();
router.get('/:subtopicId', fetchQuestions);
router.post('/add', authMiddleware, requireAdmin, addQuestion);
router.put('/:questionId', authMiddleware, requireAdmin, updateQuestion);
router.delete('/:questionId', authMiddleware, requireAdmin, deleteQuestion);

export default router;
