# VoiceWeave — Stage 2 Foundation

Multilingual, voice-first handloom marketplace. **Stage 2: project setup and foundation only.**

- Next.js (App Router) + React + TypeScript (strict) + Tailwind CSS
- Supabase prepared for future use; **not connected**; no real credentials required
- Languages: Telugu, Tamil, Kannada, English, Hindi; custom i18n (not browser translation)
- No payments, no courier, no voice pipeline, no fake auth; sample data is clearly labelled

## Scripts

- `npm run dev`
- `npm run build`
- `npm run start`
- `npm run lint`
- `npm run format`
- `npm run format:check`
- `npm run typecheck`

## Environment

Copy `.env.example` to `.env.local`. Leave values empty in Stage 2. Never commit real secrets.
`SUPABASE_SERVICE_ROLE_KEY` is server-only and is not read in client code.
