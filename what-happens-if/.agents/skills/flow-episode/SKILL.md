---
name: flow-episode
description: >-
  End-to-end Shot-First + Google Flow production pipeline for What Happens If
  episodes (EP003, EP004, EP005+). Generates 1 bespoke full-shot cartoon
  illustration per shot (character + science visual + scene unified, zero text),
  automates Google Flow (Frames to Video) in Chrome, syncs clips via
  `bun run sync:flow`, and renders the mastered Remotion video with 3D comic
  headlines, word-synced subtitles, voiceover, and -16 LUFS audio.
---

# What Happens If — Shot-First + Google Flow Pipeline

## 1. Per-Shot Keyframe Generation (`image-generator`, Model: `pro`)
- Every shot in `episodes/<ep>.json` gets its own complete cartoon illustration saved to:
  - `public/shots/<ep>/<shotId>.jpg`
  - `D:\Làm Youtube\What Happens If\Flow\<ep>\<NN>_<shotId>.jpg`
- **Character & Style Lock**: Pass the channel mascot reference image so the round glossy white head, bold black ink outline, expressive eyes, black torso/legs, white gloved hands, white sticker rim-glow, and cyan wristband stay 100% consistent across all shots.
- **No Text in Image**: Never render words, letters, numbers, or question marks inside the image (prevents Veo text warping). Leave the top `0–24%` dark sky clean for Remotion's 3D comic headline and bottom `84–100%` clean for Remotion's subtitle bar.

## 2. Google Flow Browser Automation (`browser` Subagent) & Multi-Account Failover
- **Dedicated Isolated Chrome Profile**: Never use the user's personal browser (`9222`). Use the project's dedicated Chrome profile at `D:\SourceCodeFE\Front-end\remotion\what-happens-if\.chrome-agent-profile` (port `9233` when manually opened via `Open-Agent-Chrome.bat`, or auto-launched by `.bin\launch-isolated-chrome-mcp.cjs`).
- **Signed-In Accounts & Automatic Credit Failover**:
  - Primary / Secondary Google accounts in `.chrome-agent-profile`:
    1. `vinhhy03112023@gmail.com`
    2. `thilinh062003@gmail.com`
  - **Credit & Quota Check Rule**: Before starting generation and whenever a shot hits low/zero credits, quota exhaustion, or an "out of credits / upgrade" error:
    1. Open the top-right Google account avatar menu in Google Flow (`flow.google.com`) or check remaining AI credits.
    2. If the current account lacks sufficient credits for `Veo 3.1 - Fast`, click the avatar menu (or switch Google account via `?authuser=1` / `?authuser=0`) to switch to the **other** signed-in account (`vinhhy03112023@gmail.com` <-> `thilinh062003@gmail.com`).
    3. Verify credits > 0 on the switched account, create/open a Flow project under that account with the exact same settings (`Frames to Video`, target aspect ratio `9:16` or `16:9`, `Veo 3.1 - Fast`, `x1`), and resume seamlessly from the pending shot index (`NN`) without re-running already-downloaded shots.
    4. If **both** accounts are out of credits, stop immediately and report both balances.
- **Project Setup**: Create a New Project -> Mode: **Frames to Video** (`Khung hình`) -> Settings:
  - **Aspect Ratio**: `Portrait (9:16)` for Shorts or `Landscape (16:9)` for long-form
  - **Outputs per prompt**: `1` (strictly conserve credits)
  - **Model**: `Veo 3.1 - Fast`
- For each shot in `D:\Làm Youtube\What Happens If\Flow\<ep>\flow-prompts.json` (or `FLOW_PROMPTS_<EP>.md`):
  1. Serve or inject the full-res `.jpg` cleanly into `<input type="file">`.
  2. Enter `flowPrompt`, click Generate, wait for completion, and click **Download -> Original size (720p)** (`720p Kích thước gốc` MP4).
  3. Record each shot's chronological index & timestamp, then collect downloads into `D:\Làm Youtube\What Happens If\Flow\<ep>\clips\<NN>_<shotId>.mp4`.

## 3. Sync Clips & Master Render in Remotion
1. Sync downloaded Google Flow clips and probe durations into `episodes/<ep>.json`:
   ```powershell
   bun run sync:flow <ep>
   ```
2. Validate & lint:
   ```powershell
   bun run lint
   bun run validate:episode -- --all
   ```
3. Render Remotion composition and normalize audio (`-16 LUFS`, `TP <= -1.5 dBTP`):
   ```powershell
   bunx remotion render src/index.ts <CompositionId> out/raw.mp4 --codec=h264
   ffmpeg -y -i out/raw.mp4 -c:v copy -af "loudnorm=I=-16:TP=-1.5:LRA=11" -c:a aac -b:a 192k -ar 48000 out/<output>.mp4
   ```
4. Copy final MP4 to `D:\Làm Youtube\What Happens If\Final\`.
