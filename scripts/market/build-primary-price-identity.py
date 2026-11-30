"""Build a price-only ID guard from byte-verified, fixed catalogue sources; no network or TS execution."""
import argparse,ast,collections,hashlib,json,pathlib,re,signal,tarfile
COMMIT='f4c5c759a18d154fba6de71d96c49a56eac73602'
TOKEN=re.compile(r'''\s+|//[^\r\n]*|/\*[\s\S]*?\*/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|-?\d+|[A-Za-z_$][A-Za-z0-9_$]*|[\[\]{}:,]''')

def literal_cardmarket_ids(text):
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
 if not isinstance(parsed,list):return set()
 result=set()
 for variant in parsed:
  third=variant.get('thirdParty') if isinstance(variant,dict) else None
  product=third.get('cardmarket') if isinstance(third,dict) else None
  if type(product)is int and 0<product<2**53:result.add(product)
 return result

def remove_ambiguous(rows):
 owners=collections.defaultdict(list)
 for key,ids in rows.items():
  for product in ids:owners[product].append(key)
 ambiguous={p:sorted(keys) for p,keys in owners.items() if len(keys)>1}
 return {key:set(ids)-ambiguous.keys() for key,ids in rows.items()},ambiguous

def main():
 p=argparse.ArgumentParser(description=__doc__)
 for name in ['primary-index','pocket-exclusion','reference-map','holds','archive','output','report']:p.add_argument('--'+name,type=pathlib.Path,required=True)
 a=p.parse_args();signal.signal(signal.SIGALRM,lambda *args:(_ for _ in ()).throw(TimeoutError('Identity build time budget')));signal.alarm(180)
 digest=lambda b:hashlib.sha256(b).hexdigest()
 primary_bytes=a.primary_index.read_bytes();native=json.loads(primary_bytes);pocket=json.loads(a.pocket_exclusion.read_bytes())
 assert isinstance(pocket,dict) and len(pocket)==2480 and all(k.startswith('tcgdex:en:') for k in pocket)
 physical={k:v for k,v in native.items() if 'tcgdex:en:'+k not in pocket}
 assert len(native)==len(physical)==21431,'The fixed primary index must contain physical English cards only'
 wanted={};card_paths=set();set_paths=set();by_path=collections.defaultdict(list)
 def expect(path,sha):
  assert isinstance(path,str) and not pathlib.PurePosixPath(path).is_absolute() and '..' not in pathlib.PurePosixPath(path).parts
  assert re.fullmatch('[a-f0-9]{64}',sha)
  assert path not in wanted or wanted[path]==sha
  wanted[path]=sha
 for key,row in physical.items():
  assert row['id']==key
  expect(row['sourcePath'],row['sourceSha256']);card_paths.add(row['sourcePath']);by_path[row['sourcePath']].append(row)
  if row.get('set',{}).get('path'):
   expect(row['set']['path'],row['set']['sha256']);set_paths.add(row['set']['path'])
 verified=set();literal_verified=set();unverified_literals=[];total=0
 with tarfile.open(a.archive,'r|gz') as archive:
  for member in archive:
   total+=member.size
   assert total<=512*1024*1024,'Archive expansion limit'
   prefix,_,relative=member.name.partition('/')
   assert prefix=='cards-database-'+COMMIT
   if relative not in wanted:continue
   assert member.isfile() and 0<member.size<=1048576 and relative not in verified
   raw=archive.extractfile(member).read(1048577);assert digest(raw)==wanted[relative],relative
   # Legacy index defaults may not occur in source. They cannot authorize new IDs.
   for row in by_path.get(relative,[]):
    literal=row.get('variantsLiteral')
    if literal is not None:
     if re.search(r'\bvariants\s*:\s*'+re.escape(literal),raw.decode('utf-8')):literal_verified.add(row['id'])
     else:unverified_literals.append(row['id'])
   verified.add(relative)
 assert verified==set(wanted),'Missing fixed source bytes'
 references=json.loads(a.reference_map.read_bytes());holds=json.loads(a.holds.read_bytes());held={(r['key'],r['productId']) for r in holds}
 fallback=collections.defaultdict(set)
 for row in references:
  if row['key'].startswith('tcgdex:en:') and (row['key'],row['productId']) not in held:fallback[row['key']].add(row['productId'])
 expected={};native_keys=0;fallback_keys=0;errors=[]
 for key,row in physical.items():
  canonical='tcgdex:en:'+key;ids=set()
  if key in literal_verified:
   try:ids=literal_cardmarket_ids(row['variantsLiteral'])
   except (ValueError,SyntaxError) as error:errors.append({'key':canonical,'reason':str(error)})
  ids={i for i in ids if (canonical,i) not in held}
  if ids:native_keys+=1
  else:
   ids=fallback.get(canonical,set());fallback_keys+=bool(ids)
  expected[canonical]=set(ids)
 expected,ambiguous=remove_ambiguous(expected)
 entries=[[key,sorted(ids)] for key,ids in sorted(expected.items())]
 encoded=json.dumps(entries,ensure_ascii=False,separators=(',',':')).encode()
 data={'version':'tcgdex-en-price-identity-20261130','primaryCommit':COMMIT,'primaryIndexSha256':digest(primary_bytes),'entriesSha256':digest(encoded),'entries':entries}
 a.output.parent.mkdir(parents=True,exist_ok=True);a.output.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 blocked=[r for r in references if r['key'] in expected and r['productId'] not in expected[r['key']]]
 report={'physicalEnglishKeys':21431,'digitalPocketExcluded':2480,'verifiedCardFiles':len(card_paths),'verifiedSetFiles':len(set_paths),'verifiedFiles':len(verified),'verifiedLiteralKeys':len(literal_verified),'unverifiedIndexDefaults':unverified_literals,'archiveBytes':a.archive.stat().st_size,'archiveSha256':digest(a.archive.read_bytes()),'primaryIndexSha256':digest(primary_bytes),'entriesSha256':data['entriesSha256'],'nativeIdKeys':native_keys,'existingVerifiedMapFallbackKeys':fallback_keys,'keysWithExpectedIds':sum(bool(v) for v in expected.values()),'keysWithoutProvenIds':sum(not v for v in expected.values()),'ambiguousProducts':ambiguous,'literalParseErrors':errors,'existingReferenceTuplesRejected':blocked,'raikouPeers':{k:sorted(expected[k]) for k in ['tcgdex:en:me06-033','tcgdex:en:me06-121','tcgdex:en:me06-136']},'sourceRequests':0,'sourceCodeExecuted':False}
 a.report.parent.mkdir(parents=True,exist_ok=True);a.report.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
 print(json.dumps({k:v for k,v in report.items() if k not in ['ambiguousProducts','literalParseErrors','existingReferenceTuplesRejected','unverifiedIndexDefaults']},ensure_ascii=False));print(json.dumps({'ambiguousProducts':len(ambiguous),'literalParseErrors':len(errors),'unverifiedIndexDefaults':len(unverified_literals),'existingReferenceTuplesRejected':len(blocked)}))

if __name__=='__main__':main()
