// pose.js — nhận diện người bằng MediaPipe Pose (chạy ngay trên máy, ảnh không gửi đi đâu) + đọc dáng thành lời khuyên.
// Phần đọc dáng (window.Pose.read/advise) không đụng DOM, chạy được trong Node để test.
(function (root) {
  'use strict';
  const VER = '1.3.0', CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@' + VER;
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  // chỉ số điểm khớp của MediaPipe Pose (L/R là trái/phải CỦA NGƯỜI được chụp)
  const I = { nose: 0, eyeL: 2, eyeR: 5, earL: 7, earR: 8, mouthL: 9, mouthR: 10, shL: 11, shR: 12, elL: 13, elR: 14,
    wrL: 15, wrR: 16, hipL: 23, hipR: 24, knL: 25, knR: 26, anL: 27, anR: 28 };

  // ---------- Tải + chạy model (chỉ trong trình duyệt) ----------
  let loading = null;
  // tải một lần, dùng chung; thư viện ~15 MB + model ~6 MB nên chỉ tải khi người dùng chọn "Người"
  function load() {
    if (loading) return loading;
    loading = (async () => {
      const { FilesetResolver, PoseLandmarker } = await import(CDN + '/vision_bundle.mjs');
      const fs = await FilesetResolver.forVisionTasks(CDN + '/wasm');
      const opts = (delegate) => ({ baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      // GPU nhanh hơn nhiều trên điện thoại; máy không có WebGL2 thì lùi về CPU
      try { return await PoseLandmarker.createFromOptions(fs, opts('GPU')); } catch (e) { return PoseLandmarker.createFromOptions(fs, opts('CPU')); }
    })();
    loading.catch(() => { loading = null; }); // lỗi mạng thì lần chọn sau thử lại
    return loading;
  }
  let lastT = 0;
  // trả mảng 33 điểm {x, y, v} toạ độ 0..1 của khung hình video, hoặc null khi không thấy người
  function detect(pl, video) {
    const t = Math.max(lastT + 1, performance.now()); lastT = t; // MediaPipe đòi mốc thời gian tăng dần
    const r = pl.detectForVideo(video, t), lm = r.landmarks && r.landmarks[0];
    return lm ? lm.map((p) => ({ x: p.x, y: p.y, v: p.visibility == null ? 1 : p.visibility })) : null;
  }

  // ---------- Đọc dáng (điểm đã đổi sang toạ độ khung ngắm) ----------
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });
  const seen = (...ps) => ps.every((p) => p.v > 0.5);
  // góc tại khớp b (độ): 180 = duỗi thẳng
  function angle(a, b, c) {
    const u = [a.x - b.x, a.y - b.y], w = [c.x - b.x, c.y - b.y];
    const cos = (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) || 1);
    return Math.acos(Math.max(-1, Math.min(1, cos))) * 180 / Math.PI;
  }
  // mắt (điểm app bám, cũng là gốc của viền người), chiều cao đầu H (đỉnh đầu → cằm) và hướng mặt.
  // H đo từ hai thứ ít đổi khi quay đầu: khoảng hai tai (~H/1,85, ngắn lại khi quay nghiêng)
  // và mắt → miệng (~H/3,4, ngắn lại khi ngửa/cúi) — lấy cái lớn hơn. Hệ số đo trên ảnh chân dung thật.
  function read(lm) {
    const P = (k) => lm[I[k]];
    if (!seen(P('eyeL'), P('eyeR'), P('nose'))) return null;
    const eye = mid(P('eyeL'), P('eyeR')), ears = mid(P('earL'), P('earR')), mouth = mid(P('mouthL'), P('mouthR'));
    const earD = D(P('earL'), P('earR'));
    const H = Math.max(1.85 * earD, 3.4 * Math.abs(mouth.y - eye.y), 1);
    // mũi lệch hẳn về một bên so với giữa hai tai = đang quay mặt sang bên đó (theo chiều màn hình)
    const turn = earD > 0 ? (P('nose').x - ears.x) / earD : 0;
    return { eye: { x: eye.x, y: eye.y }, H, turn };
  }
  // Lời khuyên, xếp theo mức quan trọng. R = khung ảnh, opt = cận mặt/bán thân/toàn thân/trong cảnh.
  // cam: việc của người CHỤP (mép khung cắt người); model: việc của người ĐƯỢC CHỤP (tạo dáng) — câu này được đọc to.
  function advise(lm, R, opt, f) {
    const P = (k) => lm[I[k]], H = f.H, out = { cam: null, model: null };
    const bot = R.y + R.h, top = R.y;
    if (opt !== 'face' && f.eye.y - 0.55 * H < top) out.cam = 'Khung đang cắt mất đỉnh đầu — chúc máy xuống hoặc lùi ra một chút';
    // mép dưới cắt ngang khớp (gối, cổ chân, khuỷu, cổ tay) trông như người bị "cụt" — cắt ở giữa đoạn chi thì không sao
    const near = (p) => p.v > 0.3 && Math.abs(p.y - bot) < 0.3 * H && p.x > R.x && p.x < R.x + R.w;
    if (!out.cam) {
      if (opt === 'full' && (P('anL').y > bot - 0.15 * H || P('anR').y > bot - 0.15 * H)) out.cam = 'Mép dưới đang cắt mất bàn chân — lùi ra hoặc chúc máy xuống một chút';
      else if (near(P('knL')) || near(P('knR'))) out.cam = 'Mép dưới cắt ngang đầu gối — lùi ra cho thấy cả chân, hoặc tiến lại cắt ở giữa đùi';
      else if (near(P('anL')) || near(P('anR'))) out.cam = 'Mép dưới cắt ngang cổ chân — lùi ra cho thấy cả bàn chân';
      else if (opt !== 'face' && (near(P('elL')) || near(P('elR')) || near(P('wrL')) || near(P('wrR')))) out.cam = 'Mép dưới cắt ngang khuỷu tay/cổ tay — dịch khung lên hoặc xuống một chút cho khỏi cắt ở khớp';
    }
    if (opt === 'face' || opt === 'env') return out; // cận mặt không thấy thân, trong cảnh người quá nhỏ để chỉnh dáng
    const shW = seen(P('shL'), P('shR')) ? D(P('shL'), P('shR')) : 0;
    // vai thẳng góc với máy (rộng ~1,3 H): người trông bè và cứng. Xoay chéo thì vai hẹp còn ~0,9 H
    if (shW > 1.15 * H) { out.model = 'Xoay người chéo khoảng 45 độ, mặt vẫn hướng về máy'; return out; }
    // hai tay buông thẳng, ép sát hông
    const arm = (s, e, w, h) => seen(P(s), P(e), P(w), P(h)) && angle(P(s), P(e), P(w)) > 155 && P(w).y > P(h).y - 0.4 * H && Math.abs(P(w).x - P(h).x) < 0.7 * H;
    if (arm('shL', 'elL', 'wrL', 'hipL') && arm('shR', 'elR', 'wrR', 'hipR')) { out.model = 'Đừng buông thẳng hai tay — chống một tay lên hông, cho tay vào túi hoặc cầm một món đồ'; return out; }
    // toàn thân: hai chân thẳng, dồn đều — dáng đứng nghiêm
    if (opt === 'full' && seen(P('hipL'), P('knL'), P('anL'), P('hipR'), P('knR'), P('anR'))
      && angle(P('hipL'), P('knL'), P('anL')) > 170 && angle(P('hipR'), P('knR'), P('anR')) > 170 && Math.abs(P('anL').y - P('anR').y) < 0.2 * H) {
      out.model = 'Dồn trọng tâm vào một chân, chân kia hơi khuỵu gối hoặc bước lên trước'; return out;
    }
    return out;
  }

  // ---------- Dáng mẫu cho người chưa biết tạo dáng ----------
  // Mỗi dáng: hình người que (fig, đơn vị = chiều cao đầu, gốc giữa hai mắt, nhìn từ phía người chụp) + các bước.
  // Bước: ok(c) trả true/false, hoặc null khi không thấy phần người đó (vd bán thân không thấy chân) → bỏ qua.
  // Câu nói KHÔNG dùng trái/phải: người mẫu đứng ngược chiều người chụp, nói "tay trái" là dễ nhầm — "một tay" là đủ.
  const STAND = { sL: [-0.75, 1.1], sR: [0.75, 1.1], eL: [-0.9, 2.3], wL: [-0.95, 3.4], eR: [0.9, 2.3], wR: [0.95, 3.4],
    hL: [-0.45, 3.4], hR: [0.45, 3.4], kL: [-0.45, 5.1], kR: [0.45, 5.1], aL: [-0.45, 6.8], aR: [0.45, 6.8] };
  const fig = (o) => Object.assign({}, STAND, o);
  const TURN = { sL: [-0.5, 1.1], sR: [0.55, 1.15], hL: [-0.35, 3.4], hR: [0.4, 3.4] }; // xoay chéo: vai hẹp lại
  const REST = { kL: [-0.35, 5.1], aL: [-0.35, 6.8], kR: [0.05, 5.1], aR: [0.3, 6.8] }; // dồn trọng tâm, một gối khuỵu
  function ctxOf(lm, f) {
    const P = (k) => lm[I[k]], H = f.H, see = (...k) => k.every((x) => P(x).v > 0.5);
    const knee = see('hipL', 'knL', 'anL', 'hipR', 'knR', 'anR') ? Math.min(angle(P('hipL'), P('knL'), P('anL')), angle(P('hipR'), P('knR'), P('anR'))) : null;
    const cx = (P('shL').x + P('shR').x) / 2;
    const onHip = (s) => see('sh' + s, 'el' + s, 'wr' + s, 'hip' + s) && D(P('wr' + s), P('hip' + s)) < 0.9 * H
      && angle(P('sh' + s), P('el' + s), P('wr' + s)) < 140 && Math.abs(P('el' + s).x - cx) > Math.abs(P('sh' + s).x - cx) + 0.1 * H;
    return { P, H, f, see, knee, cx, onHip };
  }
  const st = {
    turned: { say: 'Xoay người chéo khoảng 45 độ, mặt vẫn hướng về máy', ok: (c) => c.see('shL', 'shR') ? D(c.P('shL'), c.P('shR')) < 1.15 * c.H : null },
    knee: { say: 'Dồn trọng tâm vào chân sau, chân trước hơi khuỵu gối', ok: (c) => c.knee == null ? null : c.knee < 165 },
    hip: { say: 'Đặt một tay lên hông, khuỷu tay mở ra ngoài', ok: (c) => c.onHip('L') || c.onHip('R') },
    pocket: { say: 'Cho hai tay vào túi, hoặc móc ngón cái vào túi — vai thả lỏng', ok: (c) => c.see('wrL', 'wrR', 'hipL', 'hipR', 'elL', 'elR', 'shL', 'shR')
      ? ['L', 'R'].every((s) => D(c.P('wr' + s), c.P('hip' + s)) < 0.9 * c.H && angle(c.P('sh' + s), c.P('el' + s), c.P('wr' + s)) < 165) : false },
    cross: { say: 'Khoanh hai tay trước ngực, vai thả lỏng', ok: (c) => {
      if (!c.see('wrL', 'wrR', 'shL', 'shR')) return false;
      const P = c.P, mid = (w) => w.y > Math.min(P('shL').y, P('shR').y) && w.y < Math.max(P('shL').y, P('shR').y) + 2.6 * c.H;
      // khoanh tay: mỗi cổ tay sang phía vai bên kia của thân
      return mid(P('wrL')) && mid(P('wrR')) && (P('wrL').x - c.cx) * (P('shR').x - c.cx) > 0 && (P('wrR').x - c.cx) * (P('shL').x - c.cx) > 0;
    } },
    head: { say: 'Đưa một tay lên vén tóc hoặc chạm hờ cằm — tay nhẹ thôi, đừng tì vào má', ok: (c) => ['L', 'R'].some((s) => {
      const w = c.P('wr' + s), sh = c.P('sh' + s);
      return w.v > 0.3 && Math.hypot(w.x - c.f.eye.x, w.y - c.f.eye.y) < 1.4 * c.H && w.y < sh.y;
    }) },
    walk: { say: 'Bước một chân lên trước như đang đi chậm, nhìn xuống đất hoặc nhìn ra xa', ok: (c) => c.see('anL', 'anR')
      ? Math.abs(c.P('anL').y - c.P('anR').y) > 0.25 * c.H || (c.knee != null && c.knee < 160) : null },
    sit: { say: 'Ngồi xuống bậc thềm, ghế hoặc bờ tường, lưng thẳng', ok: (c) => c.see('hipL', 'hipR', 'knL', 'knR')
      ? Math.abs((c.P('knL').y + c.P('knR').y) / 2 - (c.P('hipL').y + c.P('hipR').y) / 2) < 0.9 * c.H : false },
    tilt: { say: 'Nghiêng đầu nhẹ sang một bên', ok: (c) => {
      const a = c.P('eyeL'), b = c.P('eyeR');
      return Math.abs(Math.atan2(a.y - b.y, Math.abs(a.x - b.x))) * 180 / Math.PI > 6;
    } },
    // quay chếch vừa phải: chính diện thì mặt bè, quay hẳn thì mất một mắt
    quarter: { say: 'Quay mặt chếch nhẹ sang một bên (đừng quay hẳn), mắt vẫn nhìn vào máy', ok: (c) => Math.abs(c.f.turn) > 0.12 && Math.abs(c.f.turn) < 0.45 },
  };
  // xếp theo độ dễ: dáng đầu mỗi kiểu chụp là dáng "không biết gì cũng làm được"
  const POSES = [
    { id: 'hip', name: 'Chống hông', for: ['half', 'full'], steps: ['turned', 'hip', 'knee'],
      when: 'Hợp mọi dáng người — trông tự tin, eo gọn hơn.', fig: fig(Object.assign({}, TURN, REST, { eL: [-1.25, 2.1], wL: [-0.5, 3.2], eR: [0.75, 2.3], wR: [0.7, 3.4] })) },
    { id: 'pocket', name: 'Tay đút túi', for: ['half', 'full'], steps: ['turned', 'pocket', 'knee'],
      when: 'Không biết để tay đâu thì chọn dáng này. Hợp áo khoác, quần jeans.', fig: fig(Object.assign({}, TURN, REST, { eL: [-0.85, 2.3], wL: [-0.4, 3.3], eR: [0.85, 2.3], wR: [0.45, 3.3] })) },
    { id: 'walk', name: 'Đang bước đi', for: ['full'], steps: ['walk'],
      when: 'Tự nhiên nhất cho người ngại máy: đi chậm qua lại, bật hẹn giờ hoặc bấm liên tục.', fig: fig({ eL: [-0.8, 2.3], wL: [-0.6, 3.3], eR: [0.85, 2.2], wR: [1.05, 3.1], kL: [-0.35, 5], aL: [-0.55, 6.7], kR: [0.25, 5.1], aR: [0.35, 7.1] }) },
    { id: 'cross', name: 'Khoanh tay', for: ['half', 'full'], steps: ['turned', 'cross'],
      when: 'Chân dung đi làm, trông chắc chắn. Nhớ cười nhẹ — khoanh tay mặt lạnh trông khó gần.', fig: fig(Object.assign({}, TURN, { eL: [-0.75, 2.4], wL: [0.35, 2.15], eR: [0.75, 2.4], wR: [-0.35, 2.15] })) },
    { id: 'sit', name: 'Ngồi', for: ['full'], steps: ['sit', 'turned'],
      when: 'Ngồi bậc thềm, ghế, bờ tường. Người chụp hạ máy xuống ngang tầm mắt người ngồi.', fig: fig({ sit: true, hL: [-0.2, 3.4], hR: [0.2, 3.4], kL: [1.3, 3.5], kR: [1.5, 3.6], aL: [1.3, 5.2], aR: [1.5, 5.3], wL: [-0.3, 3.4], eL: [-0.85, 2.4], wR: [1.2, 3.4], eR: [0.9, 2.4] }) },
    { id: 'head', name: 'Tay chạm tóc', for: ['face', 'half'], steps: ['turned', 'head'],
      when: 'Chân dung mềm mại, tay có việc để làm nên đỡ gượng.', fig: fig(Object.assign({}, TURN, { eR: [1.05, 1.6], wR: [0.45, 0.1] })) },
    { id: 'quarter', name: 'Mặt chếch ¾', for: ['face', 'half'], steps: ['quarter'],
      when: 'Mặt thon và có khối hơn nhìn thẳng. Dễ — chỉ quay mặt một chút.', fig: fig({ nose: 0.22 }) },
    { id: 'tilt', name: 'Nghiêng đầu', for: ['face', 'half'], steps: ['tilt'],
      when: 'Trông dịu và thân thiện hơn đầu thẳng đứng.', fig: fig({ tilt: 12 }) },
  ];
  // bước đầu tiên chưa đạt của dáng mẫu: { name, i, n, say } — làm đủ thì { name, done: true }
  function coach(lm, f, id, opt) {
    const p = POSES.find((x) => x.id === id); if (!p) return null;
    const c = ctxOf(lm, f), steps = p.steps.filter((k) => !(k === 'knee' && opt !== 'full'));
    for (let i = 0; i < steps.length; i++) if (st[steps[i]].ok(c) === false) return { name: p.name, i: i + 1, n: steps.length, say: st[steps[i]].say };
    return { name: p.name, done: true };
  }

  // ---------- AI xem bối cảnh, chọn dáng (Gemini, khoá của người dùng) ----------
  // Chỉ chạy khi người dùng bấm nút: gửi 1 ảnh nhỏ của khung đang ngắm. AI chỉ được chọn trong POSES để app còn dẫn từng bước được.
  const AI_MODELS = ['gemini-3.7-flash', 'gemini-flash-latest']; // model lỗi/ngừng thì thử cái sau
  const OPT_NAME = { face: 'Cận mặt', half: 'Bán thân', full: 'Toàn thân', env: 'Người nhỏ trong cảnh' };
  function aiPrompt(opt) {
    const list = POSES.filter((p) => p.for.includes(opt)).map((p) => `- ${p.id}: ${p.name} — ${p.when}`).join('\n');
    return `Bạn là thợ chụp ảnh chân dung. Ảnh đính kèm là khung máy đang ngắm, kiểu chụp: ${OPT_NAME[opt] || opt}.
Nhìn bối cảnh (chỗ ngồi/dựa được, bậc thềm, tường, nền, trang phục, ánh sáng, khoảng trống) rồi chọn 1–3 dáng HỢP NHẤT, xếp từ hợp nhất, CHỈ trong danh sách:
${list}
Trả về JSON đúng dạng: {"picks":[{"id":"<id trong danh sách>","why":"<lý do tiếng Việt, tối đa 15 từ, nói về thứ thấy trong ảnh>"}],"tip":"<một mẹo tiếng Việt tối đa 25 từ cho bối cảnh này: đứng chỗ nào, quay về hướng sáng nào, dùng đạo cụ gì; hoặc chuỗi rỗng>"}
Nói trái/phải thì theo phía NGƯỜI CẦM MÁY nhìn vào ảnh. Không thấy người trong ảnh thì vẫn chọn theo bối cảnh. Không bịa id ngoài danh sách.`;
  }
  // đọc câu trả lời: bỏ id lạ/trùng, cắt câu quá dài — AI vẫn có thể trả sai dù prompt đã dặn
  function aiParse(text, opt) {
    let j; try { j = JSON.parse(String(text).replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch (e) { return null; }
    const ok = new Set(POSES.filter((p) => p.for.includes(opt)).map((p) => p.id)), seenId = new Set();
    const picks = (Array.isArray(j && j.picks) ? j.picks : []).filter((p) => p && ok.has(p.id) && !seenId.has(p.id) && seenId.add(p.id))
      .slice(0, 3).map((p) => ({ id: p.id, why: String(p.why || '').slice(0, 120) }));
    return picks.length ? { picks, tip: String((j && j.tip) || '').slice(0, 200) } : null;
  }
  async function askAI(key, jpegB64, opt) {
    let last = null;
    for (const m of AI_MODELS) {
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 30000); // trần thời gian: mạng yếu ngoài trời
      try {
        const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST', signal: ac.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ parts: [{ text: aiPrompt(opt) }, { inline_data: { mime_type: 'image/jpeg', data: jpegB64 } }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }),
        });
        const j = await r.json().catch(() => ({}));
        if (r.status === 400 || r.status === 401 || r.status === 403) { const e = new Error('key'); e.detail = j.error && j.error.message; throw e; }
        if (!r.ok) { last = new Error('http ' + r.status); continue; }
        const text = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map((p) => p.text || '').join('');
        const res = aiParse(text, opt);
        if (res) return res;
        last = new Error('parse');
      } catch (e) {
        if (e.message === 'key') throw e;
        last = e.name === 'AbortError' ? new Error('timeout') : e;
      } finally { clearTimeout(timer); }
    }
    throw last || new Error('fail');
  }

  root.Pose = { load, detect, read, advise, angle, coach, POSES, I, aiPrompt, aiParse, askAI };
})(typeof window !== 'undefined' ? window : globalThis);
