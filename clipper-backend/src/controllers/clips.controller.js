import { Clip } from '../models/Clip.js';

export async function downloadClip(req, res) {
  const clip = await Clip.findOne({ _id: req.params.id, userId: req.user.id });
  if (!clip) {
    return res.status(404).json({ message: 'Clip not found' });
  }

  return res.download(clip.filePath);
}
