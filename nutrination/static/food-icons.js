// Pictogrammes originaux dessinés sur une grille de 24 unités. Aucun logo produit.
const drawings = {
  champignon:"M3 13a9 9 0 0 1 18 0c0 2-18 2-18 0ZM10 15l-1 5q3 2 6 0l-1-5M7 10q1-3 4-3",
  pousse:"M12 22v-9M4 5q8 0 8 8Q4 13 4 5ZM20 2q-8 1-8 9 8-1 8-9ZM12 18l5-3m-5 6-4-4",
  piment:"M3 20Q11 19 12 9c1-5 9-4 9 1Q18 22 3 20ZM12 9l4 2 5-2m-5-3q-1-4-5-3",
  ail:"M11 3h2c0 5 8 5 8 12q-1 8-9 5-8 3-9-5c0-7 8-7 8-12Zm0 5q-7 11 1 12 8-1 1-12",
  epices:"M7 9h10l2 11q-7 3-14 0L7 9ZM7 9V6q5-6 10 0v3M9 6h.1m3 0h.1m3 0h.1M9 15h6",
  graines:"M4 18Q1 13 7 11q4 5-3 7ZM14 12q-4-6 3-9 4 5-3 9ZM13 20q0-7 8-6 0 7-8 6ZM6 3q5 0 5 5Q6 8 6 3Z",
  condiments:"M3 12h18q-1 9-9 9t-9-9Zm4 0q1-4 6-5l6-5m-8 10 9-8",
  bouquet:"M4 21l14-17M9 15q-6-2-5-9 7 2 5 9Zm4-5q-5-2-2-8 5 2 2 8Zm-3 5q4-6 11-2-5 6-11 2Zm-4 4q6-3 10 2-5 2-10-2Z",
  volaille: "M9 15c-4-5 1-13 7-13 7 0 8 9 2 13-3 2-6 2-9 0Zm0-3-5 4c-3-1-4 4 0 4 1 4 6 1 4-2l4-3m1-8q2-3 5-1",
  poisson: "M6 12Q14 2 22 12 14 22 6 12Zm0 0L2 7v10Zm9-5q-4 5 0 10m2-6h.4",
  viande: "M3 11C0 5 8 1 14 3s11 11 5 16c-7 6-7-6-16-8Zm2-1c-1-4 4-5 7-4l-2 5Zm9 6q3 3 4-2t-4-5Zm-2-4 3-7",
  saucisse: "M5 10c6-1 9 1 10 7a3 3 0 0 0 6-1C20 7 14 3 5 4a3 3 0 1 0 0 6Zm-2-5L1 3v7l2-1m14 11-2 2h7l-2-3M10 5 9 8m6-1-2 2m5 1-2 2",
  oeuf: "M19 14a7 7 0 0 1-14 0C5 9 9 2 12 2s7 7 7 12Zm-11 0q0 3 3 4",
  lait: "M5 9l4-5h10l-4 5v12H5ZM9 4V2h10v2m0 0v13l-4 4M5 9h10M10 12q-4 5 0 5t0-5Z",
  yaourt: "M3 7h18v3H3zM5 10l2 11h10l2-11M9 7l4-5h3l-3 5m-2 6q-3 4 1 4t1-4",
  fromage: "M2 12 15 4q6 2 7 8v8H2v-8Zm0 0h20M6 16a1 1 0 1 0 2 0 1 1 0 1 0-2 0Zm10-1a1.5 1.5 0 1 0 3 0m-6-6h2",
  pain: "M6 21V12C-1 9 3 3 12 3s13 6 6 9v9H6Zm3-9h.3m4-4h.3m.6 8h.3",
  baguette: "M3 21C-3 15 16-2 21 3S8 26 3 21Zm3-10 4 3m0-7 4 3m0-6 4 3",
  riz: "M2 12h20q-1 7-8 8h-4q-7-1-8-8Zm2-1q-1-4 3-4 1-5 6-3 5-1 5 4 3-1 3 4M8 10l1-1m3-2 1 1m3 2h.5M9 21h6",
  cereales: "M12 22V6m0 0Q8 4 12 1q4 3 0 5Zm0 5Q6 10 6 5q5 0 6 6Zm0 0q6-1 6-6-5 0-6 6Zm0 6q-6-1-6-6 5 0 6 6Zm0 0q6-1 6-6-5 0-6 6Z",
  pates: "M3 13h18q-1 6-7 7h-4q-6-1-7-7Zm4 0V8q0-2 2-2h10m-9 7v-3q0-2 3-2h7m-7 5v-2h7M12 4l10-2M9 21h6",
  carotte: "M3 21Q3 14 9 6q4-3 9 4 2 4-15 11Zm12-14q-1-5 3-6l-1 5q4-4 5-1l-4 3q5 0 4 3l-5-1M7 11l3 2m-5 2 2 1",
  brocoli: "M6 13a4 4 0 0 1-1-8q1-3 5-2 4-3 6 1 6-1 6 5 0 5-6 4l-2 3 1 5H8l1-5Zm6-6q1-3 4-2M7 9q-1-2-3-1m5 4 3 3 2-5",
  haricots: "M3 19C0 14 7 4 19 3c4 0 3 6-1 10S6 24 3 19Zm3-2Q7 11 17 7M7 14l3 3m1-7 3 3m0-5 3 2",
  lentilles: "M2 14q10-2 20 0-2 7-10 7T2 14Zm2-1q2-5 8-5t8 5m-11-2h.3m4-1h.2M6 6a2 2 0 1 0 0-4 2 2 0 1 0 0 4m9-1q3-4 5 0-3 3-5 0Z",
  pomme: "M12 8C1 2 1 16 7 21q2 1 5 0 4 2 6-1C24 10 20 4 12 8Zm0 0Q7 6 9 3m3 3q6 0 6-5-5 0-6 5Z",
  banane: "M16 3C18 12 11 19 2 17c7 10 23 0 17-13l1-2-5 1Zm2 5Q17 18 7 19",
  orange: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Zm3 0a7 7 0 1 0 14 0 7 7 0 1 0-14 0Zm7-7v14m-6-4 12-6m0 6L6 9",
  avocat: "M18 5c0-5-7-4-9 0-2 5-6 6-6 11 0 8 16 9 17-1 0-5-2-7-2-10ZM8 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0Z",
  noix: "M2 18Q1 8 13 3q2 9-5 15-3 3-6 0Zm3-1 5-9m0 11q2-7 12-10-1 12-9 12Zm4-1 4-4",
  pommeTerre: "M3 10Q8 0 16 4q10 5 3 12T7 21Q0 21 3 10ZM8 10h1m6 3h1m-7 3h1m4-9h1",
  chocolat: "M3 8l11-6 7 14-11 6Zm4-2 7 14M5 12l11-6M7 17l11-7M10 5l7 13",
  biscuit: "M21 13A9.5 9.5 0 1 1 11 3q-1 5 4 5 0 5 6 5ZM8 8h.4M6 13h.5M12 12h.3M10 17h.5m4-2h.5",
  gateau: "M3 11l12-5q5 0 6 5v9H3Zm0 0h18M3 16h18M12 7q-4-4 0-5 4 1 1 5Z",
  confiserie: "M6 12a6 6 0 1 0 12 0 6 6 0 1 0-12 0Zm0-2L2 7v10l4-3m12-4 4-3v10l-4-3m-7-7q3 5-1 10",
  glace: "M6 11h12l-6 11-6-11Zm1 0Q3 8 7 7a5 5 0 0 1 10 0q4 1 0 4m-8 1 5 5m1-5-4 4",
  eau: "M10 2h4v4l3 4v10q0 2-2 2H9q-2 0-2-2V10l3-4ZM10 5h4M7 11h10M7 18h10",
  jus: "M5 7h14l-2 15H7ZM6 12h12m-6 2 3-12h5m-9 5a4 4 0 1 0-6 3",
  cafe: "M3 9h14v4q0 6-7 6t-7-6Zm14 1h2q5 4-3 6M2 21h18M8 6q-2-1 0-4m5 4q-2-1 0-4",
  alcool: "M6 3h12l1 7a7 6 0 1 1-14 0Zm0 6h12m-6 7v5m-5 0h10",
  huile: "M9 2h6v4h-1v3q5 1 5 6v6H5v-6q0-5 5-6V6H9ZM9 6h6m-3 6q-5 6 0 6t0-6Z",
  pot: "M5 3h14v4H5ZM7 7l-2 4v8q0 2 2 2h10q2 0 2-2v-8l-2-4M5 12h14M5 17h14",
  soupe: "M2 11h20q-1 8-10 8T2 11Zm5 10h10M8 8q-2-2 0-5m5 5q-2-2 0-5m4 8 5-7",
  pizza: "M4 5q8-6 16 0l-8 17Zm1 3q7-5 14 0m-9 2a1 1 0 1 1 2 0 1 1 0 1 1-2 0m4 3h.4m-3 2h.4",
  sandwich: "M3 10c0-9 18-9 18 0ZM2 14l4-1 4 2 5-2 7 1M3 17h18q0 4-4 4H7q-4 0-4-4ZM9 7h.5m4-1h.5",
  plat: "M2 17h20M4 17a8 8 0 0 1 16 0M3 20h18M12 9V6M10 5h4M7 14q1-2 3-2",
  laitBebe: "M8 9h8l2 3v8q0 2-2 2H8q-2 0-2-2v-8ZM7 6h10v3H7Zm2 0q2-1 2-4h2q0 3 2 4m-9 7h4m-4 4h3",
  tomate: "M5 8C1 9 1 18 7 20q5 2 10 0c6-2 6-11 2-12M12 8 6 6l4 4-2 3 4-2 4 2-2-3 4-4-6 2Zm0 0q1-4-2-6",
  fraise: "M7 7C-3 10 9 22 12 22S27 10 17 7ZM7 7 5 3l5 2 2-3 2 3 5-2-2 4M8 11h.2m4 0h.2m4 0h.2m-6 4h.2m4 0h.2m-2 3h.2",
  champignon: "M3 13Q1 13 3 9C8 0 16 0 21 9q2 4 0 4H3Zm6 0-1 6q0 3 4 3t4-3l-1-6M6 10l2-2",
  chips: "M4 3h16l-2 8 2 10H4l2-10ZM5 6h14M5 18h14m-9-5q-2-4 4-4 3 5-4 5Z",
};

const kinds = [
  ["champignon",/shiitak|champignon|pleurote|cepes?\b|morille/],
  ["pousse",/(germe|pousse).*(soja|mungo)|cebette/],
  ["piment",/gochujang|piment|harissa|poivron/],
  ["ail",/\bail\b|echalote|gousse/],
  ["bouquet",/persil|menthe|coriandre fraiche|basilic|origan|thym|romarin|ciboulette|laurier|sauge|estragon/],
  ["graines",/graines? de|sesame (dore|grille)|cumin en grain|baies? de/],
  ["epices",/\bsel (fin|marin|de mer)|^sel$|poivre|paprika|epice|curcuma|safran|cannelle|muscade|cumin|cardamome|gingembre/],
  ["condiments",/sauce soja|sauce de soja|sauce poisson|pate de curry|nuoc mam|moutarde|vinaigre|ketchup|bouillon de/],
  ["pates",/^(?:pates|spaghetti|ravioli|tagliatelle|macaroni|nouilles?)\b/],
  ["pain",/^pains?\b/], ["tomate",/^tomat(?:es?|oes?)\b/],
  ["fraise",/^fraises?\b|^strawberr/], ["champignon",/^champignons?|^mushrooms?/],
  ["pizza",/pizza|quiche|tarte salee/], ["sandwich",/burger|sandwich|panini|wraps?|kebab/],
  ["soupe",/soupe|potage|veloute|bouillon|soup/], ["chips",/chips|aperitif|appetizers|salty and fatty/],
  ["glace",/glace|sorbet|ice cream/],
  ["biscuit",/biscuit|cookie|sable |galette|barre de cereales/], ["gateau",/cake|brioche|croissant|gateau|tarte|patisser|muffin|pastries|dessert|madeleine|viennois/],
  ["laitBebe",/infantile|baby |bebe|croissance/], ["yaourt",/yaourt|yog[hou]+rt|fromage blanc|skyr|petit.s. suisse|creme fraiche/],
  ["alcool",/\b(vin|biere|beer|wine|whisk.y|cidre|rhum|vodka|champagne)\b|alcoholic/],
  ["jus",/\bjus\b|nectar|smoothie|soda|limonade|\bcola\b|fruit juice|beverages/],
  ["cafe",/\b(the|cafe|coffee|tea|infusion|tisanes?|chicoree)\b|herbal teas/],
  ["eau",/\b(eau|water|waters)\b/], ["lait",/^(lait|milk)\b|milk and yogurt|laitier|plant.based milk/],
  ["huile",/huile|oil |olive oil|vinaigre/], ["pot",/sauce|pesto|ketchup|moutarde|confiture|pate a tartiner|miel|mayonnaise|compote|sel fin|epice|poivre/],
  ["chocolat",/chocolat|cacao|chocolate/], ["confiserie",/bonbon|sucre|caramel|candy|sweets|confiserie/],
  ["oeuf",/\boeufs?\b|\beggs?\b/], ["volaille",/poulet|dinde|volaille|chicken|turkey|canard|nuggets/],
  ["saucisse",/sauciss|merguez|chipolata|jambon|lardons?|chorizo|bacon|processed meat/],
  ["poisson",/saumon|thon\b|filet de colin|cabillaud|poisson|crevette|maquereau|sardine|truite|crabe|surimi|salmon|fish|tuna|haddock/],
  ["viande",/boeuf|steak|viande|porc|agneau|veau|beef|pork|meat|offals|tripe/],
  ["fromage",/fromage|gruyere|cheddar|cheese|emment[ah]|gouda|brie\b|mozzarella|feta|camembert|comte\b|chevre|parmesan|roquefort|raclette/],
  ["baguette",/baguette|flute/], ["pain",/pain|tartine|toast|bread|biscotte/],
  ["riz",/\briz\b|\brice\b|basmati|risotto|quinoa|couscous|boulgour|semoule/],
  ["pates",/pates|spaghetti|pasta|macaroni|nouille|ravioli|linguine|penne\b|fusilli|lasagne|coquillette/],
  ["cereales",/flocon|cereale?|avoine|muesli|farine|granola|\bble\b|oatmeal|oats\b|wheat/],
  ["pommeTerre",/pommes? de terre|patate|potato|frite|puree/], ["brocoli",/brocol|broccol|chou.fleur/],
  ["carotte",/carotte|carrot/], ["haricots",/haricot|petits? pois|beans?|pois mange/], ["lentilles",/lentille|lentil|legumes secs|pois chich/],
  ["avocat",/avocat|avocado/], ["banane",/banane|banana/], ["orange",/orange|citron|clementine|mandarine|pamplemousse|lemon/],
  ["noix",/noix|amande|noisette|pistache|cacahuete|arachide|nuts|almond/],
  ["pomme",/pomme|poires?\b|apple|fruit|fraise|framboise|abricot|cerise|raisin|ananas|mangue/],
  ["beurre",/beurre|margarine|butter|fats/], ["legume",/salade|vegetables|tomate|cornichon|legume|courgette|aubergine|oignon|chou|poireau|epinard|champignon/],
  ["plat",/plat |poelee|one.dish meals|gratin|paella|hachis/],
];
drawings.beurre = "M2 15l7-5 13 3v4l-7 4-13-3Zm3-1V8l7-4 9 2v7l-6 4-10-2ZM5 8l10 2 6-4m-6 4v7";
drawings.legume = "M5 18C-2 9 9 7 20 3c1 12-4 21-15 15ZM2 22 16 8m-6 6V9m0 5h5";

const normalize = text => String(text || "").toLowerCase().replaceAll("œ","oe")
  .normalize("NFD").replace(/\p{M}/gu, "");
export function foodKind(food) {
  for (const value of [food.name, food.category]) {
    const text = normalize(value);
    if (value === food.category && text === "legumes") return "lentilles";
    const kind = kinds.find(([, pattern]) => pattern.test(text));
    if (kind) return kind[0];
  }
  return food.unit === "ml" ? "jus" : "profil";
}

export function foodIcon(food) {
  const name = foodKind(food);
  if (name === "profil") {
    // Quand le libellé et la catégorie ne suffisent pas, illustrer les apports réels.
    const values = [food.protein * 4, food.carbs * 4, food.fat * 9];
    const peak = Math.max(...values);
    const bars = values.map((v, i) => {
      const height = peak > 0 ? Math.round(14 * v / peak) : 0;
      return `M${6 + i * 6} 19v-${height}`;
    }).join("");
    return `<svg viewBox="0 0 24 24" class="icon food-icon" data-food="profil" aria-hidden="true"><path d="M2 22h20"/><path stroke-width="3" d="${bars}"/></svg>`;
  }
  return `<svg viewBox="0 0 24 24" class="icon food-icon" data-food="${name}" aria-hidden="true"><path d="${drawings[name]}"/></svg>`;
}
