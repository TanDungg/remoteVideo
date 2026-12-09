# MegaBuild Lab (`megabuild-lab`)

Dự án sản xuất phim tài liệu kỹ thuật & siêu công trình định dạng ngang **16:9 (1920×1080)** bằng **Remotion + Google Flow (`Omni 1.2 Flash`, 15s) + 18-Language YouTube Localizations**.

### Danh sách các tập đã có trong repo
- **EP001:** *How China Built a 55 KM Highway Under the Ocean* (Hong Kong–Zhuhai–Macau Tunnel)
- **EP002:** *How Japan Built a Giant Airport on the Ocean* (Kansai International Airport)
- **EP003:** *How Dubai Built an 828-Meter Skyscraper on Loose Desert Sand* (Burj Khalifa)
- **EP004:** *How Switzerland Drilled a 57 KM Tunnel Straight Under the Alps* (Gotthard Base Tunnel) — đủ 12 ảnh `16:9`, 12 voiceover tiếng Anh, thumbnail, `PUBLISH_INFO.md`, 18 ngôn ngữ & 2 dự án Flow đã upload sẵn ảnh
- **EP005:** *How the Netherlands Built Two Eiffel-Tower Gates to Hold Back the North Sea* (Maeslantkering & Delta Works) — đủ 12 ảnh `16:9`, 12 voiceover tiếng Anh, thumbnail, `PUBLISH_INFO.md`, 18 ngôn ngữ & 2 dự án Flow đã upload sẵn ảnh

---

## 1. Cài đặt trên máy mới

Cài đặt trước 4 công cụ:
1. **Git:** https://git-scm.com/downloads
2. **Bun:**
   - Windows (PowerShell): `irm https://bun.sh/install.ps1 | iex`
   - macOS / Linux: `curl -fsSL https://bun.sh/install.sh | bash`
3. **FFmpeg & FFprobe:**
   - Windows: `winget install Gyan.FFmpeg` *(mở lại terminal sau khi cài)*
   - macOS: `brew install ffmpeg` · Linux: `sudo apt install ffmpeg`
4. **Google Chrome** *(nếu muốn dùng script upload Flow hoặc render trên Chrome)*.

Clone & cài dependencies:
```bash
git clone https://github.com/TanDungg/remoteVideo.git
cd remoteVideo/megabuild-lab
bun install
bun run sync:episodes
bun run lint
```

---

## 2. Thư mục lưu đầu ra (`storageRoot`) — tự thích ứng đa máy

- Trên Windows có ổ `D:`: mặc định dùng `D:\Làm Youtube\MegaBuild Lab\`.
- Trên máy mới **không có ổ `D:`** (hoặc macOS/Linux): tất cả script tự động fallback sang `megabuild-lab/storage/` (không cần sửa code).
- Muốn đổi thư mục lưu khác: sửa `"storageRoot"` trong `brand.config.json` hoặc đặt biến môi trường `STORAGE_ROOT`:
  - PowerShell: `$env:STORAGE_ROOT = "C:\Videos\MegaBuildLab"`
  - macOS / Linux: `export STORAGE_ROOT="$HOME/Videos/MegaBuildLab"`

---

## 3. Tiếp tục hoàn thiện EP004 & EP005 trên máy khác

### Bước 1: Xuất lại gói ảnh + trang `copy-prompts.html` trên máy mới
```bash
bun run export:flow ep004
bun run export:flow ep005
```
File `copy-prompts.html` sẽ nằm ở `<storageRoot>/Flow/ep004/copy-prompts.html` và `<storageRoot>/Flow/ep005/copy-prompts.html`.

### Bước 2: Tạo 12 clip video `15s` trên Google Flow
- Cài đặt Flow: **`Video` → `Khung hình`** · **`16:9`** · **`Omni 1.2 Flash`** · **`720p`** · **`15 giây`** · **`x1`**.
- Các ảnh của `EP004` & `EP005` đã được upload sẵn lên các dự án Flow (URL lưu trong `publish/ep004/flow-projects.json` và `publish/ep005/flow-projects.json`), hoặc dùng trực tiếp 12 ảnh trong `<storageRoot>/Flow/ep004/` & `ep005/`.
- Tải 12 clip MP4 xong lưu vào `<storageRoot>/Flow/ep004/clips/` (và `ep005/clips/`) với tên:
  `01_beat-01.mp4` … `12_beat-12.mp4`.

### Bước 3: Đồng bộ clip vào Remotion & render video hoàn chỉnh
```bash
# Đồng bộ 12 clip MP4 + tự đo duration thực bằng ffprobe
bun run sync:flow ep004
bun run sync:flow ep005

# (Tùy chọn) Mở Remotion Studio xem trước tại http://localhost:3000
bun run dev

# Render video 1080p60/30 + color grade + chuẩn hóa âm thanh -16 LUFS
bun run render:final ep004
bun run render:final ep005
```
Video thành phẩm sẽ xuất tại `<storageRoot>/Final/ep004/ep004-final.mp4` và `<storageRoot>/Final/ep005/ep005-final.mp4`.

### Bước 4: Đăng YouTube (Thumbnail + Tiêu đề/Mô tả 18 ngôn ngữ đã có sẵn)
Toàn bộ `thumbnail-16x9.jpg`, `PUBLISH_INFO.md`, và `localizations.json` (18 ngôn ngữ) cho `EP004` & `EP005` đã được đính kèm sẵn ngay trong thư mục `publish/ep004/` và `publish/ep005/`!
