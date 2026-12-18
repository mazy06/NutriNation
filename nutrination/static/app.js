import {storeChanges} from "./planner.js";
import {setupShopping} from "./shopping.js";
import {setupRecipes} from "./recipes.js";
import {foodIcon} from "./food-icons.js";
import {retailers, sameSign} from "./retailers.js";
import {isMealItem, isRecipe, addRecipe, formatAmount as fmt, sameFood, addFood, dateKey, isFood, meals, nutrients, portion, totals} from "./meals.js";

const paths = {
  basket: "m7 10 5-7 5 7M2 10h20l-3 11H5L2 10Zm7 4v3m6-3v3",
  chef: "M5 15a5 5 0 1 1 2.8-9.2 4.5 4.5 0 0 1 8.4 0A5 5 0 1 1 19 15v6H5zM5 17h14M10 13l-1-3m5 3 1-3",
  sliders: "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2",
  chart: "M3 3v18h18M8 16V9m5 7V5m5 11v-4",
  down: "m6 9 6 6 6-6",
  edit: "m15 5 4 4m-2-6 4 4L8 20l-5 1 1-5L17 3ZM13 21h8",
  book: "M12 6C8 3.5 5 3.5 2 4.5v14c3-1 6-1 10 1.5 4-2.5 7-2.5 10-1.5v-14C19 3.5 16 3.5 12 6Zm0 0v14",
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
const origin = p => isRecipe(p) || p.code.startsWith("local-") ? "" : p.edition === "2026" ? " · 2026" : " · 2017";
const checkLabel = p => p.check ? '<span class="verify">Vérifiez les valeurs sur l’emballage</span>' : "";
const grams = n => fmt(n) + " g";
const energy = n => fmt(n, 0) + " kcal";
const dateLong = date => date.toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long", year:"numeric"});
document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const narrowSearch=matchMedia("(max-width:710px)");
function fitMobileLayout(){
  document.querySelectorAll(".source-notes").forEach(box=>box.open=!narrowSearch.matches);
  $("recipe-query").placeholder=narrowSearch.matches?"Chercher une recette":"Recette, ingrédient ou pays";
}
narrowSearch.addEventListener("change",fitMobileLayout);
fitMobileLayout();

const prefix = "nutrination.v1.";
let date = new Date();
let active = "lunch";
let favoritesOnly = false;
let recipesOnly = false;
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
function loadDay(when = date) {
  const data = load(dateKey(when), {});
  return Object.fromEntries(Object.keys(meals).map(id => [id, Array.isArray(data[id])
    ? data[id].filter(isMealItem)
    : []]));
}
function setDate(key) {
  if (!key || key < $("date").min || key > $("date").max) {
    $("date").value = dateKey(date);
    return;
  }
  date = new Date(key + "T12:00:00");
  $("date").value = key;
  const today = key === dateKey(new Date());
  $("today").hidden = today;
  $("date-label").textContent = today ?
    "Aujourd’hui, " + date.toLocaleDateString("fr-FR", {day:"numeric", month:"long"}) :
    date.toLocaleDateString("fr-FR", {day:"numeric", month:"short", year:"numeric"});
  $("date").title = dateLong(date);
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
$("today").onclick = () => setDate(dateKey(new Date()));
$("prev").onclick = () => moveDate(-1);
$("next").onclick = () => moveDate(1);
$("date").onchange = e => setDate(e.target.value);

function selectMeal(id) {
  active = id;
  for (const b of $("meals").children) b.setAttribute("aria-pressed", b.dataset.meal === id);
  renderPlate();
  if (!recipesOnly) refresh();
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
$("close-day").onclick = () => {
  $("summary").click();
  $("summary").focus();
};
$("print").onclick = () => window.print();

// Épi gravé. Le dessin reste vectoriel et n’utilise aucune ressource externe.
const stalk = Array.from({length: 9}, (_, i) => {
  const scale = 1 - .007 * (i-3)**2;
  return [-1,1].map(side => `<use href="#grain" transform="translate(0 ${-i*9 + side*2}) scale(${side*scale} ${scale}) rotate(${8-i*1.6})"/>`).join("");
}).join("");
const wheat = `<svg class="wheat" viewBox="0 0 210 166" aria-hidden="true">
  <defs>
    <g id="grain" fill="none" stroke="currentColor" stroke-width=".92" stroke-linecap="round">
      <path d="M0 0C11 -2 13 -9 14 -18C9 -14 2 -12 0 0ZM13 -16Q17 -25 19 -38"/>
      <path d="M1 -1Q10 -10 13 -17M3 -3Q11 -8 12 -14M1 -3Q4 -11 10 -14" stroke-width=".44"/>
    </g>
    <g id="ear">
      <path d="M0 72Q1 -10 0 -81M-2 72Q0 33 -1 0M0 -70Q-7 -82 0 -95Q6 -83 0 -70ZM0 -73V-112" fill="none" stroke="currentColor" stroke-width="1"/>
      ${stalk}
    </g>
  </defs>
  <g fill="none" stroke="currentColor" stroke-width=".85">
    <path d="M13 176Q70 137 54 62Q78 127 13 176ZM26 170Q87 112 181 121Q130 109 26 170ZM36 171Q111 114 206 148Q112 102 36 171Z"/>
    <path d="M21 170Q69 130 57 77M36 162Q96 118 160 120M45 166Q120 117 189 142" stroke-width=".45"/>
  </g>
  <use href="#ear" transform="translate(76 108) rotate(25) scale(.93)"/>
  <use href="#ear" transform="translate(107 117) rotate(54) scale(.93)"/>
  <use href="#ear" transform="translate(43 121) rotate(-5) scale(.63)"/>
</svg>`;
$("nutrition").before(document.createRange().createContextualFragment(wheat));

const macros = ["protein","carbs","fat"];
function renderBalance() {
  const items = day[active];
  const values = totals(items);
  const weights = [values.protein * 4, values.carbs * 4, values.fat * 9];
  const total = weights.reduce((sum, n) => sum + n, 0);
  let offset = 0;
  const repartition = total ? weights.map((weight, i) => {
    const length = weight / total * 100;
    const rect = `<rect class="${macros[i]}" x="${offset}" y="0" width="${length}" height="5"/>`;
    offset += length;
    return rect;
  }).join("") : "";
  $("meal-name").textContent = meals[active][0];
  $("portion-count").textContent = items.length + (items.length > 1 ? " éléments" : " élément");
  $("nutrition").innerHTML = `<div class="energy"><strong>${fmt(values.kcal,0)}</strong> kcal</div>
    <svg class="distribution" viewBox="0 0 100 5" preserveAspectRatio="none" aria-hidden="true">
      <title>Répartition estimée de l’énergie des macronutriments</title>${repartition}
    </svg>
    <dl>${macros.map((k,i) => `<div><dt class="${k}">${nutrients[k]}</dt><dd>${grams(values[k])}${total ?
      `<span class="sr">, ${fmt(100 * weights[i]/total,1)} % de l’énergie des macronutriments</span>` : ""}</dd></div>`).join("")}</dl>`;
  $("toggle-plate").parentElement.classList.toggle("no-items",!items.length && !mobilePlate);
  $("toggle-plate").innerHTML = mobilePlate ? `<span>${icon("left")} Retour à la liste</span>` :
    `<span>Voir le repas (${items.length})</span><span>${energy(values.kcal)} ${icon("right")}</span>`;
  $("day-title").textContent = "Bilan du " + dateLong(date);
  const rows = [...Object.entries(meals).map(([id, [label]]) => [label, totals(day[id])]),
                ["Total", totals(Object.values(day).flat())]];
  $("day-content").innerHTML = `<table><thead><tr><th>Repas</th><th>kcal</th><th>Prot.</th><th>Gluc.</th><th>Lip.</th></tr></thead><tbody>${rows.map(([label, t]) =>
    `<tr><th scope="row">${label}</th><td>${fmt(t.kcal,0)}</td>${macros.map(k=>`<td>${grams(t[k])}</td>`).join("")}</tr>`).join("")}</tbody></table>
    <div class="print-only">${Object.entries(meals).map(([id,[label]]) => day[id].length ?
      `<h3>${label}</h3>${day[id].map(p=>`<p>${esc(p.name)} · ${isRecipe(p) ? "Recette" : esc(p.brand)}${origin(p)} · ${fmt(p.amount,2)} ${p.unit}${isRecipe(p) && p.amount >= 2 ? "s" : ""} · ${energy(totals([p]).kcal)}</p>`).join("")}` : "").join("")}</div>`;
}
function shopBadge(shop) {
  const logo = shop.file ? `<img width="19" height="19" alt="" src="/enseignes/${shop.file}">` : "";
  const indication = shop.declared ? "Enseigne indiquée sur la fiche" : "Enseigne identifiée par la marque, disponibilité non vérifiée";
  return `<span class="shop" title="${indication}">${logo}<span>${esc(shop.name)}</span></span>`;
}

function productDetails(p, portionLabel = false) {
  if (isRecipe(p)) return `<button class="recipe-link">Voir la recette<span class="portion-kcal"> · ${energy(p.kcal)}/portion</span></button>`;
  const shops = retailers(p);
  const same = sameSign(p.brand, shops);
  const label = same ? shopBadge(shops[0]) : esc(p.brand || p.code);
  const base = portionLabel ? `<span class="reference-unit"> · 100 ${p.unit}</span>` : "";
  const line = `<p class="muted" title="${esc(p.code)}">${label}${base}<span class="vintage">${origin(p)}</span></p>`;
  if (!shops.length || same) return line;
  const more = shops.length > 2 ? `<details class="other-shops"><summary>+${shops.length-2}</summary>
    <div>${shops.slice(2).map(shopBadge).join("")}</div></details>` : "";
  return line + `<div class="shops">${shops.slice(0,2).map(shopBadge).join("")}${more}</div>`;
}

// Les favoris et repas enregistrés avant l’ajout des enseignes gardent leurs propres valeurs.
const oldStores = new Map();
function restoreStores(card, p, catalogue) {
  if (typeof p.stores === "string" || !/^[0-9]{1,32}$/.test(p.code)) return;
  const key = (p.edition === "2026" ? "2026/" : "2017/") + p.code;
  if (!oldStores.has(key)) {
    oldStores.set(key, fetch("/api/stores/" + key).then(r => r.json()).then(data => data.stores)
      .catch(() => ""));
  }
  oldStores.get(key).then(stores => {
    p.stores = stores;
    if (card.isConnected) card.querySelector(".details").innerHTML = productDetails(p, catalogue);
  });
}

function productPhoto(product) {
  if (isRecipe(product)) return `<button type="button" class="dish-thumb" aria-label="Voir la recette de ${esc(product.name)}"><img alt="" src="./recettes/${product.code.slice(8)}.webp"></button>`;
  const local = !/^[0-9]{1,32}$/.test(product.code);
  const year = product.edition === "2026" ? "2026" : "2017";
  const path = local ? "" : `data-src="/photos/${year}/${product.code}.jpg"`;
  const illustration = foodIcon(product);
  const label = illustration.includes('data-food="profil"')
    ? "Énergie relative des protéines, glucides et lipides"
    : "Illustration de " + esc(product.name);
  return `<button type="button" class="photo" ${path} disabled title="${label}" aria-label="${label}">
    ${illustration}</button>`;
}

// Les photos restent facultatives. Seules les références à l’écran déclenchent une requête.
const visiblePhotos = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (!isIntersecting || !target.isConnected || !target.dataset.src) continue;
    visiblePhotos.unobserve(target);
    const image = new Image();
    const card = target.closest(".product, .item");
    const name = card.querySelector("h3").textContent;
    const brand = card.querySelector(".muted").textContent;
    image.alt = "";
    image.decoding = "async";
    image.onload = () => {
      target.replaceChildren(image);
      target.disabled = false;
      target.title = "Agrandir la photo";
      target.setAttribute("aria-label", "Agrandir la photo de " + name);
      target.setAttribute("aria-haspopup", "dialog");
      target.onclick = () => {
        $("photo-title").textContent = name;
        $("photo-brand").textContent = brand;
        const full = image.cloneNode();
        full.alt = "Face avant de l’emballage de " + name;
        $("photo-view").replaceChildren(full);
        $("photo-dialog").showModal();
      };
    };
    image.src = target.dataset.src;
    delete target.dataset.src;
  }
});
function observePhotos() {
  visiblePhotos.disconnect();
  document.querySelectorAll(".photo[data-src]").forEach(el => visiblePhotos.observe(el));
}
$("close-photo").onclick = () => $("photo-dialog").close();
$("photo-dialog").onclick = e => {
  if (e.target === $("photo-dialog")) $("photo-dialog").close();
};
const searchWidth = new ResizeObserver(([entry]) => {
  const width = entry.contentRect.width;
  $("query").placeholder = width < 155 ? "Rechercher…" : width < 270 ? "Aliment ou marque…" :
    width < 420 ? "Aliment, marque ou code-barres…" : "Rechercher un aliment, une marque ou un code-barres";
});
searchWidth.observe($("query"));

const emptyDish = `<svg class="dish" viewBox="0 0 122 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="60" cy="45" r="36"/><circle cx="60" cy="45" r="28" stroke-width="1"/>
  <path d="M33 35a29 29 0 0 1 18-17m36 37a29 29 0 0 1-17 17" stroke-width="2.5"/>
  <path d="M3 16v15q0 5 5 6L6.8 72q0 5 4.4 0L10 37q5-1 5-6V16M7 16v14m4-14v14M111 16q-6 7-6 29l5 2-1 25q0 5 4 0V16z"/>
</svg>`;
const showBasket=setupShopping({
  week:{icon,load,save,getDate:()=>date,readDay:when=>dateKey(when)===dateKey(date)?day:loadDay(when),
    writeDays(changes,weekKey,nextState){
      try {
        if(!storeChanges(localStorage,prefix,changes,weekKey,nextState))return false;
      } catch { warn();return false; }
      const current=changes.find(c=>dateKey(c.when)===dateKey(date));
      if(current){day=current.after;renderPlate();}
      return true;
    }
  },
  esc,shopBadge,photoPath:p=>p.photo ? "/photos/2026/"+p.code+".jpg" : ""});
function renderPlate() {
  renderBalance();
  $("items").innerHTML = day[active].length ? day[active].map((p,i) =>
    `<div class="item" data-index="${i}"><div class="item-head">${productPhoto(p)}<div><h3>${esc(p.name)}</h3>
    <div class="details">${productDetails(p)}</div></div>
    <button class="remove" aria-label="Retirer ${esc(p.name)}">${icon("trash")}</button></div>
    ${checkLabel(p)}<div class="spread">
    <div class="quantity"><input aria-label="Quantité de ${esc(p.name)}" inputmode="decimal" maxlength="8" value="${String(p.amount).replace(".", ",")}">
    ${isRecipe(p) ? `<span class="quantity-unit">portion${p.amount >= 2 ? "s" : ""}</span>` : `<select aria-label="Unité de référence de ${esc(p.name)}" title="Choisissez la base de l’étiquette, sans conversion de poids">
    ${["g","ml"].map(u=>`<option ${u === p.unit ? "selected" : ""}>${u}</option>`).join("")}</select>`}</div>
    <strong>${energy(totals([p]).kcal)}</strong></div>
    ${isRecipe(p) ? '<section class="basket-slot" aria-label="Produits de la recette"></section>' : ""}</div>`).join("") +
    (day[active].some(p=>!isRecipe(p)) ? '<p class="note">Choisissez g ou ml selon l’étiquette. Changer l’unité ne convertit pas le poids en volume.</p>' : "") :
    `<div class="empty">${emptyDish}<h3>Composez votre repas</h3><p>Ajoutez un aliment ou une recette avec le bouton <b>+</b>, puis ajustez la quantité ici.</p></div>`;
  $("items").querySelectorAll(".item").forEach((el,i)=>{
    const row=day[active][i];
    if (isRecipe(row)) showBasket(el.querySelector(".basket-slot"),row.code.slice(8),row.amount);
    else restoreStores(el,row,false);
  });
  observePhotos();
}
function commit() {
  save(dateKey(date), day);
  renderPlate();
}
$("items").onclick = e => {
  if (e.target.closest(".basket-slot")) return;
  const recipe = e.target.closest(".recipe-link, .dish-thumb");
  if (recipe) {
    const item = day[active][Number(recipe.closest(".item").dataset.index)];
    return recipeBook.open(item.code.slice(8), item);
  }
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
  if (e.target.closest(".basket-slot")) return;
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
    if (isRecipe(item)) {
      row.querySelector(".quantity-unit").textContent = amount >= 2 ? "portions" : "portion";
      showBasket(row.querySelector(".basket-slot"),item.code.slice(8),amount);
    }
    row.querySelector("strong").textContent = energy(totals([item]).kcal);
  }
  save(dateKey(date), day);
  renderBalance();
};
$("items").addEventListener("focusout", e => {
  if (e.target.closest(".basket-slot")) return;
  if (e.target.tagName !== "INPUT") return;
  const p = day[active][e.target.closest(".item").dataset.index];
  if (!p) return;
  if (!portion(e.target.value)) notify("Quantité attendue entre 0,01 et 10 000. Dernière valeur conservée.");
  e.target.value = String(p.amount).replace(".", ",");
  e.target.removeAttribute("aria-invalid");
});
$("items").onkeydown = e => { if (e.key === "Enter" && e.target.closest(".quantity")) e.target.blur(); };

const liked = food => favorites.some(f => sameFood(f,food));
function drawResults() {
  $("products").classList.toggle("is-favorites",favoritesOnly);
  const rows = results.map((p,i) => {
    const saved = liked(p);
    const name = esc(p.name);
    const macroValues = macros.map(k =>
      `<span class="macro"><span class="macro-label">${nutrients[k].slice(0, k === "fat" ? 3 : 4)}. </span>${grams(p[k])}</span>`
    ).join("");
    return `<article data-index="${i}" class="product">${productPhoto(p)}
      <div class="info"><h3>${name}</h3>
      <button type="button" class="food-toggle" aria-label="Détails de ${name}" aria-expanded="false" aria-controls="info-${i} macros-${i}">${icon("down")}</button>
      <div id="info-${i}" class="details">${productDetails(p, true)}</div>${checkLabel(p)}</div>
      <strong class="kcal" data-base=" / 100 ${p.unit}">${energy(p.kcal)}</strong>
      <div id="macros-${i}" class="macros">${macroValues}</div>
      <button class="love" aria-pressed="${saved}" aria-label="Favori, ${name}" title="Favori">${icon("heart")}</button>
      <button class="add" aria-label="Ajouter 100 ${p.unit} de ${name}" title="Ajouter 100 ${p.unit}">${icon("plus")}</button></article>`;
  }).join("");
  const message = favoritesOnly && !favorites.length ? "Utilisez le cœur pour retrouver vos aliments ici." :
    "Aucun aliment trouvé. Essayez un autre nom, changez de catalogue ou utilisez la saisie manuelle.";
  $("products").innerHTML = rows || `<p class="message">${message}</p>`;
  $("products").querySelectorAll(".product").forEach((el, i) => restoreStores(el, results[i], true));
  observePhotos();
}
function add(p) {
  if (!addFood(day[active], p)) return notify("La portion maximale est de 10 000 par aliment.");
  commit();
  const unit = day[active].find(item => sameFood(item,p)).unit;
  notify(`+ 100 ${unit} · ${p.name}`);
}
$("products").onclick = e => {
  const button = e.target.closest("button");
  if (!button || button.classList.contains("photo")) return;
  if (button.id === "retry") return refresh();
  const index = Number(button.closest(".product").dataset.index);
  const p = results[index];
  if (button.classList.contains("food-toggle")) {
    button.setAttribute("aria-expanded",button.getAttribute("aria-expanded")!=="true");
    return;
  }
  if (button.classList.contains("love")) {
    if (liked(p)) favorites = favorites.filter(f=>!sameFood(f,p));
    else favorites.push(p);
    save("favorites", favorites);
    if (favoritesOnly) {
      refresh();
      ($("products").querySelectorAll(".love")[index] || $("stars")).focus({preventScroll:true});
    } else button.setAttribute("aria-pressed", liked(p));
  } else if (button.classList.contains("add")) add(p);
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
const recipeBook = setupRecipes({
  showBasket,
  notify, esc, icon,
  meal: () => active,
  submit(recipe, amount, item) {
    if (item) item.amount = amount;
    else if (!addRecipe(day[active], recipe, amount)) return false;
    commit();
    notify(`${recipe.name} · ${fmt(amount,2)} portion${amount >= 2 ? "s" : ""} ${item ? "· quantité modifiée" : "· " + meals[active][0]}`);
    return true;
  }
});
function browseRecipes(value) {
  recipesOnly = value;
  if (!location.hash || location.hash === "#recettes") {
    history.replaceState(history.state,"",location.pathname + location.search + (value ? "#recettes" : ""));
  }
  $("recipes").setAttribute("aria-pressed",value);
  $("food-search").hidden = $("food-results").hidden = $("custom").hidden = value;
  $("recipe-search").hidden = $("recipe-library").hidden = !value;
  if (value) {
    $("catalog").setAttribute("aria-pressed",false);
    $("stars").setAttribute("aria-pressed",false);
    $("entry").hidden = true;
    $("custom").setAttribute("aria-expanded",false);
    clearTimeout(timer);
    controller?.abort();
    recipeBook.show();
  }
}
$("recipes").onclick = () => browseRecipes(true);
if (location.hash === "#recettes") browseRecipes(true);
function toggleFavorites(value) {
  browseRecipes(false);
  favoritesOnly = value;
  $("edition").closest(".source").hidden = value;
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
