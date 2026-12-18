import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync, readdirSync} from "node:fs";
import {prepareRecipe, quantity, filterRecipes, minutes} from "../nutrination/static/recipes.js";
import {addFood, addRecipe, isFood, isMealItem, isRecipe, totals} from "../nutrination/static/meals.js";

const assets = new URL("../nutrination/static/", import.meta.url);
const rows = JSON.parse(readFileSync(new URL("recettes.json", assets))).map(prepareRecipe);
const chicken = rows.find(row=>row.id === "gong-bao-chicken");
const search = (query="", filters={}, order="selection") => filterRecipes(rows, query, filters, order);

test("260 fiches complètes avec leurs apports par portion", () => {
  assert.equal(rows.length, 260);
  const world = search("",{collection:"unitools"});
  assert.equal(world.length,123);
  assert.equal(new Set(rows.map(r=>r.id)).size, rows.length);
  assert.equal(new Set(world.map(r=>r.country)).size, 92);
  for (const r of rows) {
    assert.match(r.id, /^[a-z0-9-]+$/);
    assert.ok(r.name && r.category && r.family && r.countryName, r.id);
    assert.ok(r.servings > 0 && r.prep >= 0 && r.cook >= 0, r.id);
    if (r.source==="forkue") {
      assert.equal(r.url,"https://forkue.com/recipe/"+r.id+"/");
      assert.ok(minutes(r)>0 && minutes(r)<=30,r.id);
      assert.ok(r.kcal>0 && [r.protein,r.carbs,r.fat].every(v=>Number.isFinite(v) && v>=0),r.id);
    } else assert.ok(r.protein >= 30 && r.kcal >= 400 && r.kcal <= 650, r.id);
    assert.ok(r.steps.length >= 3 && r.steps.every(s=>s.trim().length > 0), r.id);
    assert.ok(r.ingredients.length && r.credit.author && r.credit.license, r.id);
    assert.equal(new URL(r.credit.url).protocol, "https:");
    assert.equal(new URL(r.credit.licenseUrl).hostname, "creativecommons.org");
    for (const [label, value, unit] of r.ingredients) {
      assert.ok(label && (unit === "toTaste" ? value === null : value > 0), r.id);
      assert.doesNotMatch(quantity(value, unit, 1, r.servings), /undefined|NaN|Infinity/, r.id);
    }
    const meal = [];
    assert.ok(addRecipe(meal,r,1), r.id);
    assert.equal(totals(meal).protein,r.protein);
  }
});

test("une photo WebP distincte par recette, sans fichier orphelin", () => {
  const dir = new URL("recettes/",assets);
  assert.deepEqual(readdirSync(dir).filter(p=>p.endsWith(".webp")).sort(),rows.map(r=>r.id+".webp").sort());
  const hashes = rows.map(r=>{
    const bytes = readFileSync(new URL(r.id+".webp",dir));
    assert.equal(bytes.toString("ascii",0,4),"RIFF");
    assert.equal(bytes.toString("ascii",8,12),"WEBP");
    return createHash("sha256").update(bytes).digest("hex");
  });
  assert.equal(new Set(hashes).size,rows.length);
});

test("recherche sur plusieurs mots, accents, pays, famille et filtres cumulés", () => {
  assert.equal(search("chine poulet cacahuetes")[0].id,chicken.id);
  assert.equal(search("bœuf").length,search("boeuf").length);
  assert.equal(search("",{time:"45"}).length,151);
  assert.equal(search("",{collection:"unitools",family:"Poisson et fruits de mer"}).length,31);
  assert.equal(search("",{min:"650",max:"420"}).length,0);
  const filters = {category:"Plat",family:"Volaille",time:45,protein:38,min:470,max:470};
  assert.ok(search("poulet",filters).includes(chicken));
  assert.ok(!search("poulet",{...filters,protein:39}).includes(chicken));
  assert.ok(!search("poulet",{...filters,time:34}).includes(chicken));
  const order = rows.map(r=>r.id);
  for (const [sort,key] of [["kcal",r=>r.kcal],["time",minutes],["protein",r=>-r.protein]]) {
    const values=search("",{},sort).map(key);
    assert.deepEqual(values,values.slice().sort((a,b)=>a-b));
  }
  assert.deepEqual(rows.map(r=>r.id),order);
});

test("les quantités des ingrédients partent du rendement de la recette", () => {
  const [,q,u]=chicken.ingredients[0];
  assert.equal(quantity(q,u,1.5,chicken.servings),"187,5 g");
  assert.equal(quantity(1,"kg",0.5,4),"125 g");
  assert.equal(quantity(2,"l",1,5),"400 ml");
  assert.equal(quantity(1,"clove",2,1),"2 gousses");
  assert.equal(quantity(null,"toTaste",2,6),"Selon le goût");
  assert.equal(quantity(1,"tsp",0.01,8),"< 0,01 c. à café");
});

test("un repas mixte conserve les bases par portion, par 100 g et par 100 ml", () => {
  const items = [];
  assert.ok(addRecipe(items,chicken,1.5));
  assert.deepEqual(totals(items),{kcal:705,protein:57,carbs:33,fat:36});
  assert.ok(isRecipe(items[0]) && !isFood(items[0]));
  const food={name:"Exemple",code:"01234",brand:"",unit:"g",protein:10,carbs:20,fat:9,kcal:200};
  assert.ok(addFood(items,food));
  items[1].amount=75;
  assert.ok(addFood(items,{...food,unit:"ml",code:"02345"}));
  items[2].amount=25;
  const restored = JSON.parse(JSON.stringify(items)).filter(isMealItem);
  assert.deepEqual(totals(restored),{kcal:905,protein:67,carbs:53,fat:45});
  assert.ok(addRecipe(restored,chicken,0.5));
  assert.equal(restored.length,3);
  assert.equal(restored[0].amount,2);
  assert.equal(totals(restored).kcal,1140);
  assert.ok(!("ingredients" in restored[0]));
});

test("quantités invalides et débordements refusés sans modifier le repas", () => {
  const meal = [];
  for (const amount of [0,-1,NaN,Infinity,0.001,10001]) assert.equal(addRecipe(meal,chicken,amount),false);
  assert.equal(addRecipe(meal,{...chicken,id:"../invalide"},1),false);
  assert.equal(addRecipe(meal,{...chicken,protein:null},1),false);
  assert.equal(meal.length,0);
  assert.ok(addRecipe(meal,chicken,9999.99));
  assert.equal(addRecipe(meal,chicken,1),false);
  assert.equal(meal[0].amount,9999.99);
  assert.ok(!isMealItem({...meal[0],unit:"g"}));
});

test("les recettes faciles se filtrent par durée totale et quantité de protéines", () => {
  const quick={collection:"forkue"};
  const easy=search("",quick);
  assert.equal(easy.length,137);
  assert.equal(easy.flatMap(r=>r.ingredients).length,1170);
  assert.equal(search("",{...quick,proteinMax:"14.99"}).length,36);
  assert.equal(search("",{...quick,protein:"15",proteinMax:"29.99"}).length,50);
  assert.equal(search("",{...quick,protein:"30"}).length,51);
  const rest=easy.filter(r=>r.rest);
  assert.equal(rest.length,4);
  for (const r of rest) {
    assert.ok(!search("",{time:r.prep+r.cook}).includes(r));
    assert.ok(search("",{time:minutes(r)}).includes(r));
  }
  assert.equal(search("poulet courgettes",quick)[0].id,"garlic-butter-chicken-and-zucchini");
});
