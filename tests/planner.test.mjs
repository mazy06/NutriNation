import test from "node:test";
import assert from "node:assert/strict";
import {planChanges,storeChanges} from "../nutrination/static/planner.js";
import {dateKey,meals,totals} from "../nutrination/static/meals.js";
import {weekDays,weekEntries,combineWeek} from "../nutrination/static/weekly.js";
import {recommend,purchases} from "../nutrination/static/basket.js";
import {shoppingText,storeGroups} from "../nutrination/static/shopping.js";
import {retailers} from "../nutrination/static/retailers.js";
import db from "../nutrination/static/panier.json" with {type:"json"};
import recipes from "../nutrination/static/recettes.json" with {type:"json"};

const book=new Map(recipes.map(r=>[r.id,r]));
const rice=book.get("bibimbap"),paella=book.get("paella-valenciana");
const days=weekDays(new Date(2026,11,30));
const empty=()=>Object.fromEntries(Object.keys(meals).map(id=>[id,[]]));
const food={code:"local-1",name:"Pain",amount:40,unit:"g",brand:"",kcal:260,protein:7,carbs:52,fat:1};
const storage=(data=new Map())=>({
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>data.set(key,value),
  removeItem:key=>data.delete(key)
});
const read=store=>d=>JSON.parse(store.getItem("test."+dateKey(d)))||empty();

test("28 créneaux sur une semaine entre deux années, sans débordement sur les semaines voisines",()=>{
  const store=storage();
  for(const meal of Object.keys(meals)){
    const changes=planChanges(days,read(store),meal,rice,"1,5");
    assert.ok(storeChanges(store,"test.",changes));
  }
  const entries=weekEntries(days,read(store),book,{});
  assert.equal(entries.length,28);
  assert.equal(new Set(entries.map(r=>r.key)).size,28);
  assert.equal(entries.reduce((sum,r)=>sum+r.count,0),42);
  assert.equal(weekEntries(weekDays(days[0],1),read(store),book,{}).length,0);
  assert.equal(weekEntries(weekDays(days[0],-1),read(store),book,{}).length,0);
  assert.equal(store.getItem("nutrination.v1."+dateKey(days[0])),null);
});

test("l’ajout, la modification et le retrait conservent les autres aliments du journal",()=>{
  const original={...empty(),breakfast:[food],lunch:[food]};
  const [add]=planChanges([days[1]],()=>original,"lunch",rice,1.5);
  assert.deepEqual(original.lunch,[food]);
  assert.equal(totals(add.after.lunch).kcal,food.kcal*.4+1.5*rice.kcal);
  const [edit]=planChanges([days[1]],()=>add.after,"lunch",rice,"2,25",rice.id);
  assert.equal(edit.after.lunch.length,2);
  assert.equal(edit.after.lunch[1].amount,2.25);
  assert.deepEqual(edit.reset,[]);
  const [replace]=planChanges([days[1]],()=>edit.after,"lunch",paella,1,rice.id);
  assert.equal(replace.after.lunch[1].code,"recette-"+paella.id);
  assert.equal(replace.reset.length,2);
  const [remove]=planChanges([days[1]],()=>replace.after,"lunch",null,1,paella.id);
  assert.deepEqual(remove.after,original);
  assert.equal(remove.reset[0],dateKey(days[1])+"/lunch/"+paella.id);
});

test("répéter un plat ne crée pas de doublon et préserve chaque portion déjà saisie",()=>{
  const existing=planChanges([days[0]],empty,"dinner",rice,.1)[0].after;
  const changes=planChanges([days[0],days[4]],d=>d===days[0]?existing:empty(),"dinner",rice,.2);
  assert.equal(changes[0].after.dinner.length,1);
  assert.equal(changes[0].after.dinner[0].amount,.3);
  assert.deepEqual(changes[0].reset,[]);
  assert.equal(changes[1].after.dinner[0].amount,.2);
  assert.equal(changes[1].reset.length,1);
});

test("une date invalide, une portion excessive ou un créneau inconnu annule la sélection",()=>{
  const existing=planChanges([days[5]],empty,"snack",paella,10000)[0].after;
  assert.equal(planChanges(days,d=>d===days[5]?existing:empty(),"snack",paella,.5),null);
  assert.equal(existing.snack[0].amount,10000);
  for(const value of [0,NaN,"1,002",-1,Infinity,10001])assert.equal(planChanges(days,empty,"lunch",rice,value),null);
  assert.equal(planChanges([new Date(2101,0,1)],empty,"lunch",rice,1),null);
  assert.equal(planChanges(days,empty,"midnight",rice,1),null);
  assert.equal(planChanges([days[2]],empty,"lunch",rice,1,"absent"),null);
});

test("un échec de stockage restaure les journées existantes et supprime les écritures partielles",()=>{
  const raw=new Map([["test."+dateKey(days[0]),JSON.stringify({...empty(),snack:[food]})]]);
  const snapshot=new Map(raw);
  const store=storage(raw);
  const changes=planChanges(days,read(store),"breakfast",rice,1);
  const original=store.setItem;
  store.setItem=(key,value)=>{
    if(key==="test.courses")throw Error("quota");
    original(key,value);
  };
  assert.equal(storeChanges(store,"test.",changes,"courses",{excluded:[]}),false);
  assert.deepEqual(raw,snapshot);
});

test("la liste par magasin reflète uniquement les repas retenus et les produits à acheter",()=>{
  const store=storage();
  const changes=planChanges(days.slice(0,3),empty,"lunch",rice,1);
  storeChanges(store,"test.",changes);
  const state={excluded:[dateKey(days[1])+"/lunch/"+rice.id]};
  function basket(){
    const entries=weekEntries(days,read(store),book,state);
    const plans=entries.filter(r=>r.included).map(({recipe,count,source})=>({
      recipe,source,...purchases(recommend(db,recipe,count,"92110",p=>retailers(p).filter(s=>s.declared).map(s=>s.name)),[2])
    }));
    return combineWeek(db,plans,"28 décembre 2026 au 3 janvier 2027");
  }
  const first=basket();
  const row=first.pending.find(r=>r.method==="dry");
  assert.equal(row.sources.length,2);
  assert.equal(first.pending.length,11);
  assert.equal(row.sources.some(r=>r.source.includes('mar.')),false);
  assert.doesNotMatch(shoppingText(first),/Épinards/);
  const changed=planChanges([days[2]],read(store),"lunch",null,0,rice.id);
  storeChanges(store,"test.",changed);
  const after=basket();
  assert.equal(after.pending.find(r=>r.method==="dry").amount,row.amount/2);
  for(const group of storeGroups(after)){
    assert.equal(shoppingText(after,group.id).split("• ").length-1,group.items.length);
  }
});
