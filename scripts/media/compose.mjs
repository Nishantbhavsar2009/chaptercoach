// Builds final gallery PNGs from raw captures. Usage: node compose.mjs <RAW> <GALLERY>
import { chromium } from 'playwright';
import fs from 'node:fs';
const [RAW, G] = process.argv.slice(2);
fs.mkdirSync(G, { recursive: true });
const img = (f) => `data:image/png;base64,${fs.readFileSync(`${RAW}/${f}`).toString('base64')}`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const css = `body{margin:0;font-family:-apple-system,system-ui,"Segoe UI",Roboto,sans-serif;background:#eef1fb;color:#1c2230}
.brand{display:flex;align-items:center;gap:12px;font-weight:800;font-size:34px;letter-spacing:-.02em}.brand i{width:46px;height:46px;border-radius:12px;background:#3b5bdb;color:#fff;display:inline-grid;place-items:center;font-style:normal;font-size:28px}
.phone{border-radius:34px;border:10px solid #1c2230;overflow:hidden;box-shadow:0 18px 40px #1c223033;background:#fff}.phone img{display:block;width:100%}
.cap{font-size:20px;color:#5b6477;font-weight:600;text-align:center;margin-top:12px}`;
// mobile composite, 16:9
await p.setContent(`<style>${css}</style><div style="display:flex;height:900px;align-items:center;justify-content:center;gap:48px;padding:0 40px">
<div style="width:330px"><div class="brand"><i>✓</i>ChapterCoach</div><p style="font-size:24px;line-height:1.35;margin:18px 0 0">On a phone: start instantly, answer, and see the source sentence highlighted in the chapter.</p><p style="font-size:17px;color:#5b6477">Screenshots at a 390×844 phone viewport in headless Chromium. Not a physical-device test.</p></div>
${[['m-home.png', 'Start'], ['m-answered.png', 'Answer + feedback'], ['m-source.png', 'Source in the chapter']].map(([f, c]) => `<div style="width:340px"><div class="phone" style="height:736px"><img src="${img(f)}"></div><div class="cap">${c}</div></div>`).join('')}
</div>`);
await p.screenshot({ path: `${G}/06-mobile.png` });
// 1:1 thumbnail
await p.setViewportSize({ width: 1080, height: 1080 });
await p.setContent(`<style>${css}</style><div style="height:1080px;display:flex;flex-direction:column;align-items:center;padding-top:60px;box-sizing:border-box;overflow:hidden">
<div class="brand" style="font-size:56px"><i style="width:72px;height:72px;font-size:44px;border-radius:18px">✓</i>ChapterCoach</div>
<p style="font-size:32px;font-weight:600;text-align:center;margin:22px 60px 36px;line-height:1.3">Practice from your textbook.<br>Every question linked to its source sentence.</p>
<div class="phone" style="width:470px;height:900px;flex:none"><img src="${img('m-answered.png')}"></div></div>`);
await p.screenshot({ path: `${G}/thumbnail-square.png` });
await b.close();
for (const [src, dst] of [['answered.png', '01-grounded-question.png'], ['lab-paraphrase.png', '02-paraphrase-accepted.png'], ['lab-contradiction.png', '03-contradiction-caught.png'], ['progress-chart.png', '04-schedule-forecast.png'], ['trust.png', '05-trust-tab.png']]) fs.copyFileSync(`${RAW}/${src}`, `${G}/${dst}`);
console.log(fs.readdirSync(G));
