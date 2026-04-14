/**
 * ProgressPortal AI Automation — Title & Intros Doc Creator
 *
 * Usage:
 *   node create-doc.mjs <content.json> "<Speaker Name>"
 *
 * content.json format:
 *   {
 *     "title": "YouTube title with one emoji at the end 🔥",
 *     "intros": {
 *       "premise":  "Premise-first intro (Option 1)...",
 *       "tension":  "Tension-first intro (Option 2)...",
 *       "outcome":  "Outcome-first intro (Option 3)..."
 *     }
 *   }
 *
 * Output: <DRIVE_OUTPUT_PATH>/<Speaker Name>/title_and_intros.docx
 */

import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  BorderStyle,
  ShadingType,
} from 'docx';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createRequire } from 'module';

// ─── dotenv (graceful) ────────────────────────────────────────────────────────
try {
  const require = createRequire(import.meta.url);
  const dotenv = require('dotenv');
  dotenv.config();
} catch {
  // no dotenv / no .env — fine
}

// ─── CLI args ─────────────────────────────────────────────────────────────────
const [, , contentFile, speakerName] = process.argv;

if (!contentFile || !speakerName) {
  console.error('Usage: node create-doc.mjs <content.json> "<Speaker Name>"');
  process.exit(1);
}

// ─── Load & validate content ──────────────────────────────────────────────────
if (!fs.existsSync(contentFile)) {
  console.error(`Content file not found: ${contentFile}`);
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(contentFile, 'utf-8'));

if (!raw.title || typeof raw.title !== 'string') {
  console.error('content.json must have a "title" string field.');
  process.exit(1);
}
if (!raw.intros || typeof raw.intros !== 'object') {
  console.error('content.json must have an "intros" object with premise/tension/outcome fields.');
  process.exit(1);
}

const { title } = raw;
const {
  premise = '(not provided)',
  tension = '(not provided)',
  outcome = '(not provided)',
} = raw.intros;

// ─── Output directory ─────────────────────────────────────────────────────────
function resolveOutputDir(speaker) {
  if (process.env.DRIVE_OUTPUT_PATH) {
    return path.join(process.env.DRIVE_OUTPUT_PATH, speaker);
  }
  if (process.platform === 'win32') {
    return path.join('H:/My Drive/1. Ai Images Gemini', speaker);
  }
  return path.join(os.homedir(), '1. Ai Images Gemini', speaker);
}

const outputDir = resolveOutputDir(speakerName);
fs.mkdirSync(outputDir, { recursive: true });

// ─── Document helpers ─────────────────────────────────────────────────────────
const FONT = 'Calibri';

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text, font: FONT, bold: true, size: 32, color: '1F3864' })],
    spacing: { before: 240, after: 120 },
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text, font: FONT, bold: true, size: 26, color: '2E74B5' })],
    spacing: { before: 320, after: 80 },
  });
}

function label(text) {
  return new Paragraph({
    children: [
      new TextRun({ text, font: FONT, bold: true, size: 22, color: '404040', allCaps: true }),
    ],
    spacing: { before: 200, after: 40 },
  });
}

function body(text) {
  return new Paragraph({
    children: [new TextRun({ text, font: FONT, size: 24 })],
    spacing: { before: 40, after: 160 },
    indent: { left: 360 },
  });
}

function divider() {
  return new Paragraph({
    children: [],
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CCCCCC', space: 1 },
    },
    spacing: { before: 80, after: 80 },
  });
}

function titleBlock(text) {
  return new Paragraph({
    children: [
      new TextRun({
        text,
        font: FONT,
        bold: true,
        size: 32,
        color: '000000',
      }),
    ],
    shading: { type: ShadingType.CLEAR, fill: 'EAF2FF' },
    spacing: { before: 80, after: 80 },
    indent: { left: 360, right: 360 },
    alignment: AlignmentType.LEFT,
    border: {
      top:    { style: BorderStyle.SINGLE, size: 4, color: '2E74B5', space: 4 },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: '2E74B5', space: 4 },
      left:   { style: BorderStyle.THICK,  size: 12, color: '2E74B5', space: 4 },
      right:  { style: BorderStyle.SINGLE, size: 4, color: '2E74B5', space: 4 },
    },
  });
}

// ─── Build document ───────────────────────────────────────────────────────────
const doc = new Document({
  creator: 'ProgressPortal AI Automation',
  title: `${speakerName} — YouTube Short`,
  description: 'Auto-generated title and AI voiceover intros',
  styles: {
    default: {
      document: {
        run: { font: FONT },
      },
    },
  },
  sections: [
    {
      properties: {
        page: {
          margin: { top: 1080, bottom: 1080, left: 1080, right: 1080 },
        },
      },
      children: [
        // ── Header ──────────────────────────────────────────────────────────
        h1(`${speakerName} — YouTube Short`),
        new Paragraph({
          children: [
            new TextRun({
              text: `Generated ${new Date().toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}`,
              font: FONT,
              size: 18,
              color: '888888',
              italics: true,
            }),
          ],
          spacing: { after: 120 },
        }),
        divider(),

        // ── Title ────────────────────────────────────────────────────────────
        h2('YouTube Title'),
        titleBlock(title),

        // ── Intros ───────────────────────────────────────────────────────────
        h2('AI Voiceover Intros'),
        new Paragraph({
          children: [
            new TextRun({
              text: 'These are RE-HOOKS — played after the first 7–15 s of raw clip. Each option reframes what the viewer just heard. Pick one.',
              font: FONT,
              size: 18,
              color: '888888',
              italics: true,
            }),
          ],
          spacing: { after: 200 },
        }),

        label('Option 1 — Premise-First'),
        body(premise),

        label('Option 2 — Tension-First'),
        body(tension),

        label('Option 3 — Outcome-First'),
        body(outcome),

        divider(),

        // ── Footer note ──────────────────────────────────────────────────────
        new Paragraph({
          children: [
            new TextRun({
              text: 'ProgressPortal AI Automation',
              font: FONT,
              size: 16,
              color: 'AAAAAA',
              italics: true,
            }),
          ],
          alignment: AlignmentType.CENTER,
          spacing: { before: 160 },
        }),
      ],
    },
  ],
});

// ─── Write file ───────────────────────────────────────────────────────────────
const buffer = await Packer.toBuffer(doc);
const outputPath = path.join(outputDir, 'title_and_intros.docx');
fs.writeFileSync(outputPath, buffer);

console.log(`Saved: ${outputPath}`);
