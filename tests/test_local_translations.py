"""Local phrase pack must be offline, parameter-safe, and frank about gaps."""
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
LOCALES=ROOT/'web/src/locales'

def phrases(s):
    import re
    return set(re.findall(r'\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}',s))

def test_local_phrase_catalog_integrity():
    english=json.loads((LOCALES/'en.json').read_text())
    assert len(english)>=100
    assert {'myFarms','rainVolume','acresWithBoundary'} <= english.keys()
    for language in ('tw','ee'):
        data=json.loads((LOCALES/f'{language}.json').read_text())
        assert not (data.keys()-english.keys()),language
        for key,value in data.items():
            assert value.strip(),(language,key)
            assert phrases(value)==phrases(english[key]),(language,key)
    assert phrases(english['acresWithBoundary'])=={'area'}

def test_every_text_name_used_by_the_app_exists_and_none_is_left_over():
    import re
    from tools.translation_review import SOURCE,calls,LITERAL,unquote
    english=json.loads((LOCALES/'en.json').read_text())
    code='\n'.join(p.read_text() for p in SOURCE.rglob('*.ts*'))
    literals={unquote(x) for x in re.findall(LITERAL,code)}
    names={unquote(x) for call in calls(code) for x in re.findall(LITERAL,call)}
    missing={n for n in names if re.fullmatch(r'[a-z]+(?:[A-Z][a-z]+)+',n)}-english.keys()
    assert not missing
    assert not {k for k in english if not k.startswith('crop.')}-literals
