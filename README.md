# Cutnotes

Production website at https://cutnotes-vishnu.vercel.app with a separate Supabase database. This release has no demo mode or local sample data. The production migration has already run. Do not apply it again.

## Publish your first video

1. Open https://cutnotes-vishnu.vercel.app/admin. Enter the Vercel account email. Open the newest Supabase confirmation or sign-in email in the same browser and profile. Google login is optional and depends on provider configuration.
2. Choose Videos and Add video. Give the video a permanent lowercase slug such as algorithm. Enter the title, YouTube URL and a short summary. Add one reference per line in this format.

       02:15 • Study title | https://example.org/study

3. Choose Publish, then Copy link. Put that exact link in the YouTube description. Drafts and archived videos have no public review page.
4. Use Voting for topics and Problems for community posts. Review the Moderation queue before publishing. Check for personal data, unsafe links and duplicates. Discussion lets you archive published comments and solutions. Reports stay private.
5. Use Overview to compare videos and Reviews for individual responses. Export reviews creates a private JSON file for the selected video or all videos. A new tab or a reload fetches fresh data. Video watch percentages are self-reported, not YouTube analytics.

## Access and privacy

Guests have an HttpOnly browser cookie. Only a keyed digest is stored in application tables. Clearing cookies or switching devices creates a new identity. Signed-in accounts use a separate ID. One vote per topic per identity can be toggled until voting closes. Votes and submissions can be attributed to the last video opened in the tab. Raw reviews and moderation content are available to the verified owner through the backend. References are public without login or review. All viewer feedback questions can be skipped. Empty forms create no record. Only answered questions contribute to ratings.

## Deployment

Vercel serves public/ plus api/data.js. Upload those folders, package.json and vercel.json together from this directory. Credentials are never bundled. Use Production secrets only. For a separate staging environment use a different Supabase project and a different origin.

| Server variable | Purpose |
|---|---|
| SUPABASE_URL | Project API URL without trailing slash |
| SUPABASE_PUBLISHABLE_KEY | Auth API key |
| SUPABASE_SECRET_KEY | Sensitive Supabase backend key |
| CUTNOTES_SECRET | Stable secret with at least 32 random bytes for identity digests. Rotating it resets matching for all existing users. |
| ADMIN_EMAIL | Verified creator account email |
| APP_ORIGIN | Exact HTTPS origin, no trailing slash |
| GOOGLE_ENABLED | Set to true only after the Google provider is configured |

For a fresh database, apply schema.sql once. Keep the Data API enabled, automatic grants disabled, and all five tables protected by RLS. Set Supabase Auth Site URL to APP_ORIGIN and the exact redirect allowlist entry to APP_ORIGIN/auth. For Google, configure a Web client with the exact Supabase provider callback ending in /auth/v1/callback and store the client ID and secret in the Supabase Google provider. Redeploy after changes to Vercel settings.

## Checks and operations

Run npm test with Node 22 or 24. Run tests/database.sql in the dedicated Supabase SQL editor to test role permissions, duplicate handling, counters and voting without retaining test records. No live secrets are needed for local tests. Code uses no runtime npm dependencies.

Test the sign-in link in the requesting browser. Check the Supabase Auth logs for email errors. The default mail service is limited. Configure a dedicated SMTP provider before extending email access to an audience. Sign-in expires with the Supabase token. Check Vercel runtime errors and Supabase usage periodically. Never log personal feedback or keys. Make encrypted database backups before changes and test restore separately. If a deployment fails, restore a known working production build with compatible database permissions. Do not roll back to the local demo.

This build targets a small creator site. Dashboard details are fetched in batches and combined in one response. Add cursor pagination and background export before large-scale use. Cookie and network limits deter casual duplicates and do not establish unique humans. Review the privacy notice and public contact route when changing policies.
