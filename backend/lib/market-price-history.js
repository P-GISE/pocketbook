const {getPool,dialect}=require('./db')
const {setTimeout:sleep}=require('node:timers/promises')

const enabled=()=>dialect==='postgres'&&process.env.POCKETBOOK_MARKET_PRICE_HISTORY==='1'
const day=now=>new Date(now+9*60*60*1000).toISOString().slice(0,10)

function observation(params,kind,offer){
    return [params.key,kind==='buyback'?'':params.country,params.grade,kind,offer.currency,offer.seller,offer.url]
}

async function saveSnapshots(observations,observedDay,pool=getPool()){
    for(let i=0;i<observations.length;i+=500){
        const batch=observations.slice(i,i+500)
        await pool.execute(`INSERT INTO market_price_history
            (catalog_key,country,grade,kind,currency,seller,source_url,observed_day,amount_minor)
            VALUES ${batch.map(()=>'(?,?,?,?,?,?,?,?,?)').join(',')}
            ON CONFLICT DO NOTHING`,batch.flatMap(({params,kind,offer})=>[
            ...observation(params,kind,offer),observedDay,offer.amountMinor
        ]))
    }
}

async function withHistory(params,offers,now=Date.now()){
    if(!enabled()||(!offers.totals.length&&!offers.buyback))return offers
    try{
        const [rows]=await getPool().execute(`SELECT DISTINCT ON (kind,currency,seller,source_url)
            kind,currency,seller,source_url,observed_day::text AS day,amount_minor
            FROM market_price_history WHERE catalog_key=? AND grade=? AND observed_day<?
            AND ((kind='purchase' AND country=?) OR (kind='buyback' AND country=''))
            ORDER BY kind,currency,seller,source_url,observed_day DESC`,[params.key,params.grade,day(now),params.country])
        const attach=(kind,offer)=>{
            const prior=rows.find(row=>row.kind===kind&&row.currency===offer.currency&&row.seller===offer.seller&&row.source_url===offer.url)
            if(!prior||!Number.isSafeInteger(prior.amount_minor))return offer
            return {...offer,previousAmountMinor:prior.amount_minor,changeMinor:offer.amountMinor-prior.amount_minor,previousDay:prior.day}
        }
        return {...offers,totals:offers.totals.map(offer=>attach('purchase',offer)),
            ...(offers.buyback?{buyback:attach('buyback',offers.buyback)}:{})}
    }catch(error){
        console.error('Market price history lookup failed',error.code||'UNKNOWN')
        return {...offers,historyUnavailable:true}
    }
}

async function refresh(now=Date.now()){
    for(const source of ['./cash-reference','./capefear-cash-reference','./hare2-cash-reference','./f2f-cash-reference']){
        try{
            await require(source).refreshCashReferences(now)
        }catch(error){
            console.error('Daily cash reference refresh failed',source,error.code||'UNKNOWN',String(error.message||'').replace(/[\r\n]/g,' ').slice(0,160))
        }
    }
    try{
        await require('./mir-purchase-offers').refreshOffers(now)
    }catch(error){
        console.error('Daily MIR purchase offer refresh failed',error.code||'UNKNOWN')
    }
    try{
        await require('./fullcomp-expanded-offers').refreshOffers(now)
    }catch(error){
        console.error('Daily Fullcomp purchase offer refresh failed',error.code||'UNKNOWN')
    }
    try{
        await require('./totalcards-expanded-offers').refreshOffers(now)
    }catch(error){
        console.error('Daily Total Cards purchase offer refresh failed',error.code||'UNKNOWN')
    }
    let foilCityHistory=[]
    try{
        const refreshed=await require('./foilcity-expanded-offers').refreshOffers(now)
        if(refreshed?.replaced)foilCityHistory=refreshed.historyObservations||[]
    }catch(error){
        console.error('Daily Foil City purchase offer refresh failed',error.code||'UNKNOWN')
    }
    if(foilCityHistory.length)await saveSnapshots(foilCityHistory,day(now))
    try{
        await require('./market-reference').refreshReferences(now)
    }catch(error){
        console.error('Daily market reference refresh failed',error.code||'UNKNOWN')
    }
    const {purchaseOffers,snapshotMarkets,isFoilCityMarket,isClutchMarket,isGames401Market}=require('./purchase-offers')
    const markets=await snapshotMarkets()
    const observedDay=day(now)
    let rows=[]
    for(const params of markets){
        // Foil City requests a five-second crawl interval.
        if(isFoilCityMarket(params))await sleep(5000)
        else if(isClutchMarket(params)||isGames401Market(params))await sleep(1000)
        const offers=await purchaseOffers(params)
        for(const offer of offers.totals)rows.push({params,kind:'purchase',offer})
        if(offers.buyback)rows.push({params,kind:'buyback',offer:offers.buyback})
        if(rows.length>=500){
            await saveSnapshots(rows,observedDay)
            rows=[]
        }
    }
    if(rows.length)await saveSnapshots(rows,observedDay)
}

function startDailyRefresh(){
    if(!enabled()||process.env.POCKETBOOK_MARKET_PRICE_REFRESH!=='1')return
    const tick=async()=>{
        let delay
        try{
            const now=Date.now()
            await refresh(now)
            console.log('Daily market refresh cycle finished',day(now))
            delay=Math.max(1000,Date.parse(day(now)+'T15:00:00Z')-Date.now())
        }catch(error){
            console.error('Daily market price refresh failed',error.code||'UNKNOWN')
            delay=15*60*1000
        }
        setTimeout(tick,delay).unref()
    }
    setTimeout(tick,10000).unref()
}

module.exports={day,enabled,saveSnapshots,withHistory,refresh,startDailyRefresh}
