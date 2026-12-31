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
    assert {'rainAmount','forecastRain','availableFarms','selectedCrops','next','farmName'} <= english.keys()
    for language in ('tw','ee'):
        data=json.loads((LOCALES/f'{language}.json').read_text())
        assert not (data.keys()-english.keys()),language
        for key,value in data.items():
            assert value.strip(),(language,key)
            assert phrases(value)==phrases(english[key]),(language,key)
    assert phrases(english['rainAmount'])=={'amount'}
    assert phrases(english['availableFarms'])=={'count'}
