import test from "node:test";
import assert from "node:assert/strict";
import {packageChoice, purchases, recommend} from "../nutrination/static/basket.js";
import {shoppingText, storeGroups} from "../nutrination/static/shopping.js";
import {combineWeek} from "../nutrination/static/weekly.js";
import {retailers} from "../nutrination/static/retailers.js";
import db from "../nutrination/static/panier.json" with {type:"json"};
import recipes from "../nutrination/static/recettes.json" with {type:"json"};

const book=new Map(recipes.map(r=>[r.id,r]));
const chains=p=>retailers(p).filter(s=>s.declared).map(s=>s.name);
function plan(id,choices={},zone="Lyon",count=book.get(id).servings) {
  const recipe=book.get(id);
  return {db,recipe,...recommend(db,recipe,count,zone,chains,"",{},choices)};
}
const byKey=(p,key)=>p.pending.find(r=>r.key===key);

test("les 12 lignes des 10 recettes sont couvertes, sans perdre les références libres",()=>{
  const keys=Object.keys(db.equivalents);
  assert.equal(keys.length,11);
  const scope=recipes.filter(r=>r.source==="forkue" && db.recipes[r.id].some(([k])=>keys.includes(k)));
  assert.equal(scope.length,10);
  const rows=scope.flatMap(r=>plan(r.id).rows.filter(line=>keys.includes(line.key)));
  assert.equal(rows.length,12);
  for(const row of rows)assert.ok(row.product||row.decision||row.rule?.example||row.method==="shared",row.key);
  assert.equal(rows.filter(row=>row.decision&&!row.product).length,2);
  assert.match(shoppingText(plan("chickpea-salad-sandwich")),/8 tranches.*Angélus/);
  assert.match(shoppingText(plan("tiktok-ramen")),/Everything but the Bagel/);
  const acid=plan("sour-patch-grapes");
  assert.match(shoppingText(acid),/alimentaire Patisdécor/);
  assert.ok(!byKey(acid,"citric").offer && !byKey(acid,"citric").product);
  assert.match(shoppingText(plan("dirty-martini-spaghetti")),/Martini Extra Dry/);
});

test("l’acceptation du panga est explicite et réversible, sans toucher à la recette",()=>{
  const id="blackened-catfish",before=structuredClone(book.get(id));
  for(const choices of [{},{catfish:false},{catfish:"true"}]){
    const p=plan(id,choices);
    assert.ok(!byKey(p,"catfish").product);
    assert.doesNotMatch(shoppingText(p),/panga/i);
  }
  const p=plan(id,{catfish:true});
  assert.equal(byKey(p,"catfish").amount,680);
  assert.match(shoppingText(p),/Filet de panga — 680 g/);
  assert.doesNotMatch(shoppingText(plan(id)),/panga/i);
  assert.deepEqual(book.get(id),before);
  assert.ok(!byKey(plan("mohinga",{catfish:true}),"catfish").product);
});

test("le mélange sec Paxo et les valeurs de la farce préparée ont des bases différentes",()=>{
  const id="thanksgiving-leftover-sandwich";
  assert.match(shoppingText(plan(id)),/Farce cuite — 90 g/);
  const p=plan(id,{stuffing:true});
  const mix=byKey(p,"stuffing");
  assert.equal(mix.amount,28.333);
  assert.equal(mix.offer.pack,85);
  assert.equal(mix.macros.kcal,mix.product.kcal*90/100);
  assert.match(shoppingText(p),/Sauce à la dinde — 60 ml/);
  assert.equal(byKey(p,"turkeygravy").amount,null);
  assert.ok(!byKey(p,"turkeygravy").macros);
  assert.match(shoppingText(plan(id,{stuffing:true},"Lyon",1)),/Préparation pour farce — 14,2 g/);
});

test("le bocal fournit les olives et la saumure, une seule fois dans chaque partage",()=>{
  const id="dirty-martini-spaghetti",p=plan(id,{},"Grenoble");
  const olives=byKey(p,"olives");
  assert.equal(olives.product.code,"3076820005188");
  assert.equal(olives.brine,15);
  assert.equal(p.pending.length,p.recipe.ingredients.length-1);
  assert.equal(olives.offer.pack,160);
  const group=storeGroups(p).find(g=>g.items.includes(olives));
  assert.match(shoppingText(p,group.id),/Réserver 15 ml de saumure du bocal/);
  assert.doesNotMatch(shoppingText(purchases(p,[olives.index])),/saumure/);
  const week=combineWeek(db,[p,plan(id,{},"Grenoble",1)],"Essai");
  assert.equal(byKey(week,"olives").amount,67.5);
  assert.equal(byKey(week,"olives").brine,22.5);
  assert.equal(shoppingText(week).match(/ml de saumure du bocal/g).length,1);
});

test("spaghettis et relish se cumulent par référence dans la semaine",()=>{
  const pasta=plan("pasta-frittata",{},"Gennevilliers");
  const dry=byKey(pasta,"cookedspaghetti");
  assert.equal(dry.amount,143.46);
  assert.equal(dry.macros.kcal,dry.product.kcal*dry.amount/100);
  const salad=plan("dirty-martini-spaghetti",{},"Gennevilliers");
  const together=combineWeek(db,[pasta,salad],"Essai");
  const common=together.pending.find(r=>r.product?.code===dry.product.code);
  assert.equal(common.sources.length,2);
  assert.match(shoppingText(together),/Spaghettis secs/);
  const week=combineWeek(db,[plan("big-mac"),plan("reuben-sandwich")],"Essai");
  const relish=byKey(week,"relish");
  assert.equal(relish.amount,30);
  assert.equal(relish.offer.pack,330);
  assert.equal(relish.sources.length,2);
  assert.equal(shoppingText(week).match(/• Relish de cornichons/g).length,1);
});

test("une optimisation des macros ne déclenche pas automatiquement un cinquième paquet",()=>{
  const id="french-dip-sandwiches",zone="Gennevilliers";
  const basic=plan(id,{},zone),extra=plan(id,{"pack/roastbeef":true},zone);
  const row=byKey(basic,"roastbeef"),bigger=byKey(extra,"roastbeef");
  assert.equal(row.originalAmount,454);
  assert.equal(row.amount,480);
  assert.equal(row.package.normal,4);
  assert.equal(row.package.extra,5);
  assert.ok(bigger.amount>480);
  assert.ok(Math.abs(extra.cost-basic.cost-row.offer.price)<1e-8);
  assert.ok(extra.totals.protein>basic.totals.protein);
  assert.match(shoppingText(basic),/4 × 120 g/);
  assert.match(shoppingText(extra),/5 × 120 g/);
  assert.equal(packageChoice(480,480,120),null);
  assert.equal(packageChoice(481,499,120),null);
  assert.equal(packageChoice(454,499,null),null);
  const other=byKey(plan(id,{},"Ville imaginaire"),"roastbeef");
  assert.equal(other.amount,480);
  assert.ok(!other.offer);
});

test("le plafond est recalculé après cumul et peut être levé pour la semaine",()=>{
  const product={code:"1234",name:"Exemple",unit:"g",brand:""};
  const offer={id:"a",pack:500,price:2,date:"2026-02-02",shop:"U"};
  const entry=(base,amount)=>({recipe:{name:"Test"},pending:[{label:"Pâtes",key:"pasta",
    originalAmount:base,amount,product,offer}]});
  const plans=[entry(240,260),entry(250,260)];
  const data={shops:{a:["U","Paris","75001","U"]}};
  const week=combineWeek(data,plans,"Essai");
  const row=week.pending[0];
  assert.equal(row.amount,500);
  assert.equal(row.sources.reduce((s,r)=>s+r.measures[0].value,0),500);
  assert.equal(week.cost,2);
  assert.equal(combineWeek(data,plans,"Essai","",[],[row.identity]).cost,4);
  assert.equal(combineWeek(data,plans,"Essai","",[row.identity]).cost,0);
  assert.equal(plans[0].pending[0].amount,260);
});
