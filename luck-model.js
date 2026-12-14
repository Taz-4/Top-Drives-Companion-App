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
function summarizePackLuck(pulls, calculatePercentile=true) {
    const groups=new Map();
    for(const p of pulls) {
        if(p.is_legacy) continue;
        const key=p.pack_group_id?'group:'+p.pack_group_id:'row:'+p.id;
        if(!groups.has(key)) groups.set(key,[]);
        groups.get(key).push(p);
    }
    let actualValue=0,expectedValue=0,actualHigh=0,expectedHigh=0,excluded=0, included=0;
    const slots=[];
    const actualCounts=Object.fromEntries(Object.keys(RARITY_RESALE_VALUES).map(r=>[r,0]));
    const expectedCounts={...actualCounts};
    const eligiblePulls=[];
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
        included++;eligiblePulls.push(...g);
        for(const x of g){actualCounts[x.car_rarity]++;actualValue+=RARITY_RESALE_VALUES[x.car_rarity];actualHigh+=Number(RARITY_RESALE_VALUES[x.car_rarity]>=12500);}
        for(let i=0;i<g.length;i++){
            const s=base[i%base.length];slots.push(s);
            for(const [rarity,pct] of Object.entries(s)){expectedCounts[rarity]+=pct/100;expectedValue+=RARITY_RESALE_VALUES[rarity]*pct/100; if(RARITY_RESALE_VALUES[rarity]>=12500)expectedHigh+=pct/100;}
        }
    }
    let percentile=null;
    if(calculatePercentile&&slots.length&&slots.length<=25){
        let dist=new Map([[0,1]]);
        for(const s of slots){const next=new Map();for(const [v,q] of dist)for(const [rarity,p] of Object.entries(s))if(p>0){const k=v+RARITY_RESALE_VALUES[rarity];next.set(k,(next.get(k)||0)+q*p/100);}dist=next;}
        if(dist.has(actualValue))percentile=100*[...dist].reduce((a,[v,p])=>a+p*(v<actualValue?1:v===actualValue?.5:0),0);
    }
    const large=calculatePercentile&&slots.length>25?modelLargePercentile(slots,actualValue):{percentile,percentileMethod:slots.length?'exact':null};
    percentile=large.percentile;
    return {actualCounts,expectedCounts,eligiblePulls,percentileMethod:large.percentileMethod,actualValue,expectedValue,actualHigh,expectedHigh,included,excluded,weightedLuck:expectedValue?100*actualValue/expectedValue:null,highRarityLuck:expectedHigh?100*actualHigh/expectedHigh:null,percentile,exclusionReasons,cardCount:slots.length};
}

// Fourier inversion on the $125 lattice. For large supports, use a
// mean-centred circular window of at least +/- 20 standard deviations.
// Chebyshev bounds the probability outside that window by 0.25%.
function modelLargePercentile(slots,actualValue){
    const groups=new Map();let min=0,max=0,mean=0,variance=0;
    for(const s of slots){
        const key=JSON.stringify(s);
        if(!groups.has(key))groups.set(key,{entries:Object.entries(s).filter(([,p])=>p>0).map(([r,p])=>[RARITY_RESALE_VALUES[r]/125,p/100]),count:0});
        groups.get(key).count++;
    }
    for(const g of groups.values()){
        const m=g.entries.reduce((a,[v,p])=>a+v*p,0);
        min+=g.count*Math.min(...g.entries.map(e=>e[0]));max+=g.count*Math.max(...g.entries.map(e=>e[0]));
        mean+=g.count*m;variance+=g.count*g.entries.reduce((a,[v,p])=>a+p*(v-m)**2,0);
    }
    const target=actualValue/125;
    if(target<min||target>max)return {percentile:null,percentileMethod:null};
    if(!variance)return {percentile:50,percentileMethod:'exact'};
    const radius=Math.ceil(20*Math.sqrt(variance))+2;
    let n=1;while(n<Math.min(max-min+1,2*radius+1))n*=2;
    const full=n>=max-min+1, start=full?min:Math.floor(mean)-Math.floor(n/2);
    if(target<start||target>=start+n)return {percentile:target<start?0:100,percentileMethod:'approximate'};
    const re=new Float64Array(n),im=new Float64Array(n);
    re[0]=1;
    for(let k=1;k<=n/2;k++){
        const angle=-2*Math.PI*k/n;let ar=1,ai=0;
        for(const g of groups.values()){
            let br=0,bi=0;
            for(const [v,p] of g.entries){br+=p*Math.cos(angle*v);bi+=p*Math.sin(angle*v);}
            const mag=Math.min(1,Math.hypot(br,bi))**g.count,phase=Math.atan2(bi,br)*g.count;
            const cr=mag*Math.cos(phase),ci=mag*Math.sin(phase),r=ar*cr-ai*ci;
            ai=ar*ci+ai*cr;ar=r;
        }
        const c=Math.cos(-angle*start),s=Math.sin(-angle*start);
        re[k]=ar*c-ai*s;im[k]=ar*s+ai*c;
        if(k<n/2){re[n-k]=re[k];im[n-k]=-im[k];}
    }
    // Inverse radix-2 FFT.
    for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j^=bit;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}
    for(let len=2;len<=n;len*=2){
        const angle=2*Math.PI/len,wr=Math.cos(angle),wi=Math.sin(angle);
        for(let i=0;i<n;i+=len){let cr=1,ci=0;for(let j=0;j<len/2;j++){
            const a=i+j,b=a+len/2,r=re[b]*cr-im[b]*ci,s=re[b]*ci+im[b]*cr;
            re[b]=re[a]-r;im[b]=im[a]-s;re[a]+=r;im[a]+=s;
            const next=cr*wr-ci*wi;ci=cr*wi+ci*wr;cr=next;
        }}
    }
    const idx=target-start;let cdf=0;for(let i=0;i<idx;i++)cdf+=Math.max(0,re[i]/n);
    cdf+=Math.max(0,re[idx]/n)/2;
    return {percentile:100*Math.min(1,Math.max(0,cdf)),percentileMethod:full?'exact':'approximate'};
}
