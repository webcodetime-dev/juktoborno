# Jukto Borno Organization (যুক্তবর্ণ সংঘ)

Website and member/admin app for Jukto Borno Organization, a volunteer humanitarian organization in Bangladesh.

## Structure

- `web/` — public website (React + TypeScript + Vite). Dark theme only, English by default with a Bangla switch.
- `supabase/` — database schema and policies (coming next).
- Member/admin app — coming after the website design is approved. It will have both light and dark mode.

## Status

Design stage. The website currently runs on sample content in `web/src/data.ts` and `web/src/i18n.tsx`.
Next, every text, image and section will be loaded from the database so admins can edit them from the admin panel.

## Run locally

```bash
cd web
npm install
npm run dev
```
