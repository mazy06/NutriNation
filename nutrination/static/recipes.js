import {formatAmount as fmt, portion} from "./meals.js";

const fold = value => String(value).toLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replaceAll("œ","oe");
const regions = new Intl.DisplayNames(["fr"], {type:"region"});
const unitNames = {
  g:"g", kg:"kg", l:"l", ml:"ml", tbsp:"c. à soupe", tsp:"c. à café",
  sprig:"brin", pinch:"pincée", clove:"gousse", slice:"tranche", piece:""
};
export const duration = n => n < 60 ? n + " min" : Math.floor(n / 60) + " h" + (n % 60 ? " " + String(n % 60).padStart(2,"0") : "");
export const minutes = r => r.prep + r.cook + (r.rest || 0);

export function quantity(value, unit, count, base) {
  if (value === null || unit === "toTaste") return "Selon le goût";
  let amount = value * count / base;
  if (amount < 1 && (unit === "kg" || unit === "l")) {
    amount *= 1000;
    unit = unit === "kg" ? "g" : "ml";
  }
  const plural = amount >= 2 && ["sprig","pinch","clove","slice"].includes(unit) ? "s" : "";
  const number = amount < 0.01 ? "< 0,01" : fmt(amount,2);
  return (number + " " + unitNames[unit] + plural).trim();
}

export function prepareRecipe(recipe) {
  const countryName = recipe.region || regions.of(recipe.country);
  const ingredients = fold(recipe.ingredients.map(([name])=>name).join(" "));
  const search = fold([recipe.name,recipe.id.replaceAll("-"," "),countryName,recipe.category,recipe.family,recipe.source==="forkue"?"facile rapide forkue":"unitools",ingredients].join(" "));
  return {...recipe, countryName, search};
}

export function filterRecipes(rows, query, filters, order) {
  const words = fold(query).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const selected = rows.filter(r => words.every(w=>r.search.includes(w)) &&
    (!filters.collection || filters.collection === (r.source||"unitools")) &&
    (!filters.category || filters.category === r.category) &&
    (!filters.family || filters.family === r.family) &&
    (!filters.time || minutes(r) <= +filters.time) &&
    (!filters.protein || r.protein >= +filters.protein) &&
    (!filters.proteinMax || r.protein <= +filters.proteinMax) &&
    (!filters.min || r.kcal >= +filters.min) &&
    (!filters.max || r.kcal <= +filters.max));
  const compare = {
    name:(a,b)=>a.name.localeCompare(b.name,"fr"),
    time:(a,b)=>minutes(a)-minutes(b),
    protein:(a,b)=>b.protein-a.protein,
    kcal:(a,b)=>a.kcal-b.kcal
  }[order];
  return compare ? selected.sort(compare) : selected;
}

export function setupRecipes({esc, icon, meal, submit, notify, showBasket}) {
  const $ = id => document.getElementById(id);
  const list = $("recipe-list"), filters = $("recipe-filters"), query = $("recipe-query");
  const dialog = $("recipe-dialog"), servings = $("dish-servings");
  const sections=dialog.querySelector(".dish-nav");
  function showSection(section) {
    dialog.dataset.section=section;
    sections?.querySelectorAll("button").forEach(button=>button.setAttribute("aria-pressed",button.dataset.section===section));
    const scroll=dialog.querySelector(".dish-scroll");
    scroll.scrollTop=0;
    if(section==="basket") {
      const details=$("dish-basket").querySelector("details.basket");
      if(details)details.open=true;
    }
  }
  if(sections)sections.onclick=event=>{
    const button=event.target.closest("[data-section]");
    if(button)showSection(button.dataset.section);
  };
  const labels = {breakfast:"au petit déjeuner", lunch:"au déjeuner", dinner:"au dîner", snack:"à la collation"};
  let data, pending, selected, editing, limit = 12;
  const image = (r, lazy=true) => `<img ${lazy ? 'loading="lazy"' : ''} decoding="async" src="./recettes/${r.id}.webp" alt="">`;
  async function load() {
    if (!pending) pending = fetch(new URL("./recettes.json",import.meta.url)).then(async response => {
      if (!response.ok) throw new Error("Recettes indisponibles");
      const source = await response.json();
      data = source.map(prepareRecipe);
    }).catch(error => { pending = null; throw error; });
    await pending;
  }
  function card(r) {
    return `<article class="dish-card" data-recipe="${r.id}">
      <button class="dish-open" type="button" aria-label="Voir la recette · ${esc(r.name)}" aria-haspopup="dialog">
        ${image(r)}
        <span class="dish-copy"><span class="dish-meta"><span>${esc(r.countryName)} · </span>${duration(minutes(r))}</span>
          <span class="dish-title">${esc(r.name)}</span></span>
      </button>
      <div class="dish-bottom">
        <span><b>${fmt(r.protein)} g</b> <span class="protein-word">de protéines</span><br><span class="recipe-energy">${fmt(r.kcal)} kcal</span> <span class="per-serving">/ portion</span></span>
        <button type="button" class="dish-quick" title="Ajouter une portion" aria-label="Ajouter une portion de ${esc(r.name)}">${icon("plus")}</button>
      </div>
    </article>`;
  }
  function render(reset=true) {
    if (!data) return;
    if (reset) limit = 12;
    const values = Object.fromEntries(new FormData(filters));
    const applied = Object.values(values).filter(Boolean).length;
    $("filters-toggle").dataset.applied=applied||"";
    $("filters-label").textContent = applied ? "Filtres (" + applied + ")" : "Filtres";
    const bad = !filters.checkValidity() || (values.min && values.max && +values.min > +values.max) ||
      (values.protein && values.proteinMax && +values.protein > +values.proteinMax);
    const matches = bad ? [] : filterRecipes(data,query.value,values,$("recipe-sort").value);
    $("recipe-count").textContent = matches.length + (matches.length === 1 ? " recette" : " recettes");
    $("recipe-more").hidden = limit >= matches.length;
    if (matches.length === 0) {
      list.innerHTML = `<div class="no-dish"><p>${bad ? "Vérifiez les valeurs minimales et maximales." : "Aucune recette ne correspond à ces critères."}</p><button class="text-btn" id="clear-recipes">Effacer la recherche et les filtres</button></div>`;
    } else if (reset) {
      list.innerHTML = matches.slice(0,limit).map(card).join("");
    } else {
      const firstNew = list.children.length;
      list.insertAdjacentHTML("beforeend",matches.slice(firstNew,limit).map(card).join(""));
      list.children[firstNew]?.querySelector("button").focus({preventScroll:true});
    }
  }
  async function show() {
    if (data) return;
    list.innerHTML = '<p class="message">Chargement des recettes…</p>';
    try { await load(); render(); }
    catch { list.innerHTML = '<div class="no-dish">Recettes indisponibles. <button class="text-btn" id="retry-recipes">Réessayer</button></div>'; }
  }
  function resetFilters() {
    filters.reset();
    $("recipe-sort").value = "selection";
    render();
  }
  $("recipe-reset").onclick = resetFilters;
  $("recipe-sort").onchange = query.oninput = filters.oninput = () => render();
  filters.onsubmit = e => e.preventDefault();
  $("filters-toggle").onclick = () => {
    filters.hidden = !filters.hidden;
    $("filters-toggle").setAttribute("aria-expanded",String(!filters.hidden));
  };
  $("recipe-more").onclick = () => {limit += 12; render(false);};
  list.onclick = e => {
    const button = e.target.closest("button");
    if (!button) return;
    if (button.id === "retry-recipes") return show();
    if (button.id === "clear-recipes") { query.value = ""; resetFilters(); query.focus(); return; }
    const id = button.closest("[data-recipe]").dataset.recipe;
    if (button.classList.contains("dish-quick")) {
      if (!submit(data.find(r => r.id===id),1)) notify("Nombre maximal de portions atteint.");
    } else open(id);
  };

  function update() {
    const n = portion(servings.value);
    const r = selected;
    $("dish-error").hidden = n !== null;
    servings.setAttribute("aria-invalid",String(n === null));
    $("dish-add").disabled = n === null;
    $("dish-minus").disabled = n !== null && n <= 0.5;
    $("dish-plus").disabled = n !== null && n > 9999.5;
    $("dish-unit").textContent = n >= 2 ? "portions" : "portion";
    $("ingredient-count").textContent = n ? "pour " + fmt(n,2) + " " + $("dish-unit").textContent : "";
    $("dish-nutrition").innerHTML = [["kcal","kcal","Énergie"],["protein","g","Protéines"],["carbs","g","Glucides"],["fat","g","Lipides"]]
      .map(([k,u,label])=>`<div><dt>${label}</dt><dd>${n ? fmt(r[k]*n,k==="kcal"?0:1)+" "+u : "—"}</dd></div>`).join("");
    showBasket($("dish-basket"),r.id,n);
    $("dish-ingredients").innerHTML = r.ingredients.map(([label,value,unit])=>
      `<li><span>${esc(label)}</span><strong>${n ? esc(quantity(value,unit,n,r.servings)) : "—"}</strong></li>`).join("");
  }
  async function open(id, existing=null) {
    try { await load(); } catch { notify("La fiche est indisponible. Réessayez dans un instant."); return; }
    const r = data.find(row => row.id===id);
    if (!r) return notify("Cette recette est absente du catalogue actuel.");
    showSection("ingredients");
    selected = r;
    editing = existing;
    const credit=r.credit;
    $("dish-region").textContent = r.countryName + " · " + r.category;
    $("dish-overview").innerHTML = `<div class="dish-hero">${image(r,false)}<div>
      <h2 id="dish-name">${esc(r.name)}</h2>
      <p>Préparation · ${duration(r.prep)}<br><span>${r.cook?"Cuisson · "+duration(r.cook):"Sans cuisson"}</span>${r.rest?`<br><span>Repos · ${duration(r.rest)}</span>`:""}</p></div></div>
      <dl id="dish-nutrition" aria-live="polite"></dl>
      <p class="dish-estimate">Apports estimés<span> pour la quantité choisie.${r.source==="forkue"?"":" Temps hors repos et trempage."}</span></p>
      ${r.note ? `<p class="dish-caption">${esc(r.note)}</p>` : ""}`;
    $("dish-steps").innerHTML = r.steps.map(step=>`<li>${esc(step)}</li>`).join("");
    const link = (url,name) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)}</a>`;
    const source=r.source==="forkue"
      ? `Ingrédients et apports adaptés de ${link(r.url,"Forkue")} · ${link("https://creativecommons.org/licenses/by/4.0/deed.fr","CC BY 4.0")}. Étapes originales de NutriNation.`
      : `Recette adaptée de ${link("https://theunitools.com/en/data","UniTools · theunitools.com")} · ${link("https://creativecommons.org/licenses/by-sa/4.0/deed.fr","CC BY-SA 4.0")}.`;
    $("dish-credit").innerHTML = `${source}<br>
      ${link(credit.url,r.source==="forkue"?"Photo d’illustration":"Photo")} · ${esc(credit.author)} · ${link(credit.licenseUrl,credit.license)}. Format WebP.`;
    servings.value = String(existing?.amount ?? 1).replace(".",",");
    const action=existing?"Modifier la quantité":"Ajouter "+labels[meal()];
    $("dish-add").setAttribute("aria-label",action);
    $("dish-add").innerHTML=`<span>${action}</span><span class="short-action">${existing?"Modifier":"Ajouter"}</span>`;
    update();
    dialog.showModal();
    dialog.querySelector(".dish-scroll").scrollTop = 0;
  }
  dialog.addEventListener("close",()=>{
    const slot=$("dish-basket");
    delete slot.dataset.id;
    slot.replaceChildren();
    slot.version++;
  });
  servings.oninput = update;
  function adjust(delta) {
    const n = portion(servings.value);
    servings.value = String(n === null ? 1 : +(n+delta).toFixed(2)).replace(".",",");
    update();
  }
  $("dish-minus").onclick = () => adjust(-0.5);
  $("dish-plus").onclick = () => adjust(0.5);
  $("dish-close").onclick = () => dialog.close();
  dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
  $("dish-form").onsubmit = e => {
    e.preventDefault();
    const amount = portion(servings.value);
    if (amount === null) return;
    if (!submit(selected,amount,editing)) {
      $("dish-error").hidden=false;
      servings.focus();
      return;
    }
    dialog.close();
    if (editing) {
      const target = Array.from($("items").querySelectorAll(".dish-thumb")).find(el=>el.querySelector("img").src.endsWith("/"+selected.id+".webp"));
      target?.focus({preventScroll:true});
    }
  };
  return {show,open};
}
