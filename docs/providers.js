import { amount, nutrients } from './nutrients.js';

const grams = { G: 1, MG: 1e-3, UG: 1e-6 };

function convertUnit(value, from, to) {
  const unit = name => name?.toUpperCase().replace(/[Μµμ]/g, 'U').replace(/ (RAE|DFE)$/, '');
  const source = unit(from);
  const target = unit(to);
  if (source === target) return value;
  if (grams[source] && grams[target]) return value * grams[source] / grams[target];
  return null;
}

export function usdaNutrients(rows = []) {
  const byId = new Map(rows.map(row => [row.nutrient?.id ?? row.nutrientId, row]));
  const values = {};
  for (const [key, , unit, ids] of nutrients) {
    for (const id of ids) {
      const row = byId.get(id);
      const value = amount(row?.amount ?? row?.value);
      if (value === null) continue;
      const normalized = convertUnit(value, row.nutrient?.unitName ?? row.unitName, unit);
      if (normalized !== null) {
        values[key] = normalized;
        break;
      }
    }
  }
  const kj = byId.get(1062);
  const energy = amount(kj?.amount ?? kj?.value);
  if (values.calories === undefined && energy !== null) values.calories = energy / 4.184;
  return values;
}

export function packagedFood(product, code) {
  const data = product.nutriments ?? {};
  const name = product.product_name?.trim();
  const perServing = product.nutrition_data_per === 'serving';
  const suffix = perServing ? 'serving' : '100g';
  const values = {};
  for (const [key, , unit, , offKey] of nutrients) {
    if (!offKey) continue;
    const value = amount(data[offKey + '_' + suffix]);
    if (value === null) continue;
    // OFF normalizes mass-based values to grams and stores energy-kcal separately.
    const normalized = key === 'calories' ? value : convertUnit(value, 'g', unit);
    if (normalized !== null) values[key] = normalized;
  }
  const energy = amount(data['energy-kj_' + suffix] ?? data['energy_' + suffix]);
  if (values.calories === undefined && energy !== null) values.calories = energy / 4.184;
  // Nutrition panels for drinks use 100 mL even though OFF calls the field _100g.
  const liquid = product.product_quantity_unit === 'ml' ||
    /\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l|fl\s*oz)\b/i.test(product.quantity ?? '');
  const unit = liquid ? 'mL' : 'g';
  const servingWeight = amount(product.serving_quantity);
  const sameUnit = product.serving_quantity_unit?.toLowerCase() === unit.toLowerCase();
  return {
    name: name || `Product ${code}`,
    brand: product.brands || '',
    source: 'Open Food Facts',
    url: `https://world.openfoodfacts.org/product/${code}`,
    basis: perServing ? 1 : 100,
    unit: perServing ? 'serving' : unit,
    defaultQuantity: perServing ? 1 : (sameUnit && servingWeight > 0 ? servingWeight : 100),
    portion: perServing ? product.serving_size : undefined,
    values,
  };
}

export function usdaSearchUrl(query, branded, key) {
  const params = new URLSearchParams({ api_key: key, query, pageSize: '18' });
  for (const type of branded ? ['Branded'] : ['Foundation', 'SR Legacy', 'Survey (FNDDS)']) {
    params.append('dataType', type);
  }
  return 'https://api.nal.usda.gov/fdc/v1/foods/search?' + params;
}

export function usdaFoods(data) {
  return (data.foods || []).map(food => ({
    name: food.description,
    brand: food.brandOwner || food.brandName || '',
    source: 'USDA FoodData Central',
    url: `https://fdc.nal.usda.gov/food-details/${food.fdcId}/nutrients`,
    basis: 100,
    unit: 'g',
    defaultQuantity: food.servingSizeUnit?.toLowerCase() === 'g' && amount(food.servingSize) > 0
      ? Number(food.servingSize) : 100,
    values: usdaNutrients(food.foodNutrients),
  }));
}

export function barcodeUrl(code) {
  const fields = 'product_name,brands,quantity,product_quantity_unit,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments';
  return `https://world.openfoodfacts.org/api/v2/product/${code}?fields=${fields}`;
}
