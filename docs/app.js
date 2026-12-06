import { amount, nutrients } from './nutrients.js';
import { chains, findMenu } from './menu.js';
import { requestFood } from './lookup.js';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const body = $('#dialog-body');
const journalKey = 'daily-plate-v1';
const waterAmounts = [8, 16, 32];
const milkKcalPerOunce = 20;
const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const modes = [['search', 'Search'], ['drive', 'Drive-through'], ['barcode', 'Barcode'], ['manual', 'Manual']];
const paths = {
  settings: '<circle cx="12" cy="12" r="3"/><path d="M10 3h4l.6 2.6 2 .9 2.4-1.3 2 3.5-1.9 1.8v2.9l1.9 1.8-2 3.5-2.4-1.3-2 .9L14 21h-4l-.6-2.6-2-.9L5 18.8l-2-3.5 1.9-1.8v-2.9L3 8.8l2-3.5 2.4 1.3 2-.9L10 3Z"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/>',
  nutrients: '<path d="M5 20v-5m7 5V9m7 11V4"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  drive: '<path d="m4 11 2-6h12l2 6M3 19v-7l2-2h14l2 2v7m-18-3h18m-14-3h2m6 0h2"/>',
  barcode: '<path d="M3 4v16M7 4v16m5-16v16m5-16v16m4-16v16"/>',
  manual: '<path d="m4 16 12-12a2 2 0 0 1 4 4L8 20H4Zm10-10 4 4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
  fork: '<path d="M4 3v6a3 3 0 0 0 6 0V3m-3 0v18m12 0V3c-3 2-4 5-4 10h4"/>',
  bowl: '<path d="M3 12h18a9 9 0 0 1-18 0Zm5 9h8M9 8c2-1-1-2 1-4m4 4c2-1-1-2 1-4"/>',
  apple: '<path d="M12 7c-3-3-9-1-9 4 0 5 3 10 6 10 1 0 2-1 3-1s2 1 3 1c3 0 6-5 6-10 0-5-6-7-9-4Zm0 0c.5-3 2-5 5-5"/>',
  store: '<path d="M3 11h18l-2-6H5Zm2 0v9h14v-9m-9 9v-5h4v5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>',
};

function icon(name) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function dayKey(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

function parseDay(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayKey(parseDay(value)) === value;
}

function sourceURL(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function validValues(values) {
  return Object.fromEntries(nutrients.flatMap(([key]) => {
    const value = amount(values?.[key]);
    return value === null ? [] : [[key, value]];
  }));
}

function normalizeState(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.entries)) throw new Error('Choose a Daily Plate backup file.');
  const entries = data.entries.map(entry => {
    if (!entry || !isDay(entry.date) || !meals.includes(entry.meal) || typeof entry.food?.name !== 'string' ||
        !entry.food.name.trim() || !(amount(entry.quantity) > 0) || !(amount(entry.food.basis) > 0) ||
        !['g', 'mL', 'serving'].includes(entry.food.unit)) throw new Error('The backup contains an invalid entry.');
    const food = { ...entry.food, basis: Number(entry.food.basis), values: validValues(entry.food.values), url: sourceURL(entry.food.url) };
    return { ...entry, quantity: Number(entry.quantity), id: typeof entry.id === 'string' ? entry.id : uniqueId(), food };
  });
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('The backup contains duplicate entries.');
  const water = data.water === undefined ? [] : data.water;
  if (!Array.isArray(water) || water.some(entry => !entry || !isDay(entry.date) || !waterAmounts.includes(entry.ounces))) {
    throw new Error('The backup contains an invalid water entry.');
  }
  const milk = data.milk === undefined ? [] : data.milk;
  if (!Array.isArray(milk) || milk.some(entry => !entry || !isDay(entry.date) || !isMilkVolume(entry.ounces))) {
    throw new Error('The backup contains an invalid pumped milk entry.');
  }
  return { version: 1, entries, targets: validValues(data.targets), water, milk, adjustForMilk: data.adjustForMilk === true };
}

function uniqueId() {
  return globalThis.crypto?.randomUUID?.() ?? `food-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function initialState() {
  try {
    const saved = localStorage.getItem(journalKey);
    if (saved) return normalizeState(JSON.parse(saved));
  } catch {
    queueMicrotask(() => notify('Saved data could not be read.'));
  }
  return { version: 1, entries: [], targets: {}, water: [], milk: [], adjustForMilk: false };
}

let state = initialState();
let selectedDay = dayKey();
let view = 'today';
let nutrientView = 'micro';
let nutrientFilter = 'all';
let mode = 'search';
let meal = 'Breakfast';
let chain = '';
let driveQuery = '';
let requestController;
let camera;
let cameraRun = 0;
let toastTimer;
let expanded = new Set();

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const fmt = number => number > 0 && number < 0.01 ? '<0.01' : formatter.format(number);
const unitText = (count, unit) => unit === 'serving' && count !== 1 ? 'servings' : unit;
const shown = (number, unit) => number === null ? '—' : `${esc(fmt(number))} ${unit}`;

function notify(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function save(next) {
  try {
    localStorage.setItem(journalKey, JSON.stringify(next));
  } catch {
    notify('Your browser could not save this change. Free up space or check your storage settings.');
    return false;
  }
  state = next;
  render();
  return true;
}

function entriesForDay() {
  return state.entries.filter(entry => entry.date === selectedDay);
}

function total(entries, key) {
  let value = 0;
  let count = 0;
  for (const entry of entries) {
    if (!Object.hasOwn(entry.food.values, key)) continue;
    value += entry.food.values[key] * (entry.quantity / entry.food.basis);
    count++;
  }
  return { value: count || !entries.length ? value : null, count };
}

function progress(value, target) {
  const width = target > 0 && value !== null ? Math.min(value / target * 100, 100) : 0;
  return `<div class="progress" aria-hidden="true"><span style="width:${width}%"></span></div>`;
}

function dateBar() {
  const isToday = selectedDay === dayKey();
  const date = parseDay(selectedDay);
  const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(date);
  const full = new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
    ...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
  return `<section class="date-bar" aria-label="Journal date">
    <button class="arrow" data-shift="-1" aria-label="Previous day">${icon('left')}</button>
    <label class="date-label"><span>${isToday ? 'Today, ' + short : full}</span>
      <input type="date" aria-label="Jump to date" value="${selectedDay}">
    </label>
    <button class="arrow" data-shift="1" aria-label="Next day">${icon('right')}</button>
  </section>`;
}

function macroCards(entries) {
  return `<section class="macro-card" aria-label="Macros">${nutrients.slice(1, 4).map(([key, label, unit]) => {
    const { value, count } = total(entries, key);
    const target = state.targets[key];
    return `<div class="${key}"><h3>${label}</h3><strong>${shown(value, unit)}</strong>
      ${target > 0 ? progress(value, target) + `<small>of ${esc(fmt(target))} ${unit}</small>`
        : '<div class="macro-accent"></div>'}
      ${count < entries.length ? '<small>Incomplete</small>' : ''}</div>`;
  }).join('')}</section>`;
}

function waterCard() {
  const entries = state.water.filter(entry => entry.date === selectedDay);
  const ounces = entries.reduce((sum, entry) => sum + entry.ounces, 0);
  return `<section class="water-card" aria-labelledby="water-title">
    <div class="section-heading"><h2 id="water-title">Water</h2><strong>${fmt(ounces)} oz</strong></div>
    <div class="water-actions">${waterAmounts.map(amount =>
      `<button class="secondary" data-water="${amount}" aria-label="Add ${amount} ounces of water">+${amount} oz</button>`).join('')}</div>
    ${entries.length ? '<button class="text-button" data-undo-water>Undo last water entry</button>' : ''}
  </section>`;
}

function logWater(ounces) {
  if (!waterAmounts.includes(ounces)) return;
  const water = [...state.water, { date: selectedDay, ounces }];
  if (save({ ...state, water })) {
    notify(`Added ${ounces} oz of water.`);
    main.querySelector(`[data-water="${ounces}"]`)?.focus();
  }
}

function undoWater() {
  const index = state.water.findLastIndex(entry => entry.date === selectedDay);
  if (index < 0) return;
  const ounces = state.water[index].ounces;
  const water = state.water.filter((entry, entryIndex) => entryIndex !== index);
  if (save({ ...state, water })) {
    notify(`Removed ${ounces} oz of water.`);
    (main.querySelector('[data-undo-water]') ?? main.querySelector('[data-water]'))?.focus();
  }
}

function isMilkVolume(ounces) {
  return Number.isFinite(ounces) && ounces >= 0.01 && ounces <= 100;
}

function pumpedMilkForDay() {
  const entries = state.milk.filter(entry => entry.date === selectedDay);
  const ounces = entries.reduce((sum, entry) => sum + entry.ounces, 0);
  return { ounces, calories: Math.round(ounces * milkKcalPerOunce), count: entries.length };
}

function adjustedCalorieTarget(milkCalories) {
  const baseTarget = state.targets.calories;
  return state.adjustForMilk && baseTarget > 0 ? baseTarget + milkCalories : baseTarget;
}

function milkCard(milk) {
  return `<section class="milk-card" aria-labelledby="milk-title">
    <div class="section-heading"><h2 id="milk-title">Pumped milk</h2><strong>${esc(fmt(milk.ounces))} fl oz</strong></div>
    <p class="milk-energy">${milk.count ? 'About ' + esc(fmt(milk.calories)) + ' kcal in pumped milk' : 'Log a pumping session to estimate milk energy.'}</p>
    <form id="milk-form">
      <label class="field">
        <span>Amount pumped (fl oz)</span>
        <input name="ounces" type="number" inputmode="decimal" min="0.01" max="100" step="0.01" placeholder="e.g. 4.5" required>
      </label>
      <button class="primary">Add milk</button>
    </form>
    ${milk.count ? '<button class="text-button" data-undo-milk>Undo last milk entry</button>' : ''}
    <p class="helper">Estimate uses about ${milkKcalPerOunce} kcal per fl oz and reflects pumped milk only.</p>
  </section>`;
}

function logMilk(ounces) {
  if (!isMilkVolume(ounces)) return;
  const milk = [...state.milk, { date: selectedDay, ounces }];
  if (save({ ...state, milk })) {
    notify(`Logged ${fmt(ounces)} fl oz of pumped milk.`);
    main.querySelector('#milk-form button')?.focus();
  }
}

function undoMilk() {
  const index = state.milk.findLastIndex(entry => entry.date === selectedDay);
  if (index < 0) return;
  const milk = state.milk.filter((entry, entryIndex) => entryIndex !== index);
  if (save({ ...state, milk })) {
    notify('Removed the last milk entry.');
    (main.querySelector('[data-undo-milk]') ?? main.querySelector('#milk-form button'))?.focus();
  }
}

function todayScreen(entries) {
  const calories = total(entries, 'calories');
  const milk = pumpedMilkForDay();
  const target = adjustedCalorieTarget(milk.calories);
  const addedCalories = target > 0 ? target - state.targets.calories : 0;
  return `${dateBar()}
    <section class="calorie-card">
      <h1>Calories</h1>
      <div class="calorie-number">${calories.value === null ? '—' : esc(fmt(calories.value))}<span>kcal</span></div>
      ${target > 0 ? progress(calories.value, target) : ''}
      <div class="calorie-caption"><span>${target > 0 ? 'of ' + esc(fmt(target)) + ' kcal target' : 'Logged intake'}
        ${calories.count < entries.length ? ' · Incomplete' : ''}</span>
        <button class="calorie-info" data-info aria-label="About calorie totals">${icon('info')}</button></div>
      ${addedCalories > 0 ? `<p class="calorie-adjustment">Includes +${esc(fmt(addedCalories))} kcal for pumped milk</p>` : ''}
    </section>
    ${macroCards(entries)}
    ${waterCard()}
    ${milkCard(milk)}
    <section class="journal">
      <div class="section-heading"><h2>Food journal</h2><span>${entries.length} ${entries.length === 1 ? 'item' : 'items'}</span></div>
      ${meals.map((name, index) => mealSection(name, index, entries.filter(entry => entry.meal === name))).join('')}
    </section>`;
}

function mealSection(name, index, entries) {
  const open = expanded.has(name);
  const summary = entries.length ? entries.map(entry => entry.food.name).join(', ') : 'No items yet';
  return `<div class="meal"><button class="meal-button" data-meal="${name}" aria-expanded="${open}">
      <span class="row-icon ${index === 0 ? 'breakfast' : ''}">${icon(['sun', 'fork', 'bowl', 'apple'][index])}</span>
      <span class="row-copy"><strong>${name}</strong><small>${esc(summary)}</small></span>
      <span class="row-value">${shown(total(entries, 'calories').value, 'kcal')}</span>
      ${icon(open ? 'left' : 'right')}
    </button>
    ${open ? `<div class="meal-items">
      ${entries.map(entry => `<button class="food-row" data-entry="${esc(entry.id)}">
        <span class="row-copy"><strong>${esc(entry.food.name)}</strong><small>${esc(fmt(entry.quantity))} ${unitText(entry.quantity, entry.food.unit)}</small></span>
        <span class="row-value">${shown(total([entry], 'calories').value, 'kcal')}</span>${icon('right')}</button>`).join('')}
      <button class="text-button" data-add-meal="${name}">+ Add to ${name.toLowerCase()}</button></div>` : ''}</div>`;
}

function nutrientScreen(entries) {
  const macros = nutrientView === 'macro';
  const rows = nutrients.filter(([key], index) => macros
    ? index < 7 || key === 'caffeine' : index >= 7 && key !== 'caffeine');
  return `<div class="segmented" aria-label="Nutrient category">
      <button data-nutrient-view="macro" aria-pressed="${macros}">Macros</button>
      <button data-nutrient-view="micro" aria-pressed="${!macros}">Micros</button>
    </div>
    ${dateBar()}
    <section class="nutrient-panel">
      <div class="section-heading"><h1>${macros ? 'Macros & more' : 'Micronutrients'}</h1>
        <select id="nutrient-filter" aria-label="Filter nutrients">
          <option value="all">All nutrients</option><option value="logged" ${nutrientFilter === 'logged' ? 'selected' : ''}>Reported only</option>
        </select>
      </div>
      <p class="helper">Totals include reported amounts. Coverage shows how many logged foods report each nutrient.</p>
      <div class="nutrient-head"><span>Nutrient</span><span>Intake</span></div>
      ${rows.filter(([key]) => nutrientFilter === 'all' || total(entries, key).count > 0).map(([key, label, unit]) => {
        const { value, count } = total(entries, key);
        const target = key === 'calories' ? adjustedCalorieTarget(pumpedMilkForDay().calories) : state.targets[key];
        return `<div class="nutrient-row"><div class="nutrient-line"><strong>${label}</strong>
          <span>${entries.length ? shown(value, unit) : '—'}${target > 0 ? ' / ' + shown(target, unit) : ''}</span></div>
          ${target > 0 ? progress(value, target) : ''}
          <small>${entries.length ? (count ? count + ' of ' + entries.length + ' foods' : 'Unreported') : 'No foods logged'}</small></div>`;
      }).join('') || '<p class="helper">No amounts reported in this category yet.</p>'}
    </section>`;
}

function render() {
  const entries = entriesForDay();
  main.innerHTML = view === 'today' ? todayScreen(entries) : nutrientScreen(entries);
  document.querySelectorAll('[data-view]').forEach(button => {
    const active = button.dataset.view === view;
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function stopCamera() {
  cameraRun++;
  camera?.stop();
  camera = undefined;
  const video = $('#scanner-video');
  video?.srcObject?.getTracks().forEach(track => track.stop());
  if (video) video.hidden = true;
}

function clearActiveLookup() {
  stopCamera();
  requestController?.abort();
  requestController = undefined;
}

function openDialog(title, markup, closeLabel = 'Cancel') {
  clearActiveLookup();
  $('#dialog-title').textContent = title;
  $('#close-dialog').textContent = closeLabel;
  body.innerHTML = markup;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function closeDialog() {
  clearActiveLookup();
  dialog.close();
}

function addFood(nextMode = 'search', nextMeal = null) {
  if (nextMeal) {
    meal = nextMeal;
    chain = '';
    driveQuery = '';
  }
  mode = nextMode;
  const tabs = modes.map(([id, label]) => `<button data-mode="${id}" aria-pressed="${id === mode}">${icon(id)}${label}</button>`).join('');
  let content;
  if (mode === 'manual') {
    content = editorForm();
  } else if (mode === 'barcode') {
    content = `<button class="primary full" data-camera>Open camera</button>
      <video id="scanner-video" autoplay muted playsinline hidden></video>
      <p id="camera-status" aria-live="polite" class="helper"></p>
      <form id="barcode-form" class="search-form">
        <input id="barcode" aria-label="Barcode digits" placeholder="Enter barcode digits" inputmode="numeric" required>
        <button class="primary">Look up</button></form><div id="results" aria-live="polite"></div>`;
  } else if (mode === 'drive') {
    content = `<label class="search-input">${icon('search')}<input type="search" id="drive-search" aria-label="Search drive-through"
      placeholder="Search restaurants or menu items" value="${esc(driveQuery)}"></label>
      <p class="helper">U.S. menu items and standard portions.</p><div id="results"></div>`;
  } else {
    content = `<form id="search-form">
        <div class="search-form"><label class="search-input">${icon('search')}<input name="query" type="search" aria-label="Food name"
          placeholder="Search for a food" minlength="2" maxlength="90" required></label><button class="primary">Search</button></div>
        <label class="checkbox"><input type="checkbox" name="branded"> Search branded grocery foods</label>
      </form><p class="helper">Search USDA foods such as banana, cooked rice, or scrambled eggs.</p>
      <div id="results" aria-live="polite"></div><div id="suggested-chains">${chainList()}</div>`;
  }
  openDialog('Add food', `<div class="mode-tabs" aria-label="Food entry method">${tabs}</div>${content}`);
  if (mode === 'drive') renderDrive();
}

function chainList() {
  return `<div class="section-heading"><h3>Restaurants</h3></div>
    ${chains.map((item, index) => `<button class="food-row" data-chain="${index}">
      <span class="row-icon">${icon('store')}</span><span class="row-copy"><strong>${esc(item.name)}</strong>
        <small>${item.description}</small></span>${icon('right')}</button>`).join('')}`;
}

function renderDrive() {
  const area = $('#results');
  if (!driveQuery.trim() && !chain) {
    area.innerHTML = chainList();
    return;
  }
  const matches = findMenu(driveQuery, chain);
  showResults(matches, 'No matching menu items. Try a different name or add it manually.');
  if (chain) area.insertAdjacentHTML('afterbegin', `<button class="text-button" data-clear-chain>‹ All restaurants</button><h3>${esc(chain)}</h3>`);
}

let currentResults = [];
function showResults(foods, emptyMessage) {
  currentResults = foods;
  $('#results').innerHTML = foods.length ? foods.map((food, index) => `<button class="food-row" data-food="${index}">
    <span class="row-copy"><strong>${esc(food.name)}</strong><small>${esc([food.brand, food.portion || (food.basis + ' ' + food.unit)].filter(Boolean).join(' · '))}</small></span>
    <span class="row-value">${shown(food.values.calories ?? null, 'kcal')}</span>${icon('right')}</button>`).join('') : `<p class="helper">${esc(emptyMessage)}</p>`;
}

async function lookup(path, emptyMessage) {
  clearActiveLookup();
  const controller = new AbortController();
  requestController = controller;
  const results = $('#results');
  results.innerHTML = '<p class="helper">Looking up nutrition…</p>';
  if ($('#suggested-chains')) $('#suggested-chains').hidden = true;
  try {
    const data = await requestFood(path, controller.signal);
    if (!controller.signal.aborted) showResults(Array.isArray(data) ? data : data ? [data] : [], emptyMessage);
  } catch (error) {
    if (!controller.signal.aborted) results.innerHTML = `<p class="helper error">${esc(error instanceof TypeError ? 'The lookup could not connect. Try again or enter the food manually.' : error.message)}</p>`;
  }
}

function lookupBarcode(value) {
  const code = value.trim().replace(/[\s-]/g, '');
  if (!/^(?:\d{8}|\d{12,14})$/.test(code)) {
    $('#results').innerHTML = '<p class="helper error">Enter the 8, 12, 13, or 14 digits printed under the barcode.</p>';
    return;
  }
  lookup('/api/barcode?' + new URLSearchParams({ code }), 'Barcode not found. You can enter the food manually.');
}

async function startCamera() {
  const message = $('#camera-status');
  if (!navigator.mediaDevices?.getUserMedia) {
    message.textContent = 'Camera access needs HTTPS or localhost and a supported browser. You can type the barcode below.';
    return;
  }
  if (!window.ZXingBrowser) {
    message.textContent = 'The barcode scanner could not load. Reload the page or type the barcode below.';
    return;
  }
  stopCamera();
  const run = cameraRun;
  const video = $('#scanner-video');
  const trigger = $('[data-camera]');
  video.hidden = false;
  trigger.disabled = true;
  message.textContent = 'Allow camera access, then center the barcode.';
  try {
    const reader = new window.ZXingBrowser.BrowserMultiFormatReader();
    const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, video,
      (result, error, active) => {
        if (run !== cameraRun || !result) return;
        const code = result.getText();
        if (!/^(?:\d{8}|\d{12,14})$/.test(code)) return;
        active.stop();
        $('#barcode').value = code;
        message.textContent = 'Barcode scanned.';
        lookupBarcode(code);
      });
    if (run !== cameraRun) controls.stop();
    else camera = controls;
  } catch {
    if (run === cameraRun) {
      stopCamera();
      message.textContent = 'Could not open the camera. Check permission or enter the digits below.';
    }
  } finally {
    trigger.disabled = false;
  }
}

function nutrientField([key, label, unit], values) {
  return `<label class="field"><span>${label} <small>(${unit})</small></span>
    <input name="n-${key}" type="number" min="0" max="1000000" step="any" inputmode="decimal"
      value="${esc(values[key])}" placeholder="—"></label>`;
}

function editorForm(food = null, entry = null) {
  const basis = food?.basis ?? 1;
  const unit = food?.unit ?? 'serving';
  const values = food?.values ?? {};
  const detail = food?.portion ? `<p class="helper">${esc(food.portion)}</p>` : '';
  const url = sourceURL(food?.url);
  return `<form id="entry-form">
    <label class="field"><span>Food name</span><input name="name" required maxlength="140" value="${esc(food?.name)}" placeholder="e.g. Greek yogurt"></label>
    ${detail}
    <div class="field-grid">
      <label class="field"><span>Amount eaten (${unit === 'serving' ? 'servings' : unit})</span>
        <input name="quantity" required type="number" min="0.001" max="100000" step="any" inputmode="decimal" value="${entry?.quantity ?? food?.defaultQuantity ?? 1}"></label>
      <label class="field"><span>Meal</span><select name="meal" aria-label="Meal">${meals.map(name =>
        `<option ${name === (entry?.meal ?? meal) ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
    </div>
    <div class="section-heading entry-heading"><h3>Nutrition per ${basis} ${unitText(basis, unit)}</h3></div>
    <p class="helper">Leave unknown values blank. You can adjust the amounts shown on the label.</p>
    <div class="field-grid">${nutrients.slice(0, 4).map(item => nutrientField(item, values)).join('')}</div>
    <details class="extra-fields"><summary>More nutrients</summary><div class="field-grid">${nutrients.slice(4).map(item => nutrientField(item, values)).join('')}</div></details>
    ${url ? `<p class="helper"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(food.source)} nutrition source</a></p>` : ''}
    <p id="entry-total" class="entry-total" aria-live="polite"></p>
    <button class="primary full">${entry ? 'Save changes' : 'Log food'}</button>
    ${entry ? '<button class="text-button danger full" type="button" data-delete>Delete entry</button>' : ''}
  </form>`;
}

let editingFood;
let editingEntry;
function openEditor(food, entry = null) {
  editingFood = food;
  editingEntry = entry;
  openDialog(entry ? 'Edit food' : 'Log food', editorForm(food, entry));
  updateEntryTotal($('#entry-form'));
}

function updateEntryTotal(form) {
  const data = new FormData(form);
  const calories = amount(data.get('n-calories'));
  const quantity = amount(data.get('quantity'));
  const basis = form.closest('#dialog-body').querySelector('.mode-tabs') ? 1 : editingFood?.basis ?? 1;
  $('#entry-total').textContent = calories === null || quantity === null
    ? 'Calories for this amount: —' : 'Calories for this amount: ' + fmt(calories * quantity / basis) + ' kcal';
}

function modalError(message) {
  const note = $('#modal-error') ?? document.createElement('p');
  note.id = 'modal-error';
  note.className = 'helper error';
  note.setAttribute('role', 'alert');
  note.textContent = message;
  if (!note.isConnected) body.append(note);
}

function saveEntry(form) {
  const manual = !!$('.mode-tabs');
  const existing = manual ? null : editingEntry;
  const food = (manual ? null : editingFood) ?? { unit: 'serving', basis: 1, source: 'Manual entry' };
  const data = new FormData(form);
  const name = data.get('name').trim();
  const values = validValues(Object.fromEntries(nutrients.map(([key]) => [key, data.get('n-' + key)])));
  if (!name || !Object.keys(values).length) {
    modalError('Enter a food name and at least one nutrient amount.');
    return;
  }
  const entry = {
    id: existing?.id ?? uniqueId(), date: existing?.date ?? selectedDay, meal: data.get('meal'),
    quantity: Number(data.get('quantity')), food: { ...food, name, values },
  };
  const entries = existing ? state.entries.map(item => item.id === entry.id ? entry : item) : [...state.entries, entry];
  expanded.add(entry.meal);
  if (save({ ...state, entries })) {
    closeDialog();
    notify(existing ? 'Food updated.' : 'Food logged.');
  } else {
    modalError('This entry could not be saved on this device.');
  }
}

function showSettings() {
  openDialog('Settings', `<form id="targets">
    <h3>Daily targets</h3><p class="helper">Enter your own targets if you’d like to see progress.</p>
    <div class="field-grid">${nutrients.slice(0, 4).map(item => nutrientField(item, state.targets)).join('')}</div>
    <details class="extra-fields"><summary>More targets</summary><div class="field-grid">${nutrients.slice(4).map(item => nutrientField(item, state.targets)).join('')}</div></details>
    <label class="checkbox milk-settings"><input type="checkbox" name="adjustForMilk" ${state.adjustForMilk ? 'checked' : ''}>
      <span>Add the pumped milk estimate to my calorie target</span></label>
    <p class="helper">Use a base target before any breastfeeding adjustment. Calorie needs vary.</p>
    <button class="primary full">Save targets</button>
    </form><section class="data-tools"><h3>Your data</h3><p class="helper">Your journal is saved in this browser. Export a backup before clearing browser data or switching devices.</p>
    <div class="data-actions"><button class="secondary" data-export>Export backup</button>
    <label class="secondary import-label">Import backup<input type="file" id="import-backup" accept=".json,application/json"></label></div></section>`, 'Done');
}

function exportBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `daily-plate-${dayKey()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function importBackup(file) {
  if (!file) return;
  try {
    if (file.size > 5_000_000) throw new Error('Backups must be under 5 MB.');
    const backup = normalizeState(JSON.parse(await file.text()));
    if (state.entries.length || state.water.length || state.milk.length || state.adjustForMilk || Object.keys(state.targets).length) {
      if (!confirm('Replace the current food, water, pumped milk, and target data with this backup?')) return;
    }
    if (!save(backup)) throw new Error('The backup could not be saved in this browser.');
    closeDialog();
    notify('Backup restored.');
  } catch (error) {
    modalError(error instanceof SyntaxError ? 'Choose a valid Daily Plate JSON backup.' : error.message);
  }
}

function selectDay(value) {
  if (!isDay(value)) return;
  selectedDay = value;
  expanded = new Set();
  render();
}

$('#settings').innerHTML = icon('settings');
$('#settings').addEventListener('click', showSettings);
$('[data-view="today"]').innerHTML = icon('today') + '<span>Today</span>';
$('[data-view="nutrients"]').innerHTML = icon('nutrients') + '<span>Nutrients</span>';
$('#add-food').innerHTML = `<span class="plus-disc">${icon('plus')}</span><span>Add food</span>`;
$('#add-food').addEventListener('click', () => {
  const hours = new Date().getHours();
  addFood('search', hours < 11 ? 'Breakfast' : hours < 15 ? 'Lunch' : 'Dinner');
});
$('#close-dialog').addEventListener('click', closeDialog);
dialog.addEventListener('cancel', clearActiveLookup);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCamera(); });

$('.navigation').addEventListener('click', event => {
  const target = event.target.closest('[data-view]');
  if (!target) return;
  view = target.dataset.view;
  if (view === 'today' && selectedDay !== dayKey()) selectDay(dayKey());
  else render();
  window.scrollTo(0, 0);
});

main.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.shift) {
    const date = parseDay(selectedDay);
    date.setDate(date.getDate() + Number(data.shift));
    selectDay(dayKey(date));
    main.querySelector(`[data-shift="${data.shift}"]`)?.focus();
  } else if (data.water) {
    logWater(Number(data.water));
  } else if ('undoWater' in data) {
    undoWater();
  } else if ('undoMilk' in data) {
    undoMilk();
  } else if (data.meal) {
    if (expanded.has(data.meal)) expanded.delete(data.meal);
    else expanded.add(data.meal);
    render();
    main.querySelector(`[data-meal="${data.meal}"]`)?.focus();
  } else if (data.addMeal) addFood('search', data.addMeal);
  else if (data.entry) {
    const entry = state.entries.find(item => item.id === data.entry);
    if (entry) openEditor(entry.food, entry);
  } else if (data.nutrientView) {
    nutrientView = data.nutrientView;
    render();
    main.querySelector(`[data-nutrient-view="${data.nutrientView}"]`)?.focus();
  } else if ('info' in data) {
    openDialog('Calorie totals', '<p class="helper">Daily totals use the amount eaten and the calories available for each food. You can enter a personal target in Settings.</p>', 'Done');
  }
});

main.addEventListener('submit', event => {
  if (event.target.id !== 'milk-form') return;
  event.preventDefault();
  logMilk(amount(new FormData(event.target).get('ounces')));
});

main.addEventListener('change', event => {
  if (event.target.type === 'date') {
    selectDay(event.target.value);
    main.querySelector('[type=date]')?.focus();
  }
  if (event.target.id === 'nutrient-filter') {
    nutrientFilter = event.target.value;
    render();
    $('#nutrient-filter')?.focus();
  }
});

body.addEventListener('click', event => {
  const data = event.target.closest('button')?.dataset;
  if (!data) return;
  if (data.mode) addFood(data.mode);
  else if (data.chain !== undefined) {
    chain = chains[Number(data.chain)].name;
    driveQuery = '';
    addFood('drive');
  } else if ('clearChain' in data) {
    chain = '';
    addFood('drive');
  } else if (data.food !== undefined) openEditor(currentResults[Number(data.food)]);
  else if ('camera' in data) startCamera();
  else if ('export' in data) exportBackup();
  else if ('delete' in data && editingEntry && confirm('Delete this food entry?')) {
    if (save({ ...state, entries: state.entries.filter(entry => entry.id !== editingEntry.id) })) {
      closeDialog();
      notify('Food deleted.');
    } else modalError('The entry could not be deleted.');
  }
});

body.addEventListener('input', event => {
  if (event.target.id === 'drive-search') {
    driveQuery = event.target.value;
    renderDrive();
  }
  if (event.target.form?.id === 'entry-form') updateEntryTotal(event.target.form);
});

body.addEventListener('change', event => {
  if (event.target.id === 'import-backup') importBackup(event.target.files[0]);
});

body.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  if (form.id === 'entry-form') saveEntry(form);
  if (form.id === 'search-form') {
    const data = new FormData(form);
    const params = new URLSearchParams({ q: data.get('query'), scope: data.has('branded') ? 'branded' : 'standard' });
    lookup('/api/search?' + params, 'No matching foods found. Try a simpler name or enter the food manually.');
  }
  if (form.id === 'barcode-form') lookupBarcode($('#barcode').value);
  if (form.id === 'targets') {
    const data = new FormData(form);
    const targets = Object.fromEntries(nutrients.flatMap(([key]) => {
      const value = amount(data.get('n-' + key));
      return value > 0 ? [[key, value]] : [];
    }));
    if (save({ ...state, targets, adjustForMilk: data.has('adjustForMilk') })) {
      closeDialog();
      notify('Targets saved.');
    } else modalError('Targets could not be saved in this browser.');
  }
});

render();
