import { VideoJob } from '../models/VideoJob.js';
import { generateSummary } from '../services/summary.service.js';

/**
 * Generate a summary for a video job on-demand
 * POST /jobs/:id/summary
 */
export async function generateVideoSummary(req, res) {
  try {
    const job = await VideoJob.findOne({ 
      _id: req.params.id, 
      userId: req.user.id 
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    // Check if we have a transcript
    if (!job.transcriptText || job.transcriptText.trim().length === 0) {
      return res.status(400).json({ 
        message: 'No transcript available. The video may still be processing.' 
      });
    }

    // Check if summary already exists and is recent (optional)
    const now = new Date();
    const oneDayAgo = new Date(now - 24 * 60 * 60 * 1000);
    
    if (job.summary && job.summaryBullets && job.summaryGeneratedAt && job.summaryGeneratedAt > oneDayAgo) {
      // Return cached summary if less than 24 hours old
      return res.json({
        summary: job.summary,
        summaryBullets: job.summaryBullets,
        generatedAt: job.summaryGeneratedAt,
        cached: true,
      });
    }

    // Generate new summary
    const { summary, summaryBullets } = await generateSummary(
      job.transcriptText,
      job.transcriptSegments
    );

    // Save to database
    job.summary = summary;
    job.summaryBullets = summaryBullets;
    job.summaryGeneratedAt = new Date();
    await job.save();

    return res.json({
      summary,
      summaryBullets,
      generatedAt: job.summaryGeneratedAt,
      cached: false,
    });
  } catch (error) {
    console.error('Summary generation error:', error);
    return res.status(500).json({ 
      message: 'Failed to generate summary',
      error: error.message 
    });
  }
}

/**
 * Get a cached summary for a video job
 * GET /jobs/:id/summary
 */
export async function getVideoSummary(req, res) {
  try {
    const job = await VideoJob.findOne({ 
      _id: req.params.id, 
      userId: req.user.id 
    });

    if (!job) {
      return res.status(404).json({ message: 'Job not found' });
    }

    if (!job.summary || !job.summaryBullets) {
      return res.status(404).json({ 
        message: 'No summary found. Generate one using POST /jobs/:id/summary' 
      });
    }

    return res.json({
      summary: job.summary,
      summaryBullets: job.summaryBullets,
      generatedAt: job.summaryGeneratedAt,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}