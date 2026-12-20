import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const axe = process.env.AXE_SOURCE || require.resolve('axe-core/axe.min.js');
const html = process.env.TILEWELD_HTML || new URL('../dist/Tileweld.html', import.meta.url).href;
const output = process.env.QA_OUTPUT;
if (output) await mkdir(output, {recursive:true});
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox','--disable-dev-shm-usage']});
let count = 0, scans = 0;
const equal = (x,y,msg) => { assert.deepEqual(x,y,msg); count++; };
const ok = (v,msg) => { assert.ok(v,msg); count++; };
const match = (x,re) => { assert.match(x,re); count++; };
const pageErrors = [];
const outside = [];

try {
  const ctx = await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1440,height:1080},reducedMotion:'reduce'});
  const page = await ctx.newPage();
  page.on('pageerror', err=>pageErrors.push(err.message));
  page.on('request', req=>{ if (/^https?:/i.test(req.url())) outside.push(req.url()); });
  const select = (id,value) => page.locator('#'+id).selectOption(value);
  const click = id => page.locator('#'+id).click();
  const content = id => page.locator('#'+id).textContent();
  const displayed = id => page.locator('#'+id).isVisible();
  const canvasPixels = id => page.locator('#'+id).evaluate(el => {
    const pixels = el.getContext('2d').getImageData(0,0,el.width,el.height).data;
    let distinct = new Set();
    for(let i=0;i<pixels.length;i+=79*4) distinct.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
    return [el.width,el.height,distinct.size];
  });
  const saved = async (name, button = 'export') => {
    const [download] = await Promise.all([page.waitForEvent('download'),click(button)]);
    const bytes = await readFile(await download.path());
    equal(await download.failure(),null);
    match(bytes.toString('latin1',0,24),/^%PDF-1.5/);
    if (output) await writeFile(output+'/'+name+'.pdf',bytes);
    return { name:download.suggestedFilename(), text:bytes.toString('latin1'), length:bytes.length };
  };
  const a11y = async () => {
    await page.addScriptTag({path:axe});
    const result = await page.evaluate(async () => (await axe.run({ runOnly: {type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']} })).violations.map(v=>[v.id,...v.nodes.map(n=>n.target)]));
    equal(result, []);
    scans++;
  };
  const png = async (type = 'image/png') => Buffer.from(await page.evaluate(format => {
    const canvas = document.createElement('canvas');canvas.width=1600;canvas.height=800;
    const g=canvas.getContext('2d');
    g.fillStyle='#d32d48';g.fillRect(0,0,800,400);
    g.fillStyle='#28644f';g.fillRect(800,0,800,400);
    g.fillStyle='#eecc56';g.fillRect(0,400,800,400);
    // The lower right stays transparent; it must print white.
    return canvas.toDataURL(format,.98).split(',')[1];
  },type),'base64');

  await page.goto(html);
  equal(await page.title(),'Tileweld · Poster print planner');
  equal(await content('total-sheets'),'8');
  match(await content('poster-actual'),/^24 × 18 in overall · 100 effective ppi$/);
  equal(await content('comparison'),'Portrait: 8 · Landscape: 9. Portrait selected.');
  match(await content('sheet-detail'),/^Sheet A1 · 1 of 8/);
  equal(await page.locator('#prev-sheet').isDisabled(),true);
  equal(await content('export-single'),'Download sheet A1 only');
  if(output) await page.screenshot({path:output+'/demo.png',fullPage:true});
  const mapPixels=await canvasPixels('map');
  ok(mapPixels[0]>=400 && mapPixels[1]>=300 && mapPixels[2]>100, 'poster pixels render: '+mapPixels);
  await a11y();

  await click('next-sheet');
  match(await content('sheet-detail'),/^Sheet A2 · 2 of 8/);
  await select('jump-sheet','7');
  match(await content('sheet-detail'),/^Sheet B4 · 8 of 8/);
  equal(await content('export-single'),'Download sheet B4 only');
  equal(await page.locator('#next-sheet').isDisabled(),true);
  await click('prev-sheet');
  match(await content('sheet-detail'),/^Sheet B3 · 7 of 8/);
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box.x+box.width*.47,box.y+box.height*.19);
  match(await content('sheet-detail'),/^Sheet A2 · 2 of 8/);
  await click('sheet-view');
  equal(await page.locator('#sheet-view').getAttribute('aria-pressed'),'true');
  equal(await displayed('sheet'),true);
  equal(await displayed('map'),false);
  if(output) await page.screenshot({path:output+'/one-sheet.png',fullPage:true});
  const sheetPixels=await canvasPixels('sheet');
  ok(sheetPixels[0]>270 && sheetPixels[1]>350 && sheetPixels[2]>20,'selected PDF sheet preview renders poster: '+sheetPixels);
  await a11y();

  const demo = await saved('demo');
  equal(demo.name,'library-seed-swap-tileweld.pdf');
  match(demo.text,/\/Count 8/);
  match(demo.text,/\/MediaBox \[0 0 612 792\]/);
  match(demo.text,/1 in check/);
  ok(demo.length<4000000,'single reused source instead of eight images');
  equal((demo.text.match(/\/Subtype \/Image/g)||[]).length,1);
  match(await content('export-status'),/^8-page PDF ready/);
  // Map selection should carry through to the single-sheet download in either view.
  equal(await content('export-single'),'Download sheet A2 only');
  const a2 = await saved('replacement-a2','export-single');
  equal(a2.name,'library-seed-swap-tileweld-sheet-a2.pdf');
  match(a2.text,/\/Count 1 \/Kids/);
  match(a2.text,/A2  \/  2 OF 8/);
  match(await content('export-status'),/^Sheet A2 ready as a one-page PDF/);
  await select('jump-sheet','7');
  equal(await content('export-single'),'Download sheet B4 only');
  ok(!(await content('export-status')).includes('A2 ready'),'moving to B4 clears the previous completion message');
  const b4 = await saved('replacement-b4','export-single');
  equal(b4.name,'library-seed-swap-tileweld-sheet-b4.pdf');
  match(b4.text,/\/Count 1 \/Kids/);
  match(b4.text,/B4  \/  8 OF 8/);
  const fullAgain = await saved('full-after-reprint');
  equal(fullAgain.text,demo.text,'reprint does not change the full export');
  await a11y();

  await select('orientation','landscape');
  equal(await content('total-sheets'),'9');
  const landscape=await saved('landscape');
  match(landscape.text,/\/Count 9/);
  match(landscape.text,/\/MediaBox \[0 0 792 612\]/);
  await select('jump-sheet','2');
  const landscapeReprint=await saved('replacement-landscape','export-single');
  match(landscapeReprint.text,/A3  \/  3 OF 9/);
  await click('millimeters');
  equal(await page.locator('#poster-size').inputValue(),'609.6');
  equal(await page.locator('#margin').inputValue(),'6.35');
  equal(await page.locator('#overlap').inputValue(),'12.7');
  match(await content('poster-actual'),/^609.6 × 457.2 mm/);
  await select('sized-side','height');
  equal(await page.locator('#poster-size').inputValue(),'457.2');
  await click('inches');
  equal(await page.locator('#poster-size').inputValue(),'18');
  const before = await content('comparison');
  for(let i=0;i<5;i++){ await click('millimeters'); await click('inches'); }
  equal(await content('comparison'),before);
  await click('millimeters');
  await select('paper','a4');
  await select('orientation','portrait');
  const metric=await saved('a4-metric');
  match(metric.text,/\/MediaBox \[0 0 595\.276 841\.89\]/);
  match(metric.text,/25 mm check/);
  await select('jump-sheet','1');
  const metricReprint=await saved('replacement-metric','export-single');
  match(metricReprint.text,/25 mm check/);
  await page.locator('#guides').uncheck();
  const unmarked = await saved('plain');
  ok(!unmarked.text.includes('25 mm check'),'no scale line when marks are disabled');
  ok(!unmarked.text.includes('TILEWELD'),'no guide labels when disabled');
  await select('jump-sheet','2');
  const noGuides=await saved('replacement-plain','export-single');
  ok(!noGuides.text.includes('TILEWELD'),'replacement does not add labels when guides are off');
  await click('load-demo');
  equal(await content('total-sheets'),'8');
  equal(await displayed('map'),true);

  await page.locator('#poster-size').fill('');
  equal(await displayed('stage-error'),true);
  equal(await page.locator('#export').isDisabled(),true);
  match(await content('stage-error-text'),/Enter a value/);
  equal(await displayed('export-single'),false);
  await a11y();
  await page.locator('#poster-size').fill('24');
  equal(await displayed('stage-error'),false);
  await page.locator('#poster-size').fill('3');
  equal(await content('total-sheets'),'1');
  equal(await displayed('export-single'),false);
  equal(await page.locator('#export').isEnabled(),true);
  await page.locator('#margin').fill('-1');
  match(await content('stage-error-text'),/Printer margin/);
  await click('load-demo');
  await page.locator('#poster-size').fill('190');
  match(await content('stage-error-text'),/maximum 80 sheets/);
  ok(Number(await content('total-sheets'))>80,'too large reports actual sheet count');
  await click('load-demo');
  await page.locator('#overlap').fill('0');
  ok(Number(await content('total-sheets'))>0);
  await click('load-demo');

  await page.locator('#source-file').setInputFiles({name:'not-an-image.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')});
  await page.waitForFunction(()=>document.querySelector('#load-status').textContent.includes('Choose a JPEG'));
  equal(await content('total-sheets'),'8');
  await page.locator('#source-file').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from([137,80,78,71,0,0,1,2])});
  await page.waitForFunction(()=>document.querySelector('#load-status').textContent.includes('could not be opened'));
  equal(await content('total-sheets'),'8');

  for(const [ext,type] of [['png','image/png'],['jpeg','image/jpeg'],['webp','image/webp']]){
    const fixture = await png(type);
    await page.locator('#source-file').setInputFiles({name:`Color blocks.${ext}`,mimeType:type,buffer:fixture});
    await page.waitForFunction(filename=>document.querySelector('#image-meta').textContent.includes(filename),`Color blocks.${ext}`);
    match(await content('poster-actual'),/^24 × 12 in overall · 66 effective ppi$/);
    equal(await displayed('resolution-warning'),true);
    const result = await saved('fixture-'+ext);
    equal(result.name,'color-blocks-tileweld.pdf');
    match(result.text,/\/Width 1600 \/Height 800/);
    await click('load-demo');
  }
  const mobileImage = await png();
  const transfer = await page.evaluateHandle(bytes=>{
    const data = new DataTransfer();
    data.items.add(new File([Uint8Array.from(bytes)], 'drop poster.png', {type:'image/png'}));
    return data;
  }, [...mobileImage]);
  await page.locator('#stage').dispatchEvent('dragover',{dataTransfer:transfer});
  equal(await page.locator('#stage').getAttribute('data-dragging'),'true');
  await page.locator('#stage').dispatchEvent('drop',{dataTransfer:transfer});
  await page.waitForFunction(()=>document.querySelector('#image-meta').textContent.includes('drop poster.png'));
  equal(await page.locator('#stage').getAttribute('data-dragging'),null);
  await click('load-demo');

  for(const width of [320,340,360,375,390,414,480,540,600,700,755,756,810,920,1024,1151,1280,1440]){
    await page.setViewportSize({width,height:960});
    await page.waitForFunction(w=>window.innerWidth===w,width);
    // The resize observer redraws the bitmap after viewport layout has settled.
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const dimensions = await page.evaluate(()=>({
      document:document.documentElement.scrollWidth, stage:document.querySelector('#stage').clientWidth,
      art:document.querySelector('#map').getBoundingClientRect().width,
      controls:[...document.querySelectorAll('.settings input,.settings select,#export,#export-single')].map(e=>[e.getBoundingClientRect().left,e.getBoundingClientRect().right])
    }));
    ok(dimensions.document<=width,`no horizontal overflow at ${width}`);
    ok(dimensions.art<=dimensions.stage+.5,`preview inside stage at ${width}`);
    ok(dimensions.controls.every(([l,r])=>l>=0&&r<=width),`settings fit at ${width}`);
    if (width===320||width===390||width===810) await a11y();
    if (width===390 && output) await page.screenshot({path:output+'/mobile.png',fullPage:true});
  }
  await page.setViewportSize({width:390,height:840});
  await page.keyboard.press('Tab');
  await click('sheet-view');
  await select('jump-sheet','1');
  equal(await displayed('sheet'),true);
  await a11y();
  equal((await saved('mobile')).name,'library-seed-swap-tileweld.pdf');
  equal((await saved('replacement-mobile','export-single')).name,'library-seed-swap-tileweld-sheet-a2.pdf');
  equal(outside,[],'no external requests');
  equal(pageErrors,[],'no browser errors');
  await ctx.close();
  console.log(`${count} offline Chromium assertions passed (${scans} axe scans; 18 viewport widths; PDF downloads and local image fixtures).`);
} finally {
  await browser.close();
}
