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

  root.Pose = { load, detect, read, advise, angle, I };
})(typeof window !== 'undefined' ? window : globalThis);
