import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createBrowserContext, scrollStoryToProgress, testBase } from '../helpers/browser-runtime.mjs';

const media = `${testBase}/assets/cinematic/`;
const { files } = await (await fetch(media + 'film.json')).json();
for (const { file, bytes, sha256 } of files) {
  const url = `${testBase}/${file}`;
  const res = await fetch(url);
  assert.equal(res.status, 200);
  const data = Buffer.from(await res.arrayBuffer());
  assert.equal(data.length, bytes);
  assert.equal(createHash('sha256').update(data).digest('hex'), sha256);
  if (!file.endsWith('.mp4')) continue;
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  assert.ok(data.indexOf('moov') < data.indexOf('mdat'));
  for (const [range, first, last] of [['0-1',0,1],['-64',bytes-64,bytes-1],[`${bytes-13}-`,bytes-13,bytes-1]]) {
    const response = await fetch(url, { headers: { Range: `bytes=${range}` } });
    assert.equal(response.status,206);
    assert.equal(response.headers.get('content-range'),`bytes ${first}-${last}/${bytes}`);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), data.subarray(first,last+1));
  }
  const beyond = await fetch(url, { headers: { Range: `bytes=${bytes}-` } });
  assert.equal(beyond.status,416);
  assert.equal(beyond.headers.get('content-range'),`bytes */${bytes}`);
}
console.log('Verified hashes, fast start and byte-range delivery');

const context = await createBrowserContext('film33-playback', { reducedMotion: 'no-preference' });
const uncaught = [];
context.on('page', page => page.on('pageerror', error => uncaught.push(error.message)));
context.setDefaultTimeout(12000);
try {
  for (const [width,height,variant] of [[1440,900,''],[390,844,'-portrait']]) {
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => { if (request.url().endsWith('.mp4')) requests.push(request.url()); });
    await page.setViewportSize({width,height});
    await page.goto(testBase + '/');
    const loop = page.locator('.coast-loop');
    const film = page.locator('.coast-cinema video');
    await page.waitForFunction(() => document.querySelector('.coast-loop').currentTime > .25);
    assert.deepEqual([...new Set(requests)], [media + `coast${variant}.mp4`]);
    assert.ok(await loop.evaluate(video => video.loop && video.muted && video.playsInline && video.duration === 8));
    await page.getByRole('button', { name: '暂停动态效果' }).click();
    await page.waitForFunction(() => document.querySelector('.coast-loop').paused);
    const time = await loop.evaluate(video => video.currentTime);
    await page.waitForTimeout(250);
    assert.equal(await loop.evaluate(video => video.currentTime), time);
    await page.getByRole('button', { name: '播放动态效果' }).click();
    await page.waitForFunction(before => document.querySelector('.coast-loop').currentTime > before, time);
    await page.locator('.coast-play').press('Enter');
    await page.waitForFunction(() => document.querySelector('dialog video').currentTime > .1);
    assert.equal(await film.evaluate(video => video.currentSrc),media + `askway${variant}.mp4`);
    assert.equal(await loop.evaluate(video => video.paused),true);
    assert.equal(await film.evaluate(video => video.controls && video.duration === 16),true);
    await film.evaluate(video => {
      video.pause();
      video.textTracks[0].mode = 'showing';
      video.currentTime = 14;
    });
    await page.waitForFunction(() => {
      const video = document.querySelector('dialog video');
      return !video.seeking && video.textTracks[0].activeCues?.[0]?.text.includes('自有方向');
    });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog video').hasAttribute('src'));
    assert.ok(await page.locator('.coast-play').evaluate(link => document.activeElement === link));
    await page.waitForFunction(() => !document.querySelector('.coast-loop').paused);
    await page.locator('.coast-play').click();
    await page.getByRole('button',{ name:'关闭短片' }).click();
    await page.waitForFunction(() => !document.querySelector('dialog video').hasAttribute('src'));
    if (variant) {
      await page.locator('#city-detail').evaluate(el => el.scrollIntoView({behavior:'instant'}));
      await page.waitForFunction(() => document.querySelector('.coast-loop').paused);
      assert.ok(!requests.includes(media+'shell.mp4'));
    } else {
      await scrollStoryToProgress(page,.36);
      assert.ok(await loop.evaluate(video => video.paused));
      await page.locator('.route-place--bay button').click();
      assert.match(await page.locator('.coast-stop').innerText(), /香炉湾/);
      assert.equal(await page.locator('.diagram-nodes circle').nth(1).getAttribute('data-selected'),'true');
      for (const progress of [.66,.71,.61,.66]) {
        await scrollStoryToProgress(page,progress);
        await page.waitForFunction(target => {
          const video = document.querySelector('.shell-detail');
          return video?.dataset.ready === 'true' && video.paused && !video.seeking && Math.abs(video.currentTime-target)<.025;
        }, Math.round((progress-.56)/.22*71)/24);
      }
      await scrollStoryToProgress(page,0);
      await page.waitForFunction(() => !document.querySelector('.coast-loop').paused);
    }
    await page.close();
    console.log(`Verified ${width}px playback, pause, seek, captions, return focus and scroll`);
  }

  for (const mode of ['reduced','saveData','denied','missing']) {
    const page = await context.newPage();
    const requests = [];
    page.on('request', request => { if (request.url().endsWith('.mp4')) requests.push(request.url()); });
    if (mode === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (mode === 'saveData') await page.addInitScript(() => Object.defineProperty(navigator,'connection',{value:{saveData:true}}));
    if (mode === 'denied') await page.addInitScript(() => {
      HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('Blocked','NotAllowedError'));
    });
    if (mode === 'missing') await page.route('**/*.mp4', route => route.fulfill({ status:404,body:'' }));
    await page.goto(testBase + '/', { waitUntil:'networkidle' });
    await page.waitForTimeout(500);
    if (mode === 'saveData' || mode === 'reduced') assert.deepEqual(requests,[]);
    assert.ok(await page.locator('[data-hero-image]').evaluate(img => img.complete && img.naturalWidth > 0));
    assert.ok(await page.locator('.coast-loop').evaluate(video => video.paused && getComputedStyle(video).opacity==='0'));
    if (mode === 'missing') {
      await page.locator('.coast-play').click();
      await page.getByRole('alert').waitFor();
      await page.keyboard.press('Escape');
    }
    await page.locator('.story-city-link').click();
    await page.waitForURL('**/experience/');
    assert.equal(await page.locator('video').count(),0);
    await page.close();
    console.log('Verified poster and navigation:',mode);
  }
  assert.deepEqual(uncaught,[]);
} finally { await context.close(); }
