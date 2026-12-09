// Kiểm tự nhận diện người (pose.js + app.js) bằng camera giả dựng từ ẢNH NGƯỜI THẬT.
// Repo public nên không giữ ảnh người: truyền đường dẫn ảnh qua ANH (người đứng toàn thân, nhìn thẳng, vai thẳng góc máy) —
// ảnh đã dùng: https://commons.wikimedia.org/wiki/File:Full_body_portrait_of_a_woman_standing_in_front_of_a_tree_with_light_coloured_flowers_(AM_76050-2).jpg
// (bản phim âm → AM=1 để đảo màu). Cần mạng: thư viện + model tải từ CDN như trên máy người dùng.
// ANH=/đường/dẫn/full.jpg AM=1 NODE_PATH="../web_task/node_modules" node tests/nguoi.js   (cần server 8765)
const puppeteer = require('puppeteer');
const fs = require('fs'), os = require('os'), assert = require('assert');
const OUT = process.env.OUT || os.tmpdir() + '/khung-ngam-test'; fs.mkdirSync(OUT, { recursive: true });
const URL = process.env.URL || 'http://localhost:8765/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (!process.env.ANH) { console.log('Thiếu ANH=<ảnh người> — bỏ qua'); process.exit(0); }

// ảnh → video y4m dọc 480×640 (ảnh đặt giữa, viền xám), 30 khung giống nhau; trả vị trí ảnh trong video để đối chiếu
async function makeVideo(b, file) {
  const W = 480, H = 640, p = await b.newPage();
  const src = 'data:image/jpeg;base64,' + fs.readFileSync(process.env.ANH).toString('base64');
  const r = await p.evaluate(async (src, W, H, inv) => {
    const im = new Image(); im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#777'; x.fillRect(0, 0, W, H);
    const k = Math.min(W / im.width, H / im.height), w = im.width * k, h = im.height * k, ox = (W - w) / 2, oy = (H - h) / 2;
    if (inv) x.filter = 'invert(1)';
    x.drawImage(im, ox, oy, w, h);
    return { rgba: Array.from(x.getImageData(0, 0, W, H).data), k, ox, oy };
  }, src, W, H, !!process.env.AM);
  await p.close();
  const Y = Buffer.alloc(W * H), U = Buffer.alloc(W * H / 4), V = Buffer.alloc(W * H / 4), d = r.rgba;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; Y[y * W + x] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    if (!(x & 1) && !(y & 1)) { const j = (y / 2) * (W / 2) + x / 2; U[j] = Math.round(128 - 0.169 * d[i] - 0.331 * d[i + 1] + 0.5 * d[i + 2]); V[j] = Math.round(128 + 0.5 * d[i] - 0.419 * d[i + 1] - 0.081 * d[i + 2]); }
  }
  const fd = fs.openSync(file, 'w');
  fs.writeSync(fd, `YUV4MPEG2 W${W} H${H} F30:1 Ip A1:1 C420jpeg\n`);
  for (let t = 0; t < 30; t++) { fs.writeSync(fd, 'FRAME\n'); fs.writeSync(fd, Y); fs.writeSync(fd, U); fs.writeSync(fd, V); }
  fs.closeSync(fd);
  return { W, H, k: r.k, ox: r.ox, oy: r.oy };
}

(async () => {
  const b0 = await puppeteer.launch({ headless: 'new' });
  const vid = OUT + '/nguoi.y4m', geo = await makeVideo(b0, vid); await b0.close();
  const b = await puppeteer.launch({ headless: 'new', args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + vid] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push('pageerror ' + e.message));
  // giả giọng đọc: ghi lại câu đã đọc
  await p.evaluateOnNewDocument(() => {
    window.__said = [];
    // speechSynthesis là getter chỉ đọc: gán thẳng bị bỏ qua im lặng
    Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [{ lang: 'vi-VN', name: 'giả' }], cancel() {}, speak(u) { window.__said.push(u.text); } } });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    try { if (!sessionStorage.getItem('daDatKeyCu')) { localStorage.setItem('kn-gemini-key', 'AIza-key-cu'); sessionStorage.setItem('daDatKeyCu', '1'); } } catch (e) { /* trang không có bộ nhớ (about:blank) */ }
  });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.waitForFunction(() => !document.getElementById('shutter').disabled, { timeout: 8000 });
  await sleep(500);
  assert.strictEqual(await p.evaluate(() => localStorage.getItem('kn-gemini-key')), null, 'key Gemini cũ phải bị xoá khỏi trình duyệt');
  const chip = (sel, txt) => p.evaluate((s, t) => [...document.querySelectorAll(s)].find((c) => c.textContent.startsWith(t)).click(), sel, txt);
  const trang = () => p.evaluate(() => { const a = KN.st.assist; return { auto: a.auto, phase: a.phase, step: asStep.textContent, msg: asMsg.textContent, pose: asPose.textContent, p: a.pts[0], box: a.box, dir: a.dir, voice: !asVoice.hidden }; });

  // 1) chọn Người → tự tải bộ nhận diện → tự đặt chủ thể, KHÔNG cần kéo nút
  await chip('#scenes .chip', 'Người');
  const s0 = await trang();
  assert.strictEqual(s0.auto, 'loading', 'chọn Người phải bắt đầu tải bộ nhận diện');
  assert(/Đang tải bộ nhận diện/.test(s0.msg), s0.msg);
  const t0 = Date.now();
  await p.waitForFunction(() => KN.st.assist.phase === 'guide', { timeout: 90000 });
  console.log('PASS tự nhận ra người và sang bước căn khung sau', ((Date.now() - t0) / 1000).toFixed(1), 's');
  await sleep(600);
  const s1 = await trang();
  assert(/Tự nhận diện/.test(s1.step), s1.step);
  // 2) chấm nằm giữa hai mắt: mắt ở (498, 300) của ảnh 960×1264 (số đo của tests/pose.test.js)
  const want = await p.evaluate((g) => {
    const vw = video.videoWidth, vh = video.videoHeight, W = stage.clientWidth, H = stage.clientHeight, sc = Math.max(W / vw, H / vh);
    const vx = (g.ox + 498 * g.k) / g.W, vy = (g.oy + 300 * g.k) / g.H;
    return { x: (W - vw * sc) / 2 + vx * vw * sc, y: (H - vh * sc) / 2 + vy * vh * sc, head: 130 * g.k / g.H * vh * sc };
  }, geo);
  const off = Math.hypot(s1.p.x - want.x, s1.p.y - want.y);
  assert(off < 0.3 * want.head, `chấm lệch mắt ${off.toFixed(1)}px (đầu ${want.head.toFixed(0)}px)`);
  assert(Math.abs(s1.box.h / want.head - 1) < 0.2, `cỡ đầu đo ${s1.box.h.toFixed(0)} vs thật ${want.head.toFixed(0)}`);
  console.log('PASS chấm trên mắt (lệch', off.toFixed(1), 'px), cỡ đầu', s1.box.h.toFixed(0), '/', want.head.toFixed(0), 'px');
  assert.strictEqual(s1.pose, '', 'Cận mặt không góp ý dáng');
  // người đứng xa (đầu nhỏ hơn viền Cận mặt nhiều lần) → bảo tiến lại TRƯỚC khi chỉ lia máy
  assert(/^Tiến lại gần/.test(s1.msg), s1.msg);
  await p.screenshot({ path: OUT + '/n1-can-mat.png' });

  // 3) Toàn thân: người đứng nghiêm vai thẳng góc máy → góp ý xoay chéo cho người mẫu; câu chính là việc của người chụp
  await chip('#asOpts .chip', 'Toàn thân'); await sleep(800);
  const s2 = await trang();
  assert(/Người mẫu: Xoay người chéo/.test(s2.pose), s2.pose);
  assert(!/Mất dấu|Không thấy/.test(s2.msg), s2.msg);
  console.log('PASS Toàn thân:', s2.msg, '|', s2.pose);
  await p.screenshot({ path: OUT + '/n2-toan-than.png' });

  // 4) đọc to: nút hiện khi tự nhận diện; bật → đọc câu mở khoá rồi đọc lời chỉ dáng sau khi câu đứng yên
  assert(s2.voice, 'thiếu nút đọc to');
  await p.click('#asVoice'); await sleep(2000);
  const said = await p.evaluate(() => window.__said);
  assert(said.some((x) => /Xoay người chéo/.test(x)), JSON.stringify(said));
  await sleep(1500);
  const said2 = await p.evaluate(() => window.__said.length);
  assert.strictEqual(said2, said.length, 'cùng một câu không được đọc lặp liên tục');
  console.log('PASS đọc to:', JSON.stringify(said));

  // 4b) người chưa biết tạo dáng: mở thẻ dáng mẫu (hình người que), chọn "Tay đút túi" → dẫn từng bước, câu đọc to theo dáng
  const vien0 = await p.evaluate(() => document.getElementById('overlay').toDataURL());
  await chip('#asOpts .chip', '🧍'); await sleep(300);
  const ps = await p.evaluate(() => ({ open: !psheet.hidden, names: [...document.querySelectorAll('#psList .grow b')].map((b) => b.textContent), drawn: [...document.querySelectorAll('#psList canvas')].every((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 200) n++; return n > 40; }) }));
  assert(ps.open && ps.names.length >= 4 && /dễ nhất/.test(ps.names[0]) && ps.drawn, JSON.stringify(ps));
  await p.screenshot({ path: OUT + '/n4-chon-dang.png' });
  await p.evaluate(() => [...document.querySelectorAll('#psList .grow')].find((b) => b.textContent.startsWith('Tay đút túi')).click());
  await sleep(2200);
  const s4 = await trang();
  // viền canh khung đổi theo dáng mẫu (không còn là viền dáng đứng nghiêm)
  assert.notStrictEqual(await p.evaluate(() => document.getElementById('overlay').toDataURL()), vien0, 'viền canh khung không đổi theo dáng mẫu');
  assert(/^Dáng Tay đút túi \(1\/3\): Xoay người chéo/.test(s4.pose), s4.pose);
  const said4 = await p.evaluate(() => window.__said);
  assert(/Xoay người chéo/.test(said4[said4.length - 1]), JSON.stringify(said4));
  console.log('PASS dáng mẫu:', ps.names.join(' · '), '→', s4.pose);
  await p.screenshot({ path: OUT + '/n5-dan-dang.png' });

  // 4c) AI gợi ý dáng qua Apps Script của Meeting Translator (GIẢ — chặn request): chưa kết nối → chỉ đường sang Meeting Translator,
  // không gửi gì; có kết nối (mt.connection) → gửi 1 ảnh nhỏ + token, dáng AI chọn lên đầu kèm lý do + mẹo; token sai → báo dán lại
  const GAS = 'https://script.google.com/macros/s/GIA-THU/exec', reqs = []; let mode = 'ok';
  await p.setRequestInterception(true);
  p.on('request', (rq) => {
    if (!rq.url().startsWith(GAS)) return rq.continue();
    reqs.push({ type: rq.headers()['content-type'], body: JSON.parse(rq.postData()) });
    const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (mode === 'bad') return rq.respond({ status: 200, headers: H, body: JSON.stringify({ ok: false, error: 'UNAUTHORIZED', message: 'Token không đúng.' }) });
    rq.respond({ status: 200, headers: H, body: JSON.stringify({ ok: true, text: JSON.stringify({ picks: [{ id: 'sit', why: 'Phía sau có bờ tường thấp để ngồi' }, { id: 'walk', why: 'Lối đi rộng' }], tip: 'Ngồi lệch về phía trái ảnh, quay mặt về phía sáng' }) }) });
  });
  // bản trước lưu thẳng key Gemini: mở lại trang phải xoá nó
  await chip('#asOpts .chip', '🧍'); await sleep(200);
  await p.click('#psAi'); await sleep(300);
  assert(await p.evaluate(() => !psKeyBox.hidden && /meeting-translator/.test(psMt.href)), 'chưa kết nối phải chỉ sang Meeting Translator');
  assert.strictEqual(reqs.length, 0, 'chưa kết nối mà đã gửi ảnh');
  await p.evaluate((u) => localStorage.setItem('mt.connection', JSON.stringify({ url: u, token: 'token-thu-123' })), GAS);
  await p.click('#psAi');
  await p.waitForFunction(() => /AI chọn/.test(psList.textContent), { timeout: 10000 });
  const ai = await p.evaluate(() => ({ first: [...document.querySelectorAll('#psList .grow b')].slice(0, 2).map((b) => b.textContent), why: document.querySelector('#psList .grow .ai').textContent, tip: psAiMsg.textContent, box: !psKeyBox.hidden }));
  const rq0 = reqs[0].body;
  assert(/^text\/plain/.test(reqs[0].type), 'phải gửi text/plain (Apps Script không trả lời preflight)');
  assert(rq0.action === 'vision' && rq0.token === 'token-thu-123' && rq0.mimeType === 'image/jpeg' && rq0.image.length > 1000 && /Toàn thân/.test(rq0.prompt), 'request sai');
  assert(!JSON.stringify(rq0).includes('AIza') && !('key' in rq0), 'trang không được gửi key Gemini');
  assert(/^Ngồi/.test(ai.first[0]) && /^Đang bước đi/.test(ai.first[1]) && /bờ tường/.test(ai.why) && /Ngồi lệch/.test(ai.tip) && !ai.box, JSON.stringify(ai));
  console.log('PASS AI gợi ý dáng qua Apps Script:', ai.first.join(' · '), '|', ai.why, '|', ai.tip, '| ảnh gửi', Math.round(rq0.image.length * 0.75 / 1024), 'KB');
  await p.screenshot({ path: OUT + '/n6-ai-goi-y.png' });
  mode = 'bad'; await p.click('#psAi');
  await p.waitForFunction(() => /Token của Meeting Translator/.test(psAiMsg.textContent), { timeout: 10000 });
  console.log('PASS token sai → chỉ cách dán lại');
  await p.evaluate(() => (psheet.hidden = true));
  await p.setRequestInterception(false);

  // 5) chạm vào khung ngắm không giành chủ thể khỏi máy
  const r = await p.evaluate(() => { const r = stage.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await p.touchscreen.tap(r.x + r.w * 0.8, r.y + r.h * 0.8); await sleep(400);
  const s3 = await trang();
  assert.strictEqual(s3.auto, 'on'); assert(Math.hypot(s3.p.x - want.x, s3.p.y - want.y) < 0.3 * want.head, 'chạm làm chấm nhảy');
  console.log('PASS chạm khung ngắm không làm mất tự nhận diện');

  // 6) chụp: bối cảnh gam màu nhận ô mặt
  await p.click('#shutter'); await sleep(1500);
  const shot = await p.evaluate(() => KN.shot());
  assert(shot.main === 'person' && shot.box && shot.box.w > 0, JSON.stringify(shot));
  console.log('PASS ảnh chụp mang ô mặt cho gợi ý màu');

  // 7) khổ máy tính
  const p2 = await b.newPage();
  await p2.setViewport({ width: 1366, height: 820 });
  await p2.goto(URL, { waitUntil: 'networkidle0' });
  await p2.waitForFunction(() => !document.getElementById('shutter').disabled, { timeout: 8000 });
  await p2.evaluate(() => [...document.querySelectorAll('#scenes .chip')].find((c) => c.textContent.startsWith('Người')).click());
  await p2.waitForFunction(() => KN.st.assist.phase === 'guide', { timeout: 90000 });
  await p2.evaluate(() => [...document.querySelectorAll('#asOpts .chip')].find((c) => c.textContent.startsWith('Bán thân')).click());
  await sleep(800);
  await p2.screenshot({ path: OUT + '/n3-may-tinh.png' });

  assert.deepStrictEqual(errs, []);
  console.log('\nTất cả PASS — ảnh ở', OUT);
  await b.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
