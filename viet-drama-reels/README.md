# Chuyện Nhà Đèn Vàng (`viet-drama-reels`)

Dự án sản xuất phim ngắn gia đình AI định dạng dọc **9:16 (1080×1920)** bằng **Remotion + Google Flow (Start/End Frame)** cho Facebook Reels & YouTube Shorts.

- **Series 01:** *Bữa Cơm 5 Giờ Sáng & Cuốn Sổ Cũ* (`ep01` – `ep05`)
- **Chế độ phim (`audioMode: "film-native"`):** Video phim ngắn sạch hoàn toàn (không chèn chữ/phụ đề đè lên khung hình), giữ nguyên thoại tiếng Việt nhép môi tự nhiên từ Google Flow, crossfade âm thanh 6 frame + nhạc nền ấm dịu (`warm-drama-bed.mp3`).
- **Ảnh bìa Poster (`render:cover`):** Typography Cinema Serif `112px Playfair Display 900 Black` tối ưu dấu tiếng Việt.

---

## 1. Yêu cầu cài đặt trên máy mới

Cài đặt trước 4 công cụ sau (Windows / macOS / Linux đều hỗ trợ):

1. **Git:** https://git-scm.com/downloads
2. **Bun** (quản lý gói & chạy script):
   - Windows (PowerShell): `irm https://bun.sh/install.ps1 | iex`
   - macOS / Linux: `curl -fsSL https://bun.sh/install | bash`
3. **FFmpeg & FFprobe** (để xử lý ảnh, ghép video, chuẩn hóa âm thanh & render cover):
   - Windows: `winget install Gyan.FFmpeg` (sau đó mở lại terminal)
   - macOS: `brew install ffmpeg`
   - Linux: `sudo apt install ffmpeg`
4. **Google Chrome** (dùng cho headless render cover và kết nối Google Flow).

---

## 2. Clone code & cài đặt trên máy khác

```bash
git clone https://github.com/TanDungg/remoteVideo.git
cd remoteVideo/viet-drama-reels
bun install
bun run sync:episodes
```

Kiểm tra cài đặt thành công:
```bash
bun run lint
```

---

## 3. Cấu hình thư mục lưu file đầu ra (`storageRoot`)

Mặc định trong `brand.config.json`:
```json
"storageRoot": "D:\\Làm Youtube\\Chuyen Nha Den Vang"
```

- **Nếu máy mới KHÔNG có ổ `D:` (hoặc chạy trên macOS/Linux):** hệ thống sẽ **tự động chuyển sang thư mục `viet-drama-reels/storage/`** (không cần sửa code, không bị lỗi crash).
- **Nếu muốn chỉ định thư mục riêng**, có 2 cách:
  1. Sửa `"storageRoot"` trong `brand.config.json`, **hoặc**
  2. Đặt biến môi trường trước khi chạy lệnh:
     - Windows PowerShell: `$env:STORAGE_ROOT = "C:\Videos\ChuyenNhaDenVang"`
     - macOS / Linux: `export STORAGE_ROOT="$HOME/Videos/ChuyenNhaDenVang"`

---

## 4. Quy trình sản xuất một tập phim (`ep01`..`ep05`)

### Bước 1: Xuất gói ảnh Start + End & trang copy prompt cho Google Flow
```bash
bun run export:flow ep01
```
Lệnh này xuất toàn bộ ảnh `01_shot-01_start.jpg` .. `10_shot-10_end.jpg` kèm trang **`copy-prompts.html`** vào `<storageRoot>/Series01/Flow/ep01/`.

### Bước 2: Tạo video trên Google Flow (dùng chế độ `Khung hình → Bắt đầu + Kết thúc`)
1. Mở trang **`copy-prompts.html`** vừa xuất.
2. Mở Google Flow (`https://flow.google.com/`), chọn chế độ:
   - **`Video` → `Khung hình`** *(KHÔNG chọn `Thành phần` để tránh vỡ bối cảnh)*
   - Tỷ lệ **`9:16`**, số lượng **`x1`**, độ dài **`8 giây`** (`Omni 1.2 Flash` hoặc `Veo 3.1 - Fast`).
3. Với mỗi shot (`01` → `10`):
   - Ô **Bắt đầu**: chọn `NN_shot-NN_start.jpg`
   - Ô **Kết thúc**: chọn `NN_shot-NN_end.jpg`
   - Bấm **Copy Prompt** trong `copy-prompts.html` → dán vào Flow → bấm **Tạo**.
4. Tải 10 video hoàn chỉnh về và đặt tên đúng định dạng vào thư mục `<storageRoot>/Series01/Flow/ep01/clips/`:
   - `01_shot-01.mp4` … `10_shot-10.mp4`

*(Tùy chọn — tự động upload 20 ảnh & tự tải clip từ Google Flow qua Chrome profile riêng:)*
- Lần đầu trên máy mới, mở Chrome với profile riêng để đăng nhập tài khoản Google Flow 1 lần rồi **đóng cửa sổ Chrome đó**:
  ```powershell
  & "C:\Program Files\Google\Chrome\Application\chrome.exe" --user-data-dir="$PWD\.chrome-agent-profile" "https://flow.google.com/"
  ```
- Lưu URL dự án Flow vào `<storageRoot>/Series01/Flow/ep01/.flow-projects.json` (ví dụ `{"u0": "https://flow.google.com/u/0/project/<id>"}`), rồi chạy:
  ```bash
  bun run upload:flow ep01 0     # Upload đủ 20 ảnh Start+End lên dự án Flow
  bun run download:flow ep01 0   # Tải 10 clip đã đổi tên 01..10 về clips/
  ```
  *(Thay `0` bằng số thứ tự tài khoản Google `/u/<N>/` trên máy của bạn.)*

### Bước 3: Đồng bộ clip vào dự án Remotion
```bash
bun run sync:flow ep01
```
Lệnh này tự copy 10 clip từ `<storageRoot>/Series01/Flow/ep01/clips/` vào `public/flow/ep01/`, tự đo độ dài từng clip bằng `ffprobe` và cập nhật vào `episodes/ep01.json`.

### Bước 4: Xem trước trong Remotion Studio (tùy chọn)
```bash
bun run dev
```
Mở trình duyệt tại `http://localhost:3000` để xem trước timeline và kiểm tra từng shot.

### Bước 5: Render ảnh bìa (`cover`) & video hoàn chỉnh (`final`)
```bash
bun run render:cover ep01   # Xuất ảnh bìa 1080x1920 -> <storageRoot>/Series01/Final/ep01/ep01_cover.jpg
bun run render:final ep01   # Render & chỉnh màu phim hoàn chỉnh -> <storageRoot>/Series01/Final/ep01/ep01_reels.mp4
```

### Bước 6: Ghép trọn bộ nhiều tập thành bản Full YouTube
Sau khi render xong từ 2 tập trở lên:
```bash
bun run render:full Series01
```
Xuất file `<storageRoot>/Series01/Final/series01_full_youtube.mp4`.

---

## 5. Cấu trúc thư mục chính

```text
viet-drama-reels/
├── brand.config.json          # Cấu hình kênh, độ phân giải, storageRoot
├── episodes/                  # Kịch bản & metadata các tập (ep01.json .. ep05.json)
├── public/
│   ├── audio/                 # Nhạc nền ấm dịu (warm-drama-bed.mp3)
│   ├── refs/                  # 6 Master Sets (SET A–F) + Cast Sheet + Props Sheet
│   ├── shots/ep01/            # Đủ 20 ảnh Start + End (1080×1920) của Tập 1
│   └── flow/                  # (Gitignored) Clip MP4 tải từ Google Flow sau khi sync:flow
├── scripts/
│   ├── lib/paths.mjs          # Tự nhận diện storageRoot, Chrome & profile đa hệ điều hành
│   ├── export-flow-pack.mjs   # Xuất bộ ảnh Start+End & trang copy-prompts.html
│   ├── upload-flow-frames.mjs # Upload hàng loạt ảnh Start+End lên Google Flow
│   ├── download-flow-clips.mjs# Tải clip đã tạo từ Google Flow về máy
│   ├── sync-flow-clips.mjs    # Đồng bộ clip MP4 & cập nhật duration vào episodes/*.json
│   ├── render-cover.mjs       # Render ảnh bìa poster Playfair Display 900
│   ├── render-final.mjs       # Render video phim hoàn chỉnh (Remotion + FFmpeg grade)
│   └── render-full-series.mjs # Ghép full series YouTube
└── src/                       # Source code Remotion (EpisodeReels.tsx, Root.tsx, fonts.ts, types.ts)
```
