// Kiểm phần đọc dáng của pose.js (không cần trình duyệt): node tests/pose.test.js
// Điểm khớp lấy từ MediaPipe Pose chạy trên 2 ảnh thật (Wikimedia Commons) — chỉ giữ số, không giữ ảnh:
// FULL = người đứng nghiêm toàn thân, vai thẳng góc máy, tay đút túi (ảnh 960×1264, đầu cao ~130 px đo tay);
// HALF = chân dung cận mặt nhìn thẳng (960×555, đầu cao ~350 px kể cả khăn).
require('../pose.js');
const assert = require('assert'), P = globalThis.Pose;
const pts = (a) => a.map(([x, y, v]) => ({ x, y, v }));
const FULL = [[497,317,1],[507,299,1],[515,298,1],[523,297,1],[488,302,1],[482,303,1],[476,304,1],[537,302,1],[469,311,1],[514,336,1],[490,338,1],[594,404,1],[429,412,1],[619,528,0.97],[392,533,0.88],[560,600,0.89],[404,616,0.83],[540,627,0.82],[401,644,0.77],[541,620,0.82],[410,636,0.78],[541,609,0.8],[416,626,0.76],[550,672,1],[458,670,1],[556,861,0.98],[463,857,0.98],[544,1032,0.98],[483,1031,0.98],[543,1054,0.8],[495,1054,0.84],[553,1092,0.97],[448,1088,0.97]];
const HALF = [[395,241,1],[427,192,1],[444,192,1],[459,192,1],[365,189,1],[340,187,1],[317,185,1],[481,208,1],[285,195,1],[422,300,1],[347,301,1],[581,495,1],[111,522,1],[711,791,0.33],[53,847,0.17],[697,1049,0.04],[52,1142,0.01],[730,1137,0.04],[14,1235,0.01],[669,1155,0.07],[70,1249,0.03],[651,1121,0.07],[91,1212,0.03],[537,1087,0],[246,1107,0],[549,1564,0],[276,1571,0],[566,1951,0],[293,1992,0],[572,2023,0],[287,2068,0],[544,2095,0],[363,2135,0]];
const I = P.I;
let n = 0; const t = (name, fn) => { fn(); n++; console.log('PASS', name); };

const full = pts(FULL), R = { x: 0, y: 0, w: 960, h: 1264 };
t('đo mắt + cỡ đầu ảnh toàn thân sát số đo tay', () => {
  const f = P.read(full);
  assert(Math.abs(f.eye.x - 498) < 3 && Math.abs(f.eye.y - 300) < 3, JSON.stringify(f.eye));
  assert(f.H > 110 && f.H < 150, 'H=' + f.H);
  assert(Math.abs(f.turn) < 0.3, 'nhìn thẳng mà turn=' + f.turn);
});
t('cận mặt: cỡ đầu đo được, nhìn thẳng, không góp ý dáng', () => {
  const h = pts(HALF), f = P.read(h);
  assert(f.H > 300 && f.H < 420, 'H=' + f.H);
  const a = P.advise(h, { x: 0, y: 0, w: 960, h: 555 }, 'face', f);
  assert.strictEqual(a.model, null);
});
t('không thấy mắt → không coi là người', () => {
  const h = pts(HALF); h[I.eyeL].v = 0.1;
  assert.strictEqual(P.read(h), null);
});
t('quay mặt hẳn sang trái màn hình → turn âm rõ', () => {
  const h = pts(HALF); h[I.nose].x = 300;
  assert(P.read(h).turn < -0.3);
});
t('đứng vai thẳng góc máy → bảo xoay chéo', () => {
  const a = P.advise(full, R, 'full', P.read(full));
  assert(/Xoay người chéo/.test(a.model), a.model);
  assert.strictEqual(a.cam, null);
});
// xoay chéo: vai hẹp lại còn ~0,85 đầu
const turned = () => { const q = pts(FULL); q[I.shL].x = 560; q[I.shR].x = 455; return q; };
t('đã xoay chéo, tay đút túi, hai chân thẳng đều → bảo dồn trọng tâm một chân', () => {
  const q = turned(), a = P.advise(q, R, 'full', P.read(q));
  assert(/Dồn trọng tâm/.test(a.model), a.model);
});
t('bán thân thì không bắt lỗi chân', () => {
  const q = turned(), a = P.advise(q, R, 'half', P.read(q));
  assert.strictEqual(a.model, null);
});
t('hai tay buông thẳng sát hông → bảo chống hông/cầm đồ', () => {
  const q = turned();
  q[I.elL] = { x: 565, y: 540, v: 1 }; q[I.wrL] = { x: 568, y: 670, v: 1 };
  q[I.elR] = { x: 450, y: 540, v: 1 }; q[I.wrR] = { x: 447, y: 670, v: 1 };
  const a = P.advise(q, R, 'half', P.read(q));
  assert(/buông thẳng hai tay/.test(a.model), a.model);
});
t('khuỵu một gối → dáng ổn, không nhắc gì', () => {
  const q = turned(); q[I.knR].x = 500; // gối phải đẩy ra trước
  const a = P.advise(q, R, 'full', P.read(q));
  assert.strictEqual(a.model, null, a.model);
});
t('mép dưới cắt ngang đầu gối → nhắc người chụp', () => {
  const a = P.advise(full, { x: 0, y: 0, w: 960, h: 880 }, 'half', P.read(full));
  assert(/đầu gối/.test(a.cam), a.cam);
});
t('toàn thân mà mép dưới sát bàn chân → nhắc lùi ra', () => {
  const a = P.advise(full, { x: 0, y: 0, w: 960, h: 1045 }, 'full', P.read(full));
  assert(/bàn chân/.test(a.cam), a.cam);
});
t('khung cắt mất đỉnh đầu (không phải cận mặt) → nhắc', () => {
  const a = P.advise(full, { x: 0, y: 260, w: 960, h: 1000 }, 'full', P.read(full));
  assert(/đỉnh đầu/.test(a.cam), a.cam);
});
// ---------- Dáng mẫu: dẫn từng bước ----------
const co = (lm, id, opt) => P.coach(lm, P.read(lm), id, opt);
t('dáng mẫu: người đứng thẳng góc → bước 1 là xoay chéo', () => {
  const r = co(full, 'pocket', 'full');
  assert(r.i === 1 && r.n === 3 && /Xoay người chéo/.test(r.say), JSON.stringify(r));
});
t('Tay đút túi: đã xoay + tay trong túi → còn bước dồn trọng tâm; khuỵu gối → xong', () => {
  const q = turned(), r = co(q, 'pocket', 'full');
  assert(r.i === 3 && /Dồn trọng tâm/.test(r.say), JSON.stringify(r));
  q[I.knR].x = 500; assert(co(q, 'pocket', 'full').done);
});
t('bán thân bỏ bước chân (không thấy chân)', () => {
  const r = co(turned(), 'pocket', 'half');
  assert(r.done && r.name === 'Tay đút túi', JSON.stringify(r));
});
t('Khoanh tay: tay chưa khoanh → nhắc; cổ tay bắt chéo trước ngực → xong', () => {
  const q = turned(); assert(/Khoanh hai tay/.test(co(q, 'cross', 'half').say));
  const q1 = turned(); q1[I.wrR] = { x: 545, y: 520, v: 1 }; assert(!co(q1, 'cross', 'half').done, 'mới một tay sang thì chưa phải khoanh');
  q[I.wrL] = { x: 470, y: 520, v: 1 }; q[I.wrR] = { x: 545, y: 520, v: 1 }; // cổ tay trái (bên phải màn hình) sang trái và ngược lại
  assert(co(q, 'cross', 'half').done);
});
t('Ngồi: đang đứng → nhắc ngồi; đùi nằm ngang → xong bước ngồi', () => {
  const q = turned(); assert(/Ngồi xuống/.test(co(q, 'sit', 'full').say));
  q[I.knL].y = 700; q[I.knR].y = 700; q[I.anL].y = 880; q[I.anR].y = 880;
  assert(co(q, 'sit', 'full').done, JSON.stringify(co(q, 'sit', 'full')));
});
t('Nghiêng đầu + Mặt chếch ¾ trên ảnh cận mặt', () => {
  const h = pts(HALF);
  assert(/Nghiêng đầu/.test(co(h, 'tilt', 'face').say)); assert(/Quay mặt chếch/.test(co(h, 'quarter', 'face').say));
  h[I.eyeL].y = 205; assert(co(h, 'tilt', 'face').done);
  h[I.nose].x = 340; assert(co(h, 'quarter', 'face').done); // quay vừa phải
  h[I.nose].x = 290; assert(!co(h, 'quarter', 'face').done); // quay hẳn thì không đạt
});
t('Tay chạm tóc: tay không thấy → nhắc; cổ tay lên sát đầu → xong', () => {
  const h = pts(HALF); assert(/Xoay người chéo/.test(co(h, 'head', 'face').say)); // vai ảnh cận đang thẳng góc máy
  h[I.shL].x = 450; h[I.shR].x = 200; assert(/vén tóc/.test(co(h, 'head', 'face').say));
  h[I.wrL] = { x: 470, y: 120, v: 0.6 }; assert(co(h, 'head', 'face').done);
});
t('Đang bước đi: đứng nghiêm → nhắc bước', () => {
  assert(/Bước một chân/.test(co(full, 'walk', 'full').say));
  const q = pts(FULL); q[I.anR].y = 1100; assert(co(q, 'walk', 'full').done);
});
t('mỗi dáng có tên, lời "dùng khi nào", hình và bước hợp lệ; câu nói không dùng trái/phải', () => {
  P.POSES.forEach((p) => {
    assert(p.name && p.when && p.fig && p.for.length && p.steps.length, p.id);
    const r = co(pts(HALF), p.id, p.for[0]); assert(r && !/trái|phải/.test(r.say || ''), p.id);
  });
});
// ---------- AI gợi ý dáng: lời nhắn + đọc câu trả lời ----------
t('lời nhắn AI chỉ liệt kê dáng hợp kiểu chụp', () => {
  const f = P.aiPrompt('face');
  assert(/- quarter:/.test(f) && !/- sit:/.test(f) && /Cận mặt/.test(f));
});
t('đọc câu trả lời AI: bỏ id lạ, id trùng, dáng không hợp kiểu chụp; cắt lý do quá dài; bỏ rào ```json', () => {
  const r = P.aiParse('```json\n' + JSON.stringify({ picks: [{ id: 'sit', why: 'Có bậc thềm' }, { id: 'bay', why: 'bịa' }, { id: 'sit', why: 'trùng' }, { id: 'quarter', why: 'không hợp toàn thân' }, { id: 'walk', why: 'x'.repeat(300) }], tip: 'Đứng quay lưng về nắng' }) + '\n```', 'full');
  assert.deepStrictEqual(r.picks.map((p) => p.id), ['sit', 'walk']);
  assert(r.picks[1].why.length === 120 && r.tip === 'Đứng quay lưng về nắng');
});
t('câu trả lời hỏng hoặc không có dáng hợp lệ → null', () => {
  assert.strictEqual(P.aiParse('không phải json', 'full'), null);
  assert.strictEqual(P.aiParse('{"picks":[{"id":"bay"}]}', 'full'), null);
});
console.log(`\n${n}/${n} PASS`);
