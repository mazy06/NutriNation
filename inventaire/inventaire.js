const $ = id => document.getElementById(id);
if (location.protocol !== "file:") {
  $("study").href = "/etudes/comparaison.html";
  $("app").href = "/";
}
const data = JSON.parse($("data").textContent);
$("data").remove();
const format = new Intl.NumberFormat("fr-FR");
const num = n => format.format(n);
const alpha = new Intl.Collator("fr", {sensitivity:"base", numeric:true});
const size = 40;
let tab = "stores", page = 0, selected = [];
const cache = {};
// Comparer les mots initiaux évite de balayer le répertoire pour chaque marque.
const prefixes = new Map(registry.stores.map(s=>[key(s.name),s]).filter(([s])=>s.length >= 4));
function possiblePrefix(text) {
  for (let i=text.length-1;i>=4;i--) {
    if (text[i]!==" " && text[i]!=="-") continue;
    const sign = prefixes.get(text.slice(0,i));
    if (sign) return sign;
  }
}
const pct = new Intl.NumberFormat("fr-FR", {style:"percent",maximumFractionDigits:1});
const tagged = data.coverage["2026"][1], illustrated = data.withLogo["2026"];
const info = {
  stores: "En 2026, " + num(illustrated) + " des " + num(tagged) + " fiches qui indiquent un lieu de vente affichent au moins un logo (" + pct.format(illustrated / tagged) + "). Chaque produit compte une seule fois par réseau.",
  brands: "Les marques désignent les produits. Une marque peut être liée à une enseigne sans posséder son propre logo dans NutriNation."
};
function sourceNames(label, store) {
  const sources = store ? data.variants : data.brandVariants;
  return Object.hasOwn(sources, label) ? sources[label] : [];
}
function identify(row, store) {
  const name = key(row[0]);
  const found = (store ? names : brandNames).get(signKey(row[0]));
  const variants = sourceNames(row[0], store);
  const indexed = variants.length ? [name,...variants.map(key)].join("  ") : name;
  if (found?.file) return [row, indexed, "known", "Logo disponible", found.file];
  if (!store && owned.has(name)) return [row, indexed, "owned", "Distributeur associé · " + owned.get(name)];
  if (/^(?:aucun[e]?|n\/?a|non (?:renseigne|precise)|inconnu[e]?|sans marque|sans enseigne|various|unknown|divers|autre[s]?|supermarche[s]?|france)$|^\/\/|https?:|@|^www\.|^[\d\s\W]+$/.test(name) || name.length>65) {
    return [row, indexed, "review", "Libellé à vérifier"];
  }
  if (store && /^(?:coop|woolworths|iga|kiwi)$/.test(name)) return [row, indexed, "review", "Enseigne ambiguë"];
  if (store && /^(?:fr:|magasins? bio|pharmacie|epicerie|restaurant$|marche$|ccas|internet$|bio$|correspondance|supermarche asie|station service|grande[s]? surface|supermarkets?|hypermarch|magasin d.usine|distributeur|boulangerie|aire d.autoroute|magasin usine|salon$|web$)/.test(name)) {
    return [row, indexed, "review", "Libellé à vérifier"];
  }
  if (store && name==="hacendado") return [row, indexed, "review", "Marque renseignée comme lieu"];
  const prefix = possiblePrefix(name);
  if (prefix) return [row, indexed, "alias", "Variante possible · " + prefix.name];
  return [row, indexed, "new", "Logo à rechercher"];
}
function addVariants(cell, sourceNames) {
  const details = document.createElement("details");
  details.className = "variants";
  const summary = document.createElement("summary");
  summary.textContent = sourceNames.length === 1 ? "Nom d’origine" : num(sourceNames.length) + " libellés regroupés";
  const list = document.createElement("ul");
  for (const original of sourceNames) {
    const li = document.createElement("li");
    li.textContent = original;
    list.append(li);
  }
  details.append(summary,list);
  cell.append(details);
}
function draw() {
  const count = selected.length, start = page * size;
  const old = $("edition").value === "2" ? 2 : 1;
  $("old").textContent = old === 2 ? "France 2017" : "Monde 2017";
  $("total").textContent = num(count) + (count===1 ? " nom" : " noms") + (count===cache[tab].length ? "" : " sur " + num(cache[tab].length));
  $("range").textContent = count ? "Lignes " + num(start+1) + " à " + num(Math.min(count, start+size)) : "";
  $("empty").hidden = !!count;
  $("position").textContent = count ? "Page " + num(page+1) + " sur " + num(Math.ceil(count/size)) : "";
  $("prev").disabled = page===0;
  $("next").disabled = start + size >= count;
  const fragment = document.createDocumentFragment();
  for (const [row, , state, status, logo] of selected.slice(start, start+size)) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    const title = document.createElement("span");
    title.className = "shop-title";
    if (logo) {
      const img = new Image();
      img.src = data.logos[logo];
      img.alt = "";
      title.append(img);
    }
    title.append(row[0] === "U" && tab === "stores" ? "Magasins U" : row[0]);
    th.append(title);
    tr.append(th);
    tr.insertCell().textContent = num(row[3]);
    tr.insertCell().textContent = num(row[old]);
    const cell = tr.insertCell();
    const sources = sourceNames(row[0], tab === "stores");
    if (!sources.length || !logo) cell.textContent = status;
    if (sources.length) addVariants(cell, sources);
    if (state==="alias" || state==="review") tr.lastChild.dataset.issue = "";
    fragment.append(tr);
  }
  $("list").replaceChildren(fragment);
}
function filter() {
  const q = key($("search").value);
  const compact = signKey(q);
  const scope = $("edition").value, status = $("status").value;
  const sort = Number($("sort").value);
  const col = sort===1 && scope==="2" ? 2 : sort;
  selected = cache[tab].filter(([row, name, state]) =>
    (scope==="all" || row[scope] > 0) && (!q || name.includes(q) || ((tab==="stores" || name.includes("  ")) && compact && name.split("  ").some(n=>signKey(n).includes(compact)))) &&
    (status==="all" || (status==="missing" ? state!=="known" : status===state)));
  // L’ordre initial départage les égalités sur le nombre de fiches 2026.
  if (col!==3) selected.sort(col ? (a,b)=>b[0][col]-a[0][col] : (a,b)=>alpha.compare(a[1],b[1]));
  page = 0;
  draw();
}
function choose(field) {
  tab = field;
  $("status").value = field==="stores" ? "all" : "missing";
  $("edition").value = "all";
  $("sort").value = "3";
  const store = field==="stores";
  $("pending").hidden = !store;
  cache[tab] ??= data[tab].map(r=>identify(r,store));
  $("name").textContent = store ? "Enseigne" : "Marque";
  $("intro").textContent = info[tab];
  $("search").placeholder = store ? "Enseigne…" : "Marque…";
  $("search").value = "";
  $("status").querySelector('[value="owned"]').hidden = store;
  if (store && $("status").value==="owned") $("status").value = "missing";
  for (const id of ["stores","brands"]) $(id).setAttribute("aria-pressed", String(id===tab));
  const col = store ? 1 : 2;
  $("coverage").textContent = Object.entries(data.coverage).map(([year,r])=>
    "En " + year + ", " + num(r[col]) + " fiches sur " + num(r[0]) + " renseignent ce champ.").join(" ");
  filter();
}
function readHash() {
  choose(location.hash === "#marques" ? "brands" : "stores");
  if (location.hash === "#sans-logo-2026") {
    $("status").value = "missing";
    $("edition").value = "3";
    $("sort").value = "3";
    filter();
  }
}
window.addEventListener("hashchange", readHash);
$("pending").onclick = () => {
  if (location.hash === "#sans-logo-2026") readHash();
  else location.hash = "sans-logo-2026";
};
$("stores").onclick = () => { location.hash = "enseignes"; };
$("brands").onclick = () => { location.hash = "marques"; };
for (const id of ["status","sort"]) $(id).onchange = filter;
$("edition").onchange = () => {
  $("sort").value = ["1","2"].includes($("edition").value) ? "1" : "3";
  filter();
};
$("search").oninput = filter;
function move(direction) {
  page += direction;
  draw();
  document.querySelector(".result").scrollIntoView({block:"start"});
}
$("prev").onclick = () => move(-1);
$("next").onclick = () => move(1);
readHash();
