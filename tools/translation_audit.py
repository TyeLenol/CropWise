#!/usr/bin/env python3
"""Report candidate coverage only (not linguistic accuracy). No network requests."""
import json,re
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]/'web/src/locales'
english=json.loads((ROOT/'en.json').read_text())
for code in ('en','tw','ga','ee'):
 data=json.loads((ROOT/f'{code}.json').read_text())
 unique=sum(1 for k,v in data.items() if k in english and v!=english[k])
 problems=[]
 for k,v in data.items():
  a=set(re.findall(r'{{(\w+)}}',english.get(k,'')))
  b=set(re.findall(r'{{(\w+)}}',v))
  if k not in english or a!=b:problems.append(k)
 print(f'{code}: {unique}/{len(english)} candidate non-English strings; {len(problems)} key/variable mismatches')
 if problems:print('  Check:',', '.join(problems))
print('These are unverified draft candidates, not a measurement of translation accuracy.')
