import { VideoJob } from '../models/VideoJob.js';
import { Clip } from '../models/Clip.js';
import { runPipeline } from '../services/pipeline.service.js';

function parseFormat(value) {
  return value === 'horizontal' ? 'horizontal' : 'vertical'; // default vertical
}

function parseBurnCaptions(value) {
  // Form-data sends booleans as strings ('true'/'false')
  return value === true || value === 'true';
}

export async function createFromYoutube(req, res) {
  const { url, format, burnCaptions } = req.body;
  if (!url) {
    return res.status(400).json({ message: 'url is required' });
  }

  const job = await VideoJob.create({
    userId: req.user.id,
    sourceType: 'youtube',
    sourceUrl: url,
    outputFormat: parseFormat(format),
    burnCaptions: parseBurnCaptions(burnCaptions),
    status: 'queued',
  });

  runPipeline(job._id).catch((err) =>
    console.error('Unexpected pipeline error:', err),
  );

  return res.status(201).json({ jobId: job._id, status: job.status });
}

export async function createFromUpload(req, res) {
  if (!req.file) {
    return res.status(400).json({ message: 'No video file was uploaded' });
  }

  const { format, burnCaptions } = req.body;

  const job = await VideoJob.create({
    userId: req.user.id,
    sourceType: 'upload',
    videoFilePath: req.file.path,
    outputFormat: parseFormat(format),
    burnCaptions: parseBurnCaptions(burnCaptions),
    status: 'queued',
  });

  runPipeline(job._id).catch((err) =>
    console.error('Unexpected pipeline error:', err),
  );

  return res.status(201).json({ jobId: job._id, status: job.status });
}

export async function getJob(req, res) {
  const job = await VideoJob.findOne({ _id: req.params.id, userId: req.user.id });
  if (!job) {
    return res.status(404).json({ message: 'Job not found' });
  }

  const clips = await Clip.find({ videoJobId: job._id }).sort({ score: -1 });

  return res.json({
    id: job._id,
    status: job.status,
    errorMessage: job.errorMessage,
    sourceType: job.sourceType,
    sourceUrl: job.sourceUrl,
    outputFormat: job.outputFormat,
    burnCaptions: job.burnCaptions,
    highlights: job.highlights,
    clips: clips.map((c) => ({
      id: c._id,
      start: c.start,
      end: c.end,
      reason: c.reason,
      score: c.score,
      faceTracked: c.faceTracked,
    })),
    createdAt: job.createdAt,
  });
}

export async function listJobs(req, res) {
  const jobs = await VideoJob.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .select('status sourceType sourceUrl outputFormat createdAt');

  return res.json(jobs);
}
