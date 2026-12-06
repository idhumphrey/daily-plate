const cfa = 'https://www.chick-fil-a.com/nutrition-allergens';
const mcd = 'https://www.mcdonalds.com/us/en-us/product/';
const sb = 'https://www.starbucks.com/menu/product/413/';

export const chains = [
  { name: "McDonald's", description: 'Burgers and fries' },
  { name: 'Chick-fil-A', description: 'Chicken, nuggets, and sides' },
  { name: 'Starbucks', description: 'Coffee and espresso drinks' },
];

function menuItem(chain, name, portion, url, values) {
  return { name, brand: chains[chain].name, source: 'US menu nutrition', url, values, portion,
    basis: 1, unit: 'serving', defaultQuantity: 1 };
}

export const menu = [
  menuItem(0, 'Big Mac', '1 burger', mcd + 'big-mac.html',
    { calories: 580, protein: 25, carbs: 45, fat: 34, saturated: 11, fiber: 3, sugar: 7,
      vitaminD: 0, calcium: 120, iron: 4, potassium: 370, sodium: 1060 }),
  menuItem(0, 'Cheeseburger', '1 burger', mcd + 'cheeseburger.html',
    { calories: 300 }),
  menuItem(0, 'World Famous French Fries', 'Medium', mcd + 'medium-french-fries.html',
    { calories: 320, carbs: 43, sodium: 260 }),
  menuItem(1, 'Chicken Sandwich', '1 sandwich', cfa,
    { calories: 420, protein: 29, carbs: 41, fat: 16, saturated: 3.5, fiber: 1, sugar: 6, sodium: 1470 }),
  menuItem(1, 'Grilled Chicken Club Sandwich', '1 sandwich with Colby Jack', cfa,
    { calories: 520, protein: 37, carbs: 45, fat: 22, saturated: 8, fiber: 3, sugar: 12, sodium: 1055 }),
  menuItem(1, 'Chicken Nuggets', '8 count', cfa,
    { calories: 250, protein: 27, carbs: 11, fat: 11, saturated: 2.5, fiber: 0, sugar: 1, sodium: 1210 }),
  menuItem(1, 'Chicken Nuggets', '12 count', cfa,
    { calories: 380, protein: 40, carbs: 16, fat: 17, saturated: 3.5, fiber: 0, sugar: 1, sodium: 1820 }),
  menuItem(1, 'Waffle Potato Fries', 'Small', cfa,
    { calories: 320, protein: 4, carbs: 35, fat: 19, saturated: 3, fiber: 4, sugar: 1, sodium: 190 }),
  menuItem(1, 'Waffle Potato Fries', 'Medium', cfa,
    { calories: 420, protein: 5, carbs: 45, fat: 24, saturated: 4, fiber: 5, sugar: 1, sodium: 240 }),
  menuItem(1, 'Waffle Potato Fries', 'Large', cfa,
    { calories: 600, protein: 7, carbs: 65, fat: 35, saturated: 5, fiber: 7, sugar: 1, sodium: 340 }),
  menuItem(1, 'Fruit Cup', 'Medium', cfa,
    { calories: 70, protein: 1, carbs: 16, fat: 0, saturated: 0, fiber: 2, sugar: 12, sodium: 0 }),
  menuItem(2, 'Iced Caramel Macchiato', 'Grande · 16 fl oz', sb + 'iced/nutrition',
    { calories: 250, protein: 10, carbs: 37, fat: 7, saturated: 4.5, fiber: 0, sugar: 34, sodium: 150, caffeine: 150 }),
  menuItem(2, 'Hot Caramel Macchiato', 'Grande · 16 fl oz', sb + 'hot/nutrition',
    { calories: 250, protein: 10, carbs: 35, fat: 7, saturated: 4.5, fiber: 0, sugar: 33, sodium: 150, caffeine: 150 }),
];

const normalize = text => text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function findMenu(query, chain) {
  const terms = normalize(query).split(' ').filter(Boolean);
  return menu.filter(food => {
    const text = normalize(`${food.brand} ${food.name} ${food.portion}`);
    return (!chain || food.brand === chain) && terms.every(term => text.includes(term));
  });
}
