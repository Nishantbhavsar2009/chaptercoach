// Optional manual check on a machine WITH WebGPU: runs the on-device LLM path against the live/local URL.
import { chromium } from 'playwright';
const BASE = process.env.BASE_URL ?? 'http://localhost:4391';
const b = await chromium.launch({ headless: false, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'] });
const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
p.on('console', (m) => { if (m.type() === 'error' || /raw model/.test(m.text())) console.log('console error:', m.text().slice(0, 900)); });
await p.goto(BASE);
await p.getByLabel(/On-device language model/).check();
if (process.env.MODEL) await p.locator('select[aria-label=Model]').selectOption(process.env.MODEL);
const t0 = Date.now();
await p.getByRole('button', { name: /Photosynthesis/ }).click();
let last = '';
const iv = setInterval(async () => { const s = await p.locator('#status').innerText().catch(() => ''); if (s && s !== last) { last = s; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', s.replace(/\n/g, ' ').slice(0, 140)); } }, 5000);
await p.waitForSelector('text=Question 1 of', { timeout: 900000 });
clearInterval(iv);
console.log('DONE in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
console.log(await p.locator('.status').first().innerText());
await p.screenshot({ path: 'docs/screenshots/09-webllm.png' });
await b.close();
