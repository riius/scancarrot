# ScanCarrot

QR codes for small businesses: free static codes, plus dynamic codes you can edit and track, sold once with no subscription.

- **Generator:** 9 static types (link, text, Wi-Fi, contact, email, SMS, call, location, event) and 3 dynamic types (link, hosted link page, hosted contact card with "Save contact").
- **Design:** 8 dot styles, 5 corner frames, 5 corner dots, solid/linear/radial colour, separate corner colour, transparent background, 5 frames with custom text, 10 built-in icons or your own logo, industry templates.
- **Exports:** PNG, JPG, WebP (up to 4096 px), plus true **vector SVG, PDF and EPS**, or all six in one zip.
- **Scan check:** every preview is decoded live by ZXing (WebAssembly) at several sizes before anyone downloads it.
- **Dynamic codes:** 302 redirects that are never cached, so edits apply instantly. Scan analytics cover day, country, city, device, OS and browser, with unique visitors counted by a salted daily hash. CSV export is included.
- **Accounts:** passwordless email sign-in links.
- **Payments:** Stripe Checkout, one-time packs, credits that never expire, and a webhook plus a return-page check so credits always arrive exactly once.

## Pages

`npm run build` generates every page from `site/build.mjs` into `public/`, using your `wrangler.toml` settings (name, domain, prices):

- `/` home: generator, how it works, uses, pricing, Forever Pledge summary, FAQ, dashboard (`/#dashboard`)
- `/pledge` the Forever Pledge
- `/qr/wifi-qr-code-generator`, `/qr/restaurant-menu-qr-code`, `/qr/real-estate-qr-code`, `/qr/vcard-qr-code-generator`, `/qr/dynamic-qr-code-without-subscription` (search landing pages, each with the generator preloaded)
- a designed 404, plus `sitemap.xml`, `robots.txt`, `llms.txt`, `og.png` (share image) and `favicon.svg`

Edit page text in `site/build.mjs` and shared pieces in `site/partials/`, then run `npm run build`. Don't edit `public/*.html` directly, because the next build overwrites them. Design rules are in `DESIGN.md`.

## Project layout

```
public/            the website (static files served by Workers Assets)
  index.html       landing page, generator and dashboard (#dashboard)
  assets/qr-engine.js   encoder, layout and SVG/PNG/JPG/WebP/PDF/EPS renderers
  assets/generator.js   generator UI
  assets/app.js         auth, dashboard, analytics, pricing
  assets/api.js         API client (falls back to an in-browser demo when no backend)
  assets/vendor/        qrcode-generator, JSZip, ZXing reader (wasm)
src/worker.js      API, redirects, hosted pages, sign-in, Stripe
schema.sql         D1 database tables
wrangler.toml      Cloudflare config, prices and settings
test/              API test (Node) and browser/decoder tests (Python + Playwright)
```

## Run it locally

```bash
npm install
printf 'BASE_URL=http://localhost:8787\nDEV_MODE=true\nIP_SALT=dev\nSTRIPE_WEBHOOK_SECRET=whsec_test123\n' > .dev.vars
npx wrangler d1 execute scancarrot --local --file schema.sql
npx wrangler dev
# open http://localhost:8787  (sign-in links appear on screen in DEV_MODE)
node test/api.test.mjs     # 27 end-to-end API checks
```

## Deploy by uploading in the Cloudflare dashboard (no terminal)

Upload `scancarrot-upload.zip`, not the project zip. Cloudflare only accepts a finished site, and this is it: the pages plus a `_worker.js` that runs sign-in, payments, short links and safety. Rebuild it after any change with `npm run build:pages`; the result is in `dist-pages/`.

1. **Workers & Pages → Create → Pages → Upload assets.** Project name `scancarrot`, drop in `scancarrot-upload.zip`, Deploy.
2. **Connect the database:** the project → Settings → Bindings → Add → D1 database. Variable name `DB`, database `scancarrot`. Save.
3. **Secrets:** Settings → Variables and Secrets → Add, type Secret: `RESEND_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `IP_SALT` (any long random text), `WEB_RISK_API_KEY`, `ADMIN_TOKEN`. Ordinary settings (prices, `ADMIN_EMAIL` and so on) come from `wrangler.toml` already; add one here only to override it.
4. **Redeploy** so the database and secrets take effect: Deployments → Create deployment → drop the same zip again.
5. **Your domain:** Custom domains → Set up a custom domain → `scancarrot.com`. If the domain is already on Cloudflare this is automatic; otherwise Cloudflare walks you through pointing it there. Add `www.scancarrot.com` too.
6. Check `https://scancarrot.com/api/health` shows `"mode":"live"`.

On Pages the daily safety recheck runs in small batches in the background as people visit, instead of on a timer. Same result, no setup.

## Or deploy from a terminal (Workers)

Already done for you: the `scancarrot` database exists in your Cloudflare account with all its tables, and `wrangler.toml` points at it and at scancarrot.com.

1. **Put scancarrot.com on Cloudflare** (skip if you bought it from Cloudflare Registrar). Cloudflare dashboard → Add a domain → scancarrot.com → Free plan. Cloudflare shows two nameservers; at the company you bought the domain from, replace its nameservers with those two. It is usually active within an hour.
2. **Deploy:** on your computer, unzip the project, open a terminal in the folder and run `./deploy.sh`. It logs you in to Cloudflare in your browser, builds the site, deploys it to scancarrot.com and asks for each secret (leave any blank to add it later; `./deploy.sh --secrets` asks again).
3. **www:** Cloudflare dashboard → scancarrot.com → Rules → Redirect Rules → template "Redirect from WWW to root". Add a DNS record `www` (type AAAA, `100::`, proxied) so it resolves.
4. **Email sign-in (Resend):** create an account at resend.com, add scancarrot.com as a sending domain and let it add the DNS records to Cloudflare. Sign-in emails don't arrive until this is done.
5. **Stripe:** add a webhook endpoint at `https://scancarrot.com/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then `./deploy.sh --secrets` to save `STRIPE_WEBHOOK_SECRET`.

Test a full purchase with Stripe test keys and card `4242 4242 4242 4242` before switching to live keys.

## Getting found on Google and Bing

Do this once the site is live on your domain.

1. **Google Search Console** (search.google.com/search-console): add a **Domain** property for your domain. Because your DNS is on Cloudflare, Google offers to add the verification record for you automatically. Approve it.
   - If you'd rather verify with an HTML tag, choose **URL prefix**, copy the code from the `google-site-verification` tag, paste it into `GOOGLE_SITE_VERIFICATION` in `wrangler.toml`, and run `npm run deploy`.
2. In Search Console, open **Sitemaps** and submit `sitemap.xml`.
3. **Bing Webmaster Tools** (bing.com/webmasters): choose **Import from Google Search Console** and sign in with the same Google account. It copies your site and sitemap across, with no second verification. Bing also feeds DuckDuckGo, Yahoo and several AI assistants.
4. In Cloudflare, turn on **Crawler Hints** (Caching → Configuration). It tells Bing and other IndexNow search engines when pages change, so updates show up faster.
5. Check back after a week: Search Console's **Pages** report shows what was indexed and why anything wasn't.

## Getting paid (Stripe → your bank)

You are the seller, so every payment goes into **your** Stripe account. Stripe subtracts its fee, and the rest is yours. No code is needed for this part.

1. Sign up at stripe.com and fill in the business details. A sole proprietor with an SSN is fine to start.
2. **Settings → Bank accounts and scheduling:** add the checking account where you want the money. Stripe sends payouts there automatically.
3. **Settings → Payment methods:** turn on **Cash App Pay**, **Apple Pay** and **Google Pay**. The site's checkout picks them up automatically, with no code change.
4. Copy the secret key (Developers → API keys) and set up the webhook from the deploy steps above.

Stripe can't pay out to PayPal. Customers can pay *with* Cash App, but the money still lands in your bank account.

## Stopping scams (safety)

ScanCarrot protects itself in four layers. All of it lives in `src/safety.js`.

1. **Every link is checked before a code is saved.** That covers the destination, every button on a link page and the contact card website. A flagged link is refused, no credit is spent and you get an alert. After 2 flagged links in 30 days (`STRIKES_TO_LOCK`) the account is locked: it can't create, edit or buy, and its codes stay as they are until you review them.
2. **Every live code is rechecked daily** (cron at 07:23 UTC, `DAILY_RECHECKS` per run). Scammers often point a code at a clean page first and swap it later. If a destination turns bad, the code is switched off, the owner is locked and you get an alert.
3. **Anyone can report a code** at `/report`, and every hosted page carries a "Report this page" link. Each report alerts you. When `REPORT_THRESHOLD` different people (default 3) report one code within 14 days, it is switched off automatically until you look at it. People who scan a switched-off code see a warning page instead of the scam.
4. **You review everything at `/admin`**: open reports, switched-off codes, locked accounts and recent activity, with buttons to switch off, turn back on, lock, unlock or dismiss.

Set it up:

1. **Google Web Risk key** (free for 100,000 checks a month): in Google Cloud Console create a project, enable billing, enable the "Web Risk API", then create an API key under Credentials and restrict it to Web Risk. `npx wrangler secret put WEB_RISK_API_KEY`. Without it only your own `BLOCKED_DOMAINS` list is checked. (Google Safe Browsing is free but non-commercial only, so a paid product uses Web Risk.)
2. `npx wrangler secret put ADMIN_TOKEN` with a long random password. That's your `/admin` login.
3. Set `ADMIN_EMAIL` in `wrangler.toml` to where alerts should go.
4. Optional instant alerts on your phone: create a Slack or Discord incoming webhook and `npx wrangler secret put ALERT_WEBHOOK_URL`.
5. If your database existed before this update: `npx wrangler d1 execute scancarrot --remote --file migrations-0002-safety.sql`.

Wording matters: the site always says a link was "flagged as potentially unsafe", never that someone *is* a scammer. Locks are reversible from `/admin`, and owners are told to reply to the email if it's a mistake. Read every appeal.

## Changing prices and free codes

Edit `PACKS` and `FREE_CREDITS` in `wrangler.toml` and redeploy. Prices are in cents. The pricing section and checkout read them automatically.

## Before you launch: things only you can decide

- Set up the safety layer above (Web Risk key, `ADMIN_TOKEN`, `ADMIN_EMAIL`) before you open sign-ups.

- **Forever Pledge.** Read `/pledge` carefully: it promises 12 months' notice and moving redirects to a successor at your cost if you ever stop. Only publish what you'll honour, and copy it into your terms of service. Once you prepay the domain, set `DOMAIN_PAID_UNTIL` (for example `"December 2036"`) and rebuild.
- **Brand name.** "ScanCarrot" is a placeholder, and it is very close to an existing pay-once product called OneQR. Pick a distinct name, check the domain and a US trademark search, then change `APP_NAME` and `BASE_URL` in `wrangler.toml` and run `npm run build`. Also redo `site/og.png`, which has the name baked in.
- **Policy copy.** The FAQ promises a 30-day refund on unused credits, and the privacy answer describes what is logged. Make sure both match how you'll actually run things, and add terms and a privacy policy page.
- **The "never switched off" promise.** It only holds while your domain is renewed and your Cloudflare account is paid. Turn on domain auto-renew, and consider keeping a small reserve fund for hosting.
- **Abuse.** Dynamic links can be misused for phishing. Watch for reports, and delete abusive codes (`DELETE FROM codes WHERE slug = '…'`). You could add a Google Safe Browsing check in `cleanUrl()` later.
- **Backups.** D1 Time Travel lets you restore the database to any point in the last 30 days, and you can also run `npx wrangler d1 export scancarrot --remote --output backup.sql`.
