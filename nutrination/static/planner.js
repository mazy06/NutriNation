import {addRecipe, dateKey, formatAmount as fmt, isRecipe, meals, portion} from "./meals.js";
import {prepareRecipe, filterRecipes, duration, minutes} from "./recipes.js";
import {alternative, dailyTotals, menuBook, parseGoals} from "./menu-generator.js";
import {comparison, setupGenerator} from "./menu-view.js";

const weekday=new Intl.DateTimeFormat("fr-FR",{weekday:"long"});
const shortDay=new Intl.DateTimeFormat("fr-FR",{weekday:"short"});
const dayTitle=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long"});
const mealIds=Object.keys(meals);
const number=n=>String(n).replace(".",",");
const image=r=>`<img src="./recettes/${r.id}.webp" loading="lazy" decoding="async" alt="">`;
const allowed=day=>dateKey(day)>="1900-01-01" && dateKey(day)<="2100-12-31";
const entryKey=(day,meal,id)=>[dateKey(day),meal,id].join("/");

// Le planning écrit dans le journal. Préparer toutes les journées avant de
// les enregistrer évite d'appliquer seulement le début d'une répétition.
export function planChanges(days,readDay,meal,recipe,count,previous=null) {
  if(!mealIds.includes(meal) || !days.length || (previous && days.length!==1))return null;
  if(recipe && !portion(count))return null;
  if(!recipe && !previous)return null;
  const changes=[];
  for(const when of days){
    if(!allowed(when))return null;
    const before=readDay(when);
    const items=before[meal].map(item=>({...item}));
    const reset=[];
    if(previous){
      const index=items.findIndex(i=>isRecipe(i)&&i.code==="recette-"+previous);
      if(index===-1)return null;
      if(recipe?.id===previous)items[index].amount=portion(count);
      else {
        items.splice(index,1);
        reset.push(entryKey(when,meal,previous));
      }
    }
    if(recipe && recipe.id!==previous){
      if(!items.some(i=>i.code==="recette-"+recipe.id))reset.push(entryKey(when,meal,recipe.id));
      if(!addRecipe(items,recipe,portion(count)))return null;
    }
    changes.push({when,after:{...before,[meal]:items},reset});
  }
  return changes;
}

// Conserver les valeurs d'origine pour revenir en arrière en cas de quota local.
export function storeChanges(storage,prefix,changes,weekKey,nextState) {
  const values=changes.map(({when,after})=>[prefix+dateKey(when),after]);
  if(nextState)values.push([prefix+weekKey,nextState]);
  const written=[];
  try {
    for(const [key,value] of values) {
      const old=storage.getItem(key);
      storage.setItem(key,JSON.stringify(value));
      written.push([key,old]);
    }
    return true;
  } catch {
    for(const [key,old] of written.reverse()){
      try { if(old===null)storage.removeItem(key); else storage.setItem(key,old); } catch { /* Stockage désactivé. */ }
    }
    return false;
  }
}

export function createPlanner({dialog,esc,icon,readDay,saveChanges,showCourses,objectives=()=>null,defaults=()=>({})}) {
  const root=dialog.querySelector("#planner");
  if(!root)return null;
  const scroll=root.querySelector(".plan-scroll"), editor=root.querySelector(".plan-editor");
  const controls=root.querySelector(".plan-summary");
  const status=root.querySelector(".plan-status");
  let days,book,focusDay=0,all=[],lastBook,editing=null,restoreFocus,scrollTop=0;

  const generator=setupGenerator({root,dialog,esc,icon,readDay,saveChanges,objectives,defaults,
    getDays:()=>days,getBook:()=>book,getIndex:()=>focusDay});

  function selectDay(index) {
    focusDay=index;
    scroll.querySelectorAll("[data-day]").forEach(b=>b.setAttribute("aria-pressed",Number(b.dataset.day)===index));
    scroll.querySelectorAll("tbody tr").forEach((row,i)=>row.classList.toggle("chosen-day",i===index));
    scroll.scrollTop=0;
  }
  function show(next,recipes,index) {
    days=next;
    book=recipes;
    if(lastBook!==book){
      all=[...book.values()].map(prepareRecipe);
      lastBook=book;
    }
    if(index!=null)focusDay=index;
    if(!allowed(days[focusDay]))focusDay=days.findIndex(allowed);
    generator.refresh();
    const data=days.map(readDay);
    const today=dateKey(new Date());
    const week=days.map((when,i)=>{
      const filled=mealIds.filter(m=>data[i][m].some(isRecipe)).length;
      return `<button type="button" data-day="${i}" aria-pressed="${i===focusDay}" ${allowed(when)?"":"disabled"}
        aria-label="${dayTitle.format(when)}, ${filled} repas" class="${filled?"planned":""}">
        <span>${shortDay.format(when).replace(".","")}</span><b>${when.getDate()}</b></button>`;
    }).join("");
    const cell=(when,i,meal)=>{
      const name=meals[meal][0];
      const items=data[i][meal].filter(r=>isRecipe(r)&&book.has(r.code.slice(8)));
      const title=dayTitle.format(when)+" · "+name;
      const dishes=items.map(item=>{
        const r=book.get(item.code.slice(8));
        return `<button class="planned-dish" type="button" data-edit-plan="${r.id}" aria-label="Modifier ${esc(r.name)}, ${title}">
          ${image(r)}<span>${esc(r.name)}<small>${fmt(item.amount,2)} portion${item.amount>=2?"s":""}</small></span>${icon("edit")}</button>`;
      }).join("");
      return `<td data-when="${i}" data-slot="${meal}"><div class="plan-slot">
        <span class="slot-title">${icon(meals[meal][2])}${name}</span>
        ${dishes}
        <button type="button" class="plan-add" aria-label="Ajouter une recette, ${title}" title="Ajouter une recette">${icon("plus")}<span>Ajouter</span></button>
      </div></td>`;
    };
    scroll.innerHTML=`<div class="plan-days" role="group" aria-label="Jour du planning">${week}</div>
      <table class="plan-grid" aria-label="Recettes par jour et par repas">
        <thead><tr><th scope="col">Jour</th>${mealIds.map(m=>`<th scope="col">${icon(meals[m][2])}${meals[m][0]}</th>`).join("")}</tr></thead>
        <tbody>${days.map((when,i)=>`<tr class="${i===focusDay?"chosen-day":""} ${today===dateKey(when)?"is-today":""}">
          <th scope="row"><span>${weekday.format(when)}</span> ${when.getDate()}</th>
          ${mealIds.map(m=>allowed(when)?cell(when,i,m):"<td></td>").join("")}
        </tr>`).join("")}</tbody>
      </table>`;
    const filled=data.reduce((sum,day)=>sum+mealIds.filter(m=>day[m].some(isRecipe)).length,0);
    controls.querySelector("b").textContent=filled ? filled+" repas prévu"+(filled>1?"s":"") : "Votre semaine";
    status.textContent="";
    scroll.scrollTop=0;
  }
  function updateCount(count) {
    controls.querySelector("small").textContent=count==null?"Les recettes sont enregistrées dans le journal.":
      count ? count+" produit"+(count>1?"s":"")+" à acheter" : "Tous les produits sont déjà chez vous.";
  }
  controls.querySelector("button").onclick=showCourses;
  scroll.onclick=e=>{
    const button=e.target.closest("button");
    if(!button)return;
    if(button.hasAttribute("data-day")){selectDay(Number(button.dataset.day));return;}
    const cell=button.closest("[data-slot]");
    if(!cell)return;
    const index=Number(cell.dataset.when);
    const meal=cell.dataset.slot;
    const id=button.dataset.editPlan;
    const item=id && readDay(days[index])[meal].find(r=>r.code==="recette-"+id);
    scrollTop=scroll.scrollTop;
    focusDay=index;
    restoreFocus={index,meal,id};
    editing={index,meal,id,recipe:book.get(id),amount:item?.amount||1,repeat:new Set([index]),query:""};
    dialog.classList.add("picking");
    editor.hidden=false;
    if(id)showChoice(); else search();
  };

  function back(){
    dialog.classList.remove("picking");
    editor.hidden=true;
    editor.replaceChildren();
    editing=null;
    const {index,meal,id}=restoreFocus;
    const slot=scroll.querySelector(`[data-when="${index}"][data-slot="${meal}"]`);
    selectDay(index);
    scroll.scrollTop=scrollTop;
    (slot.querySelector(`[data-edit-plan="${id}"]`)||slot.querySelector(".plan-add")).focus({preventScroll:true});
  }
  function heading(){
    const {index,meal}=editing;
    return `<div class="choice-head"><button type="button" data-cancel-plan aria-label="Retour au planning">${icon("left")}</button>
      <h3 id="choice-title" tabindex="-1">${meals[meal][0]}<small>${dayTitle.format(days[index]).replace(/^./,c=>c.toUpperCase())}</small></h3>
      <button type="button" data-cancel-plan aria-label="Annuler">${icon("x")}</button></div>`;
  }
  function search(){
    const state=editing;
    const category={breakfast:"Petit déjeuner",snack:"En-cas"}[state.meal];
    const sorted=all.slice().sort((a,b)=>(b.category===category)-(a.category===category));
    editor.innerHTML=heading()+`<label class="choice-search">${icon("search")}<input type="search" id="plan-search" maxlength="100"
      aria-label="Rechercher une recette" placeholder="Recette, ingrédient ou pays" autocomplete="off"></label>
      <div class="choice-results" role="group" aria-label="Recettes disponibles"></div>`;
    const input=editor.querySelector("input");
    const results=editor.querySelector(".choice-results");
    const draw=()=>{
      state.query=input.value;
      const matches=filterRecipes(sorted,state.query,{},"selection");
      results.innerHTML=matches.length?matches.map(r=>`<button type="button" data-choice="${r.id}">${image(r)}
          <span>${esc(r.name)}<small>${duration(minutes(r))} · ${fmt(r.protein)} g de protéines · ${fmt(r.kcal,0)} kcal</small></span>
          ${icon("right")}</button>`).join(""):'<p role="status">Aucune recette trouvée. Essayez un autre ingrédient.</p>';
      results.scrollTop=0;
    };
    input.value=state.query;
    input.oninput=draw;
    draw();
    if(matchMedia("(pointer:fine)").matches)input.focus();else editor.querySelector("h3").focus();
  }
  function showChoice(){
    const {id,recipe:r,amount,index,repeat}=editing;
    const goals=parseGoals(objectives()?.goals);
    editor.innerHTML=heading()+`<form id="plan-form">
      <div class="choice-main">
        <div class="chosen-recipe">${image(r)}<div><h4>${esc(r.name)}</h4><button type="button" class="basket-link" data-replace>Changer de recette</button>
          ${id&&goals?`<button type="button" class="outline" data-suggest>Autre suggestion</button>`:""}</div></div>
        <div class="choice-amount">
          <label for="plan-amount">Portions par repas</label>
          <div class="stepper">
            <button type="button" data-delta="-0.5" aria-label="Retirer une demi-portion">−</button>
            <input id="plan-amount" value="${number(amount)}" inputmode="decimal" maxlength="8" autocomplete="off" required>
            <button type="button" data-delta="0.5" aria-label="Ajouter une demi-portion">+</button>
          </div>
        </div>
        <p class="plan-nutrition" aria-live="polite"></p>
        ${id?"":`<fieldset class="repeat-days"><legend>Jours de la semaine</legend>
          <div class="plan-days">${days.map((d,i)=>`<button type="button" data-repeat="${i}" aria-pressed="${repeat.has(i)}"
            aria-label="${dayTitle.format(d)}" ${i===index||!allowed(d)?"disabled":""}>
            <span>${shortDay.format(d).replace(".","")}</span><b>${d.getDate()}</b></button>`).join("")}</div></fieldset>`}
        ${id&&goals?`<div class="plan-comparison" aria-live="polite"></div>`:""}
        <p class="existing-portion" hidden></p>
        <p class="choice-error" role="alert"></p>
      </div>
      <div class="choice-actions">${id?`<button class="plan-remove" data-remove-plan type="button">${icon("trash")}Retirer</button>`:""}
        <button type="submit" class="primary">${id?"Enregistrer":"Ajouter au planning"}</button></div>
    </form>`;
    editor.querySelector("form").onsubmit=e=>{e.preventDefault();apply(false);};
    editor.querySelector("#plan-amount").oninput=preview;
    preview();
    editor.querySelector("h3").focus();
  }
  function preview(){
    const input=editor.querySelector("#plan-amount");
    const n=portion(input.value);
    const {recipe:r,repeat}=editing;
    const submit=editor.querySelector("[type=submit]");
    submit.disabled=!n;
    input.setAttribute("aria-invalid",!n);
    editor.querySelector(".choice-error").textContent=n?"":"Indiquez de 0,01 à 10 000 portions, avec deux décimales au maximum.";
    editor.querySelector(".plan-nutrition").textContent=n?fmt(r.kcal*n,0)+" kcal · "+fmt(r.protein*n)+" g de protéines par repas":"";
    if(!editing.id)submit.textContent=repeat.size>1?"Ajouter à "+repeat.size+" repas":"Ajouter au planning";
    const already=[...repeat].filter(i=>readDay(days[i])[editing.meal].some(item=>item.code==="recette-"+r.id));
    const note=editor.querySelector(".existing-portion");
    note.hidden=!already.length||r.id===editing.id;
    if(!note.hidden)note.textContent="Les portions s’ajouteront à celles déjà prévues pour "+already.map(i=>shortDay.format(days[i])+" "+days[i].getDate()).join(", ")+".";
    const projected=editor.querySelector(".plan-comparison");
    if(projected){
      const change=n&&planChanges([days[editing.index]],readDay,editing.meal,r,n,editing.id);
      projected.innerHTML=change?'<p>Journée estimée / objectifs</p>'+comparison(dailyTotals(change[0].after),parseGoals(objectives().goals)):"";
    }
    if(n)editing.amount=n;
    editor.querySelector('[data-delta="-0.5"]').disabled=!n||n<=.5;
    editor.querySelector('[data-delta="0.5"]').disabled=!n||n>9999.5;
  }
  function suggest(){
    const {index,meal,id,recipe,prior=[]}=editing;
    const current=readDay(days[index]);
    const base={...current,[meal]:current[meal].filter(i=>i.code!=="recette-"+id)};
    const used=new Set(days.flatMap(d=>Object.values(readDay(d)).flat().filter(isRecipe).map(i=>i.code.slice(8))));
    const next=alternative(menuBook(book,objectives()),meal,base,parseGoals(objectives().goals),used,[id,recipe.id],prior);
    if(!next){
      editor.querySelector(".choice-error").textContent="Aucune autre recette disponible pour ce repas.";
      return;
    }
    editing.prior=[...prior,recipe.id];
    editing.recipe=next.recipe;
    editing.amount=next.count;
    showChoice();
    editor.querySelector("[data-suggest]").focus({preventScroll:true});
  }
  function apply(remove){
    if(!remove && !portion(editor.querySelector("#plan-amount").value))return;
    const {id,recipe,meal,repeat,amount}=editing;
    const chosen=[...repeat].map(i=>days[i]);
    const changes=planChanges(chosen,readDay,meal,remove?null:recipe,amount,id);
    const error=editor.querySelector(".choice-error");
    if(!changes){error.textContent="Vérifiez les portions. Le maximum est de 10 000 par repas.";return;}
    if(!saveChanges(changes)){
      error.textContent="Enregistrement impossible sur cet appareil. Vérifiez le stockage du navigateur.";
      return;
    }
    if(!remove)restoreFocus.id=recipe.id;
    back();
    status.textContent=remove?"Recette retirée du journal.":recipe.name+" · "+chosen.length+" repas mis à jour.";
  }
  editor.onclick=e=>{
    const b=e.target.closest("button");
    if(!b || !editing)return;
    if(b.hasAttribute("data-cancel-plan"))back();
    else if(b.hasAttribute("data-suggest"))suggest();
    else if(b.hasAttribute("data-replace"))search();
    else if(b.hasAttribute("data-choice")){
      editing.recipe=book.get(b.dataset.choice);
      showChoice();
    } else if(b.hasAttribute("data-delta")){
      editor.querySelector("#plan-amount").value=number(+(editing.amount+Number(b.dataset.delta)).toFixed(2));
      preview();
    } else if(b.hasAttribute("data-repeat")){
      const i=Number(b.dataset.repeat);
      if(editing.repeat.has(i))editing.repeat.delete(i);else editing.repeat.add(i);
      b.setAttribute("aria-pressed",editing.repeat.has(i));
      preview();
    } else if(b.hasAttribute("data-remove-plan"))apply(true);
  };
  dialog.addEventListener("cancel",e=>{if(editing){e.preventDefault();back();}});
  return {show,updateCount,reset:()=>{if(editing)back();generator.close();}};
}
