import test from "node:test";
import assert from "node:assert/strict";
import {foodKind, foodIcon} from "../nutrination/static/food-icons.js";
import {retailers, sameSign} from "../nutrination/static/retailers.js";

test("Le pictogramme décrit l’aliment, même si la marque est une enseigne", () => {
  for (const [name, kind] of [
    ["Blanc de poulet", "volaille"], ["Riz basmati", "riz"], ["Brocolis en fleurettes","brocoli"],
    ["Pâtes aux œufs","pates"], ["Œufs plein air","oeuf"], ["Bœuf haché","viande"],
    ["Chocolat noir","chocolat"], ["Coca-Cola","jus"], ["Légumes", "legume"],
    ["Poireau", "legume"], ["Tomates cerises","tomate"], ["Saumon fumé","poisson"],
    ["Flocons d’avoine", "cereales"], ["Fraises", "fraise"], ["Champignons", "champignon"]
  ]) {
    const food = {name, brand:"Carrefour"};
    assert.equal(foodKind(food), kind, name);
    assert.ok(foodIcon(food).includes('data-food="'+kind+'"'));
    assert.doesNotMatch(foodIcon(food), /undefined|<img|Carrefour/);
  }
  assert.equal(foodKind({name:"Original", category:"Legumes"}),"lentilles");
  assert.notEqual(foodIcon({protein:10,carbs:0,fat:0}),foodIcon({protein:0,carbs:10,fat:0}));
});

test("Les lieux de vente priment sur les associations de marque et conservent leur nom", () => {
  const product = {code:"003212", brand:"Saint Alby"};
  assert.deepEqual(retailers(product),[{name:"Lidl", file:"lidl.svg", declared:false}]);
  const shops = retailers({...product, stores:"Intermarche, Intermarché; Épicerie du coin"});
  assert.equal(shops.length,2);
  assert.deepEqual(shops[0],{name:"Intermarché",file:"intermarche.png",declared:true});
  assert.equal(shops[1].file,undefined);
  assert.equal(shops[1].name,"Épicerie du coin");
  assert.ok(sameSign("Picard",retailers({brand:"Picard",code:"21"})));
  assert.deepEqual(retailers({...product, brand:"Danone"}),[]);
  assert.deepEqual(retailers({...product, code:"local-1"}),[]);
});
