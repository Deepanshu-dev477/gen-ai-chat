# Gen AI Chat

A streaming chat app powered by Google Gemini.

- **server/**: Express API (`POST /chat`, `POST /generate`) that streams Gemini replies
- **client/**: React + TypeScript + Vite chat UI

## Run locally

```bash
# 1. API
cd server
cp .env.example .env   # then add your GEMINI_API_KEY
npm install
npm run dev            # http://localhost:3000

# 2. UI (in a second terminal)
cd client
npm install
npm run dev            # http://localhost:5173
```

In development, the UI calls `/api/*`, which Vite proxies to `http://localhost:3000`.
