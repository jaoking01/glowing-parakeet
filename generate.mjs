/**
 * ProgressPortal AI Automation — Image Generation
 *
 * Usage:
 *   node generate.mjs <prompts-file.json> "<Speaker Name>" [gpt|nanobana|imagen] [ref-image-path]
 *
 * Examples:
 *   node generate.mjs jcole-prompts.json "J. Cole" gpt
 *   node generate.mjs jcole-prompts.json "J. Cole" gpt ref_jcole.jpg
 *   node generate.mjs jcole-prompts.json "J. Cole" nanobana
 *
 * Prompts JSON format — each entry needs a beat name + up to 3 tiers:
 *   [
 *     {
 *       "beat": "opening_scene",
 *       "tier1": "Full Tier-1 prompt with celebrity full name...",
 *       "tier2": "Tier-2 prompt with role/first-name only...",
 *       "tier3": "Tier-3 spirit-form silhouette prompt..."
 *     },
 *     ...
 *   ]
 *
 * Output:  <DRIVE_OUTPUT_PATH>/<Speaker Name>/01_beat_name.png  …  08_beat_name.png
 * Blocked: <DRIVE_OUTPUT_PATH>/<Speaker Name>/01_beat_name_BLOCKED.txt
 */

import OpenAI from 'openai';
import { GoogleGenAI, Modality } from '@google/genai';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createRequire } from 'module';

// ─── dotenv (graceful if missing) ────────────────────────────────────────────
try {
  const require = createRequire(import.meta.url);
  const dotenv = require('dotenv');
  dotenv.config();
} catch {
  // dotenv not available or no .env file — rely on shell env
}

// ─── CLI args ─────────────────────────────────────────────────────────────────
const [, , promptsFile, speakerName, modelArg = 'gpt', refImagePath] = process.argv;

if (!promptsFile || !speakerName) {
  console.error(
    'Usage: node generate.mjs <prompts-file.json> "<Speaker Name>" [gpt|nanobana|imagen] [ref-image-path]'
  );
  process.exit(1);
}

const MODEL = (modelArg || 'gpt').toLowerCase();
const VALID_MODELS = ['gpt', 'nanobana', 'imagen'];
if (!VALID_MODELS.includes(MODEL)) {
  console.error(`Unknown model "${MODEL}". Valid options: ${VALID_MODELS.join(', ')}`);
  process.exit(1);
}

// ─── Output directory ────────────────────────────────────────────────────────
function resolveOutputDir(speaker) {
  if (process.env.DRIVE_OUTPUT_PATH) {
    return path.join(process.env.DRIVE_OUTPUT_PATH, speaker);
  }
  if (process.platform === 'win32') {
    return path.join('H:/My Drive/1. Ai Images Gemini', speaker);
  }
  // Mac / Linux fallback
  return path.join(os.homedir(), '1. Ai Images Gemini', speaker);
}

const outputDir = resolveOutputDir(speakerName);
fs.mkdirSync(outputDir, { recursive: true });

// ─── Load prompts ─────────────────────────────────────────────────────────────
if (!fs.existsSync(promptsFile)) {
  console.error(`Prompts file not found: ${promptsFile}`);
  process.exit(1);
}
const prompts = JSON.parse(fs.readFileSync(promptsFile, 'utf-8'));
if (!Array.isArray(prompts) || prompts.length === 0) {
  console.error('Prompts file must be a non-empty JSON array.');
  process.exit(1);
}

// ─── Load reference image (optional) ─────────────────────────────────────────
let refImageBase64 = null;
let refImageMime = 'image/jpeg';
if (refImagePath) {
  if (!fs.existsSync(refImagePath)) {
    console.warn(`Warning: reference image not found at "${refImagePath}" — skipping.`);
  } else {
    refImageBase64 = fs.readFileSync(refImagePath).toString('base64');
    const ext = path.extname(refImagePath).toLowerCase();
    refImageMime = ext === '.png' ? 'image/png' : 'image/jpeg';
    console.log(`Reference image loaded: ${refImagePath}`);
  }
}

// ─── API clients (lazy — only initialised if the key exists) ──────────────────
function getOpenAI() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error('OPENAI_API_KEY is not set. Add it to your .env file.');
  return new OpenAI({ apiKey: key });
}

function getGenAI() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set. Add it to your .env file.');
  return new GoogleGenAI({ apiKey: key });
}

// ─── Sleep helper ─────────────────────────────────────────────────────────────
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Prompt builder (appends reference-image instruction when available) ──────
function buildPromptText(rawPrompt) {
  if (!refImageBase64) return rawPrompt;
  // Ask the model to use the reference photo for likeness
  return (
    rawPrompt +
    '\n\n[Reference: use the attached portrait photo to match the subject\'s facial likeness precisely.]'
  );
}

// ─── OpenAI generator ────────────────────────────────────────────────────────
async function generateOpenAI(promptText) {
  const client = getOpenAI();
  const params = {
    model: 'gpt-image-1',   // use gpt-image-1; update to gpt-image-1.5 when available in SDK
    prompt: buildPromptText(promptText),
    n: 1,
    size: '1024x1024',
    quality: 'medium',
  };

  // If a reference image exists and the model supports multimodal input,
  // pass it as an additional image.  The SDK will ignore unknown fields
  // gracefully — remove this block if you see API errors about extra params.
  if (refImageBase64) {
    params.image = `data:${refImageMime};base64,${refImageBase64}`;
  }

  const response = await client.images.generate(params);
  const item = response.data[0];

  if (item.b64_json) {
    return Buffer.from(item.b64_json, 'base64');
  }
  if (item.url) {
    const res = await fetch(item.url);
    if (!res.ok) throw new Error(`Failed to download image from URL: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  throw new Error('OpenAI returned no image data.');
}

// ─── Gemini Flash Image (nanobana) generator ──────────────────────────────────
async function generateNanobana(promptText) {
  const genai = getGenAI();
  const contents = refImageBase64
    ? [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: refImageMime, data: refImageBase64 } },
            { text: buildPromptText(promptText) },
          ],
        },
      ]
    : buildPromptText(promptText);

  const response = await genai.models.generateContent({
    model: 'gemini-2.5-flash-preview-05-20',
    contents,
    config: { responseModalities: [Modality.IMAGE, Modality.TEXT] },
  });

  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData?.mimeType?.startsWith('image/')) {
      return Buffer.from(part.inlineData.data, 'base64');
    }
  }
  throw new Error('Gemini returned no image data.');
}

// ─── Imagen 4 generator ───────────────────────────────────────────────────────
async function generateImagen(promptText) {
  const genai = getGenAI();
  const response = await genai.models.generateImages({
    model: 'imagen-4.0-generate-001',
    prompt: buildPromptText(promptText),
    config: { numberOfImages: 1, outputMimeType: 'image/png', aspectRatio: '1:1' },
  });
  const img = response.generatedImages?.[0]?.image;
  if (!img?.imageBytes) throw new Error('Imagen returned no image data.');
  return Buffer.from(img.imageBytes, 'base64');
}

// ─── Classify API error ───────────────────────────────────────────────────────
function classifyError(err) {
  const msg = (err?.message || '').toLowerCase();
  const status = err?.status ?? err?.statusCode ?? 0;

  const isSafetyBlock =
    status === 400 ||
    msg.includes('safety') ||
    msg.includes('content_policy') ||
    msg.includes('policy violation') ||
    msg.includes('moderation') ||
    msg.includes('rejected') ||
    msg.includes('blocked');

  const isRateLimit =
    status === 429 ||
    msg.includes('rate_limit') ||
    msg.includes('rate limit') ||
    msg.includes('quota') ||
    msg.includes('too many requests');

  return { isSafetyBlock, isRateLimit };
}

// ─── Single-tier generation with rate-limit retry ────────────────────────────
async function tryGenerate(promptText, tierLabel) {
  const MAX_RATE_RETRIES = 3;
  const RATE_WAIT_MS = 60_000;

  for (let attempt = 1; attempt <= MAX_RATE_RETRIES + 1; attempt++) {
    try {
      let buffer;
      if (MODEL === 'gpt') buffer = await generateOpenAI(promptText);
      else if (MODEL === 'nanobana') buffer = await generateNanobana(promptText);
      else buffer = await generateImagen(promptText);

      return { success: true, buffer };
    } catch (err) {
      const { isSafetyBlock, isRateLimit } = classifyError(err);

      if (isSafetyBlock) {
        return { success: false, blocked: true, error: err.message };
      }

      if (isRateLimit && attempt <= MAX_RATE_RETRIES) {
        console.log(`    Rate-limited (${tierLabel}). Waiting ${RATE_WAIT_MS / 1000}s…`);
        await sleep(RATE_WAIT_MS);
        continue;
      }

      return { success: false, blocked: false, error: err.message };
    }
  }
}

// ─── Main pipeline ────────────────────────────────────────────────────────────
async function main() {
  console.log('\n=== ProgressPortal AI Automation — Image Generation ===');
  console.log(`  Speaker : ${speakerName}`);
  console.log(`  Model   : ${MODEL}`);
  console.log(`  Prompts : ${promptsFile} (${prompts.length} beats)`);
  console.log(`  Output  : ${outputDir}\n`);

  let successCount = 0;
  let blockedCount = 0;
  let errorCount = 0;

  for (let i = 0; i < prompts.length; i++) {
    const entry = prompts[i];
    const num = String(i + 1).padStart(2, '0');
    const beatSlug = (entry.beat || `beat_${num}`)
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');

    const outputPath = path.join(outputDir, `${num}_${beatSlug}.png`);

    console.log(`[${num}/${String(prompts.length).padStart(2, '0')}] ${beatSlug}`);

    // Build tier list — only include tiers that have a prompt string
    const tiers = [
      { label: 'Tier 1 (full name)',    prompt: entry.tier1 ?? entry.prompt ?? null },
      { label: 'Tier 2 (role only)',    prompt: entry.tier2 ?? null },
      { label: 'Tier 3 (spirit form)',  prompt: entry.tier3 ?? null },
    ].filter((t) => typeof t.prompt === 'string' && t.prompt.trim().length > 0);

    if (tiers.length === 0) {
      console.log('  ! No prompt found for this entry — skipping.\n');
      errorCount++;
      continue;
    }

    let generated = false;
    const allErrors = [];

    for (let t = 0; t < tiers.length; t++) {
      const tier = tiers[t];
      process.stdout.write(`  → ${tier.label}… `);

      const result = await tryGenerate(tier.prompt, tier.label);

      if (result.success) {
        fs.writeFileSync(outputPath, result.buffer);
        console.log(`saved → ${path.basename(outputPath)}`);
        successCount++;
        generated = true;
        break;
      } else if (result.blocked) {
        const hasNext = t < tiers.length - 1;
        console.log(`BLOCKED${hasNext ? ' — trying next tier…' : ' — all tiers exhausted.'}`);
        allErrors.push(`${tier.label}:\n  BLOCKED: ${result.error}`);
      } else {
        console.log(`ERROR: ${result.error}`);
        allErrors.push(`${tier.label}:\n  ERROR: ${result.error}`);
        break; // Non-safety errors won't improve with tier downgrades
      }
    }

    if (!generated) {
      const blockedPath = path.join(outputDir, `${num}_${beatSlug}_BLOCKED.txt`);
      const content = [
        `Beat: ${beatSlug}`,
        `Speaker: ${speakerName}`,
        `Model: ${MODEL}`,
        `Date: ${new Date().toISOString()}`,
        '',
        '=== Generation Errors ===',
        ...allErrors,
        '',
        '=== Original Prompts ===',
        ...tiers.map((t) => `\n--- ${t.label} ---\n${t.prompt}`),
      ].join('\n');

      fs.writeFileSync(blockedPath, content);
      console.log(`  Saved blocked report → ${path.basename(blockedPath)}`);
      blockedCount++;
    }

    console.log('');
  }

  // ─── Summary ────────────────────────────────────────────────────────────────
  console.log('=== Summary ===');
  console.log(`  Generated : ${successCount}/${prompts.length}`);
  if (blockedCount > 0) console.log(`  Blocked   : ${blockedCount}`);
  if (errorCount > 0)   console.log(`  Errors    : ${errorCount}`);
  console.log(`  Output    : ${outputDir}`);
}

main().catch((err) => {
  console.error('\nFatal error:', err.message);
  process.exit(1);
});
