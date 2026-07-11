import fs from 'fs';
import path from 'path';
import sharp from 'sharp'; // Replaces tf.node.decodeImage - no native TFJS bindings needed
import * as tf from '@tensorflow/tfjs';
import '@tensorflow/tfjs-backend-wasm'; // Pure WASM backend - no native compilation required
import * as faceapi from '@vladmandic/face-api/dist/face-api.node-wasm.js';
import { extractSampleFrames, getVideoDimensions } from './ffmpeg.service.js';

const SAMPLE_INTERVAL_SEC = 0.5;
const SMOOTHING_WINDOW = 3;
const MIN_DETECTION_RATE = 0.3;
const MODEL_DIR = path.resolve('models');

let modelLoaded = false;

async function ensureModelLoaded() {
  if (modelLoaded) return;

  await tf.setBackend('wasm');
  await tf.ready();

  await faceapi.nets.tinyFaceDetector.loadFromDisk(MODEL_DIR);
  modelLoaded = true;
}

/**
 * Uses Sharp (native bindings, but with reliable prebuilt binaries for
 * every platform - unlike tfjs-node) to decode the image into a tensor
 * Face-API can process.
 */
async function detectFaceCenterX(framePath) {
  const image = sharp(framePath);

  const { data, info } = await image
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const tensor = tf.tidy(() => {
    const pixels = new Float32Array(data);
    return tf
      .tensor3d(pixels, [info.height, info.width, 4], 'float32')
      .slice([0, 0, 0], [-1, -1, 3]);
  });

  try {
    const detections = await faceapi.detectAllFaces(
      tensor,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }),
    );

    if (!detections || detections.length === 0) return null;

    const largest = detections.reduce((a, b) =>
      a.box.width * a.box.height > b.box.width * b.box.height ? a : b,
    );

    const centerX = largest.box.x + largest.box.width / 2;
    return centerX / info.width;
  } finally {
    tensor.dispose();
  }
}

function fillGaps(positions) {
  const filled = [...positions];
  for (let i = 1; i < filled.length; i++) {
    if (filled[i] === null) filled[i] = filled[i - 1];
  }
  for (let i = filled.length - 2; i >= 0; i--) {
    if (filled[i] === null) filled[i] = filled[i + 1];
  }
  return filled;
}

function smooth(values, windowSize) {
  return values.map((_, i) => {
    const start = Math.max(0, i - Math.floor(windowSize / 2));
    const end = Math.min(values.length, i + Math.ceil(windowSize / 2));
    const window = values.slice(start, end);
    return window.reduce((sum, v) => sum + v, 0) / window.length;
  });
}

export async function buildFaceTrackingPlan(videoPath, start, end, cropWidth, workDir) {
  await ensureModelLoaded();

  const framesDir = path.join(workDir, 'frames');
  const frames = await extractSampleFrames(videoPath, start, end, SAMPLE_INTERVAL_SEC, framesDir);
  const { width: videoWidth } = await getVideoDimensions(videoPath);

  const rawPositions = [];
  for (const frame of frames) {
    const centerXNormalized = await detectFaceCenterX(frame.path);
    rawPositions.push(centerXNormalized);
  }

  fs.rmSync(framesDir, { recursive: true, force: true });

  const detectedCount = rawPositions.filter((p) => p !== null).length;
  const detectionRate = frames.length > 0 ? detectedCount / frames.length : 0;

  if (detectionRate < MIN_DETECTION_RATE) return null;

  const filled = fillGaps(rawPositions);
  const smoothed = smooth(filled, SMOOTHING_WINDOW);

  const keyframes = smoothed.map((centerXNormalized, i) => {
    const rawX = centerXNormalized * videoWidth - cropWidth / 2;
    const clampedX = Math.max(0, Math.min(videoWidth - cropWidth, rawX));
    return { time: frames[i].time, x: Math.round(clampedX) };
  });

  const commandsPath = path.join(workDir, 'crop-commands.txt');
  const lines = keyframes.map((k) => `${k.time.toFixed(2)} crop@0 x ${k.x};`);
  fs.writeFileSync(commandsPath, lines.join('\n'));

  return commandsPath;
}
