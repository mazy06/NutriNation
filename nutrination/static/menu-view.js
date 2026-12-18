import {formatAmount as fmt, meals, nutrients, totals} from "./meals.js";
import {menuBook, buildMenu, dailyTotals, menuChanges, menuDay, parseGoals, slots, swapSuggestion} from "./menu-generator.js";

const fields=Object.keys(nutrients);
const unit=key=>key==="kcal"?"kcal":"g";
const dayLabel=new Intl.DateTimeFormat("fr-FR",{weekday:"long",day:"numeric",month:"long"});
const shortDay=new Intl.DateTimeFormat("fr-FR",{weekday:"short"});
const portions=n=>fmt(n,2)+" portion"+(n>=2?"s":"");

export function comparison(values,goals){
  return `<dl class="menu-values">${fields.map(k=>{
    const goal=goals[k];
    const off=goal!=null && Math.abs(values[k]-goal)>goal*.05;
    return `<div class="${off?"off-target":""}"><dt>${nutrients[k]}</dt>
      <dd>${off?`<span class="sr">Écart supérieur à 5 % · </span>`:""}${fmt(values[k],k==="kcal"?0:1)} <span>${unit(k)}</span>
        ${goal==null?"":`<small><span class="sr">Objectif </span>/ ${fmt(goal,2)} ${unit(k)}</small>`}</dd></div>`;
  }).join("")}</dl>`;
}

export function setupGenerator({root,dialog,esc,icon,readDay,saveChanges,objectives,defaults,getDays,getBook,getIndex}){
  root.insertAdjacentHTML("afterbegin",`<div class="plan-tools">
    <button id="generate-menu" type="button" class="outline">${icon("sliders")}Générer la semaine</button>
    <button id="menu-report" type="button" class="text-btn" hidden>${icon("chart")}Mes apports</button></div>`);
  const generate=root.querySelector("#generate-menu"),report=root.querySelector("#menu-report");
  const panel=document.createElement("section");
  panel.className="menu-editor";
  panel.setAttribute("aria-labelledby","menu-title");
  panel.hidden=true;
  root.append(panel);
  const find=s=>panel.querySelector(s);
  let profile,week,index,review,replace,history,average,stale;
  const refresh=()=>{report.hidden=!parseGoals(objectives()?.goals);};
  function close(){
    if(panel.hidden)return;
    panel.hidden=true;
    panel.replaceChildren();
    week=null;
    dialog.classList.remove("picking","generating");
    (review?report:generate).focus({preventScroll:true});
  }
  function open(saved){
    review=saved;
    average=replace=stale=false;
    const stored=objectives()||defaults();
    const selected=slots.filter(k=>Array.isArray(stored?.selected)&&stored.selected.includes(k));
    profile={goals:parseGoals(stored?.goals)||{},selected:selected.length?selected:slots,quick:stored?.quick===true};
    index=getIndex();
    dialog.classList.add("picking","generating");
    panel.hidden=false;
    if(review){
      week=getDays().map(when=>({when,fixed:readDay(when),picks:{}}));
      preview();
    }else form();
  }
  function head(title,back=false){
    return `<div class="choice-head">
      <button type="button" ${back?"data-goals":"data-close-menu"} aria-label="${back?"Modifier les objectifs":"Retour au planning"}">${icon("left")}</button>
      <h3 id="menu-title" tabindex="-1">${title}<small>${esc(dialog.querySelector("#week-range").textContent)}</small></h3>
      <button type="button" data-close-menu aria-label="Fermer et revenir au planning">${icon("x")}</button></div>`;
  }
  function form(){
    const occupied=getDays().some(d=>Object.values(readDay(d)).some(items=>items.length));
    panel.innerHTML=head("Générer la semaine")+`<form id="goals-form" novalidate>
      <div class="choice-main">
        <fieldset><legend>Objectifs par jour</legend>
          <p>Les calories sont obligatoires. Laissez vides les macros que vous ne suivez pas.</p>
          <div class="goal-fields">${fields.map(k=>`<label>${k==="kcal"?"Calories":nutrients[k]}
            <span><input name="${k}" inputmode="decimal" maxlength="8" ${k==="kcal"?"required":""}
              value="${String(profile.goals[k]??"").replace(".",",")}" autocomplete="off"><span>${unit(k)}</span></span></label>`).join("")}</div>
          <p class="goal-hint" hidden></p>
        </fieldset>
        <fieldset><legend>Repas à prévoir</legend>
          <div class="goal-slots">${slots.map(k=>`<label><input type="checkbox" name="meal" value="${k}" ${profile.selected.includes(k)?"checked":""}>${meals[k][0]}</label>`).join("")}</div>
          <label class="goal-quick"><input type="checkbox" name="quick" ${profile.quick?"checked":""}>Recettes faciles en 30 min maximum</label>
        </fieldset>
        ${occupied?`<div class="goal-existing"><label><input type="checkbox" name="replace" ${replace?"checked":""}>Remplacer les recettes déjà prévues</label>
          <p>Par défaut, seuls les repas vides sont complétés. Les aliments saisis séparément sont toujours conservés et comptés.</p></div>`:""}
        <p class="choice-error" role="alert"></p>
      </div>
      <div class="choice-actions"><button type="submit" class="primary">Voir la proposition ${icon("right")}</button></div>
    </form>`;
    const inputs=find("form");
    const values=()=>parseGoals(Object.fromEntries(new FormData(inputs)));
    const hint=find(".goal-hint");
    inputs.oninput=()=>{
      const goals=values();
      const energy=goals && 4*(goals.protein+goals.carbs)+9*goals.fat;
      hint.hidden=!goals||!Number.isFinite(energy)||Math.abs(energy-goals.kcal)<=.05*goals.kcal;
      if(!hint.hidden)hint.textContent="Ces macros représentent environ "+fmt(energy,0)+" kcal. La proposition privilégiera votre objectif calorique.";
      find(".choice-error").textContent="";
    };
    inputs.oninput();
    inputs.onsubmit=e=>{
      e.preventDefault();
      const goals=values(),data=new FormData(inputs);
      const selected=data.getAll("meal");
      if(!goals)return error("Saisissez un nombre de calories supérieur à zéro. Les macros doivent être positives ou nulles, avec deux décimales au maximum.");
      if(!selected.length)return error("Sélectionnez au moins un repas.");
      profile={goals,selected,quick:data.has("quick")};
      replace=data.has("replace");
      propose();
    };
    find("h3").focus();
  }
  function error(message){
    const target=find(".choice-error");
    target.textContent=message;
    target.scrollIntoView({block:"nearest"});
  }
  function propose(){
    const candidate=buildMenu(getDays(),readDay,menuBook(getBook(),profile),profile.goals,profile.selected,replace,Math.random,week||[]);
    if(!candidate.some(d=>Object.keys(d.picks).length)){
      error(candidate.some(d=>d.skipped)?"Les portions minimales dépassent les calories restantes. Vérifiez vos objectifs ou sélectionnez moins de repas.":
        "Ces repas sont déjà remplis. Choisissez d’autres repas ou autorisez le remplacement des recettes.");
      return;
    }
    history=new Map();
    week=candidate;
    average=false;
    if(!Object.keys(week[index].picks).length)index=week.findIndex(d=>Object.keys(d.picks).length);
    preview();
  }
  function preview(){
    const count=week.reduce((n,d)=>n+Object.keys(d.picks).length,0);
    const skipped=week.filter(d=>d.skipped).map(d=>shortDay.format(d.when)+" "+d.when.getDate());
    panel.innerHTML=head(review?"Mes apports":"Ma semaine",!review)+`<div class="choice-main menu-preview">
      <div class="plan-days" role="group" aria-label="Jour à consulter">
        ${week.map(({when,picks},i)=>`<button type="button" data-menu-day="${i}" aria-label="${dayLabel.format(when)}"
          class="${Object.keys(picks).length?"planned":""}"><span>${shortDay.format(when).replace(".","")}</span><b>${when.getDate()}</b></button>`).join("")}
      </div>
      <div class="menu-heading"><h4></h4><button type="button" data-average class="basket-link"></button></div>
      <div class="menu-stats" aria-live="polite"></div><div class="menu-meals"></div>
      ${skipped.length?`<p class="menu-note">Calories restantes insuffisantes pour les portions minimales. Journées inchangées · ${skipped.join(", ")}.</p>`:""}
      <p class="choice-error" role="alert"></p>
    </div>
    <div class="choice-actions">${review?`<button class="primary" data-close-menu>Retour au planning</button>`:
      `<button type="button" class="text-btn" data-regenerate>Autre proposition</button>
      <button type="button" class="primary" data-confirm-menu>Enregistrer ${count} repas</button>`}</div>`;
    draw();
    find("h3").focus();
  }
  function draw(){
    const row=week[index],day=menuDay(row);
    panel.querySelectorAll("[data-menu-day]").forEach(b=>b.setAttribute("aria-pressed",!average&&+b.dataset.menuDay===index));
    find(".menu-heading h4").textContent=average?"Moyenne par jour":dayLabel.format(row.when);
    find("[data-average]").textContent=average?"Voir le jour":"Moyenne sur 7 jours";
    const values=average?totals(week.flatMap(d=>Object.values(menuDay(d)).flat())):dailyTotals(day);
    if(average)for(const k of fields)values[k]/=week.length;
    find(".menu-stats").innerHTML=comparison(values,profile.goals)+`<p>${average?"Les jours vides comptent dans la moyenne. ":""}Apports estimés / objectifs.</p>`;
    if(find(".off-target"))find(".menu-stats p").textContent+=" En bordeaux, écart supérieur à 5 %.";
    find(".menu-meals").innerHTML=average?week.map((d,i)=>{
      const total=dailyTotals(menuDay(d));
      return `<button class="menu-day-row" type="button" data-detail="${i}">${dayLabel.format(d.when)}<span>${fmt(total.kcal,0)} kcal</span>${icon("right")}</button>`;
    }).join(""):slots.map(k=>{
      const pick=row.picks[k],kept=row.fixed[k];
      if(!day[k].length)return "";
      const recipe=pick?.recipe;
      const previous=!review&&history.get(index+k)?.length;
      return `<div class="menu-dish">
        <div><h5>${meals[k][0]}</h5>
          ${pick?`<div class="menu-pick"><img src="./recettes/${recipe.id}.webp" alt="">
            <div>${esc(recipe.name)}<small>${portions(pick.count)} · ${fmt(recipe.kcal*pick.count,0)} kcal</small></div></div>`:""}
          ${kept.map(item=>`<div class="menu-kept">${esc(item.name)}<small>${item.unit==="portion"?portions(item.amount):fmt(item.amount,2)+" "+esc(item.unit)} · ${fmt(totals([item]).kcal,0)} kcal${review?"":" · Conservé"}</small></div>`).join("")}
        </div>
        ${pick?`<div class="swap-actions"><button type="button" class="basket-link" data-swap="${k}" aria-label="Remplacer ${esc(recipe.name)}">Remplacer</button>
          ${previous?`<button type="button" data-undo-swap="${k}">Annuler</button>`:""}</div>`:""}
      </div>`;
    }).join("")||'<p class="menu-note">Aucun repas prévu ce jour.</p>';
  }
  function swap(meal,undo){
    const key=index+meal, prior=history.get(key)||[];
    const picks=week[index].picks;
    if(undo)picks[meal]=prior.pop();
    else {
      const next=swapSuggestion(week,index,meal,menuBook(getBook(),profile),profile.goals,prior.map(p=>p.recipe.id));
      if(!next)return error("Aucune autre recette disponible pour ce repas.");
      prior.push(picks[meal]);
      picks[meal]=next;
    }
    history.set(key,prior);
    draw();
    find(`[data-swap="${meal}"]`).focus({preventScroll:true});
  }
  function confirm(){
    if(stale||week.some(row=>JSON.stringify(row.original)!==JSON.stringify(readDay(row.when)))){
      return error("Le journal a changé. Rechargez la page pour tenir compte des modifications.");
    }
    if(!saveChanges(menuChanges(week),profile))return error("Enregistrement impossible. Vérifiez le stockage du navigateur.");
    close();
    root.querySelector(".plan-status").textContent="Planning enregistré. Les courses de la semaine ont été actualisées.";
  }
  panel.onclick=e=>{
    const button=e.target.closest("button");
    if(!button)return;
    const data=button.dataset;
    if("closeMenu" in data)close();
    else if("goals" in data)form();
    else if("regenerate" in data)propose();
    else if("confirmMenu" in data)confirm();
    else if("swap" in data)swap(data.swap,false);
    else if("undoSwap" in data)swap(data.undoSwap,true);
    else if("average" in data){average=!average;draw();}
    else if("menuDay" in data||"detail" in data){
      index=Number(data.menuDay??data.detail);
      average=false;
      draw();
      if("detail" in data)find(`[data-menu-day="${index}"]`).focus();
      find(".choice-main").scrollTop=0;
    }
  };
  window.addEventListener("storage",e=>{
    if(!panel.hidden&&(!e.key||/nutrination\..*(?:courses\.)?\d{4}-\d\d-\d\d$/.test(e.key)))stale=true;
  });
  generate.onclick=()=>open(false);
  report.onclick=()=>open(true);
  dialog.addEventListener("cancel",e=>{if(!panel.hidden){e.preventDefault();close();}});
  return {refresh,close};
}
