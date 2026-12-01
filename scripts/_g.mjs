import { chromium } from 'playwright';
const b = await chromium.launch({ headless: false, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU'] });
const p = await b.newPage(); await p.goto('https://chaptercoach.vercel.app');
console.log(await p.evaluate(async () => { if (!navigator.gpu) return 'no navigator.gpu'; const a = await navigator.gpu.requestAdapter(); return a ? 'adapter ok f16=' + a.features.has('shader-f16') : 'no adapter'; }));
await b.close();
