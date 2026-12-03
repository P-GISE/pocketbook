import importlib.util,pathlib,unittest
file=pathlib.Path(__file__).with_name('build-primary-price-identity.py')
spec=importlib.util.spec_from_file_location('identity_builder',file);builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)

class IdentityParsing(unittest.TestCase):
 def test_literal_ids_ignore_comments_and_quoted_lookalikes(self):
  source='''[ // cardmarket: 111
   {type: "holo", note: "cardmarket: 222", thirdParty: {tcgplayer: 726574, cardmarket: 918980,},},
  ]'''
  self.assertEqual(builder.literal_cardmarket_ids(source),{918980})
 def test_executable_expressions_spreads_and_duplicate_keys_are_rejected(self):
  for source in ['[{thirdParty:{cardmarket:call()}}]','[...someVariable]','[{thirdParty:{cardmarket:1,cardmarket:2}}]','[{thirdParty:{cardmarket:1+2}}]']:
   with self.assertRaises(ValueError):builder.literal_cardmarket_ids(source)
 def test_unknown_id_shapes_do_not_become_numeric_ids(self):
  self.assertEqual(builder.literal_cardmarket_ids('[{thirdParty:{cardmarket:{en:123}}},{thirdParty:{cardmarket:"123"}}]'),set())
 def test_ambiguous_shared_products_are_removed_without_dropping_guarded_keys(self):
  result,ambiguous=builder.remove_ambiguous({'en:one':{1,2},'en:two':{2},'en:none':set()})
  self.assertEqual(result,{'en:one':{1},'en:two':set(),'en:none':set()});self.assertEqual(ambiguous,{2:['en:one','en:two']})

if __name__=='__main__':unittest.main()
