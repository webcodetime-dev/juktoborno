# juktoborno-files

Chat photos and files on Cloudflare R2, served at `files.juktoborno.org`. See the header of `index.js` for the endpoints.

Setup (once R2 is enabled on the account):
1. Create the R2 bucket `juktoborno-chat`.
2. Add a lifecycle rule on the bucket: delete objects with prefix `chat/` 180 days after upload.
3. Deploy `index.js` as the module Worker `juktoborno-files` with bindings:
   - `CHAT` → R2 bucket `juktoborno-chat`
   - `SIGNING_KEY` → secret (random, 32+ bytes)
   - `SUPABASE_URL`, `SUPABASE_KEY` → plain text (project URL and publishable key)
4. Add the custom domain `files.juktoborno.org`.

Until the worker exists, the member app falls back to the Supabase `chat` bucket (10 MB limit there too).
