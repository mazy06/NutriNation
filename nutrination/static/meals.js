// Les valeurs restent non arrondies jusqu'à l'affichage.
export const nutrients = {
  kcal: "Énergie", protein: "Protéines", carbs: "Glucides", fat: "Lipides"
};
export const meals = {
  breakfast: ["Petit déjeuner", "Matin", "sunrise"],
  lunch: ["Déjeuner", "Midi", "sun"],
  dinner: ["Dîner", "Soir", "moon"],
  snack: ["Collation", "En-cas", "apple"]
};

export function portion(value) {
  const text = String(value).trim();
  if (!/^\d{1,5}([.,]\d{1,2})?$/.test(text)) return null;
  const n = Number(text.replace(",", "."));
  return n > 0 && n <= 10000 ? n : null;
}

export function totals(items) {
  const sum = {kcal: 0, protein: 0, carbs: 0, fat: 0};
  for (const item of items) {
    for (const key of Object.keys(sum)) sum[key] += item[key] * item.amount / (isRecipe(item) ? 1 : 100);
  }
  return sum;
}

// Évite qu’une imprécision binaire, par exemple 22,549999999999997,
// fasse basculer l’arrondi de l’affichage. Les calculs gardent la valeur brute.
export function formatAmount(n, decimals = 1) {
  return Number(n.toPrecision(14)).toLocaleString("fr-FR", {maximumFractionDigits: decimals});
}

// Les fiches de recettes contiennent les apports d’une portion, sans masse fictive.
export function isRecipe(item) {
  return item?.unit === "portion" && typeof item.code === "string" && /^recette-[a-z0-9-]+$/.test(item.code);
}

export function isMealItem(item) {
  if (!Number.isFinite(item?.amount) || !portion(item.amount)) return false;
  if (!isRecipe(item)) return isFood(item);
  return typeof item.name === "string" && !!item.name.trim() &&
    Object.keys(nutrients).every(k => Number.isFinite(item[k]) && item[k] >= 0 && item[k] <= 10000);
}

export function addRecipe(items, recipe, amount) {
  const {id, name, kcal, protein, carbs, fat} = recipe;
  const item = {code:"recette-" + id, name, unit:"portion", amount, kcal, protein, carbs, fat};
  if (!isRecipe(item) || !isMealItem(item)) return false;
  const previous = items.find(row => row.code === item.code);
  if (!previous) items.push(item);
  else {
    const next = portion((previous.amount + amount).toFixed(2));
    if (next === null) return false;
    previous.amount = next;
  }
  return true;
}

export function isFood(food) {
  return food && typeof food.name === "string" && food.name.trim() &&
    typeof food.brand === "string" && typeof food.code === "string" &&
    ["g", "ml"].includes(food.unit) &&
    Object.keys(nutrients).every(k => Number.isFinite(food[k]) && food[k] >= 0 &&
      food[k] <= (k === "kcal" ? 901 : 100)) &&
    food.protein + food.carbs + food.fat <= 101 &&
    (food.kcal > 0 || food.protein + food.carbs + food.fat <= 1);
}

// Les anciennes sauvegardes sans millésime utilisent les valeurs du catalogue de 2017.
export function sameFood(a, b) {
  return a.code === b.code && (a.edition ?? "2017") === (b.edition ?? "2017");
}

export function addFood(items, food) {
  const existing = items.find(item => sameFood(item, food));
  if (existing) {
    const next = portion((existing.amount + 100).toFixed(2));
    if (next === null) return false;
    existing.amount = next;
  } else {
    items.push({...food, amount: 100});
  }
  return true;
}

export function dateKey(date) {
  const pad = n => String(n).padStart(2, "0");
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}
