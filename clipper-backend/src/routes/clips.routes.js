import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { downloadClip } from '../controllers/clips.controller.js';

const router = Router();

router.use(requireAuth);
router.get('/:id/download', downloadClip);

export default router;
