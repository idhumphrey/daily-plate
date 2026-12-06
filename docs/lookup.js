import { barcodeUrl, packagedFood, usdaFoods, usdaSearchUrl } from './providers.js';

const direct = document.querySelector('meta[name="nutrition-api"]')?.content === 'direct';
const recent = new Map();

async function fetchProvider(url, provider, signal, headers) {
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.any([signal, AbortSignal.timeout(8500)]),
  });
  if (provider === 'Open Food Facts' && response.status === 404) return null;
  if (response.status === 429) {
    throw new Error(provider === 'USDA'
      ? 'The public USDA demo key reached its request limit. Try again later or enter the food manually.'
      : 'Open Food Facts reached its request limit. Try again later.');
  }
  if (!response.ok) throw new Error(`${provider} could not return nutrition data. Try again or enter the food manually.`);
  return response.json();
}

export async function requestFood(path, signal) {
  if (!direct) {
    const response = await fetch(path, { signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  const key = path.toLowerCase();
  const hit = recent.get(key);
  if (hit && hit.expires > Date.now()) return hit.value;

  const { pathname, searchParams } = new URL(path, location.origin);
  let value;
  if (pathname === '/api/search') {
    const query = searchParams.get('q')?.trim().replace(/\s+/g, ' ') ?? '';
    if (query.length < 2 || query.length > 90) throw new Error('Enter 2–90 characters to search.');
    const url = usdaSearchUrl(query, searchParams.get('scope') === 'branded', 'DEMO_KEY');
    value = usdaFoods(await fetchProvider(url, 'USDA', signal));
  } else if (pathname === '/api/barcode') {
    const code = searchParams.get('code') || '';
    if (!/^(?:\d{8}|\d{12,14})$/.test(code)) throw new Error('Enter an 8-, 12-, 13-, or 14-digit barcode.');
    const record = await fetchProvider(barcodeUrl(code), 'Open Food Facts', signal, {
      'X-User-Agent': 'DailyPlatePersonal/1.0 (https://github.com/idhumphrey/daily-plate)',
    });
    value = record?.product ? packagedFood(record.product, code) : null;
  } else {
    throw new Error('Unknown lookup.');
  }
  if (recent.size >= 100) recent.delete(recent.keys().next().value);
  recent.set(key, { value, expires: Date.now() + 86_400_000 });
  return value;
}
