"""Build a price-only ID guard from byte-verified, fixed catalogue sources; no network or TS execution."""
import argparse,ast,collections,hashlib,json,pathlib,re,signal,tarfile
COMMIT='f4c5c759a18d154fba6de71d96c49a56eac73602'
TOKEN=re.compile(r'''\s+|//[^\r\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|-?\d+|[A-Za-z_$][A-Za-z0-9_$]*|[\[\]{}:,]''')

def literal_variants(text):
 if not isinstance(text,str) or len(text)>65536:raise ValueError('Invalid literal size')
 tokens=[];pos=0
 while pos<len(text):
  m=TOKEN.match(text,pos)
  if not m:raise ValueError('Nonliteral syntax')
  token=m.group();pos=m.end()
  if not token.isspace() and not token.startswith(('//','/*')):tokens.append(token)
 if len(tokens)>50000:raise ValueError('Too many tokens')
 cursor=0
 def value(depth=0):
  nonlocal cursor
  if depth>16 or cursor>=len(tokens):raise ValueError('Incomplete literal')
  token=tokens[cursor];cursor+=1
  if token in ('[','{'):
   closing=']' if token=='[' else '}';out=[] if token=='[' else {}
   while cursor<len(tokens) and tokens[cursor]!=closing:
    if token=='{':
     key=tokens[cursor];cursor+=1
     if key.startswith(('"',"'")):key=ast.literal_eval(key)
     elif not re.fullmatch(r'[A-Za-z_$][A-Za-z0-9_$]*',key):raise ValueError('Invalid key')
     if key in out or cursor>=len(tokens) or tokens[cursor]!=':':raise ValueError('Duplicate or invalid key')
     cursor+=1;out[key]=value(depth+1)
    else:out.append(value(depth+1))
    if cursor<len(tokens) and tokens[cursor]==',':cursor+=1
    elif cursor>=len(tokens) or tokens[cursor]!=closing:raise ValueError('Invalid separator')
   if cursor>=len(tokens):raise ValueError('Unclosed literal')
   cursor+=1;return out
  if token.startswith(('"',"'")):return ast.literal_eval(token)
  if re.fullmatch(r'-?\d+',token):return int(token)
  if token in ('true','false','null'):return {'true':True,'false':False,'null':None}[token]
  raise ValueError('Executable or unknown expression')
 parsed=value()
 if cursor!=len(tokens):raise ValueError('Trailing expression')
 return parsed

def main():
 p=argparse.ArgumentParser()
 for n in ['primary-index','archive','output','report']:p.add_argument('--'+n,type=pathlib.Path,required=True)
 a=p.parse_args();raw=a.primary_index.read_bytes();sha=hashlib.sha256(raw).hexdigest()
 assert sha=='eb64bf33a3866238e99d0f23192b30c134362f8e644a0ed00252a86248066c8a','Unpinned index'
 index=json.loads(raw);assert len(index)==21431
 wanted={};rows_by_path=collections.defaultdict(list)
 for key,row in index.items():
  assert row['id']==key
  for path,digest in [(row['sourcePath'],row['sourceSha256']),(row['set']['path'],row['set']['sha256'])]:
   assert path not in wanted or wanted[path]==digest
   wanted[path]=digest
  rows_by_path[row['sourcePath']].append(row)
 entries=[];seen=set();holds=collections.Counter();expanded=0
 with tarfile.open(a.archive,'r|gz') as archive:
  for member in archive:
   expanded+=member.size;assert expanded<=512*1024*1024
   prefix,_,relative=member.name.partition('/');assert prefix=='cards-database-'+COMMIT
   if relative not in wanted:continue
   assert member.isfile() and member.size<=1048576 and relative not in seen
   data=archive.extractfile(member).read();assert hashlib.sha256(data).hexdigest()==wanted[relative]
   seen.add(relative);text=data.decode('utf-8')
   for row in rows_by_path[relative]:
    literal=row.get('variantsLiteral')
    if not literal or not re.search(r'\bvariants\s*:\s*'+re.escape(literal),text):holds['noExplicitNativeVariants']+=1;continue
    try:variants=literal_variants(literal)
    except (ValueError,SyntaxError):holds['nonliteral']+=1;continue
    if not isinstance(variants,list):holds['legacyVariants']+=1;continue
    for variant in variants:
     if not isinstance(variant,dict) or set(variant)-{'type','thirdParty'}:holds['specialVariant']+=1;continue
     finish={'normal':'n','holo':'h','reverse':'r'}.get(variant.get('type'))
     if not finish:holds['unknownFinish']+=1;continue
     if not row.get('nativeLiteralNameEn') or not re.fullmatch(r'\d+',row['set'].get('officialCountLiteral') or ''):holds['missingNameOrDenominator']+=1;continue
     for field,provider in [('tcgplayer','TCGplayer'),('cardmarket','Cardmarket')]:
      product=variant.get('thirdParty',{}).get(field)
      if type(product)is not int or not 0<product<2**53:continue
      entries.append(dict(key='tcgdex:en:'+row['id'],language='en',name=row['nativeLiteralNameEn'],setName=row['set']['nameEn'],setCode=row['setId'],number=row['localId'],total=row['set']['officialCountLiteral'],provider=provider,providerProductId=str(product),finish=finish,sourceSha256=row['sourceSha256']))
 assert seen==set(wanted),'Missing native bytes'
 owners=collections.defaultdict(set)
 for r in entries:owners[(r['provider'],r['providerProductId'])].add(r['key'])
 ambiguous={p for p,keys in owners.items() if len(keys)!=1}
 entries=[r for r in entries if (r['provider'],r['providerProductId']) not in ambiguous]
 encoded=json.dumps(entries,ensure_ascii=False,separators=(',',':'))
 manifest=dict(version=1,primaryCommit=COMMIT,primaryIndexSha256=sha,entriesSha256=hashlib.sha256(encoded.encode()).hexdigest(),entries=entries)
 a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
 report=dict(entries=len(entries),keys=len({r['key'] for r in entries}),physicalEnglishKeys=21431,verifiedFiles=len(seen),ambiguousProviders=len(ambiguous),holds=dict(holds),japanese='held: no compiled native provenance',sourceRequests=0,sourceCodeExecuted=False,manifestBytes=a.output.stat().st_size)
 a.report.write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report))
if __name__=='__main__':main()
