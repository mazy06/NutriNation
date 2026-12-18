// Les noms libres de l’export ne deviennent jamais des chemins d’images.
const signs = [
  ["aldi.ico","Aldi","aldi france","aldi marche"], ["auchan.png","Auchan","auchan.fr","auchan france","auchan supermarche","auchan drive"],
  ["biocoop.ico","Biocoop"], ["bonmarche.svg","Le Bon Marché"], ["carrefour.ico","Carrefour","groupe carrefour","carrefour.fr","carrefour france","carrefour drive"],
  ["carrefour.ico","Carrefour Market","carrefourmarket"], ["carrefour.ico","Carrefour City"], ["carrefour.ico","Carrefour Express"],
  ["carrefour.ico","Carrefour Contact"], ["casino.ico","Casino","casino supermarches","petit casino","casino shop"],
  ["casino.ico","Géant Casino","geant"], ["colruyt.ico","Colruyt"], ["cora.svg","Cora","cora.fr"],
  ["decathlon.ico","Decathlon"], ["delhaize.png","Delhaize"], ["dia.ico","Dia"], ["edeka.ico","Edeka"],
  ["franprix.png","Franprix"], ["grandfrais.ico","Grand Frais"], ["hema.ico","Hema"],
  ["intermarche.png","Intermarché","intermarche france","intermarche super","intermarche hyper","intermarche contact","intermarche express","les mousquetaires"],
  ["lavieclaire.webp","La Vie Claire"], ["leaderprice.svg","Leader Price","leaderprice"],
  ["leclerc.ico","E.Leclerc","leclerc","e leclerc","e. leclerc","e.leclerc drive","leclerc drive","eleclerc","e.leclerc.fr"],
  ["lidl.svg","Lidl","lidl france","lidl.fr"], ["marks.png","Marks & Spencer","marks and spencer","m&s"],
  ["match.ico","Match","supermarches match","supermarche match"], ["mercadona.ico","Mercadona"],
  ["migros.ico","Migros"], ["monoprix.ico","Monoprix","monop","monoprix.fr"], ["naturalia.png","Naturalia"],
  ["netto.ico","Netto"], ["noz.png","Noz"], ["picard.png","Picard","picard surgeles","picard.fr"],
  ["rewe.ico","REWE"], ["spar.png","Spar"], ["thiriet.png","Thiriet","maison thiriet"],
  ["u.svg","U","magasins u","systeme u","cooperative u","courses u","coursesu.com","magasin u"],
  ["u.svg","Super U","superu"], ["u.svg","Hyper U","hyperu"], ["u.svg","U Express","uexpress"],
];
const key = value => String(value).normalize("NFD").replace(/\p{M}/gu,"").trim()
  .toLowerCase().replace(/\s+/g," ").replace(/[’]/g,"'");
const names = new Map();
for (const [file, name, ...aliases] of signs) {
  for (const alias of [name, ...aliases]) names.set(key(alias), {file, name});
}
// Associations de marques de distributeurs présentes dans les archives.
// L’interface les distingue des lieux de vente réellement déclarés.
const owned = new Map([
  ["saint alby","Lidl"], ["freshona","Lidl"], ["milbona","Lidl"], ["envia","Lidl"],
  ["milsa","Aldi"], ["saint eloi","Intermarché"], ["paturages","Intermarché"],
  ["marque repere","E.Leclerc"], ["eco+","E.Leclerc"], ["carrefour bio","Carrefour"], ["u bio","U"]
]);
const parts = value => (value || "").split(/[,;]/).map(v => v.trim()).filter(Boolean);

export function retailers(product) {
  const stated = parts(product.stores);
  const declared = stated.length > 0;
  const results = new Map();
  if (!declared && product.code.startsWith("local-")) return [];
  for (const part of declared ? stated : parts(product.brand)) {
    const k = key(part);
    const match = names.get(k) || (!declared && names.get(key(owned.get(k) || "")));
    if (!match && !declared) continue;
    const name = match?.name || part;
    results.set(key(name), {name, file:match?.file, declared});
  }
  return [...results.values()];
}

export function sameSign(brand, shops) {
  return shops.length === 1 && key(brand) === key(shops[0].name);
}
