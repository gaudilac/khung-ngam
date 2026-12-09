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
console.log(`\n${n}/${n} PASS`);
