# AuraSynk

You bring the lights. AuraSynk handles the sync on Windows 11, pairing Tuya / Smart Life Wi-Fi bulbs in 30 seconds and syncing them directly to your music and screen with zero bridge hardware.

- [Public website & 3-hour trial download](https://codecheesee.github.io/aurasynk-studio/)
- [30-Second Smart Life QR Setup Guide](https://codecheesee.github.io/aurasynk-studio/guide.html)
- [Terms, Privacy & Photosensitive Safety Notice](https://codecheesee.github.io/aurasynk-studio/terms.html)
- [Download AuraSynk Studio Installer (`AuraSynk-2.2.0-beta-Setup.exe`)](https://github.com/codecheesee/aurasynk-studio/releases/tag/v2.2.0-beta.2)

Try the **Free 3-Hour Trial** (`₹0 / $0 / £0 / €0`) on your real bulbs across Music Sync, Video & Screen Sync (Auto-PiP YouTube follow, vertical 9:16 Shorts/Reels mode, black-bar cropping, bottom subtitle guard, gaming static HUD mask, flashbang guard, and DRM audio fallback), and the 44-second Demo Track (no account needed). Unlock unlimited sync once via Razorpay (India) or Dodo Payments (Global) with 14-day rolling offline support and online seat release at `/claim`:

- **Creator Pass** (up to 2 household PCs): `₹299` INR · `$4.99` USD · `£3.99` GBP · `€4.49` EUR · `$2.99` PPP
- **Pro Lifetime** (up to 3 household PCs): `₹799` INR · `$12.99` USD · `£9.99` GBP · `€11.99` EUR · `$7.99` PPP
- **Guided Setup** (up to 3 household PCs + 1-on-1 setup): `₹999` INR · `$19.00` USD · `£14.99` GBP · `€17.99` EUR · `$11.99` PPP

## Release & Auto-Update Environments (`dev` → `test` → `main`)

- **`dev` branch**: Feature development and CI security/test gates (`security_ci.yml`).
- **`test` branch (Staging / Beta Preview)**: Staging Worker verification and pre-release bundles published with `update-test.json` (`https://codecheesee.github.io/aurasynk-studio/update-test.json`).
- **`main` branch (Production)**: Tagged `v*` releases built by `release_prod.yml` (`build_release_bundle.py`) and mirrored to [`codecheesee/aurasynk-studio` Releases](https://github.com/codecheesee/aurasynk-studio/releases) with `update.json` (`https://codecheesee.github.io/aurasynk-studio/update.json`).
