import test from "node:test";
import assert from "node:assert/strict";
import {formatAmount, addFood, dateKey, isFood, portion, totals} from "../nutrination/static/meals.js";

const food = {name:"Exemple", brand:"", code:"001", unit:"g", kcal:200, protein:10, carbs:20, fat:9};

test("quantités décimales françaises et valeurs non valides", () => {
  assert.equal(portion("150,5"), 150.5);
  assert.equal(portion("0.01"), 0.01);
  assert.equal(portion("10000"), 10000);
  for (const bad of [0, -1, "", " ", "2g", "1e2", "1.123", Infinity, NaN, 10001]) {
    assert.equal(portion(bad), null);
  }
});

test("une fiche sans les quatre apports ou incohérente est refusée", () => {
  assert.ok(isFood(food));
  for (const wrong of [{name:" "}, {unit:"kg"}, {protein:null}, {fat:NaN}, {kcal:0}, {carbs:95}]) {
    assert.ok(!isFood({...food,...wrong}));
  }
});

test("sommes par portion sans arrondis intermédiaires", () => {
  assert.deepEqual(totals([]), {kcal:0, protein:0, carbs:0, fat:0});
  assert.deepEqual(totals([{...food,amount:150}, {...food,amount:25,unit:"ml"}]),
                   {kcal:350, protein:17.5, carbs:35, fat:15.75});
  const result = totals(Array(10).fill({...food, kcal:1, amount:10}));
  assert.ok(Math.abs(result.kcal-1)<1e-12);
});

test("un ajout répété conserve la portion saisie et ne duplique pas la ligne", () => {
  const items = [];
  assert.ok(addFood(items,food));
  items[0].amount = 32.65;
  assert.ok(addFood(items,food));
  assert.equal(items.length,1);
  assert.equal(items[0].amount,132.65);
  items[0].amount = 9950;
  assert.equal(addFood(items,food),false);
  assert.equal(items[0].amount,9950);
  assert.equal(food.amount,undefined);
});

test("la clé de sauvegarde suit le jour local même à minuit", () => {
  assert.equal(dateKey(new Date(2026,0,2,0,1)), "2026-01-02");
});

test("un code commun conserve les deux bilans et accepte les anciennes sauvegardes", () => {
  const items = [{...food, amount: 25}];
  assert.ok(addFood(items, {...food, edition:"2017"}));
  assert.ok(addFood(items, {...food, edition:"2026", protein:12}));
  assert.deepEqual(items.map(p => [p.amount, p.protein]), [[125,10], [100,12]]);
  assert.equal(totals(items).protein, 24.5);
});

test("l’arrondi des portions tient compte des imprécisions binaires", () => {
  assert.equal(formatAmount(22.549999999999997), "22,6");
  assert.equal(formatAmount(22.54999), "22,5");
  assert.equal(formatAmount(22.549999999999997, 2), "22,55");
});
