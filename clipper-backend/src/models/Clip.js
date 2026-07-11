import mongoose from 'mongoose';

const clipSchema = new mongoose.Schema(
  {
    videoJobId: { type: mongoose.Schema.Types.ObjectId, ref: 'VideoJob', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    start: { type: Number, required: true },
    end: { type: Number, required: true },
    reason: { type: String },
    score: { type: Number },

    filePath: { type: String, required: true }, // local path under /storage/clips
    faceTracked: { type: Boolean, default: false }, // true if dynamic crop was used, false if static center-crop fallback
  },
  { timestamps: true },
);

export const Clip = mongoose.model('Clip', clipSchema);
