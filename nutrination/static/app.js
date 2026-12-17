import {formatAmount as fmt, sameFood, addFood, dateKey, isFood, meals, nutrients, portion, totals} from "./meals.js";

const paths = {
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2",
  chart: "M4 20V10m8 10V4m8 16v-7",
  search: "M20.5 20.5 16 16M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0",
  left: "m15 6-6 6 6 6", right: "m9 6 6 6-6 6", plus: "M5 12h14M12 5v14",
  x: "M6 6l12 12M6 18 18 6",
  sunrise: "M2 18h20M5 21h14M6 17a6 6 0 0 1 12 0M12 3v5m-8 2L2 8m18 2 2-2M9 6l3-3 3 3",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.5 14a9 9 0 0 1-10.6-11A9.2 9.2 0 1 0 20.5 14ZM17 3v6m-3-3h6",
  apple: "M12 8C1 2 2 17 8 21c1.5 1 2.5 0 4 0s2.5 1 4 0c6-4 7-19-4-13ZM12 8q0-4-3-5m4 2Q14 2 18 2q-1 3-5 3Z",
  heart: "M12 21 3.8 13A5.9 5.9 0 0 1 12 4.7 5.9 5.9 0 0 1 20.2 13Z",
  device: "M5 3h14q2 0 2 2v11H3V5q0-2 2-2ZM2 20h20M9 9l2 2 4-4",
  print: "M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1",
  trash: "M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
  check: "m5 12 5 5L20 6",
};
const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const origin = p => p.code.startsWith("local-") ? "" : p.edition === "2026" ? " · 2026" : " · 2017";
const checkLabel = p => p.check ? '<span class="verify">Vérifiez les valeurs sur l’emballage</span>' : "";
const grams = n => fmt(n) + " g";
const energy = n => fmt(n, 0) + " kcal";
const dateLong = date => date.toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long", year:"numeric"});
document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const prefix = "nutrination.v1.";
let date = new Date();
let active = "lunch";
let favoritesOnly = false;
let mobilePlate = false;
let timer, controller, toastTimer;
let results = [];
let favorites = load("favorites", []).filter(isFood);
let day = loadDay();

function notify(message) {
  clearTimeout(toastTimer);
  $("toast").textContent = message;
  toastTimer = setTimeout(() => { $("toast").textContent = ""; }, 2400);
}
function warn() {
  $("warning").hidden = false;
  $("warning").textContent = "Stockage local indisponible ou illisible. Les modifications risquent d’être perdues à la fermeture.";
  $("storage-text").textContent = "Enregistrement local à vérifier";
}
function load(key, fallback) {
  try {
    const raw = localStorage.getItem(prefix + key);
    if (!raw) return fallback;
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && Array.isArray(value) === Array.isArray(fallback)) return value;
    warn();
  } catch { warn(); }
  return fallback;
}
function save(key, value) {
  try { localStorage.setItem(prefix + key, JSON.stringify(value)); }
  catch { warn(); }
}
function loadDay() {
  const data = load(dateKey(date), {});
  return Object.fromEntries(Object.keys(meals).map(id => [id, Array.isArray(data[id])
    ? data[id].filter(p => isFood(p) && Number.isFinite(p.amount) && portion(p.amount))
    : []]));
}
function setDate(key) {
  if (!key || key < $("date").min || key > $("date").max) {
    $("date").value = dateKey(date);
    return;
  }
  date = new Date(key + "T12:00:00");
  $("date").value = key;
  $("date-label").textContent = key === dateKey(new Date()) ? "Aujourd’hui" :
    date.toLocaleDateString("fr-FR", {day:"numeric", month:"short", year:"numeric"});
  $("prev").disabled = key === $("date").min;
  $("next").disabled = key === $("date").max;
  day = loadDay();
  renderPlate();
}
function moveDate(n) {
  const next = new Date(date);
  next.setDate(date.getDate() + n);
  setDate(dateKey(next));
}
$("prev").onclick = () => moveDate(-1);
$("next").onclick = () => moveDate(1);
$("date").onchange = e => setDate(e.target.value);

function selectMeal(id) {
  active = id;
  for (const b of $("meals").children) b.setAttribute("aria-pressed", b.dataset.meal === id);
  renderPlate();
  refresh();
}
$("meals").innerHTML = Object.entries(meals).map(([id,[label,short,symbol]]) =>
  `<button data-meal="${id}" aria-label="${label}">${icon(symbol)}<span class="long">${label}</span><span class="short">${short}</span></button>`).join("");
$("meals").onclick = e => {
  const button = e.target.closest("button");
  if (button) selectMeal(button.dataset.meal);
};
function changeView(plate) {
  $("toast").textContent = "";
  mobilePlate = plate;
  $("workspace").classList.toggle("show-plate", plate);
  renderBalance();
  window.scrollTo(0, 0);
  (plate ? $("meal-name") : $("query")).setAttribute("tabindex", plate ? "-1" : "0");
  if (plate) $("meal-name").focus({preventScroll:true});
}
$("toggle-plate").onclick = () => changeView(!mobilePlate);
$("back").onclick = () => changeView(false);
$("summary").onclick = () => {
  $("day").hidden = !$("day").hidden;
  $("summary").setAttribute("aria-expanded", !$("day").hidden);
};
$("print").onclick = () => window.print();

const macros = ["protein","carbs","fat"];
function renderBalance() {
  const items = day[active];
  const values = totals(items);
  const weights = [values.protein * 4, values.carbs * 4, values.fat * 9];
  const total = weights.reduce((sum, n) => sum + n, 0);
  let offset = 0;
  const arcs = total ? weights.map((weight, i) => {
    const length = weight / total * 100;
    const arc = `<circle class="${macros[i]}" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="${length} ${100-length}" stroke-dashoffset="${-offset}"/>`;
    offset += length;
    return arc;
  }).join("") : "";
  $("meal-name").textContent = meals[active][0];
  $("portion-count").textContent = items.length + (items.length > 1 ? " aliments" : " aliment");
  $("nutrition").innerHTML = `<div class="ring" title="Répartition estimée de l’énergie des trois macronutriments">
    <svg aria-hidden="true" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/>${arcs}</svg>
    <div><strong>${fmt(values.kcal,0)}</strong>kcal</div></div>
    <dl>${macros.map(k => `<div><dt class="${k}">${nutrients[k]}</dt><dd>${grams(values[k])}</dd></div>`).join("")}</dl>`;
  $("toggle-plate").innerHTML = mobilePlate ? `<span>${icon("left")} Retour aux aliments</span>` :
    `<span>Voir le repas (${items.length})</span><span>${energy(values.kcal)} ${icon("right")}</span>`;
  $("day-title").textContent = "Bilan du " + dateLong(date);
  const rows = [...Object.entries(meals).map(([id, [label]]) => [label, totals(day[id])]),
                ["Total", totals(Object.values(day).flat())]];
  $("day-content").innerHTML = `<table><thead><tr><th>Repas</th><th>kcal</th><th>Prot.</th><th>Gluc.</th><th>Lip.</th></tr></thead><tbody>${rows.map(([label, t]) =>
    `<tr><th scope="row">${label}</th><td>${fmt(t.kcal,0)}</td>${macros.map(k=>`<td>${grams(t[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div class="print-only">${Object.entries(meals).map(([id,[label]]) => day[id].length ?
      `<h3>${label}</h3>${day[id].map(p=>`<p>${esc(p.name)} · ${esc(p.brand)}${origin(p)} · ${fmt(p.amount,2)} ${p.unit} · ${energy(totals([p]).kcal)}</p>`).join("")}` : "").join("")}</div>`;
}
const emptyDish = `<svg class="dish" viewBox="0 0 168 115" aria-hidden="true">
  <ellipse cx="83" cy="101" rx="63" ry="6" fill="#e2ece2"/>
  <g stroke="#36644e" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <path d="M37 53 24 28m13 13L26 21m18 15L33 17m-12 5-4 2c-2 3 7 19 14 19l7-1 13 22m-9-24c3-2 4-6 2-10l-8-14"/>
    <path d="m116 61 12-22c-4-8 9-27 17-22 8 4 1 25-10 26l-8 18" fill="#f3f5e9"/>
    <path fill="#f8cc79" d="M73 40Q50 43 49 24q20-2 24 16Z"/>
    <path fill="#98c788" d="M78 42Q74 12 104 9q-1 27-26 33Z"/>
    <path d="M92 22Q78 38 76 52L61 33"/>
    <ellipse cx="84" cy="55" rx="59" ry="11" fill="#e6efdf"/>
    <path d="M25 55q6 33 44 41v4h30v-4q38-8 44-41c-7 14-111 14-118 0Z" fill="#f4f7ed"/>
    <path d="M37 70q6 10 20 15M67 96h33"/>
  </g></svg>`;
function renderPlate() {
  renderBalance();
  $("items").innerHTML = day[active].length ? day[active].map((p,i) =>
    `<div class="item" data-index="${i}"><div class="spread"><h3>${esc(p.name)}</h3>
    <button class="remove" aria-label="Retirer ${esc(p.name)}">${icon("trash")}</button></div>
    <p class="muted">${esc(p.brand || p.code)}${origin(p)}</p>${checkLabel(p)}<div class="spread">
    <div class="quantity"><input aria-label="Quantité de ${esc(p.name)}" inputmode="decimal" maxlength="8" value="${String(p.amount).replace(".", ",")}">
    <select aria-label="Unité de référence de ${esc(p.name)}" title="Choisissez la base de l’étiquette, sans conversion de poids">
    ${["g","ml"].map(u=>`<option ${u === p.unit ? "selected" : ""}>${u}</option>`).join("")}</select></div>
    <strong>${energy(totals([p]).kcal)}</strong></div></div>`).join("") +
    '<p class="note">Choisissez g ou ml selon l’étiquette. Changer l’unité ne convertit pas le poids en volume.</p>' :
    `<div class="empty">${emptyDish}<h3>Votre assiette est vide</h3><p>Ajoutez un aliment avec le bouton <b>+</b>, puis ajustez sa quantité.</p></div>`;
}
function commit() {
  save(dateKey(date), day);
  renderPlate();
}
$("items").onclick = e => {
  const button = e.target.closest(".remove");
  if (!button) return;
  const i = Number(button.closest(".item").dataset.index);
  const [removed] = day[active].splice(i, 1);
  commit();
  notify(removed.name + " retiré du repas");
  const buttons = $("items").querySelectorAll(".remove");
  (buttons[i] || buttons[i-1] || $("meals").querySelector('[aria-pressed="true"]')).focus({preventScroll:true});
};
$("items").oninput = e => {
  const el = e.target;
  const row = el.closest(".item");
  const item = day[active][row.dataset.index];
  if (el.tagName === "SELECT") {
    item.unit = el.value;
  } else {
    const amount = portion(el.value);
    el.setAttribute("aria-invalid", !amount);
    if (!amount) return;
    item.amount = amount;
    row.querySelector("strong").textContent = energy(totals([item]).kcal);
  }
  save(dateKey(date), day);
  renderBalance();
};
$("items").addEventListener("focusout", e => {
  if (e.target.tagName !== "INPUT") return;
  const p = day[active][e.target.closest(".item").dataset.index];
  if (!p) return;
  if (!portion(e.target.value)) notify("Quantité attendue entre 0,01 et 10 000. Dernière valeur conservée.");
  e.target.value = String(p.amount).replace(".", ",");
  e.target.removeAttribute("aria-invalid");
});
$("items").onkeydown = e => { if (e.key === "Enter") e.target.blur(); };

// Petits pictogrammes de repérage. La catégorie ne participe pas aux calculs.
const drawings = [
  [/poulet|dinde|volaille|chicken/i, "#f9e9d8", '<path d="m19 30-7 7c-5-2-7 6-1 6 1 5 8 3 6-2l8-8" fill="#fff7df"/><path d="M17 29C15 16 28 5 39 12c12 8 2 24-13 24q-9-1-9-7" fill="#d88a4a"/><path d="M24 20q4-6 10-5" stroke="#ffe0a2" stroke-width="3"/>'],
  [/riz|rice|quinoa|avoine|céréale/i, "#f3edda", '<path d="M9 26q0-9 7-9 3-9 11-5 8-2 10 5 7 0 7 9" fill="#fff9e6"/><path d="M6 25h40q-4 14-16 15v2h-9v-2Q9 38 6 25Z" fill="#82acaa"/><path d="m17 21 3-2m4-3 2 2m4 3 3-2M11 30h30"/>'],
  [/brocoli|légume|haricot|salade|lentille/i, "#e0f0d7", '<path d="M26 26 15 40l8 4 9-15 6-7-8-3" fill="#b9d985"/><path d="M15 27C3 23 8 10 18 13 22 4 35 6 35 15q12-1 9 10c6 8-8 15-12 8Q18 37 15 27Z" fill="#76af5d"/><path d="M16 21q0-5 5-4m4-2q3-5 7 0m-6 11q-2-5 5-6" stroke="#41783e"/>'],
  [/œuf|oeuf|egg\b/i, "#fbefd0", '<path d="M12 27c4-3 2-15 11-16 8-2 10 6 14 8 11 4 8 17-2 19-9 2-9 6-18 4C8 41 5 32 12 27Z" fill="#fffdf3"/><circle cx="26" cy="27" r="8" fill="#f3ac29"/><path d="M22 26q0-3 3-3" stroke="#fff1ba" stroke-width="2.5"/>'],
  [/saumon|thon|poisson|salmon|fish/i, "#fae5dc", '<path d="M8 32v6q18 5 35-5l1-8-15-9Z" fill="#76928b"/><path d="M8 32c3-10 15-24 27-19 6 2 12 12 8 14-9 4-24 8-35 5Z" fill="#ef9675"/><path d="M15 31q9-2 9-15m-4 15q12-3 11-17m-3 16q9-2 10-11" stroke="#ffe0bb" stroke-width="2"/>'],
  [/avocat|avocado/i, "#e5efd4", '<path d="M29 9c-9 0-7 9-16 17-12 15 10 25 22 13 7-8 4-30-6-30Z" fill="#88a844"/><path d="M28 10C21 9 21 20 14 25 3 38 21 48 32 36c6-7 5-25-4-26Z" fill="#d9e987"/><circle cx="22" cy="30" r="7" fill="#b97445"/>'],
  [/lait|yaourt|fromage blanc|yogurt|milk/i, "#dfedf5", '<path d="M11 18h30l-5 24H16Z" fill="#fffcf2"/><path d="M12 24h28l-3 12H15Z" fill="#84b4da"/><path d="M9 15h34v5H9Z" fill="#c6dfef"/><path d="M27 27c-7 8 5 8 0 0Z" fill="#f8fcff"/>'],
  [/pain|brioche|bread/i, "#f6e8d4", '<path d="M13 26C1 13 28 3 40 14q8 6 0 13v13H13Z" fill="#d58a45"/><path d="M12 25C2 12 31 8 35 19q2 5-3 7l1 14H12Z" fill="#ffe1a0"/><path d="M16 21h2m4 8h2m1-10h2M16 33h1"/>'],
  [/huile|oil/i, "#f6f0cd", '<path d="M21 7h10v12c0 3 6 4 6 9v15H15V28c0-5 6-6 6-9Z" fill="#ecf1c1"/><path d="M16 28h20v14H16Z" fill="#e2bb44"/><path d="M20 6h12v6H20Z" fill="#71965c"/><path d="M21 29v8" stroke="#fff1b1" stroke-width="3"/>'],
  [/amande|noix|noisette|nuts/i, "#f4e3d5", '<path d="M10 34Q8 23 29 10c5 22-4 34-19 24Z" fill="#c98445"/><path d="M17 36Q21 23 43 23c-3 17-19 23-26 13Z" fill="#e6a462"/><path d="m17 28 7-10m1 18 10-7"/>'],
  [/.*/, "#e5eee7", '<path d="M9 24h34q-3 14-17 14T9 24Z" fill="#92b9a2"/><path d="M19 41h14m-9-20Q11 19 14 11q11 0 10 10Zm3 0Q26 9 39 9q0 11-12 12Z" fill="#80b468"/>']
];
function foodIcon(name) {
  const [,bg,svg] = drawings.find(([test])=>test.test(name));
  return `<svg class="food" aria-hidden="true" viewBox="0 0 52 52"><circle cx="26" cy="26" r="26" fill="${bg}"/><g stroke="#515b43" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" fill="none">${svg}</g></svg>`;
}
const liked = food => favorites.some(f => sameFood(f,food));
function drawResults() {
  const rows = results.map((p,i) => {
    const saved = liked(p);
    const name = esc(p.name);
    return `<div data-index="${i}" class="product">${foodIcon(p.name)}
      <div class="info"><h3>${name}</h3>
      <p class="muted" title="${esc(p.code)}">${esc(p.brand || p.code)} · 100 ${p.unit}${origin(p)}</p>
      <p class="macros">Prot. ${grams(p.protein)} · Gluc. ${grams(p.carbs)} · Lip. ${grams(p.fat)}${checkLabel(p)}</p></div>
      <strong>${energy(p.kcal)}</strong>
      <button class="love" aria-pressed="${saved}" aria-label="Favori, ${name}" title="Favori">${icon("heart")}</button>
      <button class="add" aria-label="Ajouter 100 ${p.unit} de ${name}" title="Ajouter 100 ${p.unit}">${icon("plus")}</button></div>`;
  }).join("");
  const message = favoritesOnly && !favorites.length ? "Utilisez le cœur pour retrouver vos aliments ici." :
    "Aucun aliment trouvé. Essayez un autre nom, changez de catalogue ou utilisez la saisie manuelle.";
  $("products").innerHTML = rows || `<p class="message">${message}</p>`;
}
function add(p) {
  if (!addFood(day[active], p)) return notify("La portion maximale est de 10 000 par aliment.");
  commit();
  const unit = day[active].find(item => sameFood(item,p)).unit;
  notify(`+ 100 ${unit} · ${p.name}`);
}
$("products").onclick = e => {
  const button = e.target.closest("button");
  if (!button) return;
  if (button.id === "retry") return refresh();
  const index = Number(button.closest(".product").dataset.index);
  const p = results[index];
  if (button.classList.contains("love")) {
    if (liked(p)) favorites = favorites.filter(f=>!sameFood(f,p));
    else favorites.push(p);
    save("favorites", favorites);
    if (favoritesOnly) {
      refresh();
      ($("products").querySelectorAll(".love")[index] || $("stars")).focus({preventScroll:true});
    } else button.setAttribute("aria-pressed", liked(p));
  } else add(p);
};
const fold = text => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("œ","oe");
async function refresh(more=false) {
  clearTimeout(timer);
  controller?.abort();
  const request = new AbortController();
  controller = request;
  const query = $("query").value.trim();
  const edition = $("edition").value.slice(0,4);
  const fr = $("edition").value !== "2017";
  $("library-title").textContent = favoritesOnly ? "Mes favoris" : query ? "Résultats" : "Suggestions";
  $("more").hidden = true;
  $("products").setAttribute("aria-busy","true");
  try {
    if (favoritesOnly) {
      results = favorites.filter(p => fold([p.name,p.brand,p.code].join(" ")).includes(fold(query)));
    } else {
      const params = new URLSearchParams({q:query, meal:active, edition, fr:fr?"1":"0", offset:more?results.length:0});
      const response = await fetch("/api/products?" + params, {signal:request.signal});
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (request.signal.aborted) return;
      results = more ? [...results,...data.items] : data.items;
      $("more").hidden = !data.more;
    }
    drawResults();
  } catch (error) {
    if (request.signal.aborted) return;
    $("products").innerHTML = '<div class="message">Le catalogue est indisponible. Vérifiez le serveur local.<br><button class="outline" id="retry">Réessayer</button></div>';
  } finally {
    if (!request.signal.aborted) $("products").setAttribute("aria-busy", "false");
  }
}
$("query").oninput = () => {
  clearTimeout(timer);
  controller?.abort();
  $("products").setAttribute("aria-busy","true");
  $("more").hidden = true;
  timer = setTimeout(refresh, 180);
};
$("edition").onchange = () => {
  save("edition", {value: $("edition").value});
  refresh();
};
$("more").onclick = () => refresh(true);
function toggleFavorites(value) {
  favoritesOnly = value;
  $("edition").hidden = value;
  $("stars").setAttribute("aria-pressed", value);
  $("catalog").setAttribute("aria-pressed", !value);
  refresh();
}
$("stars").onclick = () => toggleFavorites(true);
$("catalog").onclick = () => toggleFavorites(false);

function showEntry(visible) {
  $("entry").hidden = !visible;
  $("custom").setAttribute("aria-expanded", visible);
  if (visible) $("entry").elements.namedItem("name").focus();
  else $("custom").focus({preventScroll:true});
}
$("fields").innerHTML = Object.entries(nutrients).map(([k,label]) =>
  `<label>${label} (${k==="kcal" ? "kcal" : "g"})<input name="${k}" type="number" step="any" min="0" max="${k==="kcal"?900:100}" inputmode="decimal" required></label>`).join("");
$("custom").onclick = () => showEntry($("entry").hidden);
$("cancel").onclick = () => showEntry(false);
$("entry").onsubmit = e => {
  e.preventDefault();
  const form = e.target;
  const values = Object.fromEntries(new FormData(form));
  const food = {code:"local-" + crypto.randomUUID(), brand:"Saisie manuelle", name:values.name.trim(), unit:values.unit};
  for (const k of Object.keys(nutrients)) food[k] = Number(values[k]);
  if (!isFood(food)) {
    $("entry-error").textContent = "Vérifiez le nom, l’énergie et la somme des nutriments pour 100 " + food.unit + ".";
    return;
  }
  $("entry-error").textContent = "";
  if (values.save) {
    favorites.push(food);
    save("favorites", favorites);
    if (favoritesOnly) refresh();
  }
  add(food);
  form.reset();
  showEntry(false);
};
async function initialize() {
  setDate(dateKey(date));
  try {
    const response = await fetch("/api/editions");
    if (response.ok && (await response.json()).available.includes("2026")) {
      const modern = $("edition").options[0];
      modern.disabled = modern.hidden = false;
      $("edition").value = "2026";
    }
  } catch { /* La recherche affiche le message de reconnexion. */ }
  const last = load("edition", {}).value;
  if (Array.from($("edition").options).some(o=>!o.disabled && o.value===last)) {
    $("edition").value = last;
  }
  selectMeal(active);
}
initialize();
