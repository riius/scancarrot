#!/usr/bin/env bash
# ScanCarrot: build and deploy to Cloudflare. Run from this folder: ./deploy.sh
# First run also asks for your secrets (paste each one, press Enter; leave blank to skip).
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Install Node.js 20+ from nodejs.org first."; exit 1; }
[ -d node_modules ] || npm install
npx wrangler whoami >/dev/null 2>&1 || npx wrangler login
echo "Building the site..."
BASE_URL=https://scancarrot.com node site/build.mjs
echo "Deploying..."
npx wrangler deploy
if [ "$1" = "--secrets" ] || [ ! -f .secrets-done ]; then
  for s in RESEND_API_KEY STRIPE_SECRET_KEY STRIPE_WEBHOOK_SECRET WEB_RISK_API_KEY ADMIN_TOKEN ALERT_WEBHOOK_URL; do
    read -r -s -p "$s (blank to skip): " v; echo
    [ -n "$v" ] && printf '%s' "$v" | npx wrangler secret put "$s" >/dev/null && echo "  saved $s"
  done
  openssl rand -hex 32 | npx wrangler secret put IP_SALT >/dev/null && echo "  saved IP_SALT (random)"
  touch .secrets-done
fi
echo
echo "Done. Open https://scancarrot.com (the first visit can take a few minutes while the certificate is issued)."
echo "Check: https://scancarrot.com/api/health"
