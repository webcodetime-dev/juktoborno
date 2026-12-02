# Database (Supabase)

Project: `juktoborno` (region ap-south-1). Migrations in `migrations/` are applied in order.

- `0001` members, roles, member IDs (JBOPM / JBOEM), public member directory and verification
- `0002` website content (`site_content`, editable from the admin app), programs, posts, stories, public forms, storage buckets
- `0003` fund: donations, fund invoices, dues, monthly fund, expenses, automatic bKash/Nagad matching, notifications
- `0004` notices, meetings, attendance, duties, points, push and documents
- `0005` hardening: internal functions not callable from the API
- `0006` member app: chat (direct + private groups), tasks with points, daily automatic penalties and late fines

## Telegram payment bot

Edge function `telegram-webhook` saves forwarded bKash/Nagad SMS and the database approves matching donations.
To turn it on, set these secrets in Supabase (Edge Functions → Secrets), then point the bot's webhook at
`https://onvvdaoovcprojjhsvgj.supabase.co/functions/v1/telegram-webhook` with the same secret token:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`
- `ALLOWED_TELEGRAM_CHAT_IDS` (optional)
