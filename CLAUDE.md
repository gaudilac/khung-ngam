# Dự án: Khung Ngắm (Photo_Art)

Web app hỗ trợ chụp ảnh nghệ thuật: mở camera → (tuỳ chọn) chọn "Trong khung có:" (người, đồ vật, biển…), kéo nút vào đúng chỗ, app chỉ tiến/lùi và căn khung → vẽ khung bố cục (một phần ba, lưới vàng, xoắn ốc vàng, đường chéo, tam giác vàng, đối xứng) + đo sáng + thước cân bằng → chụp → gợi ý gam màu kiểu film, trích bảng màu → lưu ảnh. HTML/CSS/JS thuần, **không framework, không build step, không thư viện ngoài** (chỉ font Be Vietnam Pro từ Google Fonts, và **MediaPipe Tasks Vision** cho tự nhận diện người — user duyệt 2026-12-10, chỉ tải khi chọn "Người"). Không có backend — mọi xử lý ảnh chạy trong trình duyệt, ảnh không rời máy người dùng.

## Thông tin dự án
- Link dùng: **https://gaudilac.github.io/khung-ngam/** (GitHub Pages, repo `gaudilac/khung-ngam`, nhánh `main`, thư mục gốc).
- Deploy: máy **không chạy được git** (license Xcode chưa chấp nhận) → đẩy từng file bằng `gh api -X PUT repos/gaudilac/khung-ngam/contents/<file>` (file đã có phải kèm `-f sha=<sha hiện tại>`, commit message kết bằng dòng `Co-Authored-By`). Pages tự dựng lại sau ~1 phút; chờ `gh api repos/gaudilac/khung-ngam/pages/builds/latest -q .status` = `built`. Kiểm: `curl -sL https://gaudilac.github.io/khung-ngam/app.js | grep -c "<chuỗi vừa sửa>"` phải ra ≥ 1. Báo cáo cho user nêu rõ link đã nhận bản mới chưa.
- ⚠️ Repo **public** — ai cũng đọc được code. Không đưa secret, key API, ảnh cá nhân của user vào repo.
- Camera chỉ mở được qua **https hoặc localhost**. Mở qua IP mạng LAN (`http://192.168…`) thì không có camera — muốn thử trên điện thoại phải dùng link GitHub.
- Chạy local: `python3 -m http.server 8765` trong `Photo_Art/` → http://localhost:8765.

## Nguyên tắc làm việc

### 1. Hiểu code thật trước khi code
**Đừng giả định. Đừng giấu sự mơ hồ. Nêu rõ trade-off.**
- Đọc đúng hàm liên quan trước khi sửa: hình học khung ở `cropRect`/`sourceRect`/`drawGuide` (app.js), màu ở `buildLut`/`apply` (grade.js).
- Thao tác trên phần mềm/trình duyệt bên thứ ba (Safari iOS, cài đặt quyền camera, GitHub Pages) phải tra tài liệu chính thức, hoặc nói rõ là chưa chắc — không đoán.
- Điều gì chưa rõ thì dừng lại, gọi tên điều chưa rõ, và hỏi. Không tự thu hẹp phạm vi yêu cầu rồi báo sau.

### 2. Tối giản
**Lượng code tối thiểu giải quyết đúng vấn đề. Không có gì "phòng hờ".**
- Không thêm framework, bundler, thư viện CDN. Cần thư viện thì hỏi user trước.
- Không thêm tính năng ngoài yêu cầu. Danh sách preset giữ khoảng 12–15: nhiều hơn thì người chụp không chọn nổi — thêm một cái nên cân nhắc bỏ một cái.

### 3. Sửa như phẫu thuật
**Chỉ đụng chỗ phải đụng. Chỉ dọn rác do chính mình tạo ra.**
- Match style hiện có: comment tiếng Việt ngắn giải thích *vì sao*, chuỗi giao diện tiếng Việt, nhiều lệnh ngắn trên một dòng.
- Màu giao diện chỉ đặt qua biến `--…` trong `:root` của index.html.
- Xoá biến/hàm mà thay đổi CỦA MÌNH làm mồ côi; dead code có sẵn thì báo lại, không tự xoá.

### 4. Chạy thật mới tin
**Định nghĩa tiêu chí thành công trước. Lặp đến khi xác minh được.**
- `node tests/pose.test.js` — luật đọc dáng của `pose.js` trên điểm khớp lấy từ 2 ảnh người thật (chỉ giữ số): cỡ đầu, hướng mặt, vai thẳng góc máy, tay buông thẳng, đứng nghiêm, mép khung cắt khớp/bàn chân/đỉnh đầu.
- `ANH=<ảnh người> AM=1 NODE_PATH="../web_task/node_modules" node tests/nguoi.js` (cần server + MẠNG) — camera giả dựng từ ảnh người thật: tự nhận ra → sang bước căn khung, chấm đúng mắt, cỡ đầu, Cận mặt người ở xa → "Tiến lại gần" trước, Toàn thân → góp ý xoay chéo, đọc to (giả `speechSynthesis` bằng `Object.defineProperty` — gán thẳng bị bỏ qua im lặng), chạm khung ngắm không giành chủ thể. Repo public nên **không commit ảnh người**; ảnh đã dùng ghi trong đầu file test (phim âm → `AM=1` đảo màu). Không có `ANH` thì test tự bỏ qua.
- `node tests/grade.test.js` — kiểm bộ màu không cần trình duyệt (preset Gốc giữ nguyên pixel, preset khác phải đổi, đen trắng phải ra xám, gợi ý có lý do, nhận diện màu bổ túc, gợi ý theo chủ thể đã chọn, ngược sáng theo ô chủ thể, đèn vàng ban đêm vs nắng chiều, ám xanh lá không bắt nhầm cây cỏ).
- `NODE_PATH="../web_task/node_modules" node tests/assist.js` (cần server 8765) — camera giả là **video tự dựng hoa văn trôi sang phải** với tốc độ biết trước: kiểm chấm bám chủ thể trôi đúng hướng/đúng khoảng cách, câu chỉ hướng lia máy đúng chiều, lựa chọn chân trời, nút ✕, toàn màn hình phủ kín, nút Lưu vào Ảnh hiện ngay và luồng Safari chặn → bấm lại.
- `NODE_PATH="../web_task/node_modules" node tests/xoay-luu.js` (chạy sau assist.js vì dùng chung video thử) — chụp 2 tấm liền, ảnh lưu phải khác nhau; xoay ngang/dọc bằng đổi khổ (cùng `isMobile` nên không tải lại trang): khung đổi chiều, nút chụp trong màn, màn chỉnh màu ngang đủ lớn.
- `NODE_PATH="../web_task/node_modules" node tests/e2e.js` (cần server 8765 đang chạy) — puppeteer + camera giả của Chrome: mở camera, đổi khung, thước cân bằng giả lập cả dấu Android lẫn iOS, chụp, chỉnh màu, tải ảnh, tải ảnh có sẵn, giữ-để-so. Ảnh chụp màn hình ra `$OUT` (mặc định `$TMPDIR/khung-ngam-test`) — **xem ảnh**, đừng chỉ đọc chữ PASS.
- Thêm test mới thì phá code cho nó FAIL một lần để chắc test kiểm được thật.
- Chạy thẳng trên link thật: thêm `URL=https://gaudilac.github.io/khung-ngam/` trước lệnh test.
- Đổi giao diện thì chụp ở cả khổ điện thoại (390×844) lẫn máy tính (1366×820).
- Thứ chưa test được bằng puppeteer (cảm biến nghiêng thật, iOS, camera thật, Lưu vào Ảnh) → ghi vào checklist test tay cho user, nói rõ là chưa kiểm.

## Nguyên tắc chuyên môn (giữ khi thêm/sửa tính năng)
- **Thấy gì lưu nấy**: phần tối bên ngoài khung chính là phần bị cắt. Ảnh lưu ra = đúng vùng trong khung. Đổi cách vẽ khung thì phải đổi `sourceRect` theo.
- **Preview và xuất ảnh dùng chung một đường xử lý** (`Grade.apply` với cùng tham số). Không viết hiệu ứng riêng cho preview (CSS filter…) — kết quả lưu ra sẽ khác cái user đã chọn.
- **Mỗi preset phải có câu "dùng khi nào"** (`note`) và mỗi gợi ý phải có lý do (`why`). App đóng vai người hướng dẫn chụp, không phải hộp bộ lọc.
- Tô màu vùng tối/vùng sáng (`splitS`/`splitH`) phải **giữ nguyên độ sáng** (`toneVec` trừ luminance) — chỉ đổi sắc, không làm ảnh sáng/tối đi.
- Giao diện **xám trung tính có chủ đích**: nền có màu làm mắt đánh giá sai màu ảnh. Màu nhấn duy nhất là `--accent`.
- Nét khung vẽ đôi (viền tối mờ + nét sáng) để nhìn được trên cả trời trắng lẫn bóng tối.
- **Chỉ hướng theo chiều MÁY, không theo chiều chủ thể**: chủ thể cần sang phải trong khung → "lia máy sang trái"; cần xuống → "ngửa máy lên". Camera trước (lật gương) chỉ nói "theo mũi tên".
- Khung hướng dẫn không được che mục tiêu: bước 2 chỉ còn câu chỉ hướng, mẹo chuyên môn chỉ ở bước 1.

## Cấu trúc file
- `index.html` — toàn bộ CSS (trong `<style>`) + markup của hai màn: `#cam` (chụp) và `#edit` (chỉnh màu). Màn đang hiện có class `.on`.
- `app.js` — một IIFE, theo thứ tự: danh sách khung `GUIDES` + tỉ lệ `RATIOS` → vẽ khung (`cropRect`, `drawGuide`, `SPIRAL`) → camera (`startCamera`, `setupPro` zoom/bù sáng) → đo sáng (`meter`, `lumaStats`, `drawHist`) → thước cân bằng (`onMotion`, `levelLoop`) → chụp (`sourceRect`, `capture`) → màn chỉnh màu (`openEditor`, `buildPresets`, `render`, bảng màu) → xuất ảnh (`exportBlob`, dải bảng màu tuỳ chọn).
- `grade.js` — `window.Grade`, **không đụng DOM** (chạy được trong Node): `PRESETS`, `analyze(img, box)` (thống kê ảnh + vùng chủ thể, dải trời trên cùng, màu nguồn sáng), `light` (nhãn ánh sáng), `suggest(a, ctx)` (chấm điểm preset), `resolve` (gộp preset + chỉnh tay), `apply` (xử lý pixel), `palette` (k-means hạt giống cố định), `harmony` (đọc quan hệ màu).
- `pose.js` — `window.Pose`: `load()` (import MediaPipe từ jsdelivr, ghim bản `VER`, model `pose_landmarker_lite` ~6 MB; GPU, lỗi thì CPU), `detect(pl, video)`; `read(lm)` và `advise(lm, R, opt, f)` **không đụng DOM** (test trong Node).
- `tests/` — `grade.test.js`, `pose.test.js`, `e2e.js`, `assist.js`, `xoay-luu.js`, `nguoi.js`.
- `window.KN = { st, crop }` — móc trạng thái cho test đọc, đừng xoá.

### "Trong khung có:" (ITEMS + SCENES trong app.js)
Người dùng **không chọn cảnh**, mà chọn thứ có trong khung (`ITEMS`, hàng chip `#scenes`): tối đa **1 chủ thể chính + 1 chân trời** (user chốt 2026-10-04; nhiều chủ thể thì quy tắc dễ mâu thuẫn). Mỗi item trỏ tới một cảnh trong `SCENES` (`SC[id]`); chọn chủ thể khác thì thay chủ thể cũ, bật/tắt chân trời thì giữ chủ thể đã đặt. Item `kind`: `box` (kéo góc ô cho vừa vật → biết cỡ), `point`, `line` (chân trời). Người: ô ôm **khuôn mặt** (`face`).
Ba bước (`a.phase`): **place** (kéo nút `#asTok` vào khung — chạm không kéo thì đặt giữa khung; kéo chấm góc ô đổi cỡ; nút `#asGo` "Xong" khoá tới khi đặt đủ) → **dist** (chỉ item box, khi `distK` = cỡ đích/cỡ ô lệch quá 20%: "Tiến lại gần/Lùi ra xa", vẽ ô/viền đích quanh chủ thể hiện tại, người dùng tự canh rồi bấm "Tiếp" — app KHÔNG đo cỡ liên tục, user chọn vậy vì bám điểm không đo được cỡ) → **guide** (bám + chỉ hướng như cũ). Bám điểm chạy từ bước dist.
Chủ thể + chân trời: chân trời bám riêng ở `a.hzPts`, dùng để bật thước và cảnh báo "chân trời cắt ngang đầu → hạ thấp máy" (chỉ Người, chỉ khi đã đúng chỗ — chân trời luôn ngang tầm máy). Chỉ có chân trời thì dùng cảnh `horizon` như cũ (`a.pts` 2 điểm, `s.line`).
Bảng hướng dẫn có nút **– thu gọn** (`.mini`: ẩn mẹo + hàng lựa chọn, giữ câu chỉ hướng, nút kéo vào khung và nút Xong; nhớ qua `localStorage` `kn-asMini`) và **kéo thanh tiêu đề** để dời bảng (`st.asPos`, `placePanel` kẹp trong khung ngắm; `.moved` tắt né tự động; xoay máy thì bỏ vị trí kéo) — user báo bảng che chủ thể 2026-10-04. Chưa kéo tay thì bảng ở bước place **né chủ thể** (`.dock` = xuống đáy khi chủ thể ở trên 40% khung; 40% chứ không 50% vì chấm đổi cỡ ở góc DƯỚI ô); mẹo chỉ hiện tới khi đặt chủ thể chính, sau đó bảng thu gọn để chừa chỗ chỉnh ô; đang kéo thì bảng mờ (`.ghost`). Cầm ngang thì bảng luôn ở trên (cột trái), có `max-height` + cuộn.
Mỗi cảnh: `guide` + `ratio` + `tip` + `target(R, opt, p)` trả `{x, y}` (`null` = trục đó không xét; chân trời là `line: true`, chỉ xét y). `level: true` thì tự bật thước. `opts` = các lựa chọn con `[id, tên, giá trị, {ratio, tip, guide, body, box}?]` (Chân trời: độ cao vạch; Người: Cận mặt/Bán thân/Toàn thân/Trong cảnh, giá trị = độ cao của mắt; Đồ vật: Vừa/Lấp đầy/Tối giản) — chọn lựa chọn có `ratio`/`guide` thì đổi khung theo (vòng đích phải nằm trên điểm của khung đang hiện), `tip` riêng nối dưới `tip` của cảnh. Toàn thân để mắt ở 0,25 chứ không cao hơn: bảng hướng dẫn che mất vòng đích. Viền canh cỡ (`drawFit(ctx, R, a, chỗ đặt)`): Người vẽ viền dáng đứng `BODY` theo `body` (cỡ đầu / chiều cao khung); Đồ vật vẽ ô `box`; Nhà vẽ ô 0,8×0,9 khung ở bước dist. Câu `fit` (tiến/lùi cho vừa viền) chỉ hiện khi đã đúng chỗ — nói cùng câu chỉ hướng thì bảng dài thêm dòng, che vòng đích. `dir: true` (Người, Cảnh rộng) hiện hàng chip hướng nhìn/đi **chỉ ở bước place**; `facing(R, pts)` lọc điểm đích sang nửa đối diện để chừa khoảng trống phía trước. Các cảnh lấy từ bài "20 kỹ thuật bố cục" (duytom.com) — những kỹ thuật app không chỉ dẫn được trên khung ngắm (khung trong khung, hoa văn, số lẻ, góc nhìn, cân bằng, tương phản, xoá phông) user đã chọn bỏ qua.
Bám chủ thể (`grab`/`patchAt`/`trackPoint`): khung hình thu về 160px xám, so khớp mảng 17×17 **đã trừ độ sáng trung bình** (chịu được máy tự đổi phơi sáng), tìm quanh ±12px (±20 khi mất dấu), sai số trung bình > 22 = mất dấu, < 10 thì cập nhật mẫu 15%. Mẫu quá trơn (`std < 7`, vd trời xanh) thì báo người dùng chọn chỗ có chi tiết. Chân trời bám 2 điểm trên vạch.

### Tự nhận diện người (pose.js + khối "Tự nhận diện người" trong app.js)
Chọn "Người" → `startAuto` tải MediaPipe Pose (lần đầu ~9,5 MB nén: wasm 3,4 + model 5,8; jsdelivr + storage.googleapis.com). `a.auto`: `loading` → `on` | `off` (tải lỗi → toast, quay về kéo tay; người dùng tự kéo nút/chấm chủ thể → `placeItem` đặt `off`). Ảnh không rời máy; MediaPipe chỉ gửi số liệu sử dụng về Google (README của gói).
- Vòng 100 ms chạy `Pose.detect` thẳng trên `<video>` → `vidPt` đổi toạ độ 0..1 của video sang khung ngắm (cover + lật gương, cùng phép tính với `grab`). Thấy người 3 lần liền → đặt chủ thể, bỏ qua bước dist (đo cỡ liên tục rồi), sang `guide`; còn vạch chân trời chưa kéo thì đợi. Mất người > 8 lần liền → `a.lost`.
- Chủ thể = giữa hai mắt (gốc của viền `BODY`); `a.box.h` = chiều cao đầu H = max(1,85 × khoảng hai tai, 3,4 × mắt→miệng) — hệ số đo trên ảnh thật, sai ~2% trong `nguoi.js`. Làm mượt 50%. Mũi lệch khỏi giữa hai tai > 0,3 khoảng tai → tự đặt `a.dir` (vùng đệm 0,12 chống nhảy).
- Đang `on` thì vòng bám mẫu bỏ qua chủ thể (vẫn bám vạch chân trời), chạm khung ngắm chỉ kéo được vạch chân trời — không giành chủ thể khỏi máy.
- Thứ tự câu chỉ dẫn: cỡ lệch quá xa (`distK` > 1,6 hoặc < 0,6) → tiến/lùi TRƯỚC, viền vẽ quanh người, không mũi tên → lia máy → đúng chỗ thì tiến/lùi cho vừa (±20%) → `advise().cam` (mép khung cắt đầu gối/cổ chân/khuỷu/cổ tay, mất bàn chân, mất đỉnh đầu) → "Chuẩn rồi". Lời cho người mẫu (`advise().model`, dòng `#asPose` "Người mẫu: …", chỉ Bán thân/Toàn thân): vai thẳng góc máy (rộng > 1,15 H) → xoay chéo 45° → hai tay buông thẳng sát hông → dồn trọng tâm một chân (chỉ Toàn thân). Mỗi lúc một câu.
- **Dáng mẫu cho người chưa biết tạo dáng** (`Pose.POSES` + `coach`, nút "🧍 Gợi ý dáng" ĐẦU hàng kiểu chụp — để cuối hàng thì bị cuộn khuất): thẻ `#psheet` vẽ hình người que (`drawStick`, đơn vị = chiều cao đầu như `BODY`), dáng đầu mỗi kiểu chụp đánh dấu "dễ nhất". Chọn dáng → dòng `#asPose` "Dáng X (i/n): bước chưa đạt đầu tiên", thay cho góp ý chung; đạt đủ → "Đúng dáng rồi — giữ nguyên nhé" (đọc 1 lần, không nhắc lại). Bước nào không thấy phần người đó (bán thân không thấy chân) thì bỏ qua. Câu nói **không dùng trái/phải** (người mẫu đứng ngược chiều người chụp) — test kiểm. Đổi kiểu chụp mà dáng không hợp thì bỏ dáng. Viền canh khung (`drawFit`) đổi thành chính dáng mẫu đã chọn (`figPath` dùng chung với thẻ; người ở nửa phải khung thì lật dáng cho tay/chân hướng vào giữa ảnh). Thêm dáng: một mục `POSES` (`for`, `steps` = khoá trong bảng bước, `when`, `fig`) + test trong `pose.test.js`.
- Đọc to (`#asVoice`, nhớ ở `localStorage` `kn-voice`): chỉ đọc lời cho người mẫu (người được chụp không thấy màn hình); câu phải đứng yên 1,2 s, cùng câu 10 s mới nhắc lại; dáng ổn + đã căn xong → "Đẹp rồi, giữ nguyên nhé". Bật nút thì đọc ngay một câu để mở khoá (iPhone chỉ cho đọc sau cú chạm). Máy không có giọng `vi` → toast.
- Bảng hướng dẫn xuống đáy khi mặt + vòng đích đều ở nửa trên (ở trên thì che đúng đầu người).
- Chưa kiểm: iPhone thật (tốc độ, GPU delegate trên Safari, giọng đọc), camera thật, nhiều người trong khung (`numPoses: 1` lấy người rõ nhất). Đồ vật/con vật/công trình chưa tự nhận diện — công trình model phổ biến không có nhãn, vẫn dùng dò đường nét.

### Chọn khung: bảng so sánh + gợi ý ★
Nút "?" đầu hàng khung mở bảng `#gsheet` (`openGuideSheet`): hình vẽ nhỏ bằng chính `drawGuide` + câu `when` (dùng khi nào), chạm để chọn. `suggestGuide(g, w, h)` đọc ĐƯỜNG NÉT trên ảnh xám 160px (`grab`) mỗi 0,6 s — chân trời (đường ngang trải > 60% bề rộng, xét TRƯỚC đối xứng vì trời + biển trơn cũng cân hai bên) → đối xứng (so ảnh với ảnh lật) → điểm nhấn nhỏ (4/64 ô giữ > 60% đường nét) → chủ thể giữa (vùng giữa > 70%) → đường xiên → mặc định Một phần ba. Ra cùng kết quả 3 lần liền mới đổi ★ (`st.sug`); tắt khi đang ở "Trong khung có:" (app đã tự chọn khung). ★ đặt SAU tên chip vì test và người dùng tìm chip theo chữ đầu. Kiểm bằng ảnh tự dựng trong `tests/e2e.js` — đổi ngưỡng thì chạy lại.

### Thêm khung bố cục mới
Thêm một mục vào `GUIDES` (`id`, `name`, `variants`, `when`, `tip`) + một nhánh trong `drawGuide` (+ một luật trong `suggestGuide` nếu nhận ra được bằng đường nét). `tip` viết như lời thợ ảnh: đặt chủ thể ở đâu, hợp cảnh gì. Có biến thể xoay/lật thì `variants > 1` — chạm lại chip để đổi.

### Gợi ý gam màu theo bối cảnh lúc chụp
`capture()` gọi `shotCtx()` ghi lại `{ main, opt, hz, selfie, hour, box }` — thứ đã chọn ở "Trong khung có:" + ô chủ thể đổi sang tỉ lệ 0..1 của ảnh lưu ra (camera trước thì lật x vì ảnh lưu không lật gương; còn ở bước place thì không lấy ô). Ảnh chọn từ thư viện không có bối cảnh → chỉ chấm theo thống kê. `analyze(img, box)` đo độ sáng trong/ngoài ô (ngược sáng), dải 1/4 trên (trời trắng/xanh), màu vùng trung tính (đèn vàng, bóng râm, huỳnh quang). `light(a, ctx)` ra nhãn hiện ở dòng "Ánh sáng:" trên câu gợi ý. `suggest` cộng/trừ điểm bằng `add(id, điểm, lý do)`; câu `why` hiện ra là yếu tố cộng nhiều nhất (≥ 0,15), không có thì dùng câu thống kê chung.
- **Bộ dò da bắt nhầm mọi mặt màu cam** (gỗ, món ăn, dải trời hoàng hôn, cả bức tường dưới đèn vàng — từng ra 100% "da"): tín hiệu da bị chặn 0,35, nhân 0,3 khi người dùng chọn chủ thể không phải người, chặn 0,1 khi ảnh ám màu mạnh. Ảnh thư viện không bối cảnh vẫn có thể dính (hoàng hôn trong `e2e.js` có Portra trong top 3).
- **Ngược sáng tự kéo thanh Phơi sáng** (`light().lift`, user chốt 2026-10-04): đưa chủ thể lên gần 0,5, tối đa 1 stop. Chỉ khi chủ thể phải thấy rõ (`keep`: Người, Đồ vật, Con vật, hoặc ảnh không bối cảnh); cảnh khác thì gợi ý bóng đen (Đen trắng gắt) và KHÔNG kéo — hai việc ngược nhau, đừng để cùng lúc. Khi kéo thì trừ điểm Đen trắng gắt (tương phản dìm chủ thể tối lại). "Đặt lại" đưa về 0. Dòng "Ánh sáng:" ghi "đã tự kéo Phơi sáng +N" chừng nào thanh còn đúng giá trị app đặt.
- Giờ chụp chỉ dùng để tách **đèn vàng ban đêm** (→ Tự cân) khỏi **nắng chiều** (→ Giờ vàng): hai thứ cùng ấm nhưng xử lý ngược nhau.
- Ám xanh lá chỉ đo ở vùng gần xám (`s < 0.15`) và bỏ qua khi khung nhiều lá cây — đo rộng thì đất xanh rêu bị tính là ám.
- `window.KN.shot()` trả bối cảnh của tấm đang chỉnh — `assist.js` kiểm nó khớp chỗ đã đặt mặt. Video thử là ảnh XÁM nên đừng kiểm thứ hạng gam trong trình duyệt; thứ hạng kiểm ở `grade.test.js`.

### Thêm preset màu mới
Thêm vào `PRESETS` (`id`, `name`, `note`, `p`) + một dòng chấm điểm trong `suggest` kèm `why`, rồi xét nó hợp/kỵ chủ thể và ánh sáng nào (các dòng `add(...)`). Tham số `p` có sẵn: `ev, temp, tint, contrast, fade, lift, gain, gamma, hiRoll, sat, vib, splitS, splitH, to, greenDesat, bw, vig, grain`. Cập nhật số preset trong `tests/e2e.js` (đang kiểm 14).

## Bẫy đã biết
- **Lưu vào Ảnh từng trả ẢNH CŨ** (user báo): ảnh xuất sẵn `ready` được nhận bằng `shareSig`, mà chữ ký chỉ có gam màu/độ đậm/chỉnh tay/bề rộng → tấm mới cùng gam + cùng cỡ bị coi là tấm cũ. Giờ chữ ký có `ed.shot` (tăng mỗi lần `openEditor`) và `openEditor` xoá `ready`. Thêm bộ nhớ đệm nào cho ảnh thì khoá theo `ed.shot`.
- **Chiều khung theo chiều máy**: `st.landscape = isLand()` lúc mở trang, lúc chọn cảnh, và mỗi khi xoay (`onResize`). Đang hướng dẫn mà xoay máy thì làm lại từ bước 1 (toạ độ chủ thể cũ hết đúng). Bấm "Dọc/Ngang" tay vẫn được, tới lần xoay sau thì theo máy.
- **Điện thoại cầm ngang có bố cục riêng** (media query `(orientation: landscape) and (max-height: 560px)` ở cuối `<style>`, JS đọc cùng điều kiện qua `landMQ`): nút chụp là cột phải, `.controls` thành `display: contents` để tỉ lệ nổi đáy ảnh, `insets()` né thanh chip trên + hàng tỉ lệ dưới. Đổi media query thì đổi cả `landMQ`. Màn chỉnh màu dùng bố cục 2 cột như máy tính.
- **Nút lưu từng nằm dưới đáy vùng cuộn** nên user không thấy → giờ ở `.savebar` cố định ngoài `.panel`. Đừng đưa nút hành động chính vào vùng cuộn.
- **iPad đời mới tự xưng "Macintosh" trong userAgent** → nhận điện thoại/máy tính bảng bằng `navigator.maxTouchPoints > 0`, không dò userAgent.
- **Safari chỉ mở bảng chia sẻ ngay sau cú chạm**; xuất ảnh lớn mất 1–2 giây có thể làm mất cú chạm → `NotAllowedError`. Nút Lưu giữ ảnh đã xuất (`ready`, khoá theo `shareSig`) và đổi chữ "chạm lần nữa" — lần hai mở ngay. Chưa kiểm trên iPhone thật xem lần một có bị chặn không.
- **iPhone không có Fullscreen API cho trang** → nút toàn màn hình chỉ đổi bố cục (thanh nổi đè ảnh) + nhắc "Thêm vào MH chính". Android/máy tính thì gọi `requestFullscreen` thật.
- Ảnh camera giả chỉ có vài mảng màu phẳng → k-means có thể ra < 5 màu; test chỉ đòi ≥ 3.
- **Hàng chip `white-space: nowrap` làm cột grid phình rộng hơn màn hình** → khung ngắm lệch sang phải. `.screen.on` phải có `grid-template-columns: minmax(0, 1fr)`.
- **`justify-content: center` trên hàng cuộn ngang cắt mất phần tử đầu** khi tràn (không cuộn tới được). Dùng `margin-left:auto` cho con đầu + `margin-right:auto` cho con cuối (`.ratios`).
- **Đo kích thước khi màn còn `display:none` ra toàn 0.** `buildPresets` chạy trước khi `#edit` hiện → cuộn tới preset gợi ý phải đợi `requestAnimationFrame`.
- **Gia tốc kế iOS và Android ngược dấu nhau.** `onMotion` chuẩn hoá bằng cách lật vector sao cho "lên" luôn hướng lên đỉnh màn hình — đừng bỏ dòng `if (sy < 0)`. iOS còn bắt `DeviceMotionEvent.requestPermission()` từ một cú chạm. Khi cầm ngang trên iPhone thật **chưa kiểm**.
- **Camera trước hiển thị lật gương nhưng ảnh lưu ra KHÔNG lật** (giống mặc định iPhone). `sourceRect` tính toạ độ ngược khi `video.mirror`.
- **Safari iOS từ chối canvas quá ~16 MP** → ảnh chọn từ thư viện bị thu về 4096 cạnh dài.
- **puppeteer `setViewport` đổi `isMobile` là trang TẢI LẠI** — ảnh chụp "desktop" sau đó thực ra là màn camera mới mở. Muốn test khổ khác thì mở trang mới.
- Nút "Lưu vào Ảnh / Chia sẻ" chỉ hiện trên điện thoại: máy tính cũng báo `canShare` nhưng bảng chia sẻ của macOS/Windows không lưu vào thư viện ảnh.
- **User kẹt ở trạng thái phóng to trang** (2026-10-04): chạm đúp vào nút làm Safari phóng to, mà khung ngắm ở chế độ hướng dẫn đặt `touch-action: none` nên chụm thu nhỏ không được. Giờ `*` có `touch-action: manipulation` (không kế thừa, và bị ngắt ở hàng cuộn ngang — đặt ở body là KHÔNG đủ), viewport `maximum-scale=1` (Chrome tôn trọng, iPhone bỏ qua), `gesturestart` chặn chụm khi chưa phóng to. Đã lỡ phóng to thì `syncTouch()` thả khung ngắm cho chụm + toast nhắc. Đổi `touch-action` của khung ngắm thì gọi `syncTouch()`, đừng gán thẳng. Test giả `visualViewport.scale` vì Chrome có `maximum-scale=1` thì không cho phóng thật.
- **Khung âm cỡ lúc xoay/đổi cỡ màn hình**: `cropRect()` có lúc ra cỡ âm → `ring` của Đối xứng ném `IndexSizeError` (bán kính âm). `draw()` giờ bỏ qua vẽ khung khi `R.w/R.h ≤ 0`. Lỗi có từ trước, lộ ra khi e2e đổi cỡ màn lúc đang chọn Đối xứng.
- **iPhone: xoay ngang rồi xoay lại thì MỌI nút không bấm được, vuốt vẫn được, tải lại trang mới hết** (user báo 2026-10-04, Chrome trên iPhone = WebKit). Không tái hiện được trên Chrome lẫn WebKit giả lập. Nghi lỗi iOS 26 làm lệch vùng nhận chạm của phần tử `position: fixed` ([WebKit 297779](https://bugs.webkit.org/show_bug.cgi?id=297779)). Đã đổi `.screen` và `.sheet` sang `position: absolute` + `onResize` kéo trang về `scrollTo(0,0)`. **Đừng đưa phần tử bấm được trở lại `position: fixed`.** Chưa xác nhận trên máy thật. Thử WebKit: `playwright-core@1.49.1` khớp `~/Library/Caches/ms-playwright/webkit-2104` (cài vào scratchpad, không vào dự án).
- macOS không có lệnh `timeout` — đừng bọc lệnh test bằng nó.
