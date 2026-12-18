// Les dépenses se calculent par conditionnement. Les apports utilisent la quantité consommée.
const keys = ["kcal","protein","carbs","fat"];
const oils = new Set(["oil","fryoil","sesameoil","oliveoil","peanutoil","palmoil","mustardoil"]);
export const normalize = value => String(value).trim().toLowerCase().replaceAll("œ","oe")
  .normalize("NFD").replace(/\p{M}/gu,"").replace(/[^a-z0-9]+/g," ").trim();

export function localShops(db, zone) {
  const match=normalize(zone);
  return Object.entries(db.shops).filter(([, [,city,zip]]) =>
    match && [normalize(city),zip,normalize(city+" "+zip),normalize(zip+" "+city)].includes(match));
}

export function asProduct(db, code) {
  const row=db.products[code];
  if (!row) return null;
  const {name,brand,unit,kcal,protein,carbs,fat,stores,photo}=row;
  return {code,name,brand,unit,kcal,protein,carbs,fat,stores,edition:"2026",france:1,
    photo:photo ? "https://images.openfoodfacts.org/images/products/"+photo : ""};
}

// Le poids acheté est distinct du poids cuisiné. Seules les références
// explicitement retenues peuvent remplacer un ingrédient d’une recette.
function alternatives(db, recipe, locations, networks, choices) {
  const rules=recipe.source==="forkue" ? db.equivalents||{} : {};
  const ingredients=db.recipes[recipe.id];
  const shared=new Map();
  for (const [key,amount] of ingredients) {
    const rule=rules[key];
    if(rule?.with && ingredients.some(([k])=>k===rule.with) && db.products[rule.code])
      shared.set(rule.with,{rule,amount});
  }
  return ingredients.map(([key,amount,method],i)=>{
    const [label,value,unit]=recipe.ingredients[i];
    const linked=shared.get(key);
    const rule=linked?.rule||rules[key];
    if(rule?.with && !linked && shared.has(rule.with))
      return {key,label,value,unit,method:"shared",options:[],expected:0};
    const accepted=Boolean(rule?.ask && choices[key]===true);
    let codes=db.matches[rule?.from||key]||[];
    if(rule?.ask)codes=accepted?[rule.code]:[];
    if(linked)codes=[rule.code];
    const title=rule?.ask&&!accepted ? label : rule?.title||label;
    const decision=rule?.ask ? {recipe:recipe.id,key,accepted,ask:rule.ask,original:label} : null;
    const options=codes.map(code=>{
      const product=asProduct(db,code);
      const offers=(db.products[code].offers||[]).filter(([id])=>locations.has(id))
        .map(([id,price,pack,date,source,format])=>({id,price,pack,date,source,format,
          rate:price/pack,shop:db.shops[id][0]}));
      const shops=[...new Set([...offers.map(x=>x.shop),...networks(product)])];
      const factor=oils.has(key) && product.unit==="g" ? .92 : 1;
      const ratio=rule?.dry ? rule.dry/rule.cooked : 1;
      const base=amount===null||rule?.volumeOnly ? null : amount*factor*ratio/recipe.servings;
      return {product,offers,shops,base,pack:code===rule?.code?rule.pack:null};
    });
    if(accepted || (rule?.dry && options.length))method="converted";
    return {key,label,title,value,unit,method,options,expected:amount/recipe.servings,
      rule,decision,brine:linked ? linked.amount/recipe.servings : 0};
  });
}

// On compare les prix d'une même denrée à quantité égale, jamais deux prix de paquets bruts.
function rankStores(lines,db) {
  const scores=new Map(),chains=new Map();
  for (const {options} of lines) {
    const prices=new Map();
    for (const {offers} of options) for (const {id,rate} of offers) {
      prices.set(id,Math.min(prices.get(id)??Infinity,rate));
    }
    const best=Math.min(...prices.values());
    for (const [id,rate] of prices) {
      const row=scores.get(id)||{id,shop:db.shops[id][0],count:0,score:0};
      row.count++;
      row.score+=.65+.35*best/rate;
      scores.set(id,row);
    }
    for (const shop of new Set(options.flatMap(opt=>opt.shops))) chains.set(shop,(chains.get(shop)||0)+1);
  }
  const stores=[...scores.values()].sort((a,b)=>b.score-a.score || b.count-a.count || a.id.localeCompare(b.id));
  const groups=[...chains].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0],"fr"));
  return {stores,groups};
}

function choose(line,store,chain,count) {
  const bestRate=Math.min(...line.options.flatMap(o=>o.offers.map(a=>a.rate)));
  const spend=(o,a)=>a.price*Math.ceil((o.base||1)*count/a.pack);
  const lowestSpend=Math.min(...line.options.flatMap(o=>o.offers.map(a=>spend(o,a))));
  const ranked=line.options.map(o=>{
    const score=a=>.55*bestRate/a.rate+.45*lowestSpend/spend(o,a)+(a.id===store?.id ? .52 : 0)+(a.shop===chain ? .16 : 0);
    const offer=o.offers.slice().sort((a,b)=>score(b)-score(a) || b.date.localeCompare(a.date))[0];
    const network=o.shops.includes(chain) ? chain : o.shops[0];
    const weight=offer ? 1+score(offer) : (network && network===chain ? .65 : network ? .18 : 0);
    return {...o,offer,network:offer?.shop||network,weight};
  }).sort((a,b)=>b.weight-a.weight);
  const {options,...ingredient}=line;
  return {...ingredient,...ranked[0],alternatives:ranked};
}

// Descente par coordonnées sur quatre erreurs relatives. On borne l'écart de quantité
// et on laisse fixes les pièces, assaisonnements et quantités non mesurées.
function balance(rows,recipe) {
  const target=keys.map(k=>recipe[k]);
  const scales=target.map((v,i)=>Math.max(v,[100,10,15,8][i]));
  const sum=[0,0,0,0];
  const variable=[];
  let incomplete=false, missingMain=false;
  for (const row of rows) {
    delete row.multiplier;
    if (row.key==="water" || row.method==="taste") continue;
    if (row.method==="shared") { incomplete=true; continue; }
    if (!row.product || !row.base || row.method==="frying") {
      incomplete=true;
      if (row.method!=="frying" && (!row.expected || row.expected>5)) missingMain=true;
      continue;
    }
    const nutritionBase=row.rule?.nutritionPrepared ? row.expected : row.base;
    const contribution=keys.map(k=>row.product[k]*nutritionBase/100);
    contribution.forEach((v,i)=>sum[i]+=v);
    row.multiplier=1;
    if (row.base>=5 && ["","dry","spoon"].includes(row.method) &&
      (row.unit==="g" || row.unit==="kg" || oils.has(row.key)) && contribution[0]>=18) {
      variable.push({row,contribution});
    }
  }
  if (!missingMain) {
    for(let n=0;n<28;n++) for (const {row,contribution:v} of variable) {
      const regularization=.004;
      let numerator=regularization*(1-row.multiplier),denominator=regularization;
      for(let j=0;j<4;j++) {
        numerator+=v[j]*(target[j]-sum[j])/scales[j]**2;
        denominator+=(v[j]/scales[j])**2;
      }
      const updated=Math.max(.65,Math.min(1.35,row.multiplier+numerator/denominator));
      v.forEach((value,i)=>sum[i]+=value*(updated-row.multiplier));
      row.multiplier=updated;
    }
  }
  const loss=sum.reduce((acc,v,i)=>acc+((v-target[i])/scales[i])**2,0);
  return {complete:!incomplete,loss,missingMain};
}

const rounded=n=>Math.round(n*1000)/1000;

// Ne pas acheter un emballage supplémentaire pour le seul ajustement des
// macros. Le poids demandé par la recette reste toujours couvert.
export function packageChoice(base,target,pack,allowExtra=false) {
  if(!(pack>0 && base>0 && target>base))return null;
  const normal=Math.ceil(rounded(base)/pack), extra=Math.ceil(rounded(target)/pack);
  if(extra<=normal)return null;
  const limit=rounded(normal*pack);
  return {normal,extra,pack,limit,target,allowExtra,amount:allowExtra?target:limit};
}

export function recommend(db,recipe,count,zone,networks,preferred="",overrides={},choices={}) {
  if (!zone.trim() || !Number.isFinite(count) || count<=0) return null;
  const locations=new Set(localShops(db,zone).map(([id])=>id));
  const lines=alternatives(db,recipe,locations,networks,choices);
  const {stores,groups}=rankStores(lines,db);
  const store=stores.find(s=>s.id===preferred)||stores[0];
  const chain=store?.shop || groups[0]?.[0];
  const rows=lines.map((l,i)=>{
    const row=choose(l,store,chain,count);
    const override=row.alternatives.find(a=>a.product.code===overrides[i]);
    return override ? {...row,...override} : row;
  });
  // À couverture et magasin équivalents, affiner le choix de la référence.
  // Une modification manuelle reste prioritaire. Le surcoût unitaire est borné.
  const baseline=balance(rows,recipe);
  let minLoss=baseline.loss;
  if (!baseline.missingMain) for (let i=0;i<rows.length;i++) {
    const row=rows[i];
    if (overrides[i] || !row.base || row.base*row.product.kcal/100<10 || !row.multiplier) continue;
    let preferred=row;
    for (const opt of row.alternatives.slice(1,12)) {
      if (opt.network!==row.network || opt.offer?.id!==row.offer?.id ||
        (row.offer && (opt.offer.rate>row.offer.rate*1.12 ||
          Math.ceil(opt.base*count/opt.offer.pack)*opt.offer.price >
          Math.ceil(row.base*count/row.offer.pack)*row.offer.price*1.12))) continue;
      rows[i]={...row,...opt};
      const {loss}=balance(rows,recipe);
      if (loss+0.0001<minLoss) {
        preferred=rows[i];
        minLoss=loss;
      }
    }
    rows[i]=preferred;
  }
  const {complete}=balance(rows,recipe);
  const totals={kcal:0,protein:0,carbs:0,fat:0};
  let matched=0;
  for (const row of rows) {
    if (row.brine) row.brine=rounded(row.brine*count);
    if(row.rule && row.unit==="slice")row.slices=row.value*count/recipe.servings;
    if (!row.product) continue;
    matched++;
    row.originalAmount=row.base ? rounded(row.base*count) : null;
    const target=row.base ? rounded(row.base*(row.multiplier??1)*count) : null;
    row.pack=row.offer?.pack || row.pack;
    row.package=packageChoice(row.originalAmount,target,row.pack,choices["pack/"+row.key]===true);
    row.amount=row.package?.amount ?? target;
    if(row.package)row.multiplier=row.amount/(row.base*count);
    if (row.multiplier) {
      const consumed=row.rule?.nutritionPrepared ? row.expected*count : row.amount;
      row.macros=Object.fromEntries(keys.map(k=>[k,row.product[k]*consumed/100]));
      for (const k of keys) totals[k]+=row.macros[k];
    }
  }
  const close=complete && keys.every(k=>Math.abs(totals[k]-recipe[k]*count)<=recipe[k]*count*.10);
  return purchases({rows,stores,store,chain,matched,totals,complete,close,count});
}

// L’inventaire à la maison concerne les achats, jamais les apports du plat.
export function purchases(plan,owned=[]) {
  const hidden=new Set(owned);
  const packs=new Map();
  let sameStore=0,priced=0;
  const {store}=plan;
  const pending=[],home=[];
  for(const [index,row] of plan.rows.entries()) {
    if (row.key==="water" || row.method==="shared") continue;
    if (hidden.has(index)) {
      home.push({...row,index});
      continue;
    }
    pending.push({...row,index});
    if (row.offer && row.amount) {
      priced++;
      if (row.offer.id===store?.id) sameStore++;
      const id=row.offer.id+"/"+row.product.code;
      const record=packs.get(id)||{amount:0,offer:row.offer};
      record.amount+=row.amount;
      packs.set(id,record);
    }
  }
  const cost=[...packs.values()].reduce((s,{amount,offer})=>s+Math.ceil(amount/offer.pack)*offer.price,0);
  return {...plan,pending,home,priced,sameStore,cost};
}
