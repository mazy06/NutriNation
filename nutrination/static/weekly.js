import {createPlanner} from "./planner.js";
import {dateKey, formatAmount as fmt, isRecipe, meals, portion} from "./meals.js";
import {normalize, packageChoice, purchases} from "./basket.js";
import {quantity} from "./recipes.js";

const dates=new Intl.DateTimeFormat("fr-FR",{day:"numeric",month:"long",year:"numeric"});
const shortDay=new Intl.DateTimeFormat("fr-FR",{weekday:"short",day:"numeric"});

// Midi local et jours civils pour traverser les changements d’heure et d’année.
export function weekDays(day,offset=0) {
  const monday=day.getDate()-(day.getDay()+6)%7+7*offset;
  return Array.from({length:7},(_,i)=>new Date(day.getFullYear(),day.getMonth(),monday+i,12));
}

export function weekEntries(days,readDay,book,state) {
  const rows=[];
  const excluded=new Set(Array.isArray(state.excluded)?state.excluded:[]);
  for (const day of days) {
    for (const [meal,items] of Object.entries(readDay(day))) {
      for (const item of items) {
        if (!isRecipe(item)) continue;
        const recipe=book.get(item.code.slice(8));
        if (!recipe) continue;
        const key=[dateKey(day),meal,recipe.id].join("/");
        rows.push({key,recipe,count:item.amount,included:!excluded.has(key),
          source:shortDay.format(day)+" · "+meals[meal][0]});
      }
    }
  }
  for(const [id,count] of Object.entries(state.extra||{})){
    const recipe=book.get(id);
    if(recipe && portion(count)) rows.push({recipe,count:portion(count),key:"extra/"+id,included:true});
  }
  return rows;
}

// Les fiches sans code-barres gardent leur unité de cuisine. On ne déduit
// jamais une masse d'un volume ni un poids d'une quantité libre.
function measure(row,plan) {
  if(row.amount>0) return {unit:row.product.unit,value:row.package?.target??row.amount};
  const {value,unit}=row;
  const scale=unit==="kg"||unit==="l"?1000:1;
  return {unit:unit==="kg"?"g":unit==="l"?"ml":unit,
    value:value==null?null:value*plan.count*scale/plan.recipe.servings};
}

export function weeklyQuantity(row) {
  const measures=row.measures.slice().sort((a,b)=>(a.value==null)-(b.value==null));
  return measures.map(({value,unit},i)=>{
    if(i && value==null)return "selon le goût";
    const text=quantity(value,unit,1,1);
    return unit==="piece" && value!=null ? text+(value>=2?" pièces":" pièce") : text;
  }).join(" + ");
}

// On part des achats réels de chaque recette, après ajustements et retraits.
// Si la même référence a été proposée à plusieurs endroits, on n'achète
// le cumul qu'une fois, en privilégiant le magasin choisi puis le coût total.
export function combineWeek(db,plans,label,preferred="",hidden=[],extraPacks=[]) {
  const merged=new Map();
  for(const plan of plans) for(const row of plan.pending) {
    const {unit,value}=measure(row,plan);
    const key=row.product ? "code/"+row.product.code+"/"+row.product.unit :
      "ingredient/"+row.key+"/"+normalize(row.label)+"/"+unit;
    let item=merged.get(key);
    if(!item) {
      item={key:row.key,identity:key,label:row.label,method:row.method,product:row.product,
        title:row.title,rule:row.rule,decision:row.decision,brine:0,pack:row.pack,
        network:row.network,measures:[],sources:[],amount:0,originalAmount:0,offers:[]};
      merged.set(key,item);
    }
    const metric=item.measures.find(m=>m.unit===unit);
    if(!metric) item.measures.push({unit,value});
    else if(value!=null) metric.value+=value;
    // Une hausse expressément acceptée dans une fiche est déjà autorisée.
    const original=row.package?.allowExtra ? row.amount : row.originalAmount??row.amount;
    item.sources.push({name:plan.recipe.name,source:plan.source,measures:[{unit,value}],original});
    item.brine+=row.brine||0;
    item.slices=(item.slices||0)+(row.slices||0);
    item.originalAmount+=original||0;
    if(row.brine) {item.title=row.title;item.rule=row.rule;}
    if(row.method==="converted") {item.title=row.title;item.rule=row.rule;item.decision=row.decision;}
    if(row.amount) item.amount+=Math.round(value*1000);
    if(row.offer) item.offers.push(row.offer);
    if(!item.network) item.network=row.network;
  }
  const rows=[...merged.values()];
  for(const item of rows) {
    item.amount/=1000;
    for(const m of item.measures) if(m.value!=null) m.value=Number(m.value.toPrecision(14));
    const allowExtra=extraPacks.includes(item.identity);
    const spend=o=>{
      const choice=packageChoice(item.originalAmount,item.amount,o.pack,allowExtra);
      return Math.ceil((choice?.amount??item.amount)/o.pack)*o.price;
    };
    item.offer=item.offers.sort((a,b)=>(b.id===preferred)-(a.id===preferred)||
      spend(a)-spend(b)||b.date.localeCompare(a.date))[0];
    if(item.offer) item.network=item.offer.shop;
    item.pack=item.offer?.pack||item.pack;
    item.package=packageChoice(item.originalAmount,item.amount,item.pack,allowExtra);
    // Plusieurs ajustements modestes peuvent à eux seuls déclencher un paquet.
    // Ne répartir la réduction que sur les hausses non demandées par l’utilisateur.
    if(item.package && !item.package.allowExtra) {
      let surplus=Math.round((item.amount-item.package.amount)*1000);
      for(const src of item.sources) {
        const metric=src.measures[0];
        const delta=Math.min(surplus,Math.max(0,Math.round((metric.value-src.original)*1000)));
        metric.value=(Math.round(metric.value*1000)-delta)/1000;
        surplus-=delta;
        if(!surplus)break;
      }
      item.amount=item.measures[0].value=item.package.amount;
    }
    delete item.offers;
  }
  const skip=new Set(hidden);
  return purchases({db,weekLabel:label,rows},rows.flatMap((r,i)=>skip.has(r.identity)?[i]:[]));
}

export function setupWeek({getDate,readDay,writeDays,load,save,esc,icon,recipes,catalog,settings,makePlan,entry,bindArea,renderList}) {
  const dialog=document.getElementById("week-dialog");
  if(!dialog)return;
  const find=s=>dialog.querySelector(s);
  const editor=find(".week-editor"),content=find(".week-content"),footer=find(".week-footer");
  const picker=find("#week-recipe"), manager=find(".week-manager");
  const locationBox=find(".week-area");
  let days,storageKey,state,rows,book,db,label,version=0;
  const plans=new Map(),storeStates=new Map();

  let mode="courses",lastJournalDay,initialIndex;
  const planner=createPlanner({dialog,esc,icon,readDay,
    objectives:()=>state?.objectives,defaults:()=>load("planning.objectifs",{}),
    showCourses(){
      view("courses");
      find('[data-week-view="courses"]').focus();
    },saveChanges(changes,profile){
      const reset=new Set(changes.flatMap(c=>c.reset));
      const excluded=Array.isArray(state.excluded)?state.excluded:[];
      const next={...state,excluded:excluded.filter(k=>!reset.has(k))};
      if(profile)next.objectives=profile;
      const saveState=profile||next.excluded.length!==excluded.length;
      if(!writeDays(changes,storageKey,saveState?next:null))return false;
      if(profile)save("planning.objectifs",profile);
      state=next;
      showEditor();
      manager.open=!matchMedia("(max-width:710px)").matches && rows.length<4;
      return true;
    }
  });
  function view(next){
    mode=planner?next:"courses";
    dialog.dataset.mode=mode;
    find("#week-title").textContent=mode==="planning"?"Planning de la semaine":"Courses de la semaine";
    dialog.querySelectorAll("[data-week-view]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.weekView===mode));
    if(planner)find("#planner").hidden=mode!=="planning"||!find(".week-loading").hidden;
    if(mode==="courses")find(".week-scroll").scrollTop=0;
  }
  dialog.querySelectorAll("[data-week-view]").forEach(b=>b.onclick=()=>view(b.dataset.weekView));

  function updateList() {
    content.replaceChildren();
    footer.replaceChildren();
    footer.hidden=true;
    const {zone,preferred}=settings();
    const selected=rows.filter(r=>r.included);
    const count=selected.length;
    find("#week-count").textContent=count ? count+" recette"+(count>1?"s":"")+" retenue"+(count>1?"s":"") : "Mes recettes";
    if(!count || !zone || !db){
      planner?.updateCount(null);
      if(count && zone && !db) {
        content.innerHTML='<p role="status">Le catalogue des courses n’a pas pu être chargé. <button class="basket-link" type="button">Réessayer</button></p>';
        content.querySelector("button").onclick=()=>open("courses");
      }
      return;
    }
    const items=selected.map(({recipe,count,source})=>{
      const key=recipe.id+"/"+count;
      if(!plans.has(key)) plans.set(key,makePlan(db,recipe,count));
      return {...plans.get(key),source:source||"Courses uniquement"};
    });
    const combined=combineWeek(db,items,label,preferred,state.home,state.extraPacks);
    planner?.updateCount(combined.pending.length);
    renderList({dialog,content,footer,combined,storeStates,
      revise:(row,change)=>{
        if(change==="pack"){
          const extra=new Set(state.extraPacks);
          if(row.package.allowExtra)extra.delete(row.identity);
          else extra.add(row.identity);
          state.extraPacks=[...extra];
          save(storageKey,state);
        }
        plans.clear();
        updateList();
      },toggle:(key,remove)=>{
      const buttons=[...content.querySelectorAll("[data-week-owned]")];
      const index=buttons.findIndex(b=>combined.rows[b.dataset.weekOwned].identity===key);
      const top=buttons[index]?.getBoundingClientRect().top;
      const home=new Set(state.home);
      if(remove)home.add(key);
      else home.delete(key);
      state.home=[...home];
      save(storageKey,state);
      updateList();
      const nearby=content.querySelectorAll("[data-week-owned]");
      const target=remove ? nearby[Math.min(index,nearby.length-1)] : null;
      if(target) {
        find(".week-scroll").scrollTop+=target.getBoundingClientRect().top-top;
        target.focus({preventScroll:true});
      } else {
        const summary=find(".at-home summary")||nearby[0];
        summary?.focus();
      }
    }});
  }

  function showEditor() {
    find(".week-feedback").textContent="";
    rows=weekEntries(days,readDay,book,state);
    planner?.show(days,book,initialIndex);
    initialIndex=undefined;
    editor.innerHTML=rows.length?rows.map(({recipe,count,source,included},i)=>`
      <div class="week-dish">
        ${source?`<input type="checkbox" data-include="${i}" aria-label="Inclure ${esc(recipe.name)} · ${esc(source)}" ${included?"checked":""}>`:""}
        <img alt="" src="./recettes/${esc(recipe.id)}.webp" loading="lazy">
        <span>${esc(recipe.name)}<small>${esc(source||"Courses uniquement")}</small></span>
        ${source?`<span class="week-portion">${fmt(count,2)} portion${count>=2?"s":""}</span>`:
          `<label><input inputmode="decimal" aria-label="Portions de ${esc(recipe.name)}" maxlength="8" value="${fmt(count,2).replace(/\s/g,"")}" data-portions="${i}"> part${count>=2?"s":""}</label>
           <button type="button" class="remove" data-delete="${i}" aria-label="Retirer ${esc(recipe.name)} des courses">${icon("trash")}</button>`}
      </div>`).join(""):'<p>Ajoutez des recettes ici ou depuis les repas de votre journal.</p>';
    editor.querySelectorAll("[data-include]").forEach(input=>input.onchange=()=>{
      rows[input.dataset.include].included=input.checked;
      state.excluded=rows.filter(r=>!r.included).map(r=>r.key);
      save(storageKey,state);
      updateList();
    });
    editor.querySelectorAll("[data-delete]").forEach(button=>button.onclick=()=>{
      delete state.extra[rows[button.dataset.delete].recipe.id];
      save(storageKey,state);
      showEditor();
      picker.focus({preventScroll:true});
    });
    editor.querySelectorAll("[data-portions]").forEach(input=>{
      const row=rows[input.dataset.portions];
      input.oninput=()=>{
        const count=portion(input.value);
        if(!count || count===row.count)return;
        find(".week-feedback").textContent="";
        row.count=state.extra[row.recipe.id]=count;
        input.nextSibling.textContent=count>=2?" parts":" part";
        save(storageKey,state);
        updateList();
      };
      input.onchange=()=>{
        const count=portion(input.value);
        if(!count) {
          input.value=String(row.count).replace(".",",");
          find(".week-feedback").textContent="Quantité inchangée. Indiquez de 0,01 à 10 000 portions.";
        }
      };
    });
    updateList();
  }

  function showWeek(next) {
    days=next;
    storeStates.clear();
    label=dates.formatRange(days[0],days[6]);
    find("#week-range").textContent=label;
    find("#week-current").hidden=dateKey(weekDays(new Date())[0])===dateKey(days[0]);
    find("#week-prev").disabled=dateKey(days[0])<="1900-01-01";
    find("#week-next").disabled=dateKey(days[6])>="2100-12-31";
    storageKey="courses."+dateKey(days[0]);
    const old=load(storageKey,{});
    state={objectives:old.objectives,extraPacks:Array.isArray(old.extraPacks)?old.extraPacks:[],extra:{...old.extra},excluded:old.excluded,home:Array.isArray(old.home)?old.home:[]};
    picker.value="";
    showEditor();
    manager.open=(!matchMedia("(max-width:710px)").matches && rows.length<4)||!rows.some(r=>r.included);
    find(".week-scroll").scrollTop=0;
  }

  function area(edit=false) {
    const {zone}=settings();
    locationBox.innerHTML=edit||!zone?entry():`<div class="basket-toolbar"><b>${esc(zone)}</b><button type="button" class="basket-link" data-edit>Modifier la zone</button></div>`;
    const form=locationBox.querySelector("form");
    if(form) bindArea(form,edit,()=>area(),()=>{plans.clear();area();updateList();});
    else {
      const editButton=locationBox.querySelector("[data-edit]");
      editButton.setAttribute("aria-label","Modifier la zone de courses, "+zone);
      editButton.onclick=()=>area(true);
    }
  }

  find("#week-add").onsubmit=e=>{
    e.preventDefault();
    const id=picker.value;
    if(!book.has(id))return;
    const next=portion(((portion(state.extra[id])||0)+1).toFixed(2));
    if(!next){find(".week-feedback").textContent="Maximum de 10 000 portions atteint.";return;}
    state.extra[id]=next;
    save(storageKey,state);
    showEditor();
    find(".week-feedback").innerHTML=`<span class="sr">${esc(book.get(id).name)} · ${fmt(next,2)} portion${next>=2?"s":""} hors journal</span>`;
    picker.value="";
    picker.focus({preventScroll:true});
  };
  find("#week-prev").onclick=()=>showWeek(weekDays(days[0],-1));
  find("#week-next").onclick=()=>showWeek(weekDays(days[0],1));
  find("#week-current").onclick=()=>showWeek(weekDays(new Date()));
  find("#week-close").onclick=()=>dialog.close();
  dialog.onclose=()=>{
    version++;
    planner?.reset();
    if(["#courses","#planning"].includes(location.hash)) history.replaceState(history.state,"",location.pathname+location.search);
  };
  async function open(next="courses") {
    const current=++version;
    find(".week-loading").hidden=false;
    view(next);
    if(!dialog.open)dialog.showModal();
    const message=find(".week-loading");
    find(".week-scroll").hidden=footer.hidden=find(".week-nav").hidden=find("#week-current").hidden=true;
    message.hidden=false;
    message.textContent="Préparation de la semaine…";
    try {
      const [all,data]=await Promise.all([recipes(),catalog().catch(()=>null)]);
      if(current!==version)return;
      db=data;
      plans.clear();
      book=new Map(all.map(r=>[r.id,r]));
      picker.replaceChildren(new Option("Choisir une recette…",""));
      for(const r of [...all].sort((a,b)=>a.name.localeCompare(b.name,"fr"))) picker.add(new Option(r.name,r.id));
      find(".week-scroll").hidden=find(".week-nav").hidden=false;
      message.hidden=true;
      const journalDay=getDate();
      if(lastJournalDay!==dateKey(journalDay)){
        days=weekDays(journalDay);
        lastJournalDay=dateKey(journalDay);
        initialIndex=(journalDay.getDay()+6)%7;
      }
      showWeek(days);
      view(mode);
      area();
    } catch(error) {
      if(current!==version)return;
      message.hidden=false;
      message.innerHTML='Impossible de préparer la liste. <button class="basket-link" type="button">Réessayer</button>';
      message.querySelector("button").onclick=()=>open(mode);
      console.error(error);
    }
  }
  document.getElementById("week-open").onclick=()=>open();
  const planningButton=document.getElementById("plan-open");
  if(planningButton)planningButton.onclick=()=>open("planning");
  function fromHash(){
    if(!["#planning","#courses"].includes(location.hash))return;
    const target=location.hash.slice(1);
    if(!dialog.open)open(target);
    else {planner?.reset();view(target);}
  }
  fromHash();
  window.addEventListener("hashchange",fromHash);
}
