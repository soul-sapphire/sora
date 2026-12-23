# Sora (空)

> *"Drop it into the sky. Catch it on any screen."*

A cross-device real-time file transfer and shared cloud lobby built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Firebase** (Auth, Firestore, Realtime Database), **Cloudflare R2**, and **WebRTC DataChannels**.

---

## Features

- **Zero-Signup Identity & My Sky:** Automatic Firebase Anonymous Auth with customizable Pilot Callsign, 12 minimalist SVG crests, custom WebP avatar upload, optional Google/GitHub linking, and a permanent personal **My Sky** bridge with 15-minute QR pairing.
- **Hybrid Dual-Engine Transfers:**
  - **Cloud Vault (Cloudflare R2):** Direct browser → R2 presigned `PUT` (`<= 10 MB`) and 3-way concurrent resumable multipart uploads (`> 10 MB`) backed by IndexedDB state.
  - **Direct P2P Turbo (WebRTC):** `64 KB` chunked `RTCDataChannel` streaming with `256 KB` backpressure, `LAN Direct` detection via `RTCPeerConnection.getStats()`, and File System Access API disk streaming.
- **Folder Drops & ZIP Bundling:** Recursive drag-and-drop directory traversal, collapsible Folder Cards, directory tree modal, and on-the-fly `.zip` bundling via `JSZip`.
- **Drift / Fūin (封印) Self-Destruct:** Configurable file expiry timers and transactional burn-after-N-downloads with redacted history receipts and deferred R2 cleanup.
- **Zero-Knowledge Private Mode:** Domain-separated PBKDF2 (`authKey` vs `encKey`) with client-side chunked AES-GCM-256 encryption and streaming decryption.
- **Collaborative Lobby:** Live Radar with animated Transfer Beams, Sora Scratchpad (`Ctrl+V` teleport), Bounty Cards (file requests), Media Lightbox + synchronized Watch Together player, searchable Activity Timeline with formula-safe CSV/JSON export, and PWA Android `share_target`.

---

## 1. Firebase Setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/).
2. **Authentication:** Enable **Anonymous** sign-in. Optionally enable **Google** and **GitHub** providers.
3. **Cloud Firestore:** Create a Firestore database in production mode. Deploy `firestore.rules` and `firestore.indexes.json`:
   ```bash
   firebase deploy --only firestore
   ```
4. **Realtime Database:** Create a Realtime Database instance and deploy `database.rules.json`:
   ```bash
   firebase deploy --only database
   ```
5. **Web App Config:** Register a Web App in Project Settings and copy the `NEXT_PUBLIC_FIREBASE_*` values into `.env.local`.
6. **Admin SDK:** Under **Project Settings → Service Accounts**, click **Generate new private key** and populate `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, and `FIREBASE_ADMIN_PRIVATE_KEY`.

---

## 2. Cloudflare R2 Setup

1. In the Cloudflare Dashboard, open **R2 Object Storage** and create a bucket (e.g., `sora-vault`).
   *(R2's free tier includes 10 GB/month of storage and zero egress fees.)*
2. Under **Manage R2 API Tokens**, create an API token with **Object Read & Write** permissions scoped to your bucket. Copy `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and set `R2_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
3. **CORS Policy:** In your bucket settings, paste `r2-cors.json` (update `https://your-sora-app.vercel.app` with your live Vercel domain). Exposing `ETag` is required for multipart uploads.
4. **Lifecycle Rules:** Apply `r2-lifecycle.json` to automatically abort incomplete multipart uploads after 1 day.

---

## 3. Local Development

```bash
cp .env.example .env.local
# Fill in Firebase, R2, and a random CRON_SECRET (>= 16 chars)
npm install
npm run dev
```

---

## 4. GitHub & Vercel Deployment

```bash
git init
git add .
git commit -m "Initial Sora (空) release"
git branch -M main
git remote add origin https://github.com/<your-username>/sora.git
git push -u origin main
```

1. Import the repository in [Vercel](https://vercel.com/new).
2. Add all environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. Deploy, then update:
   - `NEXT_PUBLIC_APP_URL` in Vercel env vars to your live URL.
   - **Firebase Auth → Settings → Authorized Domains** with your Vercel domain.
   - **Cloudflare R2 → Bucket CORS** `AllowedOrigins` with your Vercel domain.
4. `vercel.json` schedules `/api/cron/cleanup` hourly (protected by `Authorization: Bearer $CRON_SECRET`).

---

## 5. Optional TURN Relay (Strict Firewalls)

WebRTC P2P works directly over LAN and most home NATs using Google STUN. For symmetric corporate or school firewalls, configure a free/metered TURN service (such as Cloudflare Calls TURN or Metered.ca) and set:

```env
NEXT_PUBLIC_TURN_URL=turn:your-turn-host:3478
NEXT_PUBLIC_TURN_USERNAME=...
NEXT_PUBLIC_TURN_CREDENTIAL=...
```
