import {setupWeek,weeklyQuantity} from "./weekly.js";
import {asProduct, normalize, purchases, recommend} from "./basket.js";
import {formatAmount as fmt} from "./meals.js";
import {quantity} from "./recipes.js";
import {foodIcon} from "./food-icons.js";
import {retailers} from "./retailers.js";

const shareIcon='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M5 11H3v10h18V11h-2"/></svg>';
const checkIcon='<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></svg>';
const compact=()=>typeof matchMedia==="function" && matchMedia("(max-width:710px)").matches;
const homeHelp=`<p class="home-help">${checkIcon} Cochez les produits déjà chez vous.</p>`;
const currency=new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const euro=n=>currency.format(n);
const date=d=>d.split("-").reverse().join("/");
const weights=[["kcal","kcal"],["protein","Prot."],["carbs","Gluc."],["fat","Lip."]];
const dims=r=>weights.map(([k],i)=>fmt(r[k],i?1:0)+(i?" g":" kcal")).join(" · ");
const qty=(r,p)=>r.slices ? quantity(r.slices,"slice",1,1) : p.weekLabel ? weeklyQuantity(r) : r.amount ? (r.amount<.01?"< 0,01":fmt(r.amount,r.amount>=10?1:2))+" "+r.product.unit : quantity(r.value,r.unit,p.count,p.recipe.servings);
const priced=r=>r.offer && r.amount;
const buyName=r=>r.method==="dry"?"Riz sec":r.title||r.label;
const brineText=r=>r.brine ? "Réserver "+fmt(r.brine,2)+" ml de saumure du bocal" : "";
const packText=r=>r.pack&&r.amount ? Math.ceil(r.amount/r.pack)+" × "+fmt(r.pack,2)+" "+r.product.unit : "";
const packPrice=r=>Math.ceil(r.amount/r.offer.pack)*r.offer.price;
const format=r=>r.offer.format || fmt(r.offer.pack)+" "+r.product.unit;

const networks=p=>retailers(p).filter(s=>s.declared).map(s=>s.name);
let loading;
function catalog() {
  if (!loading) loading=fetch(new URL("./panier.json",import.meta.url)).then(r=>{
    if(!r.ok) throw Error("Catalogue indisponible");
    return r.json();
  }).catch(e=>{loading=null;throw e;});
  return loading;
}

export async function findBasketProduct(code) {
  return asProduct(await catalog(),code);
}

// Aucun envoi de la ville à un service externe. Le texte de courses reste local
// jusqu'à ce que l’utilisateur décide de le copier et de le partager.
function productName(row) {
  const product=row.product;
  if (!product) return row.rule?.example||"";
  const parts=[product.name,product.brand.split(/[,;]/)[0].trim()].filter(Boolean);
  const seen=new Set([normalize(buyName(row)),normalize(row.network||"")]);
  return parts.filter(value=>{
    const clean=normalize(value);
    if (!clean || seen.has(clean)) return false;
    seen.add(clean);
    return true;
  }).join(" · ");
}

export function storeGroups(plan) {
  const groups=new Map();
  for (const row of plan.pending) {
    // Une enseigne nationale ne prouve pas qu'un article est vendu dans un magasin précis.
    const shop=row.offer && plan.db.shops[row.offer.id];
    const id=shop?"shop-"+row.offer.id:row.network?"network-"+normalize(row.network):"other";
    const name=shop?[shop[3],shop[1]+" "+shop[2]].join(" · "):row.network||"Autres ingrédients";
    if(!groups.has(id)) groups.set(id,{id,name,items:[]});
    groups.get(id).items.push(row);
  }
  const sorted=[...groups.values()].sort((a,b)=>(a.id==="other")-(b.id==="other")||b.items.length-a.items.length);
  const names=sorted.map(g=>g.name);
  for (const group of sorted) if(names.indexOf(group.name)!==names.lastIndexOf(group.name)){
    group.name+=" · nº "+group.items[0].offer.id;
  }
  return sorted;
}

export function shoppingText(p,scope="all") {
  const selected=storeGroups(p).filter(g=>scope==="all"||scope===g.id);
  if (!selected.length) return "";
  const parts=[p.weekLabel ? "Courses · "+p.weekLabel : p.recipe.name+" · "+fmt(p.count,2)+" portion"+(p.count>=2?"s":"")];
  const indexes=new Set();
  for (const {name,items} of selected) {
    parts.push("",name);
    for(const r of items) {
      indexes.add(r.index);
      const brand=productName(r);
      const price=priced(r) ? " · "+Math.ceil(r.amount/r.offer.pack)+" × "+format(r)+" · "+euro(packPrice(r))+" le "+date(r.offer.date) : "";
      const details=[brand,brineText(r),!price&&packText(r)].filter(Boolean);
      parts.push("• "+buyName(r)+" — "+qty(r,p)+(details.length?" — "+details.join(" · "):"")+price);
    }
  }
  const subset=purchases(p,p.rows.map((_,i)=>i).filter(i=>!indexes.has(i)));
  if(subset.priced) parts.push("",(subset.priced===indexes.size?"Total":"Sous-total")+" des paquets · "+euro(subset.cost)+" ("+subset.priced+"/"+indexes.size+")","Prix relevés par Open Prices.");
  return parts.join("\n");
}

function sharingPanel(p,esc) {
  return `<div class="basket-share">
    <button class="primary share-all" type="button" data-share="all" aria-label="Partager la liste de courses de ${esc(p.recipe.name)}">
      ${shareIcon}Partager la liste</button>
    <button class="outline by-store" type="button" aria-expanded="false">Par magasin</button>
    <div class="share-stores" hidden>${storeGroups(p).map(g=>`<button type="button" data-share="${esc(g.id)}" aria-label="Partager · ${esc(g.name)}">
      <span>${esc(g.name)} <small>· ${g.items.length}</small></span><b>Partager</b></button>`).join("")}</div>
    <div class="share-preview" hidden></div>
  </div>`;
}

function bindSharing(container,p,esc) {
  const root=container.querySelector(".basket-share");
  if(!root) return;
  const preview=root.querySelector(".share-preview");
  const button=root.querySelector(".by-store"), stores=root.querySelector(".share-stores");
  if(button)button.onclick=()=>{
    stores.hidden=!stores.hidden;
    preview.hidden=true;
    button.setAttribute("aria-expanded",String(!stores.hidden));
  };
  container.querySelectorAll("[data-share]").forEach(trigger=>{
    trigger.onclick=async()=>{
      const scope=trigger.dataset.share;
      const text=shoppingText(p,scope);
      const group=storeGroups(p).find(g=>g.id===scope);
      const title="Courses · "+(p.weekLabel||p.recipe.name)+(group?" · "+group.name:"");
      if(!text)return;
      if(typeof navigator.share==="function") {
        try {
          await navigator.share({title,text});
          return;
        } catch(error) {
          if(error.name==="AbortError")return;
        }
      }
      preview.hidden=false;
      preview.innerHTML=`<div class="basket-toolbar"><b>${esc(group?.name||p.weekLabel||p.recipe.name)}</b><button type="button" class="basket-link" data-dismiss>Fermer</button></div>
        <textarea readonly aria-label="Liste à partager" rows="6"></textarea>
        <div class="share-options"><button type="button" class="outline basket-copy">Copier</button>
        <a target="_blank" rel="noopener noreferrer" href="mailto:?subject=${encodeURIComponent(title)}&amp;body=${encodeURIComponent(text)}">Par e-mail</a></div>
        <span role="status"></span>`;
      const field=preview.querySelector("textarea");
      field.value=text;
      preview.querySelector("[data-dismiss]").onclick=()=>{preview.hidden=true;trigger.focus();};
      const copy=preview.querySelector(".basket-copy");
      copy.onclick=async()=>{
        const status=preview.querySelector('[role="status"]');
        try {await navigator.clipboard.writeText(text);status.textContent="Liste copiée.";}
        catch {field.focus();field.select();status.textContent="Texte sélectionné, prêt à copier.";}
      };
      copy.focus({preventScroll:true});
      preview.scrollIntoView({block:"nearest"});
    };
  });
}

export function setupShopping({esc,shopBadge,photoPath,week}) {
  const storage="nutrination.v1.shopping";
  let zone="",preferred="",overrides={},owned={},choices={},book;
  try {
    const saved=JSON.parse(localStorage.getItem(storage));
    if (typeof saved?.zone==="string") {
      zone=saved.zone.slice(0,70);
      preferred=String(saved.store||"");
      if (saved.owned && typeof saved.owned==="object") owned=saved.owned;
      if (saved.choices && typeof saved.choices==="object") choices=saved.choices;
      if (saved.changes && typeof saved.changes==="object") overrides=saved.changes;
    }
  } catch { /* Une session sans stockage reste utilisable. */ }
  function save() {
    try { localStorage.setItem(storage,JSON.stringify({zone,store:preferred,changes:overrides,owned,choices})); } catch {}
  }
  function recipes() {
    if (!book) book=fetch(new URL("./recettes.json",import.meta.url)).then(r=>r.json()).catch(e=>{book=null;throw e;});
    return book;
  }
  const slots=()=>document.querySelectorAll(".basket-slot[data-id]");
  const refresh=()=>slots().forEach(slot=>render(slot));
  const entry=()=>`<form class="area-entry">
    <label>Ville ou code postal
      <input type="text" name="area" placeholder="Ex. Lyon ou 69003" value="${esc(zone)}" autocomplete="off" maxlength="70" required>
    </label><button class="primary" type="submit">Voir les produits</button>
    ${zone ? '<button type="button" class="basket-link" data-cancel>Annuler</button><button type="button" class="basket-link" data-clear>Effacer la zone</button>':""}
    <p>Pour regrouper les courses par magasin et comparer les prix relevés à proximité.</p>
  </form>`;
  function bindArea(form,editing,cancel,changed=()=>{}) {
    const area=form.elements.area;
    if(editing) {area.focus();area.select();}
    area.oninput=()=>area.setCustomValidity("");
    form.onsubmit=e=>{
      e.preventDefault();
      const value=area.value.trim().replace(/\s+/g," ");
      if(!/^(?:\d{5}|(?=.*\p{L})[\p{L}\p{M}’'. -]{2,60}(?: \d{5})?|\d{5} [\p{L}\p{M}’'. -]{2,60})$/u.test(value)){
        area.setCustomValidity("Saisissez une ville ou un code postal français à cinq chiffres.");area.reportValidity();return;
      }
      zone=value;preferred="";overrides={};save();refresh();changed();
    };
    if(zone){
      form.querySelector("[data-cancel]").onclick=cancel;
      form.querySelector("[data-clear]").onclick=()=>{zone="";preferred="";overrides={};save();refresh();changed();};
    }
  }
  function bindPhotos(container) {
    container.querySelectorAll(".basket-photo img").forEach(img=>{
      img.onerror=()=>img.remove();
      if (img.complete && !img.naturalWidth) img.remove();
    });
  }
  function thumbnail(r) {
    const reference=r.product;
    const src=reference && photoPath(reference);
    const photo=foodIcon({...reference,name:buyName(r),category:reference?.name});
    return `<span class="basket-photo">${photo}${src?`<img alt="" loading="lazy" decoding="async" src="${esc(src)}">`:""}</span>`;
  }
  function makePlan(db,recipe,count) {
    const {id}=recipe;
    const plan=recommend(db,recipe,count,zone,networks,preferred,overrides[id],choices[id]);
    return {db,recipe,zone,...purchases(plan,Array.isArray(owned[id])?owned[id]:[])};
  }

  function advice(r) {
    const {rule}=r;
    if(!rule || (rule.ask && !r.decision?.accepted))return "";
    const link=rule.url?`<a href="${esc(rule.url)}" target="_blank" rel="noopener noreferrer">${rule.example?"Voir la référence":"Source"}</a>`:"";
    return (rule.note||link)?`<p class="equiv-note">${esc(rule.note||"")} ${link}</p>`:"";
  }

  function controls(r) {
    const html=[];
    if(r.brine)html.push(`<span>${esc(brineText(r))}</span>`);
    if((!priced(r)||(r.package&&!r.sources))&&packText(r))html.push(`<span>${esc(packText(r))}</span>`);
    if(r.decision) {
      const d=r.decision;
      const label=d.accepted?"Revenir à la recette":d.ask;
      html.push(`<button type="button" class="basket-link" data-revise="swap" data-choice-key="${esc(d.key)}" aria-label="${esc(label+" · "+d.original)}">${esc(label)}</button>`);
    }
    const pack=r.package;
    if(pack) {
      const {normal,extra,allowExtra,target}=pack;
      const text=allowExtra?"Limiter à "+normal+" paquet"+(normal>1?"s":""):
        "Option macros · "+fmt(target,1)+" "+r.product.unit;
      const delta=extra-normal;
      const cost=priced(r)?" · "+(allowExtra?"−":"+")+euro(delta*r.offer.price):"";
      const more=delta+" paquet"+(delta>1?"s":"");
      html.push(`<span>${allowExtra?"Ajustement des apports":more+" évité"+(delta>1?"s":"")}</span>
        <button type="button" class="basket-link" data-revise="pack" data-choice-key="${esc(r.key)}">${esc(text+(allowExtra?"":" · "+extra+" paquets")+cost)}</button>`);
    }
    return html.length?`<div class="basket-decisions">${html.join("")}</div>`:"";
  }

  // Les substitutions sont des choix de recette partagés avec le planning.
  // Une préférence de conditionnement de la semaine reste propre à cette semaine.
  function bindChoices(container,p,revise,slot=null) {
    for(const button of container.querySelectorAll("[data-revise]"))button.onclick=()=>{
      const li=button.closest("li"),action=button.dataset.revise;
      const row=p.rows[li.dataset.row??li.dataset.weekRow];
      const top=button.getBoundingClientRect().top;
      const scroll=button.closest(".week-scroll,.dish-scroll,#items");
      if(action==="swap"||!p.weekLabel){
        const id=row.decision?.recipe||p.recipe.id;
        const key=action==="swap"?row.key:"pack/"+row.key;
        const enabled=action==="swap"?!row.decision.accepted:!row.package.allowExtra;
        choices[id]={...choices[id],[key]:enabled};
        save();
        refresh();
      }
      if(revise)revise(row,action);
      requestAnimationFrame(()=>{
        const next=(slot||container).querySelector('[data-revise="'+action+'"][data-choice-key="'+row.key+'"]');
        if(!next)return;
        if(scroll)scroll.scrollTop+=next.getBoundingClientRect().top-top;
        next.focus({preventScroll:true});
      });
    };
  }

  function renderList({dialog,content,footer,combined:p,toggle,revise,storeStates=new Map()}) {
    const n=p.pending.length;
    const product=r=>{
      const title=buyName(r);
      const name=productName(r);
      const price=priced(r)?`<small>${Math.ceil(r.amount/r.offer.pack)} × ${esc(format(r))} · ${euro(packPrice(r))}<span class="pack-date"> · ${date(r.offer.date)}</span></small>`:"";
      return `<li data-week-row="${r.index}">
        <div class="basket-main">
          ${thumbnail(r)}
          <div class="basket-text">
            <div class="basket-ingredient"><span>${esc(title)}</span><b>${esc(qty(r,p))}</b></div>
            ${name?`<span class="basket-name">${esc(name)}</span>`:""}${price}
          </div>
        </div>
        ${controls(r)}
        <div class="basket-actions">
          <details class="basket-ref">
            <summary>${r.sources.length===1?"Détail par recette":"Détail du cumul · "+r.sources.length}</summary>
            <div class="ref-data">
              ${name?`<p class="mobile-reference">${esc(name)}</p>`:""}
              ${priced(r)?`<p class="mobile-reference">Prix du ${date(r.offer.date)}</p>`:""}
              ${advice(r)}
              ${r.sources.map(s=>`<div><span>${esc(s.name)}<small>${esc(s.source)}</small></span><b>${esc(weeklyQuantity(s))}</b></div>`).join("")}</div>
          </details>
          <button type="button" class="have-it" title="Déjà chez moi" data-week-owned="${r.index}" aria-label="Déjà chez moi, retirer ${esc(title)} de la semaine">${checkIcon}<span>Déjà chez moi</span></button>
        </div>
      </li>`;
    };
    const groups=storeGroups(p).map((g,i)=>{
      const network=g.items[0].network;
      const store=network && retailers({stores:network,brand:""})[0];
      const heading=store?shopBadge({...store,name:g.name}):esc(g.name);
      return `<section class="week-group">
        <div class="week-store"><h3>
            <button type="button" class="store-toggle" aria-controls="group-${i}" aria-expanded="${!compact()||i===0}">
              <span>${heading} <small>${g.items.length} produit${g.items.length>1?"s":""}</small></span>
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button></h3>
          <button type="button" class="text-btn" data-share="${esc(g.id)}" title="Partager ce magasin" aria-label="Partager · ${esc(g.name)}">${shareIcon}Partager</button>
        </div>
        <ul class="basket-lines" id="group-${i}">${g.items.map(product).join("")}</ul>
      </section>`;
    }).join("");
    const home=p.home.length?`<details class="at-home">
      <summary>Déjà chez moi cette semaine · ${p.home.length}</summary>
      <ul>${p.home.map(r=>`<li><span>${esc(buyName(r))} · ${esc(qty(r,p))}</span><button type="button" data-week-restore="${r.index}" aria-label="Rétablir ${esc(r.label)}">Rétablir</button></li>`).join("")}</ul>
    </details>`:"";
    content.innerHTML=home+`<div class="basket-share"><div class="share-preview" hidden></div></div>`+
      (groups?homeHelp+groups:'<p class="week-done">Tous les ingrédients sont déjà chez vous.</p>');
    if(n) {
      footer.hidden=false;
      footer.innerHTML=`<div aria-live="polite"><b>${n} produit${n>1?"s":""} à acheter</b>
        ${p.priced?`<small>${p.priced<n?"Sous-total · "+p.priced+"/"+n:"Total"} · ${euro(p.cost)}</small>`:""}</div>
        <button type="button" class="primary share-all" data-share="all">${shareIcon}Partager la liste</button>`;
      bindSharing(dialog,p,esc);
    }
    content.querySelectorAll(".store-toggle").forEach(button=>{
      const key=button.closest(".week-store").querySelector("[data-share]").dataset.share;
      if(storeStates.has(key))button.setAttribute("aria-expanded",storeStates.get(key));
      button.onclick=()=>{
        const expanded=button.getAttribute("aria-expanded")!=="true";
        button.setAttribute("aria-expanded",expanded);
        storeStates.set(key,expanded);
      };
    });
    bindPhotos(content);
    bindChoices(content,p,revise);
    content.querySelectorAll("[data-week-owned],[data-week-restore]").forEach(b=>b.onclick=()=>{
      const row=p.rows[b.dataset.weekOwned??b.dataset.weekRestore];
      toggle(row.identity,b.hasAttribute("data-week-owned"));
    });
  }

  if(week) setupWeek({...week,esc,recipes,catalog,entry,bindArea,makePlan,renderList,settings:()=>({zone,preferred})});

  function line(r,p) {
    const original=quantity(r.value,r.unit,p.count,p.recipe.servings);
    const reference=r.product;
    const store=r.network && retailers({stores:r.network,brand:""})[0];
    const label=store ? shopBadge(store) : "";
    const amount=qty(r,p);
    const name=productName(r);
    const choice=r.alternatives.length>1;
    const options=choice?r.alternatives.map(a=>`<option value="${a.product.code}" ${a.product.code===reference.code?"selected":""}>${esc([a.product.name,a.product.brand||a.product.code,a.network,a.offer && euro(a.offer.price)+" / "+(a.offer.format||fmt(a.offer.pack)+" "+a.product.unit)].filter(Boolean).join(" · "))}</option>`).join(""):"";
    const heading=buyName(r);
    return `<li data-row="${r.index}">
      <div class="basket-main">
        ${thumbnail(r)}
        <div class="basket-text">
          <div class="basket-ingredient"><span>${esc(heading)}</span><b>${esc(amount)}</b></div>
          ${name?`<span class="basket-name">${esc(name)}</span>`:""}
          ${label||priced(r)?`<div class="basket-shop">${label}${priced(r)?`<b>${euro(packPrice(r))}</b>`:""}</div>`:""}
        </div>
      </div>
      ${controls(r)}
      <div class="basket-actions">
        ${reference||r.rule?.example?`<details class="basket-ref">
          <summary>${choice?"Détails et choix":"Détails"}</summary>
          <div class="ref-data">
            ${name?`<p class="mobile-reference">${esc(name)}</p>`:""}
            ${advice(r)}
            ${choice?`<label>Changer de produit<select data-change="${r.index}" aria-label="Produit pour ${esc(r.label)}">${options}</select></label>`:""}
            ${priced(r)?`<div class="purchase-price"><a href="https://prices.openfoodfacts.org/prices/${r.offer.source}" target="_blank" rel="noopener noreferrer">${Math.ceil(r.amount/r.offer.pack)} × ${esc(format(r))} · ${euro(r.offer.price)} le paquet</a>
                <small>${esc(p.db.shops[r.offer.id][3])} · ${esc(p.db.shops[r.offer.id][1])} ${esc(p.db.shops[r.offer.id][2])} · ${date(r.offer.date)}</small></div>`:""}
            ${r.macros?`<dl class="ref-nutrition">${weights.map(([k,label],i)=>`<div><dt>${label}</dt><dd>${fmt(r.macros[k],i?1:0)}${i?" g":""}</dd></div>`).join("")}</dl>`:""}
            ${original!==amount?`<small>Quantité dans la recette · ${esc(original)}${r.method==="dry"?" de riz cuit":r.rule?.dry?" · "+esc(r.label):""}</small>`:""}
            ${reference?`<small>Pour 100 ${reference.unit}${r.rule?.nutritionPrepared?" préparés":""} · ${dims(reference)}</small>
            ${reference.brand?`<small>Marque · ${esc(reference.brand)}</small>`:""}
            <small>Code-barres · ${esc(reference.code)}</small>`:""}
            ${r.rule?.barcode?`<small>Code-barres · ${esc(r.rule.barcode)}</small>`:""}
          </div>
        </details>`:""}
        <button type="button" class="have-it" title="Déjà chez moi" data-owned="${r.index}" aria-label="Déjà chez moi, retirer ${esc(heading)} des achats">
          ${checkIcon}<span>Déjà chez moi</span>
        </button>
      </div>
    </li>`;
  }
  function panel(p) {
    const n=p.pending.length;
    const stores=p.stores.map(s=>{
      const [,city,zip,name]=p.db.shops[s.id];
      return `<option value="${s.id}" ${s.id===preferred?"selected":""}>${esc(name)} · ${esc(zip)} · ${esc(city)} (${s.count}) · nº ${s.id}</option>`;
    }).join("");
    const original=p.rows.filter(r=>r.key!=="water"&&r.method!=="shared").length;
    const metrics=`<details class="basket-facts" ${p.complete&&!compact()?"open":""}>
       <summary>${compact()?"Comparer les apports":p.complete?(p.close?"Proche de l’objectif":"Comparer les apports"):"Apports calculés"} · ${p.matched}/${original} produits</summary>
       <table><thead><tr><th></th>${weights.map(([,label])=>`<th scope="col">${label}</th>`).join("")}</tr></thead>
       <tbody>${[["Recette",p.recipe,p.count],["Produits",p.totals,1]].map(([label,values,factor])=>`<tr><th scope="row">${label}</th>${weights.map(([k],i)=>`<td>${fmt(values[k]*factor,i?1:0)}${i?" g":""}</td>`).join("")}</tr>`).join("")}</tbody></table>
       <p>Les apports du repas incluent les ingrédients déjà chez vous. ${p.complete?"Le journal garde les valeurs de la recette.":"La ligne Produits additionne les références mesurables."}</p>
      </details>`;
    const already=p.home.length?`<details class="at-home">
      <summary>Déjà chez moi · ${p.home.length}</summary>
      <ul>${p.home.map(r=>`<li><span>${esc(buyName(r))} · ${esc(qty(r,p))}</span><button type="button" data-restore="${r.index}" aria-label="Rétablir ${esc(r.label)}">Rétablir</button></li>`).join("")}</ul>
      ${p.home.length>1?'<button type="button" class="basket-link" data-restore-all>Tout rétablir</button>':""}
    </details>`:"";
    const location=`<div class="basket-toolbar"><b>${esc(p.zone)}</b><button type="button" class="basket-link" data-edit>Modifier la zone</button></div>
      ${n && p.stores.length?`<select class="basket-store" aria-label="Magasin à privilégier"><option value="">Choix automatique</option>${stores}</select>`:""}
      ${p.sameStore>1?`<p class="basket-hint">${p.sameStore} produits chez ${esc(p.store.shop)} dans le même magasin</p>`:""}
      `;
    return `${compact()?`<details class="zone-settings"><summary>${esc(p.zone)} · Magasins</summary>${location}</details>`:location}
      ${metrics}
      ${already}
      <div class="basket-price"><b>À acheter · ${n}</b>${p.priced?`<span>${p.priced<n?"Sous-total":"Total"} · <b>${euro(p.cost)}</b></span>`:""}</div>
      ${p.priced?`<p class="basket-hint">${p.priced} prix relevé${p.priced>1?"s":""} pour ${n} ingrédient${n>1?"s":""}</p>`:""}
      ${n?sharingPanel(p,esc):'<p class="basket-complete">Vous avez tous les ingrédients de cette recette.</p>'}
      <div class="basket-status" role="status"></div>
      ${n?homeHelp:""}
      <ul class="basket-lines">${p.pending.map(r=>line(r,p)).join("")}</ul>
      <details class="basket-info"><summary>Calcul et sources</summary>
      <p>Les pièces et les cuillères ont un poids estimé. Les quantités sont ajustées dans la limite de 35 % pour rapprocher les apports. Pour le riz cuit, 100 g de riz sec donnent environ 270 g cuits. Pour les spaghettis, 100 g secs donnent environ 237 g cuits. Les quantités libres et le bain de friture sont exclus des apports.</p>
      <p>Un remplacement reste facultatif et s’applique aux courses de cette recette. Le journal conserve les apports de la recette. Si un ajustement impose un paquet supplémentaire, vous choisissez de l’acheter ou de rester dans la quantité déjà couverte.</p>
      <p>« Proche » signifie un écart de 10 % au maximum sur chacun des quatre apports estimés. Vérifiez les ingrédients, les unités et les allergènes avant achat.</p>
      <p>Produits France 2026 · Open Food Facts (ODbL). Photos des contributeurs (CC BY-SA 3.0). Prix au paquet, hors promotions, du 18 décembre 2025 au 17 décembre 2026 · <a target="_blank" rel="noopener noreferrer" href="https://prices.openfoodfacts.org/">Open Prices</a> (ODbL). Les prix sont indicatifs. Le regroupement privilégie les références du même magasin à prix unitaire comparable.</p></details>`;
  }
  function render(slot,editing=false) {
    const version=slot.version=(slot.version||0)+1;
    const id=slot.dataset.id;
    const count=Number(slot.dataset.amount);
    if(!id || count<=0){slot.replaceChildren();return;}
    const inDish=slot.id==="dish-basket";
    const wasOpen=slot.querySelector("details.basket")?.open??(inDish||!compact());
    slot.innerHTML=`<details class="basket" ${wasOpen||editing?"open":""}><summary><span class="full-heading">Produits du catalogue</span><span class="mobile-heading">Courses de la recette</span></summary><div class="basket-content">${editing||!zone?entry():'<p role="status">Recherche des produits…</p>'}</div></details>`;
    const container=slot.querySelector(".basket-content");
    const form=container.querySelector("form");
    if (form) {
      bindArea(form,editing,()=>render(slot));
      return;
    }
    Promise.all([catalog(),recipes()]).then(([db,all])=>{
      if(!slot.isConnected || slot.version!==version)return;
      const recipe=all.find(r=>r.id===id);
      const p=makePlan(db,recipe,count);
      container.innerHTML=panel(p);
      if(!inDish && p.pending.length)slot.querySelector(".mobile-heading").textContent="Courses · "+p.pending.length+" produit"+(p.pending.length>1?"s":"");
      bindPhotos(container);
      container.querySelector("[data-edit]").onclick=()=>render(slot,true);
      container.querySelectorAll("[data-owned],[data-restore],[data-restore-all]").forEach(button=>{
        button.onclick=()=>{
          const remove=button.hasAttribute("data-owned");
          const key=Number(button.dataset.owned??button.dataset.restore);
          const items=new Set(p.home.map(r=>r.index));
          if (remove) items.add(key);
          else if (button.hasAttribute("data-restore-all")) items.clear();
          else items.delete(key);
          if(items.size) owned[id]=[...items];
          else delete owned[id];
          const target=button.closest("li");
          const neighbor=target?.nextElementSibling||target?.previousElementSibling;
          const keep=neighbor?.dataset.row;
          const top=target?.getBoundingClientRect().top;
          save();
          refresh();
          requestAnimationFrame(()=>{
            const next=remove && keep ? slot.querySelector('[data-row="'+keep+'"]') : null;
            const anchor=next || slot.querySelector(".at-home > summary") || slot.querySelector(".share-all");
            if (!anchor) return;
            const list=slot.closest(".dish-scroll,#items");
            if (next && list && Number.isFinite(top)) list.scrollTop+=next.getBoundingClientRect().top-top;
            else anchor.scrollIntoView({block:"nearest"});
            (next?.querySelector("[data-owned]")||anchor).focus({preventScroll:true});
            const status=slot.querySelector(".basket-status");
            if(status) status.textContent=remove ? "Retiré de la liste de courses · "+p.rows[key].label : "Liste mise à jour.";
          });
        };
      });
      const selector=container.querySelector(".basket-store");
      if(selector) selector.onchange=()=>{preferred=selector.value;overrides={};save();refresh();};
      container.querySelectorAll("[data-change]").forEach(select=>{
        select.onchange=()=>{
          const index=select.dataset.change;
          (overrides[id]??={})[index]=select.value;
          const top=select.closest("li").getBoundingClientRect().top;
          save();refresh();
          requestAnimationFrame(()=>{
            const next=slot.querySelector('[data-row="'+index+'"]');
            if (!next)return;
            const list=slot.closest(".dish-scroll,#items");
            if(list)list.scrollTop+=next.getBoundingClientRect().top-top;
            next.querySelector("summary")?.focus({preventScroll:true});
          });
        };
      });
      bindChoices(container,p,null,slot);
      bindSharing(container,p,esc);
    }).catch(()=>{
      if(slot.version!==version)return;
      container.innerHTML='<p>Produits indisponibles. <button class="basket-link" type="button">Réessayer</button></p>';
      container.querySelector("button").onclick=()=>render(slot);
    });
  }
  return (slot,id,amount)=>{
    slot.dataset.id=id;slot.dataset.amount=amount||0;
    render(slot);
  };
}
