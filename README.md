# TradeAI Pro — Mobile (`trade-ai-mobile`)

Expo (React Native) app for **Broker accounts**, **Auto trade** (strategy + timeframe + Start/Stop), and **Strategy** control (Auto trade / Telegram alerts tabs). Talks directly to `trade-ai-api` with JWT — same login as the web app.

## Prerequisites

- `trade-ai-api` running (default `http://localhost:4000`)
- MongoDB and `META_RPC_API_KEY` configured on the API (see `trade-ai-api/.env.example`)
- Node 20+ recommended

## Setup

```bash
cd trade-ai-mobile
cp .env.example .env
# Edit EXPO_PUBLIC_API_URL for your device (see below)
npm install
npm start
```

Scan the QR code with **Expo Go** (Android/iOS) or press `a` for Android emulator.

### API URL on devices

| Where you run the app | `EXPO_PUBLIC_API_URL` |
|----------------------|------------------------|
| Android emulator     | `http://10.0.2.2:4000` |
| iOS simulator        | `http://localhost:4000` |
| Physical phone (LAN) | `http://<your-pc-ip>:4000` |

Mobile apps are not limited by browser CORS; they call the API with `Authorization: Bearer …`.

## Screens

1. **Accounts** — list MT4/MT5 accounts and connection status (add/connect still via web for MetaRPC setup).
2. **Auto trade** — per-account strategy, timeframe, run mode (MT5 / Telegram / Both), Start & Stop.
3. **Strategy** — flap **Auto trade** vs **Telegram alerts**; start/stop Telegram per account without changing others.

**Quick backtest** runs GOLD_SCALP on H4/H1 broker history with a selectable maximum stop-loss distance in price points. The structural stop may be smaller. Set auto-trade separately; backtest results do not guarantee future profit.

Each account has its own `autoTradeSessions` row in the API (`ownerId` + `accountId` unique).

## MetaRPC cost hint

Each connected MT5 terminal on [MetaRPC](https://mrpc.pro/) is billed while connected (about **$4/month per terminal** at base tier for 24/7 use). Multiple broker accounts ⇒ multiple terminals ⇒ multiply cost. Use **disconnect** when not auto-trading to save hours.

## Project layout

```
app/           Expo Router screens
context/       Auth (SecureStore JWT)
lib/           API client & config
components/    UI primitives
```

## APK generate — unlimited & free (daily)

**Expo EAS** cloud builds have a **monthly limit** on the free plan. This project uses **local Gradle builds** on your PC — **no quota**, as many APKs per day as you want.

### One-time setup (Windows)

1. Install [Android Studio](https://developer.android.com/studio) → open once → let it install the SDK.
2. In `trade-ai-mobile` run **once**:

```bash
npm run setup:apk
```

(SDK path auto-detects under `%LOCALAPPDATA%\Android\Sdk` — you can skip `ANDROID_HOME` if you use `apk-local.bat`.)

### Daily APK — easiest

**Double-click** `apk-local.bat` in `trade-ai-mobile`.

It installs deps if needed, checks Java/SDK, builds APK, opens the **`dist`** folder.

### Before each APK

Edit `.env` — URL is **baked into** the APK at build time:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.50:4000
```

### Build commands

```bash
cd trade-ai-mobile
npm run apk          # debug APK → dist/TradeAI-Pro-debug-YYYY-MM-DD.apk
npm run apk:release  # release APK (local debug signing, install on phone)
npm run apk:clean    # delete android/ to force full prebuild next time
```

PowerShell: `.\scripts\build-apk.ps1` or `.\scripts\build-apk.ps1 release`

Copy the file from `dist/` to the phone and install (allow “Install unknown apps” if asked).

### Optional: GitHub Actions (also free)

Workflow: `.github/workflows/trade-ai-mobile-apk.yml` — manual **Run workflow** or daily schedule. Download APK from **Actions → Artifacts**. Set repo variable `EXPO_PUBLIC_API_URL` under **Settings → Secrets and variables → Actions → Variables**.

`eas.json` is included only if you later want paid/cloud EAS builds; **default workflow is local `npm run apk`.**

## Related repos in monorepo

- `trade-ai-api` — NestJS backend
- `trade-ai-web` — Next.js dashboard + PWA