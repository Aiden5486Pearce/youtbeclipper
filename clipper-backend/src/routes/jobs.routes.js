import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import {
  createFromYoutube,
  createFromUpload,
  getJob,
  listJobs,
} from '../controllers/jobs.controller.js';
import {
  generateVideoSummary,
  getVideoSummary,
} from '../controllers/summary.controller.js'; 

const router = Router();

router.use(requireAuth);

router.post('/youtube', createFromYoutube);
router.post('/upload', upload.single('video'), createFromUpload);
router.get('/:id', getJob);
router.get('/', listJobs);
router.post('/:id/summary', generateVideoSummary);
router.get('/:id/summary', getVideoSummary);
export default router;
