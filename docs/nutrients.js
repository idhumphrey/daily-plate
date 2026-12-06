export const nutrients = [
  ['calories', 'Calories', 'kcal', [1008, 2048, 2047], 'energy-kcal'],
  ['protein', 'Protein', 'g', [1003], 'proteins'],
  ['carbs', 'Carbs', 'g', [1005], 'carbohydrates'],
  ['fat', 'Fat', 'g', [1004], 'fat'],
  ['fiber', 'Fiber', 'g', [1079], 'fiber'],
  ['sugar', 'Total sugars', 'g', [2000, 1063], 'sugars'],
  ['saturated', 'Saturated fat', 'g', [1258], 'saturated-fat'],
  ['sodium', 'Sodium', 'mg', [1093], 'sodium'],
  ['potassium', 'Potassium', 'mg', [1092], 'potassium'],
  ['calcium', 'Calcium', 'mg', [1087], 'calcium'],
  ['iron', 'Iron', 'mg', [1089], 'iron'],
  ['magnesium', 'Magnesium', 'mg', [1090], 'magnesium'],
  ['zinc', 'Zinc', 'mg', [1095], 'zinc'],
  ['phosphorus', 'Phosphorus', 'mg', [1091], 'phosphorus'],
  ['selenium', 'Selenium', 'µg', [1103], 'selenium'],
  ['vitaminA', 'Vitamin A', 'µg RAE', [1106], null],
  ['vitaminC', 'Vitamin C', 'mg', [1162], 'vitamin-c'],
  ['vitaminD', 'Vitamin D', 'µg', [1114], 'vitamin-d'],
  ['vitaminE', 'Vitamin E', 'mg', [1109], 'vitamin-e'],
  ['vitaminK', 'Vitamin K', 'µg', [1185], 'vitamin-k'],
  ['thiamin', 'Thiamin (B1)', 'mg', [1165], 'vitamin-b1'],
  ['riboflavin', 'Riboflavin (B2)', 'mg', [1166], 'vitamin-b2'],
  ['niacin', 'Niacin (B3)', 'mg', [1167], null],
  ['vitaminB6', 'Vitamin B6', 'mg', [1175], 'vitamin-b6'],
  ['folate', 'Folate', 'µg DFE', [1190], null],
  ['vitaminB12', 'Vitamin B12', 'µg', [1178], 'vitamin-b12'],
  ['choline', 'Choline', 'mg', [1180], null],
  ['caffeine', 'Caffeine', 'mg', [1057], 'caffeine'],
];

export function amount(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
}
