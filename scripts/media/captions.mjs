// Builds draft-demo.srt + caption overlay PNGs + an ffmpeg filter script from vid/marks.json.
import { chromium } from 'playwright';
import fs from 'node:fs';
const [VID, OUTDIR] = process.argv.slice(2);
const { marks } = JSON.parse(fs.readFileSync(`${VID}/marks.json`, 'utf8'));
const at = Object.fromEntries(marks.map((m) => [m.id, m.t]));
// Spoken lines from SUBMISSION_PACKAGE.md's demo-video script, split into caption-sized chunks.
const LINES = {
  intro: ['ChapterCoach turns my English textbook section into practice,', 'shows the source behind each check, and schedules what to revisit.'],
  motion: ['Practice starts immediately. The AI checker downloads separately, about 110 MB;', 'I choose when to load it. In this draft recording the models were already cached.'],
  torque: ['This changes force to torque. The app asks me to inspect the source.', 'I correct it, then explicitly rate recall.', 'Because I saw the source, it schedules this sooner.'],
  schedule: ['The rating updates spaced repetition.', 'This is a working task demonstration;', 'no student trial or learning benefit has been measured.'],
  trust: ['None of 24 unsafe diagnostic answers was approved; all required self-check.', 'Five of six valid examples were accepted; one was wrongly rejected.', 'These examples are developer-written, not independent validation.'],
  frozen: ['On 72 frozen source-consistency cases, no contradiction was approved,', 'compared with 14 of 24 for word overlap. It accepted 17 of 24 paraphrases.', 'Safety rules increased abstention; this remains fallible.'],
  device: ['Text is processed on-device, with no account or API key.', 'A real device timing still needs measuring.', 'Cancelling stops waiting; transfers may continue.'],
  outro: ['Built with Claude Code and Codex, with human direction and review.', 'Real student testing and modest-device measurements are the next evidence we need.'],
};
const order = ['intro', 'motion', 'torque', 'schedule', 'trust', 'frozen', 'device', 'outro', 'end'];
const cues = [];
for (let i = 0; i < order.length - 1; i++) {
  const a = at[order[i]] + 0.4, b = at[order[i + 1]] - 0.3, chunks = LINES[order[i]], d = (b - a) / chunks.length;
  chunks.forEach((text, j) => cues.push({ start: a + j * d, end: a + (j + 1) * d - 0.15, text }));
}
const ts = (s) => { const ms = Math.round(s * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
fs.mkdirSync(OUTDIR, { recursive: true });
fs.writeFileSync(`${OUTDIR}/draft-demo.srt`, cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.text}\n`).join('\n'));
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 110 } });
fs.mkdirSync(`${VID}/cap`, { recursive: true });
for (const [i, c] of cues.entries()) {
  await p.setContent(`<body style="margin:0;background:transparent;display:flex;align-items:center;justify-content:center;height:110px"><div style="max-width:1120px;background:rgba(15,18,28,.86);color:#fff;font:600 27px/1.3 -apple-system,system-ui,sans-serif;padding:10px 22px;border-radius:12px;text-align:center">${c.text}</div></body>`);
  await p.screenshot({ path: `${VID}/cap/c${i}.png`, omitBackground: true });
}
await b.close();
const chain = cues.map((c, i) => `[v${i}][${i + 1}:v]overlay=0:H-125:enable='between(t,${c.start.toFixed(2)},${c.end.toFixed(2)})'[v${i + 1}]`);
fs.writeFileSync(`${VID}/filter.txt`, `[0:v]null[v0];${chain.join(';')}`);
fs.writeFileSync(`${VID}/inputs.txt`, cues.map((_, i) => `${VID}/cap/c${i}.png`).join('\n'));
console.log(cues.length, 'cues');
