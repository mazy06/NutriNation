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
const prefixes = [...names].filter(([s])=>s.length >= 4).sort((a,b)=>b[0].length-a[0].length);
const info = {
  stores: "Les enseignes sont les lieux de vente déclarés sur les fiches. Le classement fait ressortir les logos qui concerneraient le plus de produits en 2026.",
  brands: "Les marques désignent les produits. Une marque peut être liée à une enseigne sans posséder son propre logo dans NutriNation."
};
function identify(row, store) {
  const name = key(row[0]);
  const found = names.get(name);
  if (found) return [row, name, "known", "Logo de " + found.name];
  if (!store && owned.has(name)) return [row, name, "owned", "Distributeur associé · " + owned.get(name)];
  if (/^(?:aucun[e]?|n\/?a|non (?:renseigne|precise)|inconnu[e]?|sans marque|sans enseigne|various|unknown|divers|autre[s]?|supermarche[s]?|france)$|^\/\/|https?:|@|^www\.|^[\d\s\W]+$/.test(name) || name.length>65) {
    return [row, name, "review", "Libellé à vérifier"];
  }
  const prefix = prefixes.find(([s])=>name.startsWith(s+" ") || name.startsWith(s+"-"));
  if (prefix) return [row, name, "alias", "Variante possible · " + prefix[1].name];
  return [row, name, "new", "Logo à rechercher"];
}
function draw() {
  const count = selected.length, start = page * size;
  const old = $("edition").value === "2" ? 2 : 1;
  $("old").textContent = old === 2 ? "France 2017" : "Monde 2017";
  $("total").textContent = num(count) + (count===1 ? " nom" : " noms") + " sur " + num(cache[tab].length);
  $("range").textContent = count ? "Lignes " + num(start+1) + " à " + num(Math.min(count, start+size)) : "";
  $("empty").hidden = !!count;
  $("position").textContent = count ? "Page " + num(page+1) + " sur " + num(Math.ceil(count/size)) : "";
  $("prev").disabled = page===0;
  $("next").disabled = start + size >= count;
  const fragment = document.createDocumentFragment();
  for (const [row, , state, status] of selected.slice(start, start+size)) {
    const tr = document.createElement("tr");
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = row[0];
    tr.append(th);
    for (const value of [num(row[3]),num(row[old]),status]) tr.insertCell().textContent = value;
    if (state==="alias" || state==="review") tr.lastChild.dataset.issue = "";
    fragment.append(tr);
  }
  $("list").replaceChildren(fragment);
}
function filter() {
  const q = key($("search").value);
  const scope = $("edition").value, status = $("status").value;
  const sort = Number($("sort").value);
  const col = sort===1 && scope==="2" ? 2 : sort;
  selected = cache[tab].filter(([row, name, state]) =>
    (scope==="all" || row[scope] > 0) && (!q || name.includes(q)) &&
    (status==="all" || (status==="missing" ? state!=="known" : status===state)));
  // L’ordre initial départage les égalités sur le nombre de fiches 2026.
  if (col!==3) selected.sort(col ? (a,b)=>b[0][col]-a[0][col] : (a,b)=>alpha.compare(a[1],b[1]));
  page = 0;
  draw();
}
function choose(field) {
  tab = field;
  const store = field==="stores";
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
}
window.addEventListener("hashchange", readHash);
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
