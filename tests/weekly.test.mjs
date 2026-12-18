import test from "node:test";
import assert from "node:assert/strict";
import {weekDays,weekEntries,combineWeek,weeklyQuantity} from "../nutrination/static/weekly.js";
import {dateKey,addRecipe} from "../nutrination/static/meals.js";
import {shoppingText,storeGroups} from "../nutrination/static/shopping.js";
import {purchases,recommend} from "../nutrination/static/basket.js";
import {retailers} from "../nutrination/static/retailers.js";
import db from "../nutrination/static/panier.json" with {type:"json"};
import recipes from "../nutrination/static/recettes.json" with {type:"json"};

const book=new Map(recipes.map(r=>[r.id,r]));
const recipe=book.get("bibimbap");
const period="14–20 décembre 2026";
const plan=(r,count=1)=>({recipe:r,...recommend(db,r,count,"92110",p=>retailers(p).filter(s=>s.declared).map(s=>s.name))});

test("lundi à dimanche, y compris le changement d’année et les heures d’été et d’hiver",()=>{
  for(const [date,start,end] of [["2027-01-03","2026-12-28","2027-01-03"],["2026-03-29","2026-03-23","2026-03-29"],["2026-10-19","2026-10-19","2026-10-25"]]){
    const days=weekDays(new Date(date+"T23:15"));
    assert.deepEqual([dateKey(days[0]),dateKey(days[6])],[start,end]);
    assert.deepEqual(days.map(d=>d.getDay()),[1,2,3,4,5,6,0]);
    assert.deepEqual(weekDays(weekDays(days[0],1)[6],-1),days);
  }
});

test("chaque repas est sélectionnable sans modifier le journal",()=>{
  const days=weekDays(new Date(2026,11,17));
  const lunch=[{code:"local-1",unit:"g",amount:100}];
  addRecipe(lunch,recipe,1.25);
  const original=structuredClone(lunch);
  const readDay=d=>[14,17].includes(d.getDate())?{lunch}:{};
  const rows=weekEntries(days,readDay,book,{extra:{bibimbap:2,z:7},excluded:["2026-12-14/lunch/bibimbap"]});
  assert.deepEqual(rows.map(r=>[r.count,r.included]),[[1.25,false],[1.25,true],[2,true]]);
  assert.deepEqual(lunch,original);
  assert.deepEqual(weekEntries(weekDays(days[0],1),readDay,book,{}),[]);
});

test("le volume cumulé est arrondi au paquet après le regroupement, jamais par recette",()=>{
  const shops={shops:{a:["U","Nice","06000","U"],b:["U","Nice","06000","U"]}};
  const row=(amount,id="a",code="123")=>({key:"oil",label:"Huile",network:"U",amount,
    product:{code,unit:"ml",name:"Huile",brand:"U"},
    offer:{id,shop:"U",date:"2026-10-12",pack:500,price:id==="a"?3:4}});
  const merge=(rows,preferred)=>combineWeek(shops,rows.map(r=>({recipe,pending:[r]})),period,preferred);
  const list=merge([row(100.1),row(100.2,"b"),row(299.7),row(100,"b","456")]);
  assert.equal(list.pending.length,2);
  assert.equal(list.pending[0].amount,500);
  assert.equal(list.cost,7);
  assert.equal(storeGroups(list).length,2);
  assert.match(shoppingText(list,"shop-a"),/500 ml · 1 × 500 ml/);
  assert.doesNotMatch(shoppingText(list,"shop-a"),/4,00|7,00/);
  assert.equal(merge([row(200),row(300.001)]).cost,6);
  assert.equal(merge([row(150),row(350,"b")],"b").cost,4);
});

test("sans référence, les unités compatibles s’additionnent et les pièces restent distinctes",()=>{
  const row=(value,unit)=>({key:"ancho",label:"Piments ancho",value,unit});
  const list=combineWeek(db,[{recipe:{name:"Test",servings:4},count:2,pending:[
    row(1,"kg"),row(120,"g"),row(4,"piece"),row(null,"toTaste"),row(null,"toTaste")]}],period);
  assert.deepEqual(list.pending.map(weeklyQuantity),["560 g","2 pièces","Selon le goût"]);
  assert.doesNotMatch(shoppingText(list),/€|NaN|undefined/);
});

test("les exclusions par recette et par semaine se répercutent dans chaque partage",()=>{
  const a=plan(recipe),b=plan(book.get("paella-valenciana"));
  const list=combineWeek(db,[a,b],period);
  const rice=list.pending.find(r=>r.method==="dry");
  assert.equal(rice.sources.length,2);
  const onlyB=combineWeek(db,[purchases(a,[0]),b],period);
  assert.equal(onlyB.pending.find(r=>r.identity===rice.identity).amount,b.rows[0].amount);
  const excluded=combineWeek(db,[a,b],period,"",[rice.identity]);
  assert.equal(excluded.home.length,1);
  assert.doesNotMatch(shoppingText(excluded),/Riz sec|Riz Sushi/);
  for (const g of storeGroups(excluded)) {
    assert.equal(shoppingText(excluded,g.id).split("• ").length-1,g.items.length);
    assert.ok(shoppingText(excluded,g.id).includes(period));
  }
  assert.equal(shoppingText(combineWeek(db,[],period)),"");
  assert.equal(a.pending.length,12);
});

test("les 260 recettes gardent toutes leurs contributions et une ligne par référence",()=>{
  const plans=recipes.map(r=>plan(r,1.5));
  const list=combineWeek(db,plans,period);
  assert.equal(new Set(list.pending.map(r=>r.identity)).size,list.pending.length);
  assert.equal(list.pending.flatMap(r=>r.sources).length,plans.flatMap(p=>p.pending).length);
  assert.equal(shoppingText(list).split("• ").length-1,list.pending.length);
  assert.doesNotMatch(shoppingText(list),/NaN|undefined|Infinity/);
});

test("les nouvelles recettes partagent les mêmes références que les anciennes et gardent les achats libres",()=>{
  const eggs=plan(book.get("scrambled-eggs"),2);
  const old=plan(recipe);
  const fish=recipes.find(r=>r.source==="forkue" && db.recipes[r.id].some(([key])=>key==="catfish"));
  const extra=plan(fish,1.5);
  const combined=combineWeek(db,[old,eggs,extra],period);
  const eggRows=[old,eggs].map(p=>p.pending.find(r=>r.key==="eggs"));
  const merged=combined.pending.find(r=>r.key==="eggs");
  assert.equal(merged.sources.length,2);
  assert.equal(merged.amount,eggRows[0].amount+eggRows[1].amount);
  assert.ok(combined.pending.every(r=>r.key!=="water"));
  const loose=combined.pending.find(r=>r.key==="catfish");
  assert.ok(!loose.product);
  assert.ok(shoppingText(combined).includes(loose.label));
  assert.equal(loose.measures[0].value,extra.pending.find(r=>r.key==="catfish").value*1.5/fish.servings);
});
