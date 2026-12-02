# Jukto Borno Organization (যুক্তবর্ণ সংঘ)

Website and member/admin app for Jukto Borno Organization, a volunteer humanitarian organization in Bangladesh.

## Structure

- `web/` — public website (React + TypeScript + Vite). Dark theme only, English by default with a Bangla switch.
- `supabase/` — database schema, policies and the Telegram payment function (see `supabase/README.md`).
- Member/admin app — coming after the website design is approved. It will have both light and dark mode.

## How content works

- Programs, members, posts, stories, fund numbers and duties come from the database.
- Every text on the site has a built-in English and Bangla version (`web/src/i18n.tsx`). Admins override any of them
  from the admin app; overrides are stored in the `site_content` table (key like `home.title`).
- Settings such as bKash number, QR image, phone, email and social links are `site_content` keys starting with `settings.`.

## Builds

- `npm run build` — live site (reads `web/.env`).
- `npm run build:demo` — design preview with sample content (`VITE_DEMO=1`).

## Hosting

Live at https://juktoborno.org (Cloudflare, account webcodetime@gmail.com). The site is an assets-only
Cloudflare Worker named `juktoborno` with single-page-app fallback; `www` and the bare domain both point to it.
Also reachable at https://juktoborno.juktoborno.workers.dev. See `scripts/asset-manifest.py` for the deploy steps.

## Run locally

```bash
cd web
npm install
npm run dev
```
