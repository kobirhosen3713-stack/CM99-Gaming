# CM99 Gaming

Cloudflare Workers + D1 starter for a responsive, free-to-play gaming platform.

## Current scope
- Account registration and login
- Demo practice points (not money)
- Free game catalogue and scores
- Leaderboard and announcements
- Admin dashboard for users and game catalogue
- Responsive mobile-first interface

**Important:** This starter is free-to-play only. It does not implement deposits, withdrawals, betting, cash prizes, or conversion of points to money. Provider names (JILI, SPRIBE, PG, JDB) are directory labels only; third-party games require authorized integrations.

## Deploy
1. Create a Cloudflare D1 database.
2. In the Worker settings, add a D1 binding named `DB` and select that database.
3. Set Worker variable `ADMIN_EMAIL` to the email address for the first admin account.
4. Set secret `ADMIN_BOOTSTRAP_KEY` to a long random value.
5. Deploy this Worker. The app creates its own `cm99_*` tables on first request.
6. Register using the exact `ADMIN_EMAIL` and the bootstrap key once. Keep the key private and remove/rotate it after admin setup.

See `wrangler.toml.example` for the D1 binding template. Replace the database ID with the ID from your own Cloudflare account before using Wrangler.
