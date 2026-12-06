import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { barcodeUrl, packagedFood, usdaFoods, usdaSearchUrl } from './docs/providers.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const usdaKey = process.env.USDA_API_KEY?.trim() || 'DEMO_KEY';
const offContact = process.env.OFF_CONTACT?.trim();
const cache = new Map();
const pending = new Map();
const requests = new Map();
const DAY = 86400_000;

const assets = new Map([
  ['/', ['docs/index.html', 'text/html']],
  ['/app.js', ['docs/app.js', 'text/javascript']],
  ['/styles.css', ['docs/styles.css', 'text/css']],
  ['/nutrients.js', ['docs/nutrients.js', 'text/javascript']],
  ['/menu.js', ['docs/menu.js', 'text/javascript']],
  ['/lookup.js', ['docs/lookup.js', 'text/javascript']],
  ['/providers.js', ['docs/providers.js', 'text/javascript']],
  ['/scanner.js', ['node_modules/@zxing/browser/umd/zxing-browser.min.js', 'text/javascript']],
  ['/icon.svg', ['docs/icon.svg', 'image/svg+xml']],
  ['/manifest.webmanifest', ['docs/manifest.webmanifest', 'application/manifest+json']],
]);

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function cached(key, ttl, load) {
  const existing = cache.get(key);
  if (existing?.expires > Date.now()) return existing.value;
  if (pending.has(key)) return pending.get(key);
  const task = load().then(value => {
    if (cache.size >= 250) cache.delete(cache.keys().next().value);
    cache.set(key, { value, expires: Date.now() + ttl });
    return value;
  }).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

async function upstream(url, provider, headers = {}) {
  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(8500) });
  } catch {
    throw new RequestError(502, `${provider} is unreachable right now. Try again or enter the food manually.`);
  }
  if (response.status === 404 && provider === 'Open Food Facts') return null;
  if (response.status === 429) throw new RequestError(429,
    provider === 'USDA' && usdaKey === 'DEMO_KEY'
      ? 'The USDA demo key reached its limit. Add your free key in .env, or try again later.'
      : `${provider} reached its request limit. Try again later.`);
  if (!response.ok) throw new RequestError(502, `${provider} could not return nutrition data right now.`);
  return response.json();
}

async function route(url) {
  if (url.pathname === '/api/search') {
    const query = url.searchParams.get('q')?.trim().replace(/\s+/g, ' ') ?? '';
    if (query.length < 2 || query.length > 90) throw new RequestError(400, 'Enter 2–90 characters to search.');
    const branded = url.searchParams.get('scope') === 'branded';
    return cached('usda:' + branded + ':' + query.toLowerCase(), DAY, async () => {
      const data = await upstream(usdaSearchUrl(query, branded, usdaKey), 'USDA');
      return usdaFoods(data);
    });
  }
  if (url.pathname === '/api/barcode') {
    const code = url.searchParams.get('code') || '';
    if (!/^(?:\d{8}|\d{12,14})$/.test(code)) throw new RequestError(400, 'Enter an 8-, 12-, 13-, or 14-digit barcode.');
    return cached('off:' + code, DAY, async () => {
      const result = await upstream(barcodeUrl(code), 'Open Food Facts', {
        'User-Agent': 'DailyPlatePersonal/1.0' + (offContact ? ` (${offContact})` : ''),
      });
      return result?.product ? packagedFood(result.product, code) : null;
    });
  }
  throw new RequestError(404, 'Page not found.');
}

function json(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
  response.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  try {
    if (request.method !== 'GET') throw new RequestError(405, 'Method not allowed.');
    const url = new URL(request.url, 'http://localhost');
    const asset = assets.get(url.pathname);
    if (asset) {
      const [path, type] = asset;
      let contents = await readFile(new URL(path, import.meta.url), 'utf8');
      if (url.pathname === '/') {
        contents = contents.replace('name="nutrition-api" content="direct"', 'name="nutrition-api" content="proxy"')
          .replace(/<script id="barcode-library"[^>]*><\/script>/, '<script src="./scanner.js" defer></script>');
      }
      response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
      return response.end(contents);
    }

    const now = Date.now();
    for (const [ip, counter] of requests) {
      if (counter.reset <= now) requests.delete(ip);
    }
    const ip = request.socket.remoteAddress;
    const counter = requests.get(ip) ?? { count: 0, reset: now + 60_000 };
    if (++counter.count > 24) throw new RequestError(429, 'Too many lookups. Wait a minute and try again.');
    requests.set(ip, counter);
    return json(response, 200, await route(url));
  } catch (error) {
    return json(response, error.status || 500, { error: error.status ? error.message : 'Something went wrong. Please try again.' });
  }
}).listen(port, host, () => console.log(`Daily Plate is running at http://${host}:${port}`));
