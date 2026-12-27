// Uji alur inti di browser sungguhan: npm test
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const server = await createServer({ logLevel: 'error', server: { port: 4319 } });
await server.listen();
const browser = await chromium.launch();
let failed = 0;

const openMenu = (page, a) => page.$eval(`[data-a="${a}"]`, b => { const d = b.closest('details'); if (d) d.open = true; });
async function test(name, run) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.addInitScript(() => localStorage.setItem('pdt-open', '*'));
  const click = async a => { await openMenu(page, a); await page.click(`[data-a="${a}"]`); };
  const download = async a => {
    const [d] = await Promise.all([page.waitForEvent('download'), click(a)]);
    return readFile(await d.path());
  };
  const exportAs = async (format, scale = '1') => {
    await click('export');
    await page.selectOption('#export [name=format]', format);
    await page.selectOption('#export [name=scale]', scale);
    const [d] = await Promise.all([page.waitForEvent('download'), page.click('#export [value=ok]')]);
    return readFile(await d.path());
  };
  const project = async () => JSON.parse(await download('save'));
  const objects = async () => (await project()).doc.objects;
  try {
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => document.title.startsWith('Proyek'));
    await run({ page, click, download, project, objects, exportAs });
    assert.deepEqual(errors, []);
    console.log('lolos ', name);
  } catch (e) { failed++; console.log('GAGAL ', name, '\n', e.message); }
  await context.close();
}

await test('tambah, undo, redo', async ({ click, page, objects }) => {
  await click('rect'); await click('ellipse');
  assert.equal((await objects()).length, 2);
  await click('undo'); assert.equal((await objects()).length, 1);
  await click('redo'); assert.equal((await objects()).length, 2);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  assert.equal((await objects()).length, 0);
});

await test('geser dengan mouse dan group', async ({ click, page, objects }) => {
  await click('rect'); await click('star');
  await page.keyboard.press('Control+a'); await page.keyboard.press('Control+g');
  const box = await page.locator('canvas').boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 80, y, { steps: 4 }); await page.mouse.up();
  const [a, b] = await objects();
  assert.ok(a.x > 540 && a.x === b.x && a.group === b.group);
});

await test('autosave dan pemulihan setelah reload', async ({ click, page, project }) => {
  await click('text');
  const before = await project();
  await page.getByText('Tersimpan di browser').waitFor();
  await page.reload();
  await page.getByText('Membuka').waitFor();
  assert.deepEqual(await project(), before);
});

await test('proyek baru tidak menimpa proyek lama', async ({ click, page, objects }) => {
  await click('rect'); await click('new');
  await page.waitForFunction(() => document.title.startsWith('Proyek 2'));
  assert.equal((await objects()).length, 0);
  await click('projects');
  await page.locator('#project-list > div').nth(1).getByText('Buka', { exact: true }).click();
  await page.waitForFunction(() => document.title.startsWith('Proyek 1'));
  assert.equal((await objects()).length, 1);
});

await test('export PNG, JPG, WebP, SVG, PDF, dan skala 2x', async ({ click, exportAs }) => {
  await click('rect'); await click('text');
  const png = await exportAs('png', '2');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2160, 2700]);
  assert.equal((await exportAs('jpeg'))[0], 0xff);
  assert.equal((await exportAs('webp')).subarray(8, 12).toString(), 'WEBP');
  assert.match((await exportAs('svg')).toString(), /^<svg/);
  assert.equal((await exportAs('pdf')).subarray(0, 4).toString(), '%PDF');
});

await test('filter gambar, bayangan PNG transparan, blend', async ({ click, page, objects, exportAs }) => {
  // PNG 100x100 transparan dengan kotak merah kecil di tengah.
  const data = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = c.height = 100;
    const x = c.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(40, 40, 20, 20);
    return c.toDataURL().split(',')[1];
  });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('image')]);
  await chooser.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await page.click('#ask [value="canvas"]');
  const set = async (label, v) => { await page.getByLabel(label).fill(v); await page.getByLabel(label).press('Tab'); };
  await set('Bayangan', '10'); await set('Hitam-putih %', '100');
  await page.selectOption('[title="Blend mode"]', 'multiply');
  const [o] = await objects();
  assert.equal(o.filters.grayscale, 100); assert.equal(o.blend, 'multiply');
  const png = (await exportAs('png')).toString('base64');
  const pixels = await page.evaluate(async src => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
    const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    return [[540, 675], [500, 635]].map(([a, b]) => [...x.getImageData(a, b, 1, 1).data]);
  }, `data:image/png;base64,${png}`);
  assert.ok(pixels[0][0] === pixels[0][1] && pixels[0][0] < 100, 'tengah harus abu-abu: ' + pixels[0]);
  assert.ok(pixels[1][0] > 240, 'area transparan tidak boleh hitam: ' + pixels[1]);
  assert.match((await exportAs('svg')).toString(), /mix-blend-mode:multiply/);
});

await test('text box membungkus, flip, sebar, drop gambar', async ({ click, page, objects }) => {
  await click('text');
  await page.getByLabel('Text box').check();
  await page.getByLabel('Lebar box (px)').fill('200'); await page.getByLabel('Lebar box (px)').press('Tab');
  await page.getByLabel('Teks', { exact: true }).fill('satu dua tiga empat lima'); await page.getByLabel('Teks', { exact: true }).press('Tab');
  let [t] = await objects();
  assert.ok(t.wrapped.includes('\n') && t.w === 200);
  await page.getByText('Flip ↔').click();
  assert.equal((await objects())[0].flipX, true);
  await click('rect'); await click('rect');
  for (const [i, x] of [[1, '100'], [2, '900']]) {
    await page.locator('#layers li').nth(2 - i).locator('button').first().click();
    await page.getByLabel('X (px)').fill(x); await page.getByLabel('X (px)').press('Tab');
  }
  await page.keyboard.press('Escape'); await page.locator('canvas').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+a'); await page.getByText('Sebar ↔').click();
  const gaps = (await objects()).map(o => [o.x - o.w / 2, o.x + o.w / 2]).sort((a, b) => a[0] + a[1] - b[0] - b[1]);
  assert.ok(Math.abs((gaps[1][0] - gaps[0][1]) - (gaps[2][0] - gaps[1][1])) < .01);
  await page.evaluate(() => {
    const data = new DataTransfer(), svg = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
    data.items.add(new File([svg], 'jatuh.svg', { type: 'image/svg+xml' }));
    const c = document.querySelector('canvas'), r = c.getBoundingClientRect();
    c.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
  });
  await page.click('#ask [value="canvas"]');
  await page.locator('#layers li').nth(3).waitFor();
  assert.equal((await objects())[3].name, 'jatuh.svg');
});

await test('panah, gambar bebas, ruler, menu klik kanan', async ({ click, page, objects }) => {
  await click('arrow'); await click('ruler'); await click('free');
  const b = await page.locator('canvas').boundingBox(), x = b.x + b.width / 2, y = b.y + 100;
  await page.mouse.move(x - 60, y); await page.mouse.down(); await page.mouse.move(x + 60, y + 40, { steps: 8 }); await page.mouse.up();
  let list = await objects();
  assert.ok(list.length === 2 && list[1].open && list[1].points.length > 3);
  await page.locator('canvas').click({ button: 'right', position: { x: b.width / 2, y: b.height / 2 } });
  await page.locator('#menu').getByText('Paling belakang').click();
  await page.locator('canvas').click({ button: 'right', position: { x: b.width / 2, y: b.height / 2 } });
  await page.locator('#menu').getByText('Duplikat').click();
  list = await objects();
  assert.equal(list.length, 3);
});

// Meniru HP lewat alamat Wi-Fi: layar sentuh kecil dan tanpa crypto.randomUUID.
{
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  await context.addInitScript(() => { delete Crypto.prototype.randomUUID; });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await page.goto(server.resolvedUrls.local[0]);
    await page.waitForFunction(() => document.title.startsWith('Proyek'));
    await openMenu(page, 'rect'); await page.tap('[data-a="rect"]');
    assert.equal(await page.locator('#layers li').count(), 1);
    const b = await page.locator('canvas').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    const cdp = await context.newCDPSession(page), before = await page.screenshot();
    const touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }] : [] });
    await touch('touchStart', 40); await touch('touchMove', 120); await touch('touchEnd');
    await page.waitForTimeout(200);
    assert.notDeepEqual(await page.screenshot(), before, 'cubit harus memperbesar');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: '/tmp/hp.png' });
    assert.deepEqual(errors, []);
    console.log('lolos  layar HP: tambah objek dan cubit');
  } catch (e) { failed++; console.log('GAGAL  layar HP\n', e.message); }
  await context.close();
}

await test('seret layer, huruf besar, garis putus', async ({ click, page, objects, exportAs }) => {
  await click('rect'); await click('text');
  await page.getByLabel('Huruf besar').check(); await page.getByLabel('Garis putus').check();
  await page.getByLabel('Outline', { exact: true }).fill('4'); await page.getByLabel('Outline', { exact: true }).press('Tab');
  assert.equal((await objects())[1].wrapped, 'TEKS BARU');
  assert.match((await exportAs('svg')).toString(), /stroke-dasharray/);
  await page.locator('#layers li').nth(0).dragTo(page.locator('#layers li').nth(1));
  assert.equal((await objects())[0].kind, 'text');
});

await test('cari SVG masuk pustaka, ketebalan, edit per huruf', async ({ click, page, objects, exportAs }) => {
  await page.route('https://api.iconify.design/**', route => route.fulfill(route.request().url().includes('/search')
    ? { contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"icons":["mdi:kopi"],"collections":{}}' }
    : { contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512"/></svg>' }));
  await page.click('#svg-open'); await page.fill('#svg input', 'kopi'); await page.click('#svg-go');
  await page.click('#svg-grid button'); await page.getByText('masuk Pustaka Elemen').first().waitFor();
  await page.click('#svg >> text=Tutup');
  assert.match(await page.locator('#lib-tabs').innerText(), /SVG \(1\)/);
  await click('text');
  await page.getByLabel('Ketebalan', { exact: true }).fill('900');
  await page.locator('.letters button', { hasText: 'T' }).first().click();
  await page.getByLabel('Besar huruf %').fill('200');
  await page.getByLabel('Warna huruf').fill('#ff0000');
  const [t] = await objects();
  assert.equal(t.weight, 900); assert.equal(t.chars[0].size, 200); assert.equal(t.chars[0].fill, '#ff0000');
  assert.match((await exportAs('svg')).toString(), /fill="#ff0000"/);
  assert.equal((await exportAs('pdf')).subarray(0, 4).toString(), '%PDF');
  await page.screenshot({ path: '/tmp/ui.png' });
});

await test('tema gelap tidak mengubah hasil desain', async ({ click, page, exportAs }) => {
  await click('rect'); await click('text');
  const before = await exportAs('png'), theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  await page.screenshot({ path: '/tmp/light.png' });
  await page.click('#theme'); assert.equal(await theme(), 'dark');
  assert.ok((await exportAs('png')).equals(before));
  await page.screenshot({ path: '/tmp/dark.png' });
  await page.reload(); await page.getByText('Membuka').waitFor(); assert.equal(await theme(), 'dark');
  assert.ok(await page.locator('header svg').count() > 5);
});

await test('objek besar terpotong di tepi kanvas', async ({ click, page }) => {
  await click('rect');
  for (const l of ['Lebar (px)', 'Tinggi (px)']) { await page.getByLabel(l).fill('4000'); await page.getByLabel(l).press('Tab'); }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // Piksel di area kerja (pinggir kiri) harus tetap kosong, tengah kanvas berwarna.
  const [edge, middle] = await page.evaluate(() => {
    const c = document.querySelector('canvas'), x = c.getContext('2d');
    return [[5, c.height / 2], [c.width / 2, c.height / 2]].map(([a, b]) => x.getImageData(a, b, 1, 1).data[3]);
  });
  assert.equal(edge, 0); assert.equal(middle, 255);
});

await test('ubah sudut gambar', async ({ click, page, objects, exportAs }) => {
  const data = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#080'; x.fillRect(0, 0, 200, 200); return c.toDataURL().split(',')[1]; });
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click('image')]);
  await chooser.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') });
  await page.click('#ask [value="canvas"]');
  await page.getByText('Ubah sudut bebas').click();
  const b = await page.locator('canvas').boundingBox(), z = Math.min((b.width - 60) / 1080, (b.height - 60) / 1350);
  const at = (x, y) => [b.x + (b.width - 1080 * z) / 2 + x * z, b.y + (b.height - 1350 * z) / 2 + y * z];
  await page.mouse.move(...at(640, 775)); await page.mouse.down(); await page.mouse.move(...at(900, 1000), { steps: 5 }); await page.mouse.up();
  const [o] = await objects();
  assert.ok(o.quad && o.w > 300 && o.h > 300, JSON.stringify([o.w, o.h]));
  await page.screenshot({ path: '/tmp/warp.png' });
  assert.match((await exportAs('svg')).toString(), /<image /);
});

await test('situs aset: kategori, cari, tautan', async ({ page }) => {
  await page.click('#sites-open');
  assert.equal(await page.locator('#site-list details').count(), 24);
  assert.equal(await page.locator('#site-list details[open]').count(), 0);
  await page.fill('#sites input', 'mockup');
  const links = await page.locator('#site-list a').evaluateAll(a => a.map(x => x.href));
  assert.ok(links.length > 8 && links.every(h => h.startsWith('https://')));
  await page.screenshot({ path: '/tmp/sites.png' });
});

await test('pilih font dari daftar', async ({ click, page, objects, exportAs }) => {
  // CDN ditiru dengan font lokal supaya uji tidak butuh internet.
  const ttf = await readFile('/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf').catch(() => null);
  if (!ttf) return console.log('(dilewati: tidak ada font lokal untuk tiruan)');
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ body: ttf, contentType: 'font/ttf', headers: { 'access-control-allow-origin': '*' } }));
  await click('text');
  await page.getByText('Font: sans-serif').click();
  assert.ok(await page.locator('#font-list div button').count() >= 30);
  await page.fill('#fonts input', 'bebas');
  await page.screenshot({ path: '/tmp/fonts.png' });
  await page.getByRole('button', { name: 'Bebas Neue' }).click();
  await page.locator('#fonts').waitFor({ state: 'detached' });
  assert.equal((await objects())[0].font, '"Bebas Neue"');
  assert.equal((await exportAs('pdf')).subarray(0, 4).toString(), '%PDF');
  await page.getByText('Tersimpan di browser').or(page.getByText('Diekspor')).first().waitFor();
});

await browser.close(); await server.close();
process.exit(failed ? 1 : 0);
