import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.argv[2]; const OUT = process.argv[3];
const axeSrc = fs.readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
const browser = await chromium.launch();
const report = {};
async function audit(page, name) {
  await page.addScriptTag({ content: axeSrc });
  const r = await page.evaluate(async () => await axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] }));
  report[name] = r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes.slice(0,3).map(n => n.target.join(' ') + ' :: ' + (n.failureSummary||'').split('\n').slice(1,2).join('')) }));
  console.log(`${name}: ${r.violations.length} rules, ${r.violations.reduce((a,v)=>a+v.nodes.length,0)} nodes`, r.violations.map(v=>`${v.id}(${v.nodes.length})`).join(' '));
}
for (const [label, vp] of [['desktop', { width: 1280, height: 860 }], ['mobile', { width: 390, height: 844 }]]) {
  const ctx = await browser.newContext({ viewport: vp, colorScheme: process.env.SCHEME || 'light' });
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  await page.goto(BASE); await page.waitForSelector('#quickstart');
  await audit(page, `${label}:home`);
  await page.click('#quickstart'); await page.waitForSelector('#qtop');
  await audit(page, `${label}:question`);
  if (await page.locator('button.opt').count()) await page.locator('button.opt').first().click();
  else { await page.fill('#resp', 'light energy'); await page.getByRole('button', { name: 'Check answer' }).click(); }
  await page.waitForSelector('blockquote.src');
  await audit(page, `${label}:answered`);
  if (label === 'mobile') { await ctx.close(); continue; }
  await page.getByRole('tab', { name: /Progress/ }).click();
  await page.getByRole('button', { name: /Load SIMULATED/ }).click();
  await page.waitForSelector('svg.chart');
  await audit(page, `${label}:progress`);
  await page.getByRole('tab', { name: /Trust/ }).click(); await page.waitForTimeout(300);
  await audit(page, `${label}:trust`);
  await page.getByRole('tab', { name: /lab/i }).click(); await page.waitForTimeout(300);
  await audit(page, `${label}:lab`);
  await ctx.close();
}
fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
await browser.close();
