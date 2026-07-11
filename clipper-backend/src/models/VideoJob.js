import mongoose from 'mongoose';

const highlightSchema = new mongoose.Schema(
  {
    start: { type: Number, required: true }, // seconds
    end: { type: Number, required: true }, // seconds
    reason: { type: String }, // why the LLM picked this segment
    score: { type: Number }, // 0-10 relative ranking from the LLM
  },
  { _id: false },
);

const transcriptSegmentSchema = new mongoose.Schema(
  {
    start: { type: Number, required: true },
    end: { type: Number, required: true },
    text: { type: String, required: true },
  },
  { _id: false },
);

const wordSchema = new mongoose.Schema(
  {
    word: { type: String, required: true },
    start: { type: Number, required: true },
    end: { type: Number, required: true },
  },
  { _id: false },
);

const videoJobSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    sourceType: { type: String, enum: ['youtube', 'upload'], required: true },
    sourceUrl: { type: String }, // set when sourceType === 'youtube'

    outputFormat: { type: String, enum: ['vertical', 'horizontal'], default: 'vertical' },
    burnCaptions: { type: Boolean, default: false },

    videoFilePath: { type: String }, // local path to the source video once available
    audioFilePath: { type: String }, // local path to extracted audio

    transcriptText: { type: String },
    transcriptSegments: { type: [transcriptSegmentSchema], default: [] },
    transcriptWords: { type: [wordSchema], default: [] }, // used to generate captions per clip

    highlights: { type: [highlightSchema], default: [] },
    summary: {
      type: String,
      default: null,
    },
    summaryBullets: {
      type: [String],
      default: null,
    },
    summaryGeneratedAt: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: [
        'queued',
        'downloading',
        'extracting-audio',
        'transcribing',
        'analyzing',
        'tracking-faces',
        'rendering',
        'done',
        'failed',
      ],
      default: 'queued',
    },
    errorMessage: { type: String },
  },
  { timestamps: true },
);

export const VideoJob = mongoose.model('VideoJob', videoJobSchema);
