# Daily Plate

Daily Plate is a mobile-first nutrition journal for one person. It tracks calories, protein, carbs, fat, fiber, sugar, vitamins, minerals, and caffeine whenever a food reports them. You can log a label by hand, look up a packaged barcode, search USDA foods, or pick a standard item from the built-in U.S. drive-through menu.

## Use the GitHub Pages version

Open [Daily Plate](https://idhumphrey.github.io/daily-plate/) on your phone. It uses the public USDA demo key for food search and Open Food Facts for barcodes. If the demo key reaches its request limit, you can still log food manually, look up barcodes, and use the built-in drive-through menu.

To publish from GitHub, choose **Settings → Pages → Deploy from a branch**, then select **main** and **/docs**. The Pages version loads the pinned ZXing scanner from jsDelivr. Your journal and goals stay in your browser.

## Run it locally

Install [Node.js 22.9 or later](https://nodejs.org/), extract this project, and open a terminal in the extracted folder.

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). Manual entry and the built-in menu work without an API key. With internet access, USDA searches start on the public demo key. Barcode lookup uses Open Food Facts and requires no key.

### Set up USDA search

Get a [free USDA FoodData Central API key](https://fdc.nal.usda.gov/api-key-signup). Copy `.env.example` to `.env`, put the key after `USDA_API_KEY=`, and restart the app. The server uses the key. Keep `.env` private.

If you use barcode lookup regularly, set `OFF_CONTACT` to your contact email. It is sent to Open Food Facts in the server's User-Agent so they can reach you if needed. It is never served to the browser.

### Open it on your phone

Camera scanning requires a secure origin. On the computer running the app, localhost qualifies. On an iPhone or Android device, open the app through a trusted HTTPS address and grant camera access. If deploying it yourself, run it on a Node-capable host behind an HTTPS reverse proxy with private access, or use an HTTPS proxy on a private network. Keep the Node process bound to localhost if the proxy is on the same machine. For a private LAN test without camera access, set `HOST=0.0.0.0`, restart, and use the computer's LAN address and port 3000 from your phone. Typed barcodes work over that connection. The app has no login feature.

## Use the journal

- Tap **Add food**. Use **Search**, **Drive-through**, **Barcode** or **Manual**. Enter the amount eaten and select a meal. USDA results use grams and show amounts per 100 g. Restaurant items use servings, including their listed size. Packaged products use the food record's reported nutrition basis.
- For a homemade recipe, enter nutrition per serving, then enter how many servings you ate. Use **More nutrients** for values printed on the label.
- Tap a meal to see its foods. Tap a food to edit or delete it. Use the date arrows or the date control to log on a different day.
- Go to **Nutrients** for daily totals and coverage. For example, “2 of 3 foods” means only two of the three foods supplied a value. A reported zero counts toward coverage. A partial total includes the reported amounts only.
- Enter optional personal targets in **Settings**. The app starts with blank targets.
- The journal and targets are stored in the browser on that device and app address. They do not sync. Export a JSON backup from **Settings**, then import it on another device or after changing the app's address. Import replaces the local journal and targets after confirmation.

## Data sources and usage

- [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide/) supplies general and branded grocery search. The public demo key is limited to 30 requests per hour and 50 per day per IP. The normal default rate is 1,000 requests per hour per IP.
- [Open Food Facts](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/) supplies barcode data. Label coverage varies by product. Product lookup does not require an API key. Its documented product-read limit is 15 requests per minute per IP.
- The drive-through catalog is a small, editable set of standard U.S. items from McDonald's, Chick-fil-A and Starbucks. Each item links to its source. The catalog does not fetch live menus or calculate customizations. Use manual entry for other items.
- Lookups run when you submit a search or scan a barcode. Recent identical requests are cached in memory for up to 24 hours, in your page on GitHub Pages or on the server for the local version. The app sends search terms and barcode numbers to the corresponding providers. The journal contents stay in the browser.

## Project files

- `server.mjs` serves the app, proxies provider requests, and caches successful responses.
- `docs/providers.js` maps provider data to consistent nutrient units.
- `docs/lookup.js` connects the Pages version directly to the data providers and the local version to the Node proxy.
- `docs/app.js` handles logging, daily totals, dates, backups, and camera scanning.
- `docs/menu.js` is the editable restaurant catalog.
- `docs/nutrients.js` defines nutrient names, units, and provider mappings.
- `docs/styles.css` contains the responsive layout.
