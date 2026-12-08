# 08b Local LAN Fallback

Parent: `08-deployment.md`. Use only if both hosted options fail. The laptop becomes the server on the venue LAN.

## 1. Environment

```dotenv
NODE_ENV=development
PORT=8080
DATABASE_PATH=./data/app.db
SESSION_SECRET=local-demo-secret-32-bytes-minimum
PUBLIC_BASE_URL=http://192.168.1.10:8080
COOKIE_SECURE=false
TZ=Asia/Manila
```

Do not set `NODE_ENV=production` here: the config rejects `COOKIE_SECURE=false` in production, and a Secure cookie cannot be set over plain HTTP, so login would fail. The LAN fallback runs in development mode with a strong secret and a local hostname.

## 2. Start

```text
npm ci
npm run build
npm run db:migrate && npm run db:seed
npm start
ipconfig   # note the IPv4 address, update PUBLIC_BASE_URL
```

Open `http://<laptop-ip>:8080/health` from a phone on the same network. Allow Node through Windows Firewall on private networks. Keep the laptop plugged in, disable sleep, and do not close the terminal. If the LAN blocks client isolation, use a phone hotspot and share that URL.

`COOKIE_SECURE=false` and development mode are allowed only for this HTTP LAN fallback. It is a local exception, not the public deployment. Do not use the LAN mode with real student data, and rotate `SESSION_SECRET` after the demo.
