const fs = require('fs');
const path = require('path');
const env = require('../../config/env');
const AppError = require('../../utils/AppError');
const { runFfmpegCommand } = require('../video/ffmpeg.service');
const { probeVideo } = require('../video/ffprobe.service');

/**
 * Vocal Separation Provider Adapter.
 * Supports:
 *  - local_dsp: Built-in FFmpeg Mid-Side + vocal-band DSP separation (no external API key required)
 *  - replicate: Replicate Demucs AI source separation
 *  - custom_http: Custom HTTP AI source separation endpoint
 *  - none: Explicitly disabled
 */
function getVocalSeparationStatus() {
  const provider = env.vocalSeparation.provider || 'local_dsp';
  const hasKey = Boolean(env.vocalSeparation.apiKey);

  if (provider === 'none') {
    return {
      available: false,
      mode: 'disabled',
      provider: 'none',
      message:
        'Vocal separation is disabled (VOCAL_SEPARATION_PROVIDER=none). Set it to local_dsp, replicate, or custom_http in backend/.env.',
    };
  }

  if (provider === 'local_dsp') {
    return {
      available: true,
      mode: 'dsp',
      provider: 'local_dsp',
      message:
        'Local DSP vocal separation active (FFmpeg Mid-Side & vocal-band filtering). For neural AI stem separation, set VOCAL_SEPARATION_PROVIDER=replicate with an API key.',
    };
  }

  if (!hasKey) {
    return {
      available: false,
      mode: 'ai',
      provider,
      message: `Provider "${provider}" requires VOCAL_SEPARATION_API_KEY in backend/.env (or switch to local_dsp).`,
    };
  }

  if (provider === 'custom_http' && !env.vocalSeparation.apiUrl) {
    return {
      available: false,
      mode: 'ai',
      provider,
      message: 'VOCAL_SEPARATION_API_URL must be configured when using custom_http.',
    };
  }

  return {
    available: true,
    mode: 'ai',
    provider,
    message: `AI vocal separation enabled via "${provider}".`,
  };
}

async function separateWithLocalDsp(audioPath, outputDir, signal) {
  const meta = await probeVideo(audioPath).catch(() => ({ audioChannels: 2, duration: 0 }));
  const isStereo = (meta.audioChannels || 2) >= 2;
  const duration = meta.duration || 0;

  const vocalsPath = path.join(outputDir, 'vocals_stem.wav');
  const instrumentalPath = path.join(outputDir, 'instrumental_stem.wav');

  // 1. Extract isolated vocals stem
  await runFfmpegCommand(
    (cmd) => {
      cmd.input(audioPath);
      if (isStereo) {
        // Keep center-panned vocals (Mid), heavily attenuate stereo sides (music), focus vocal band
        cmd.audioFilters(
          'stereotools=mlev=1:slev=0.04,highpass=f=120,lowpass=f=8000,equalizer=f=2400:t=q:w=1.4:g=3'
        );
      } else {
        cmd.audioFilters('highpass=f=150,lowpass=f=6500,afftdn=nf=-24:nt=w');
      }
      cmd.outputOptions(['-c:a pcm_s16le']).output(vocalsPath);
    },
    { totalDuration: duration, signal }
  );

  // 2. Extract instrumental stem (vocals attenuated)
  await runFfmpegCommand(
    (cmd) => {
      cmd.input(audioPath);
      if (isStereo) {
        // Preserve sub-bass (<200Hz) while cancelling center-panned vocals above 200Hz
        cmd.complexFilter([
          '[0:a]asplit=2[low][high]',
          '[low]lowpass=f=200[bass]',
          '[high]highpass=f=200,stereotools=mlev=0.02:slev=1.0[side]',
          '[bass][side]amix=inputs=2:duration=shortest:normalize=0[out]',
        ], 'out');
      } else {
        cmd.audioFilters(
          'equalizer=f=800:t=q:w=1.0:g=-14,equalizer=f=2200:t=q:w=1.0:g=-14,equalizer=f=4500:t=q:w=1.2:g=-10'
        );
      }
      cmd.outputOptions(['-c:a pcm_s16le']).output(instrumentalPath);
    },
    { totalDuration: duration, signal }
  );

  return { vocalsPath, instrumentalPath };
}

async function downloadFileFromUrl(url, destPath, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Failed to download separated stem: HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.promises.writeFile(destPath, buffer);
  return destPath;
}

async function separateWithCustomHttp(audioPath, outputDir, signal) {
  const audioBuffer = await fs.promises.readFile(audioPath);
  const formData = new FormData();
  formData.append(
    'audio',
    new Blob([audioBuffer], { type: 'audio/wav' }),
    path.basename(audioPath)
  );

  const response = await fetch(env.vocalSeparation.apiUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.vocalSeparation.apiKey}`,
    },
    body: formData,
    signal,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AppError(
      `AI vocal separation provider error (${response.status}): ${errText.slice(0, 200)}`,
      502,
      'AI_PROVIDER_ERROR'
    );
  }

  const data = await response.json();
  const vocalsPath = path.join(outputDir, 'vocals_stem.wav');
  const instrumentalPath = path.join(outputDir, 'instrumental_stem.wav');

  if (data.vocalsUrl) {
    await downloadFileFromUrl(data.vocalsUrl, vocalsPath, signal);
  } else if (data.vocalsBase64) {
    await fs.promises.writeFile(vocalsPath, Buffer.from(data.vocalsBase64, 'base64'));
  } else {
    throw new AppError('Provider response missing vocals stem.', 502, 'AI_PROVIDER_INVALID_RESPONSE');
  }

  if (data.instrumentalUrl) {
    await downloadFileFromUrl(data.instrumentalUrl, instrumentalPath, signal);
  } else if (data.instrumentalBase64) {
    await fs.promises.writeFile(instrumentalPath, Buffer.from(data.instrumentalBase64, 'base64'));
  } else {
    throw new AppError('Provider response missing instrumental stem.', 502, 'AI_PROVIDER_INVALID_RESPONSE');
  }

  return { vocalsPath, instrumentalPath };
}

async function separateWithReplicate(audioPath, outputDir, signal) {
  const audioBuffer = await fs.promises.readFile(audioPath);
  const dataUri = `data:audio/wav;base64,${audioBuffer.toString('base64')}`;

  const createRes = await fetch('https://api.replicate.com/v1/predictions', {
    method: 'POST',
    headers: {
      Authorization: `Token ${env.vocalSeparation.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      version: '25a173108cff36ef9f80f854c162d01df9e6528be175794b81158fa03836d953',
      input: {
        audio: dataUri,
        stem: 'vocals',
      },
    }),
    signal,
  });

  if (!createRes.ok) {
    const errText = await createRes.text().catch(() => '');
    throw new AppError(
      `Replicate API error (${createRes.status}): ${errText.slice(0, 200)}`,
      502,
      'AI_PROVIDER_ERROR'
    );
  }

  let prediction = await createRes.json();
  const pollUrl = prediction.urls?.get;
  if (!pollUrl) {
    throw new AppError('Replicate prediction missing polling URL.', 502, 'AI_PROVIDER_INVALID_RESPONSE');
  }

  while (prediction.status === 'starting' || prediction.status === 'processing') {
    if (signal?.aborted) {
      throw new Error('JOB_CANCELLED');
    }
    await new Promise((r) => setTimeout(r, 2500));
    const pollRes = await fetch(pollUrl, {
      headers: { Authorization: `Token ${env.vocalSeparation.apiKey}` },
      signal,
    });
    if (!pollRes.ok) {
      throw new AppError(`Replicate polling failed (${pollRes.status}).`, 502, 'AI_PROVIDER_ERROR');
    }
    prediction = await pollRes.json();
  }

  if (prediction.status !== 'succeeded') {
    throw new AppError(
      `AI vocal separation failed: ${prediction.error || prediction.status}`,
      502,
      'AI_PROVIDER_FAILED'
    );
  }

  const output = prediction.output || {};
  const vocalsUrl = output.vocals;
  const instrumentalUrl = output.no_vocals || output.other || output.accompaniment;

  if (!vocalsUrl || !instrumentalUrl) {
    throw new AppError(
      'Replicate output did not include both vocals and instrumental stems.',
      502,
      'AI_PROVIDER_INVALID_RESPONSE'
    );
  }

  const vocalsPath = path.join(outputDir, 'vocals_stem.wav');
  const instrumentalPath = path.join(outputDir, 'instrumental_stem.wav');
  await downloadFileFromUrl(vocalsUrl, vocalsPath, signal);
  await downloadFileFromUrl(instrumentalUrl, instrumentalPath, signal);

  return { vocalsPath, instrumentalPath };
}

async function separateVocals(audioPath, outputDir, { signal = null } = {}) {
  const status = getVocalSeparationStatus();
  if (!status.available) {
    throw new AppError(status.message, 503, 'VOCAL_SEPARATION_UNAVAILABLE');
  }

  if (status.provider === 'local_dsp') {
    return separateWithLocalDsp(audioPath, outputDir, signal);
  }
  if (status.provider === 'custom_http') {
    return separateWithCustomHttp(audioPath, outputDir, signal);
  }
  if (status.provider === 'replicate') {
    return separateWithReplicate(audioPath, outputDir, signal);
  }

  throw new AppError(
    `Unsupported VOCAL_SEPARATION_PROVIDER "${status.provider}".`,
    400,
    'INVALID_AI_PROVIDER'
  );
}

module.exports = {
  getVocalSeparationStatus,
  separateVocals,
};
