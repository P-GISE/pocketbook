"""Policy-held Fullcomp research: fresh cached evidence replay only; no network."""
import re,argparse,csv,datetime,hashlib,json,os,pathlib,time

def atomic(path,value):
    temp=path.with_suffix(path.suffix+'.tmp');temp.write_text(json.dumps(value,ensure_ascii=False,indent=2));os.replace(temp,path)

def main():
    p=argparse.ArgumentParser();p.add_argument('--offline',action='store_true');p.add_argument('--report');p.add_argument('--work-dir',required=True);p.add_argument('--coverage',required=True);p.add_argument('--pocket-exclusion');p.add_argument('--ttl-hours',type=float,default=24);p.add_argument('--max-collections',type=int,default=40);p.add_argument('--max-pages',type=int,default=20);p.add_argument('--fresh',action='store_true');a=p.parse_args()
    assert 0<a.ttl_hours<=24 and 1<=a.max_collections<=100 and 1<=a.max_pages<=20
    d=pathlib.Path(a.work_dir);d.mkdir(parents=True,exist_ok=True);(d/'products').mkdir(exist_ok=True)
    if not a.offline or a.fresh:
        atomic(d/'policy-hold-state.json',{'source':'fullcomp','status':'held','reason':'bulk_permission_unconfirmed','networkRequests':0,'observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat()})
        raise SystemExit(3)
    excluded=set()
    if a.pocket_exclusion:
        e=json.load(open(a.pocket_exclusion))
        values=e if isinstance(e,list) else e['keys'] if isinstance(e,dict) and isinstance(e.get('keys'),list) else list(e) if isinstance(e,dict) else None
        assert values is not None and all(isinstance(k,str) and k.startswith('tcgdex:') for k in values),'invalid pocket exclusion keys'
        excluded=set(values)
    coverage=list(csv.DictReader(open(a.coverage)));missing={x['catalog_key'] for x in coverage if x['language']=='ja' and not x['stored_evidence_sources'] and x['catalog_key']not in excluded}
    sets={k.split(':')[-1].rsplit('-',1)[0].lower() for k in missing};ledger=[]
    def fetch(url,file):
        cached=file.exists() and time.time()-file.stat().st_mtime<a.ttl_hours*3600 and not a.fresh
        if cached:b=file.read_bytes();assert len(b)<=4194304;observed=datetime.datetime.fromtimestamp(file.stat().st_mtime,datetime.timezone.utc).isoformat()
        else:
            raise RuntimeError('Offline fresh evidence missing or expired: '+str(file))
        ledger.append({'url':url,'sha256':hashlib.sha256(b).hexdigest(),'observedAt':observed,'bytes':len(b),'cached':cached});atomic(d/'requests.json',ledger)
        return json.loads(b) if file.suffix=='.json' else b.decode()
    robots=fetch('https://shopping.fullcomp.jp/robots.txt',d/'robots.txt')
    import urllib.robotparser
    robot=urllib.robotparser.RobotFileParser();robot.parse(robots.splitlines())
    for url in ['https://shopping.fullcomp.jp/collections.json','https://shopping.fullcomp.jp/collections/p_sv9a/products.json','https://shopping.fullcomp.jp/pages/info']:
        assert robot.can_fetch('Pocketbook',url),'robots disallows '+url
    fetch('https://shopping.fullcomp.jp/pages/info',d/'policy.html')
    cols=[]
    for page in range(1,11):
        rows=fetch(f'https://shopping.fullcomp.jp/collections.json?limit=250&page={page}',d/f'collections-{page}.json')['collections'];cols+=rows
        if len(rows)<250:break
    else:raise RuntimeError('collection pagination cap')
    assert len({c['id']for c in cols})==len(cols)
    atomic(d/'all-collections.json',cols)
    targets=[c for c in cols if c['handle'].startswith('p_') and (c['handle'][2:]in sets or c['handle']in ['p_retro','p_sm1','p_sm2','p_sm4','p_sm5','p_30thcardset'])]
    state={'schemaVersion':1,'source':'fullcomp','candidateCount':0,'excludedKeys':len(excluded),'observedAt':min(x['observedAt'] for x in ledger),'offline':True,'cacheReplay':True,'networkRequests':0,'policyStatus':'held','sourceCollections':len(cols),'missingJapanese':len(missing),'targets':targets,'processed':[],'failed':[],'next':[c['handle']for c in targets],'candidates':[],'status':'running'}
    for c in targets[:a.max_collections]:
        h=c['handle']
        try:
            detail=fetch(f'https://shopping.fullcomp.jp/collections/{h}.json',d/f'{h}-detail.json')['collection'];products=[]
            for page in range(1,a.max_pages+1):
                rows=fetch(f'https://shopping.fullcomp.jp/collections/{h}/products.json?limit=250&page={page}',d/'products'/f'{h}-{page}.json')['products'];products+=rows
                if len(rows)<250:break
            else:raise RuntimeError('product pagination cap')
            assert len({v['id']for v in products})==len(products)
            complete=detail['products_count']==len(products)
            for product in products:
                match=re.fullmatch(r'\[([^\[\]]+)\](.+?)【([^【】]+)】(\d+)/(\d+)',product['title'])
                if match:
                    key='tcgdex:ja:'+match[1]+'-'+match[4]
                    if key in missing and any(v.get('available') is True and v.get('title') in ['中古A','中古B'] for v in product['variants']):
                        state['candidates'].append({'key':key,'collection':h,'productId':product['id'],'handle':product['handle'],'title':product['title'],'qualified':False,'reason':'official_finish_review_required'})
            state['candidateCount']=len(state['candidates'])
            state['processed'].append({'handle':h,'declared':detail['products_count'],'public':len(products),'complete':complete,'reason':None if complete else 'declared_public_count_mismatch'})
        except Exception as e:state['failed'].append({'handle':h,'reason':str(e)})
        done={z['handle']for z in state['processed']+state['failed']};state['next']=[x['handle']for x in targets if x['handle']not in done];atomic(d/'discovery-state.json',state)
        print(h,flush=True)
    state['observedAt']=min(x['observedAt'] for x in ledger)
    state['status']='complete' if not state['failed'] and not state['next'] else 'partial';state['note']='Offline research replay only; policy held; candidates are unqualified and are not fresh collection or approved live coverage.';atomic(d/'discovery-state.json',state)
    if state['status']=='complete':
        atomic(d/'last-successful.json',state)
        if a.report:atomic(pathlib.Path(a.report),state)
    else:raise SystemExit(2)

if __name__=='__main__':main()
