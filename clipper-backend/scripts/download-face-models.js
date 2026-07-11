import fs from 'fs';
import path from 'path';
import https from 'https';

const MODEL_DIR = path.resolve('models');

const FILES = [
  {
    url: 'https://raw.githubusercontent.com/vladmandic/face-api/master/model/tiny_face_detector_model-weights_manifest.json',
    filename: 'tiny_face_detector_model-weights_manifest.json',
  },
  {
    url: 'https://raw.githubusercontent.com/vladmandic/face-api/master/model/tiny_face_detector_model.bin',
    filename: 'tiny_face_detector_model.bin',
  },
];

function download(url, destPath) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode !== 200) {
          reject(new Error(`Failed to download ${url}: HTTP ${res.statusCode}`));
          return;
        }
        const file = fs.createWriteStream(destPath);
        res.pipe(file);
        file.on('finish', () => file.close(resolve));
      })
      .on('error', reject);
  });
}

async function main() {
  fs.mkdirSync(MODEL_DIR, { recursive: true });

  for (const { url, filename } of FILES) {
    const destPath = path.join(MODEL_DIR, filename);
    console.log(`Downloading ${filename}...`);
    await download(url, destPath);
    console.log(`  -> saved to ${destPath}`);
  }

  console.log('Done. Face tracking model is ready.');
}

main().catch((err) => {
  console.error('Model download failed:', err.message);
  process.exit(1);
});
