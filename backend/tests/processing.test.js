const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const os = require('os');

const { runFfmpegCommand, getAvailableCapabilities } = require('../src/services/video/ffmpeg.service');
const { validateVideoFile, generateVideoThumbnail } = require('../src/services/video/video-validation.service');
const { extractOriginalAudio, muteVideo, recombineVideoAudio } = require('../src/services/audio/audio-extraction.service');
const { reduceBackgroundNoise } = require('../src/services/audio/noise-reduction.service');
const { getVocalSeparationStatus, separateVocals } = require('../src/services/audio/vocal-separation.service');
const { extractRawFrames } = require('../src/services/frames/frame-extraction.service');
const { exportExtractedFrames } = require('../src/services/frames/frame-export.service');
const { createZipArchiveFile } = require('../src/services/archive/zip.service');

const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vps-test-'));
const sampleVideo = path.join(testRoot, 'sample.mp4');

test.before(async () => {
  // Generate a 2-second synthetic MP4 with video + sine audio
  await runFfmpegCommand((cmd) => {
    cmd
      .input('testsrc=duration=2:size=320x240:rate=25')
      .inputFormat('lavfi')
      .input('sine=frequency=440:duration=2')
      .inputFormat('lavfi')
      .outputOptions(['-c:v libx264', '-pix_fmt yuv420p', '-c:a aac', '-shortest'])
      .output(sampleVideo);
  });
});

test.after(async () => {
  await fs.promises.rm(testRoot, { recursive: true, force: true });
});

test('FFmpeg capabilities report supported formats', async () => {
  const caps = await getAvailableCapabilities();
  assert.ok(caps.videoFormats.includes('mp4'));
  assert.ok(caps.audioFormats.includes('mp3'));
  assert.ok(caps.imageFormats.includes('webp'));
});

test('FFprobe validates synthetic video and generates thumbnail', async () => {
  const stat = await fs.promises.stat(sampleVideo);
  const meta = await validateVideoFile(sampleVideo, stat.size);
  assert.equal(meta.hasVideo, true);
  assert.equal(meta.hasAudio, true);
  assert.ok(meta.duration >= 1.5);
  assert.equal(meta.resolution.width, 320);

  const thumbPath = await generateVideoThumbnail(sampleVideo, meta.duration);
  assert.ok(fs.existsSync(thumbPath));
  await fs.promises.unlink(thumbPath).catch(() => {});
});

test('Audio extraction, noise reduction, mute, and recombine pipeline', async () => {
  const wavPath = path.join(testRoot, 'extracted.wav');
  await extractOriginalAudio(sampleVideo, wavPath, { format: 'wav', duration: 2 });
  assert.ok(fs.existsSync(wavPath));

  const denoisedPath = path.join(testRoot, 'denoised.wav');
  await reduceBackgroundNoise(wavPath, denoisedPath, { intensity: 'medium', format: 'wav', duration: 2 });
  assert.ok(fs.existsSync(denoisedPath));

  const recombinedPath = path.join(testRoot, 'recombined.mp4');
  await recombineVideoAudio(sampleVideo, denoisedPath, recombinedPath, {
    outputVideoFormat: 'mp4',
    preserveQuality: true,
    duration: 2,
  });
  assert.ok(fs.existsSync(recombinedPath));

  const mutedPath = path.join(testRoot, 'muted.mp4');
  await muteVideo(sampleVideo, mutedPath, { outputVideoFormat: 'mp4', duration: 2 });
  const mutedMeta = await validateVideoFile(mutedPath, (await fs.promises.stat(mutedPath)).size);
  assert.equal(mutedMeta.hasAudio, false);
});

test('Local DSP vocal separation produces vocals and instrumental stems', async () => {
  const status = getVocalSeparationStatus();
  assert.equal(status.available, true);
  assert.equal(status.provider, 'local_dsp');

  const stemsDir = path.join(testRoot, 'stems');
  await fs.promises.mkdir(stemsDir, { recursive: true });
  const { vocalsPath, instrumentalPath } = await separateVocals(
    path.join(testRoot, 'extracted.wav'),
    stemsDir
  );
  assert.ok(fs.existsSync(vocalsPath));
  assert.ok(fs.existsSync(instrumentalPath));
  assert.ok((await fs.promises.stat(vocalsPath)).size > 0);
  assert.ok((await fs.promises.stat(instrumentalPath)).size > 0);
});

test('Frame extraction, Sharp compression, and streaming ZIP archive', async () => {
  const rawDir = path.join(testRoot, 'raw_frames');
  const outDir = path.join(testRoot, 'out_frames');

  const rawFrames = await extractRawFrames(sampleVideo, rawDir, {
    mode: 'interval',
    intervalSeconds: 1,
    videoDuration: 2,
  });
  assert.ok(rawFrames.length >= 2);

  const exported = await exportExtractedFrames(rawFrames, outDir, {
    imageFormat: 'webp',
    quality: 80,
    resolutionPreset: 'original',
    compress: true,
    filenamePrefix: 'testframe',
  });
  assert.equal(exported.length, rawFrames.length);
  assert.ok(fs.existsSync(exported[0].filePath));

  const zipPath = path.join(testRoot, 'frames.zip');
  const zipRes = await createZipArchiveFile(
    exported.map((e) => ({ ...e, category: 'frame_image' })),
    zipPath,
    { compressionLevel: 6 }
  );
  assert.ok(fs.existsSync(zipPath));
  assert.ok(zipRes.fileSize > 0);
});
