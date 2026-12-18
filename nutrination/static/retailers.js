import registry from "./retailers.json" with {type:"json"};

// L’appariement compact ne s’applique qu’aux noms vérifiés du répertoire.
const key = value => String(value).normalize("NFD").replace(/\p{M}/gu,"").trim()
  .toLowerCase().replace(/\s+/g," ").replace(/[’]/g,"'");
const signKey = value => key(value).replaceAll("œ","oe").replace(/[\s.'\-_/?!\\]/g, "");
const names = new Map(), brandNames = new Map();
for (const sign of registry.stores) {
  const aliases = [sign.name, ...sign.aliases || []];
  for (const label of [...aliases, ...sign.outlets || []]) names.set(signKey(label), sign);
  if (!sign.storeOnly && sign.file) {
    for (const label of aliases) brandNames.set(signKey(label), sign);
  }
}
const multiple = new Map(Object.entries(registry.multiple).map(([label, stores]) => [signKey(label), stores]));
// Une marque de distributeur est indicative, la fiche de vente reste prioritaire.
const owned = new Map([
  ["saint alby","Lidl"], ["freshona","Lidl"], ["milbona","Lidl"], ["envia","Lidl"],
  ["milsa","Aldi"], ["saint eloi","Intermarché"], ["paturages","Intermarché"],
  ["marque repere","E.Leclerc"], ["eco+","E.Leclerc"], ["carrefour bio","Carrefour"], ["u bio","U"]
]);
const parts = value => (value || "").split(/[,;]/).map(v => v.trim()).filter(Boolean);
const asBrand = value => brandNames.get(signKey(value)) || names.get(signKey(owned.get(key(value)) || ""));

export function retailers(product) {
  const stated = parts(product.stores);
  const declared = stated.length > 0;
  if (!declared && product.code.startsWith("local-")) return [];
  const labels = declared ? stated.flatMap(s=>multiple.get(signKey(s)) || [s]) : parts(product.brand);
  const results = new Map();
  for (const label of labels) {
    const sign = declared ? names.get(signKey(label)) : asBrand(label);
    if (!sign && !declared) continue;
    const name = sign?.name || label;
    const group = sign?.group || name;
    const id = key(group);
    const previous = results.get(id);
    // Garder le format précis s’il est unique, ou le réseau si plusieurs formats sont cités.
    if (!previous || previous.name === group && !previous.mixed) {
      results.set(id, {name, file:sign?.file, declared});
    } else if (name !== group && previous.name !== name) {
      results.set(id, {name:group, file:sign?.file, declared, mixed:true});
    }
  }
  return [...results.values()].map(({name, file, declared})=>({name, file, declared}));
}

export function sameSign(brand, shops) {
  if (shops.length !== 1 || !brand) return false;
  return parts(brand).every(part => key(part) === key(shops[0].name)
    || brandNames.get(signKey(part))?.name === shops[0].name);
}
