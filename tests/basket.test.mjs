import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {asProduct, localShops, purchases, recommend} from "../nutrination/static/basket.js";
import {shoppingText,storeGroups} from "../nutrination/static/shopping.js";
import {retailers} from "../nutrination/static/retailers.js";
import {isFood} from "../nutrination/static/meals.js";

const read=file=>JSON.parse(readFileSync(new URL("../nutrination/static/"+file,import.meta.url)));
const db=read("panier.json");
const recipes=read("recettes.json");
const bibimbap=recipes.find(r=>r.id==="bibimbap");
const chains=p=>retailers(p).filter(s=>s.declared).map(s=>s.name);
const plan=(recipe=bibimbap,zone="92110",count=1,store="",changes={})=>({
  db,recipe,zone,...recommend(db,recipe,count,zone,chains,store,changes)
});

test("le catalogue des achats ne retient que des fiches de 2026 et des relevés exploitables", ()=>{
  for(const [code,row] of Object.entries(db.products)) {
    assert.match(code,/^\d{8,32}$/);
    const food=asProduct(db,code);
    assert.ok(isFood(food),code);
    assert.equal(food.edition,"2026");
    if (row.photo) assert.equal(row.photo.split("/").slice(0,-1).join("").replace(/^0+/,""),code.replace(/^0+/,""));
    const locations=new Set();
    for(const [location,price,pack,date,id] of row.offers||[]) {
      assert.ok(db.shops[location] && !locations.has(location));
      locations.add(location);
      assert.ok(price>0 && pack>0 && Number.isInteger(id));
      assert.ok(date>="2025-12-18" && date<="2026-12-17");
    }
  }
});

test("aucune sélection avant la saisie de la zone, ni de prix emprunté à une autre ville", ()=>{
  assert.equal(recommend(db,bibimbap,1,"",chains),null);
  assert.equal(recommend(db,bibimbap,0,"Nice",chains),null);
  assert.deepEqual(localShops(db,"  CLICHY "),localShops(db,"92110"));
  const outside=plan(bibimbap,"00000");
  assert.equal(outside.priced,0);
  assert.equal(outside.cost,0);
  assert.ok(outside.pending.every(r=>!r.offer));
  assert.doesNotMatch(shoppingText(outside),/inconnu|à vérifier|\bprix\b|sous-total|non renseigné/i);
});

test("les quantités des 123 recettes suivent le nombre de portions et les apports sont recomposés", ()=>{
  for(const recipe of recipes) {
    const p=plan(recipe);
    assert.equal(p.rows.length,recipe.ingredients.length);
    assert.ok(p.matched>0 && p.matched<=p.rows.length);
    assert.ok(p.priced<=p.matched);
    if(p.close) assert.ok(p.complete);
    for(const [i,row] of p.rows.entries()) {
      assert.equal(row.label,recipe.ingredients[i][0]);
      if(row.offer) assert.equal(db.shops[row.offer.id][2],"92110");
      if(row.multiplier) assert.ok(row.multiplier>=.65 && row.multiplier<=1.35);
      if(!row.product) assert.equal(row.macros,undefined);
    }
    for(const k of ["kcal","protein","carbs","fat"]) {
      const expected=p.rows.reduce((sum,row)=>row.macros ? sum+row.amount*row.product[k]/100 : sum,0);
      assert.ok(Math.abs(p.totals[k]-expected)<1e-8,recipe.id);
      if(p.close) assert.ok(Math.abs(p.totals[k]-recipe[k])<=recipe[k]*.10);
    }
  }
  const p=plan(), twice=plan(bibimbap,"92110",2);
  assert.ok(p.close);
  assert.equal(p.rows[0].method,"dry");
  assert.equal(twice.rows[0].amount,p.rows[0].amount*2);
  assert.ok(p.sameStore>=2);
  assert.ok(p.priced<p.pending.length);
});

test("un magasin et une référence peuvent être choisis manuellement", ()=>{
  const p=plan();
  const other=p.stores.at(-1);
  const selected=plan(bibimbap,"Clichy",1,other.id);
  assert.equal(selected.store.id,other.id);
  const code=p.rows[0].alternatives.at(-1).product.code;
  assert.equal(plan(bibimbap,"Clichy",1,"",{0:code}).rows[0].product.code,code);
  assert.equal(plan(bibimbap,"Clichy",1,"",{0:"introuvable"}).rows[0].product.code,p.rows[0].product.code);
});

test("déjà chez moi enlève uniquement les achats, conserve la valeur du plat et permet une restauration", ()=>{
  const p=plan();
  const withoutRice=purchases(p,[0]);
  assert.equal(withoutRice.home.length,1);
  assert.equal(withoutRice.pending.length,p.pending.length-1);
  assert.equal(withoutRice.priced,p.priced-1);
  assert.ok(withoutRice.cost<p.cost);
  assert.deepEqual(withoutRice.totals,p.totals);
  assert.doesNotMatch(shoppingText(withoutRice),/Riz sec|Riz Sushi/);
  const empty=purchases(p,p.rows.map((_,i)=>i));
  assert.equal(empty.cost,0);
  assert.equal(shoppingText(empty),"");
  assert.equal(storeGroups(empty).length,0);
  assert.equal(shoppingText(purchases(empty)),shoppingText(p));
});

test("le partage par magasin isole ses articles et son sous-total sans perdre les autres ingrédients", ()=>{
  const p=purchases(plan(),[2,4]);
  const all=shoppingText(p);
  assert.equal(all.split("• ").length-1,p.pending.length);
  const groups=storeGroups(p);
  assert.ok(groups.length>=2);
  assert.equal(groups.flatMap(g=>g.items).length,p.pending.length);
  for (const group of groups) {
    const text=shoppingText(p,group.id);
    assert.ok(text.includes(group.name) && text.includes(p.recipe.name));
    assert.equal(text.split("• ").length-1,group.items.length);
    for (const r of group.items) assert.ok(text.includes(r.method==="dry"?"Riz sec":r.label));
    for (const other of groups.filter(g=>g!==group)) assert.ok(!text.includes("\n"+other.name+"\n"));
    if(group.id==="other") assert.doesNotMatch(text,/€|Sous-total/);
  }
  assert.equal(shoppingText(p,"absent"),"");
});

test("deux lignes d'un même article peuvent partager le même paquet", ()=>{
  const row=plan().rows[0];
  const repeated={rows:[{...row,amount:200},{...row,amount:250}]};
  const basket=purchases(repeated);
  assert.equal(row.offer.pack,500);
  assert.equal(basket.cost,row.offer.price);
  assert.equal(purchases(repeated,[1]).cost,basket.cost);
});
