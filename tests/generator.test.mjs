import test from "node:test";
import assert from "node:assert/strict";
import {addRecipe, dateKey, isMealItem, isRecipe} from "../nutrination/static/meals.js";
import {weekDays, weekEntries} from "../nutrination/static/weekly.js";
import {planChanges, storeChanges} from "../nutrination/static/planner.js";
import {alternative, buildMenu, menuBook, dailyTotals, menuChanges, menuDay, parseGoals, slots, swapSuggestion} from "../nutrination/static/menu-generator.js";
import recipes from "../nutrination/static/recettes.json" with {type:"json"};

const book=new Map(recipes.map(r=>[r.id,r]));
const days=weekDays(new Date(2026,11,30));
const goals={kcal:2200,protein:150,carbs:245,fat:70};
const empty=()=>Object.fromEntries(slots.map(k=>[k,[]]));
const seed=(s=43)=>()=> (s=s*16807%2147483647)/2147483647;
const ids=week=>week.flatMap(d=>Object.values(d.picks).map(p=>p.recipe.id));
const food={code:"local-1",name:"Pain",amount:40,unit:"g",brand:"",kcal:260,protein:7,carbs:52,fat:1};
const generate=(read=empty,targets=goals,selected=slots,replace=false,previous=[])=>buildMenu(days,read,book,targets,selected,replace,seed(),previous);

test("valider les objectifs, ignorer une macro vide et distinguer un zéro saisi",()=>{
  assert.deepEqual(parseGoals({kcal:"2 150",protein:"130,5",carbs:" ",fat:0}),{kcal:2150,protein:130.5,fat:0});
  assert.deepEqual(parseGoals({kcal:"2 000",fat:"62.25"}),{kcal:2000,fat:62.25});
  for(const entry of [{},null,{kcal:0},{kcal:"1e3"},{kcal:-12},{kcal:Infinity},{kcal:2100,protein:[1]},
                      {kcal:2100,fat:"0,301"},{kcal:2100,carbs:-1},{kcal:2100,fat:"abc"}]){
    assert.equal(parseGoals(entry),null);
  }
});

test("une semaine variée, des portions valides et des totaux cohérents avec le journal",()=>{
  const week=generate();
  assert.equal(week.length,7);
  assert.equal(new Set(ids(week)).size,28);
  assert.equal(dateKey(week[6].when),"2027-01-03");
  const sums={kcal:0,protein:0,carbs:0,fat:0};
  for(const d of week){
    const day=menuDay(d),actual=dailyTotals(day);
    for(const k of slots){
      assert.equal(day[k].length,1);
      assert.ok(isMealItem(day[k][0]));
      assert.equal(day[k][0].amount,d.picks[k].count);
      assert.equal(day[k][0].code,"recette-"+d.picks[k].recipe.id);
    }
    assert.ok(Math.abs(actual.kcal-goals.kcal)<goals.kcal*.04);
    for(const key in sums)sums[key]+=actual[key];
  }
  for(const k in goals)assert.ok(Math.abs(sums[k]/7-goals[k])<goals[k]*.12,k);
  const changes=menuChanges(week);
  const rows=weekEntries(days,when=>changes.find(c=>c.when===when).after,book,{});
  assert.equal(rows.length,28);
  for(const row of rows){
    const [day,slot,id]=row.key.split("/");
    const pick=week.find(d=>dateKey(d.when)===day).picks[slot];
    assert.equal(id,pick.recipe.id);
    assert.equal(row.count,pick.count);
  }
});

test("l’aperçu conserve les aliments, les recettes déjà prévues et les repas non sélectionnés",()=>{
  const original=empty();
  original.breakfast.push(food);
  addRecipe(original.lunch,book.get("bibimbap"),1.25);
  const copy=structuredClone(original);
  const week=generate(()=>original,goals,["breakfast","lunch","dinner"]);
  assert.deepEqual(original,copy);
  for(const d of week){
    assert.deepEqual(Object.keys(d.picks),["dinner"]);
    const day=menuDay(d);
    assert.deepEqual(day.breakfast,copy.breakfast);
    assert.deepEqual(day.snack,[]);
    assert.deepEqual(day.lunch,copy.lunch);
    assert.notEqual(d.picks.dinner.recipe.id,"bibimbap");
    assert.equal(dailyTotals(day).kcal,104+800+d.picks.dinner.count*d.picks.dinner.recipe.kcal);
  }
  assert.equal(menuChanges(generate(()=>original,goals,["breakfast","lunch"])).length,0);
});

test("le remplacement explicite préserve les aliments et cible seulement les recettes choisies",()=>{
  const original=empty();
  original.lunch.push(food);
  addRecipe(original.lunch,book.get("bibimbap"),1);
  addRecipe(original.dinner,book.get("paella-valenciana"),1);
  const before=structuredClone(original);
  const week=generate(()=>original,goals,["lunch"],true);
  for(const {when,after,reset} of menuChanges(week)){
    assert.deepEqual(after.lunch[0],food);
    assert.equal(after.lunch.length,2);
    assert.notEqual(after.lunch[1].code,"recette-bibimbap");
    assert.deepEqual(after.dinner,original.dinner);
    assert.deepEqual(reset,[dateKey(when)+"/lunch/bibimbap",dateKey(when)+"/lunch/"+after.lunch[1].code.slice(8)]);
  }
  assert.deepEqual(original,before);
});

test("aucun écrasement si le catalogue ou les calories restantes ne permettent pas de proposition",()=>{
  const original=empty();
  original.lunch.push({...food,amount:900});
  addRecipe(original.dinner,book.get("bibimbap"),1);
  const week=generate(()=>original,goals,slots,true);
  assert.equal(menuChanges(week).length,0);
  assert.ok(week.every(d=>d.skipped));
  for(const d of week)assert.deepEqual(menuDay(d),original);
  assert.deepEqual(menuChanges(buildMenu(days,empty,new Map(),goals)),[]);
  assert.deepEqual(menuChanges(generate(empty,{kcal:1})),[]);
  assert.deepEqual(menuChanges(generate(empty,goals,[])),[]);
});

test("remplacer une seule recette évite les doublons et les propositions déjà refusées",()=>{
  const week=generate();
  const prior=structuredClone(week);
  const next=swapSuggestion(week,2,"dinner",book,goals);
  assert.ok(!ids(week).includes(next.recipe.id));
  const other=swapSuggestion(week,2,"dinner",book,goals,[next.recipe.id]);
  assert.notEqual(other.recipe.id,next.recipe.id);
  assert.deepEqual(week,prior);
  week[2].picks.dinner=next;
  const before=prior.map(menuDay),after=week.map(menuDay);
  before[2].dinner=after[2].dinner;
  assert.deepEqual(before,after);
  const saved=menuDay(week[2]);
  const pick=alternative(book,"dinner",{...saved,dinner:[]},goals,new Set(ids(week)),[next.recipe.id]);
  const [change]=planChanges([days[2]],()=>saved,"dinner",pick.recipe,pick.count,next.recipe.id);
  assert.equal(change.after.dinner.length,1);
  assert.equal(change.after.dinner[0].code,"recette-"+pick.recipe.id);
  for(const k of ["breakfast","lunch","snack"])assert.deepEqual(change.after[k],saved[k]);
});

test("une autre proposition change aussi un planning limité à un seul repas par jour",()=>{
  const first=generate(empty,{kcal:750},["lunch"]);
  const second=generate(empty,{kcal:750},["lunch"],false,first);
  assert.equal(new Set(ids(second)).size,7);
  for(const [i,d] of second.entries()){
    assert.notEqual(d.picks.lunch.recipe.id,first[i].picks.lunch.recipe.id);
    assert.ok(Math.abs(dailyTotals(menuDay(d)).kcal-750)<25);
  }
});

test("les contraintes incompatibles restent des estimations finies et les objectifs changent les choix",()=>{
  const low=generate(empty,{kcal:1800,protein:100});
  const high=generate(empty,{kcal:2500,protein:195});
  const zero=generate(empty,{kcal:2000,carbs:0});
  const mean=(week,k)=>week.reduce((s,d)=>s+dailyTotals(menuDay(d))[k],0)/7;
  assert.ok(mean(high,"kcal")-mean(low,"kcal")>500);
  assert.ok(mean(high,"protein")>mean(low,"protein"));
  assert.ok(mean(zero,"carbs")<mean(low,"carbs"));
  for(const d of zero)assert.ok(Object.values(dailyTotals(menuDay(d))).every(Number.isFinite));
});

test("un échec d’enregistrement des objectifs annule les sept écritures du journal",()=>{
  const storage=new Map([["journal."+dateKey(days[0]),"existant"]]);
  const before=new Map(storage);
  const db={getItem:k=>storage.get(k)??null,removeItem:k=>storage.delete(k),setItem(k,v){
    if(k.includes("courses."))throw Error("quota");
    storage.set(k,v);
  }};
  const changes=menuChanges(generate());
  assert.equal(changes.length,7);
  assert.ok(changes.every(c=>c.after.lunch.every(isRecipe)));
  assert.equal(storeChanges(db,"journal.",changes,"courses."+dateKey(days[0]),{objectives:{goals}}),false);
  assert.deepEqual(storage,before);
});

test("une semaine rapide et ses substitutions utilisent les 137 recettes et alimentent les courses",()=>{
  assert.equal(menuBook(book,{}),book);
  const quick=menuBook(book,{quick:true});
  assert.equal(quick.size,137);
  const week=buildMenu(days,empty,quick,goals,slots,false,seed());
  assert.equal(new Set(ids(week)).size,28);
  for (const d of week) {
    assert.ok(["Petit déjeuner","Brunch"].includes(d.picks.breakfast.recipe.category));
    assert.equal(d.picks.snack.recipe.category,"En-cas");
    for (const {recipe} of Object.values(d.picks)) assert.equal(recipe.source,"forkue");
  }
  const swap=swapSuggestion(week,0,"lunch",quick,goals);
  assert.equal(swap.recipe.source,"forkue");
  assert.notEqual(week[0].picks.lunch.recipe.id,swap.recipe.id);
  week[0].picks.lunch=swap;
  const changes=menuChanges(week);
  const entries=weekEntries(days,when=>changes.find(c=>c.when===when).after,book,{});
  assert.equal(entries.length,28);
  assert.ok(entries.some(r=>r.included && r.recipe.id===swap.recipe.id && r.count===swap.count));
});
