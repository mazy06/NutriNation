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

function alternatives(db, recipe, locations, networks) {
  return db.recipes[recipe.id].map(([key,amount,method],i)=>{
    const [label,value,unit]=recipe.ingredients[i];
    const options=(db.matches[key]||[]).map(code=>{
      const product=asProduct(db,code);
      const offers=(db.products[code].offers||[]).filter(([id])=>locations.has(id))
        .map(([id,price,pack,date,source,format])=>({id,price,pack,date,source,format,
          rate:price/pack,shop:db.shops[id][0]}));
      const shops=[...new Set([...offers.map(x=>x.shop),...networks(product)])];
      const factor=oils.has(key) && product.unit==="g" ? .92 : 1;
      const base=amount === null ? null : amount*factor/recipe.servings;
      return {product,offers,shops,base};
    });
    return {key,label,value,unit,method,options,expected:amount/recipe.servings};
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
    if (!row.product || !row.base || row.method==="frying") {
      incomplete=true;
      if (row.method!=="frying" && (!row.expected || row.expected>5)) missingMain=true;
      continue;
    }
    const contribution=keys.map(k=>row.product[k]*row.base/100);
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

export function recommend(db,recipe,count,zone,networks,preferred="",overrides={}) {
  if (!zone.trim() || !Number.isFinite(count) || count<=0) return null;
  const locations=new Set(localShops(db,zone).map(([id])=>id));
  const lines=alternatives(db,recipe,locations,networks);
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
        (row.offer && (opt.offer.rate>row.offer.rate*1.12 || opt.offer.price>row.offer.price*1.12))) continue;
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
    if (!row.product) continue;
    matched++;
    row.amount=row.base ? Math.round(row.base*(row.multiplier??1)*count*1000)/1000 : null;
    if (row.multiplier) {
      row.macros=Object.fromEntries(keys.map(k=>[k,row.product[k]*row.amount/100]));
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
    if (row.key==="water") continue;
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
