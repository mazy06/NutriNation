import {addRecipe, dateKey, isRecipe, meals, nutrients, totals} from "./meals.js";

export const slots=Object.keys(meals);
const fields=Object.keys(nutrients);
const shares={breakfast:.23,lunch:.34,dinner:.32,snack:.11};
const bounds={breakfast:[.3,1.75],lunch:[.5,2.5],dinner:[.5,2.5],snack:[.2,.9]};
// Le catalogue est essentiellement salé. Des plats consommés le matin et
// des préparations divisibles complètent les rares fiches de ces catégories.
const mornings=new Set(["pho-bo","mas-huni","mohinga","num-banh-chok","soto-ayam",
  "nasi-goreng","ojja-merguez","gyudon","jareesh","harees","garudhiya","bibimbap",
  "kottu-roti","pozole-rojo","sancocho-panameno"]);
const snacks=new Set(["momo","buuz","tacos-al-pastor","frikadeller","chapli-kebab",
  "omani-mishkak","mantu-afghan","kibbeh-bil-sanieh","tushbera","ashak","sarmale",
  "ceviche-ecuatoriano","larb-lao","sardinhas-assadas","gong-bao-chicken","adobo"]);

export function parseGoals(input) {
  const values={};
  for(const key of fields){
    const value=input?.[key];
    if(value!=null&&!["string","number"].includes(typeof value))return null;
    const text=String(value??"").trim().replace(/^(\d{1,2})[ \u00a0\u202f](\d{3})(?=[.,]|$)/,"$1$2").replace(",",".");
    if(!text && key!=="kcal")continue;
    if(!/^\d{1,5}(\.\d{1,2})?$/.test(text) || (key==="kcal" && +text===0))return null;
    values[key]=+text;
  }
  return values;
}

const recipeId=item=>item.code.slice(8);
const allowed=day=>dateKey(day)>="1900-01-01" && dateKey(day)<="2100-12-31";
const inMenu=(recipe,meal)=>{
  if(meal==="breakfast")return recipe.category==="Petit déjeuner"||mornings.has(recipe.id);
  if(meal==="snack")return recipe.category==="En-cas"||snacks.has(recipe.id);
  return !["En-cas","Petit déjeuner"].includes(recipe.category);
};
const recipeIds=day=>Object.values(day).flat().filter(isRecipe).map(recipeId);
export const dailyTotals=day=>totals(Object.values(day).flat());

export function menuDay(row) {
  const day={...row.fixed};
  for(const [meal,pick] of Object.entries(row.picks)){
    day[meal]=[...day[meal]];
    if(!addRecipe(day[meal],pick.recipe,pick.count))throw Error("Portion invalide");
  }
  return day;
}

// Minimisation de l'erreur relative sur les apports de la journée. Les
// objectifs facultatifs non saisis sont entièrement absents de la fonction.
// Un écart énergétique a plus de poids, même si les macros sont incompatibles.
function fit(goals,base,keys){
  const remaining=goals.kcal-base.kcal;
  const fraction=keys.reduce((s,k)=>s+shares[k],0);
  const desired=keys.map(k=>remaining*shares[k]/fraction);
  const weights=fields.map((k,i)=>{
    if(goals[k]==null)return 0;
    const floor=goals.kcal*[1,.035,.060,.018][i];
    return (i===0?8:1)/Math.max(goals[k],floor)**2;
  });
  const start=fields.map(k=>base[k]-(goals[k]??0));
  const limits=keys.map(k=>bounds[k]);
  return recipes=>{
    const counts=[],targets=[],regularizers=[];
    const error=start.slice();
    for(let i=0;i<keys.length;i++){
      const target=desired[i]/recipes[i].kcal;
      targets.push(target);
      regularizers.push(.0025/Math.max(.4,target)**2);
      const initial=Math.min(limits[i][1],Math.max(limits[i][0],target));
      counts.push(initial);
      for(let j=0;j<fields.length;j++)error[j]+=initial*recipes[i][fields[j]];
    }
    // À recettes fixées, résoudre successivement chaque portion avec les
    // autres constantes. L'arrondi final reste celui qui sera enregistré.
    for(let pass=0;pass<14;pass++){
      for(let i=0;i<keys.length;i++){
        const r=recipes[i], old=counts[i];
        let linear=regularizers[i]*(old-targets[i]), quadratic=regularizers[i];
        for(let j=0;j<fields.length;j++){
          const v=r[fields[j]];
          linear+=v*weights[j]*error[j];
          quadratic+=v*v*weights[j];
        }
        let count=Math.min(limits[i][1],Math.max(limits[i][0],old-linear/quadratic));
        if(pass>=11)count=Math.round(count*20)/20;
        counts[i]=count;
        for(let j=0;j<fields.length;j++)error[j]+=(count-old)*r[fields[j]];
      }
    }
    let score=0;
    for(let j=0;j<fields.length;j++)score+=weights[j]*error[j]**2;
    for(let i=0;i<keys.length;i++)score+=regularizers[i]*(counts[i]-targets[i])**2;
    return {score,counts};
  };
}

function candidates(book,meal,blocked,used,avoid=[]){
  const valid=[...book.values()].filter(r=>!blocked.has(r.id)&&inMenu(r,meal));
  const other=valid.filter(r=>!avoid.includes(r.id));
  const choices=other.length?other:valid;
  const fresh=choices.filter(r=>!used.has(r.id));
  return fresh.length?fresh:choices;
}

// Combinaisons variées, puis amélioration plat par plat de la meilleure.
// La sélection favorise des familles différentes à midi et le soir.
function chooseDay(book,keys,base,goals,blocked,used,random,avoid) {
  const choices=keys.map(k=>candidates(book,k,blocked,used,avoid[k]));
  if(choices.some(list=>!list.length))return {};
  const estimate=fit(goals,base,keys);
  const lunch=keys.indexOf("lunch"),dinner=keys.indexOf("dinner");
  let best;
  function consider(list) {
    if(new Set(list.map(r=>r.id)).size!==list.length)return;
    const attempt=estimate(list);
    if(lunch>=0&&dinner>=0&&list[lunch].family===list[dinner].family)attempt.score+=.003;
    if(!best||attempt.score<best.score)best={...attempt,list};
  }
  if(keys.length===1)for(const r of choices[0])consider([r]);
  else {
    for(let i=0;i<640;i++)consider(choices.map(pool=>pool[Math.floor(random()*pool.length)]));
    if(best)for(let i=0;i<keys.length;i++){
      for(const r of choices[i]){
        const list=best.list.slice();
        list[i]=r;
        consider(list);
      }
    }
  }
  return best?Object.fromEntries(keys.map((k,i)=>[k,{recipe:best.list[i],count:best.counts[i]}])):{};
}

export function buildMenu(days,readDay,book,goals,selected=slots,replace=false,random=Math.random,previous=[]) {
  const week=days.map((when,index)=>{
    const original=readDay(when);
    const fixed={...original};
    const keys=[],avoid={};
    if(allowed(when))for(const meal of slots){
      if(!selected.includes(meal) || (!replace && original[meal].length))continue;
      fixed[meal]=original[meal].filter(item=>!isRecipe(item));
      avoid[meal]=original[meal].filter(isRecipe).map(recipeId);
      const old=previous[index]?.picks[meal];
      if(old)avoid[meal].push(old.recipe.id);
      keys.push(meal);
    }
    return {when,original,fixed,keys,avoid,picks:{}};
  });
  const used=new Set(week.flatMap(row=>recipeIds(row.fixed)));
  for(const row of week){
    const base=dailyTotals(row.fixed);
    const minimum=row.keys.reduce((n,k)=>n+Math.min(...[...book.values()].filter(r=>inMenu(r,k)).map(r=>r.kcal))*bounds[k][0],0);
    if(row.keys.length && goals.kcal-base.kcal>=minimum){
      row.picks=chooseDay(book,row.keys,base,goals,new Set(recipeIds(row.fixed)),used,random,row.avoid);
    }
    if(!Object.keys(row.picks).length){
      // Une journée impossible à compléter garde aussi ses recettes initiales.
      row.fixed=row.original;
      row.skipped=row.keys.length>0;
    }
    for(const id of recipeIds(menuDay(row)))used.add(id);
  }
  balanceWeek(week,goals);
  return week;
}

// Répartir les écarts sur la semaine. Essayer des échanges au même créneau
// entre deux jours puis réajuster leurs portions, sans modifier le journal.
// Le score pénalise le jour le plus éloigné et conserve la diversité des plats.
function balanceWeek(week,goals){
  const days=week.filter(d=>Object.keys(d.picks).length).map(row=>{
    const estimate=fit(goals,dailyTotals(row.fixed),row.keys);
    const blocked=new Set(recipeIds(row.fixed));
    function evaluate(meal,other){
      const picks={...row.picks};
      if(other){
        const id=other.recipe.id;
        if(blocked.has(id)||row.avoid[meal].includes(id)||Object.values(picks).some(p=>p.recipe.id===id))return null;
        picks[meal]=other;
      }
      const result=estimate(row.keys.map(k=>picks[k].recipe));
      if(picks.lunch&&picks.lunch.recipe.family===picks.dinner?.recipe.family)result.score+=.003;
      row.keys.forEach((k,i)=>{picks[k]={recipe:picks[k].recipe,count:result.counts[i]};});
      return {picks,score:result.score};
    }
    return {row,evaluate,score:evaluate().score};
  });
  const loss=(x,y)=>x.score+y.score+Math.max(x.score,y.score);
  for(let pass=0;pass<3;pass++){
    let improved=false;
    for(const [i,a] of days.entries())for(const b of days.slice(i+1)){
      for(const meal of a.row.keys){
        if(!b.row.picks[meal])continue;
        const x=a.evaluate(meal,b.row.picks[meal]),y=b.evaluate(meal,a.row.picks[meal]);
        if(!x||!y||loss(x,y)>=loss(a,b)-1e-9)continue;
        a.row.picks=x.picks;
        b.row.picks=y.picks;
        a.score=x.score;
        b.score=y.score;
        improved=true;
      }
    }
    if(!improved)break;
  }
}

// Remplacer une seule recette. Les autres repas, portions et jours restent fixes.
export function alternative(book,meal,base,goals,used,avoid,prior=[]) {
  const blocked=new Set([...recipeIds(base),...avoid]);
  let options=candidates(book,meal,blocked,used);
  const unseen=options.filter(r=>!prior.includes(r.id));
  if(unseen.length)options=unseen;
  const estimate=fit(goals,dailyTotals(base),[meal]);
  let best;
  for(const recipe of options){
    const {score,counts}=estimate([recipe]);
    if(!best||score<best.score)best={recipe,count:counts[0],score};
  }
  return best;
}

export function swapSuggestion(week,index,meal,book,goals,prior=[]) {
  const row=week[index],current=row.picks[meal];
  if(!current)return null;
  const base=menuDay(row);
  base[meal]=row.fixed[meal];
  const used=new Set(week.flatMap(d=>recipeIds(menuDay(d))));
  return alternative(book,meal,base,goals,used,[current.recipe.id],prior);
}

export function menuChanges(week) {
  return week.filter(row=>Object.keys(row.picks).length).map(row=>{
    const reset=[];
    const after=menuDay(row);
    for(const meal of Object.keys(row.picks)){
      const old=row.original[meal].filter(isRecipe).map(recipeId);
      const id=row.picks[meal].recipe.id;
      // Préserver l'exclusion d'une recette qui reste au même créneau.
      for(const removed of old)if(removed!==id)reset.push([dateKey(row.when),meal,removed].join("/"));
      if(!old.includes(id))reset.push([dateKey(row.when),meal,id].join("/"));
    }
    return {when:row.when,after,reset};
  });
}
