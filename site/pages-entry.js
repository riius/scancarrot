// Entry for Cloudflare Pages (drag-and-drop upload). Built into _worker.js by site/build-pages.mjs.
// Static files are served first; anything that isn't a file (API, short codes, /report, /admin) goes to the app.
import app from '../src/worker.js';
import { rescanTick } from '../src/safety.js';
const DEFAULTS = __DEFAULTS__; // the [vars] from wrangler.toml; values set in the Pages dashboard win

export default {
  async fetch(req, env, ctx) {
    env = { ...DEFAULTS, ...env };
    const url = new URL(req.url);
    if ((req.method === 'GET' || req.method === 'HEAD') && !url.pathname.startsWith('/api/')) {
      const asset = await env.ASSETS.fetch(req);
      if (asset.status !== 404) return asset;
    }
    if (env.DB) ctx.waitUntil(rescanTick(env).catch(e => console.error('rescan', e)));
    return app.fetch(req, env, ctx);
  }
};
