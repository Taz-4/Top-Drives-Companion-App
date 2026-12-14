// Pure experimental calculations; not yet connected to application UI.
const RARITY_RESALE_VALUES = Object.freeze({"Common":125,"Uncommon":250,"Rare":1000,"Super Rare":2500,"Ultra Rare":12500,"Epic":65000,"Legendary":275000});
function calculatePackLuck(variant, rarities) {
    const slots = Object.values(variant || {});
    if (!slots.length || !Array.isArray(rarities) || !rarities.length || rarities.length % slots.length || rarities.some(r => !Object.hasOwn(RARITY_RESALE_VALUES,r))) return null;
    if (slots.some(s => Object.entries(s).some(([r,p]) => !Object.hasOwn(RARITY_RESALE_VALUES,r) || !Number.isFinite(p) || p < 0) || Math.abs(Object.values(s).reduce((a,b)=>a+b,0)-100)>1e-8)) return null;
    const high = r => RARITY_RESALE_VALUES[r]>=12500;
    let expectedValue=0, expectedHigh=0;
    for(const s of slots) for(const [r,p] of Object.entries(s)){expectedValue+=RARITY_RESALE_VALUES[r]*p/100; if(high(r)) expectedHigh+=p/100;}
    const copies=rarities.length/slots.length;
    expectedValue*=copies; expectedHigh*=copies;
    const actualValue=rarities.reduce((a,r)=>a+RARITY_RESALE_VALUES[r],0), actualHigh=rarities.filter(high).length;
    // Independent-slot approximation, bounded to 25 cards; sorted reveal order is irrelevant to total value.
    let percentile=null;
    if(rarities.length<=25){
        let dist=new Map([[0,1]]);
        for(let i=0;i<copies;i++) for(const s of slots){
            const next=new Map();
            for(const [v,q] of dist) for(const [r,p] of Object.entries(s)) if(p>0){
                const k=v+RARITY_RESALE_VALUES[r]; next.set(k,(next.get(k)||0)+q*p/100);
            }
            dist=next;
        }
        // A total outside the modeled support indicates an incompatible outcome.
        if(dist.has(actualValue)) percentile=100*[...dist].reduce((a,[v,p])=>a+p*(v<actualValue?1:v===actualValue?0.5:0),0);
    }
    return {actualValue,expectedValue,actualHigh,expectedHigh,weightedLuck:100*actualValue/expectedValue,highRarityLuck:expectedHigh?100*actualHigh/expectedHigh:null,percentile};
}

 // Aggregate complete, known packs only. Exact convolution for up to 25 cards.
function summarizePackLuck(pulls) {
    const groups=new Map();
    for(const p of pulls) {
        if(p.is_legacy) continue;
        const key=p.pack_group_id?'group:'+p.pack_group_id:'row:'+p.id;
        if(!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(p);
    }
    let actualValue=0,expectedValue=0,actualHigh=0,expectedHigh=0,excluded=0, included=0;
    const slots=[];
    const exclusionReasons={};
    const reject=(type,reason)=>{excluded++;const key=type+' — '+reason;exclusionReasons[key]=(exclusionReasons[key]||0)+1;};
    for(const g of groups.values()){
        const p=g[0], type=canonicalPackType(p.pack_type), variantKey=x=>!x.pack_subtype||x.pack_subtype.trim().toLowerCase()==='regular'?'Regular':'Not regular';
        const variant=PACK_ODDS_DATA[type]?.[variantKey(p)];
        const base=Object.values(variant||{});
        if(!base.length){reject(type||'Unknown', 'No odds for '+variantKey(p));continue;}
        if(g.length%base.length){reject(type,'Unexpected card count: '+g.length);continue;}
        if(g.some(x=>canonicalPackType(x.pack_type)!==type||variantKey(x)!==variantKey(p)||!Object.hasOwn(RARITY_RESALE_VALUES,x.car_rarity))){reject(type,'Mixed metadata or unknown rarity');continue;}
        if(g.length>1 && (new Set(g.map(x=>Number(x.slot_number))).size!==g.length||g.some(x=>!Number.isInteger(Number(x.slot_number))||Number(x.slot_number)<1||Number(x.slot_number)>g.length))){reject(type,'Missing or invalid slot numbers');continue;}
        included++;
        for(const x of g){actualValue+=RARITY_RESALE_VALUES[x.car_rarity];actualHigh+=Number(RARITY_RESALE_VALUES[x.car_rarity]>=12500);}
        for(let i=0;i<g.length;i++){
            const s=base[i%base.length];slots.push(s);
            for(const [rarity,pct] of Object.entries(s)){expectedValue+=RARITY_RESALE_VALUES[rarity]*pct/100; if(RARITY_RESALE_VALUES[rarity]>=12500)expectedHigh+=pct/100;}
        }
    }
    let percentile=null;
    if(slots.length&&slots.length<=25){
        let dist=new Map([[0,1]]);
        for(const s of slots){const next=new Map();for(const [v,q] of dist)for(const [rarity,p] of Object.entries(s))if(p>0){const k=v+RARITY_RESALE_VALUES[rarity];next.set(k,(next.get(k)||0)+q*p/100);}dist=next;}
        if(dist.has(actualValue))percentile=100*[...dist].reduce((a,[v,p])=>a+p*(v<actualValue?1:v===actualValue?.5:0),0);
    }
    return {actualValue,expectedValue,actualHigh,expectedHigh,included,excluded,weightedLuck:expectedValue?100*actualValue/expectedValue:null,highRarityLuck:expectedHigh?100*actualHigh/expectedHigh:null,percentile,exclusionReasons,cardCount:slots.length};
}
