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
