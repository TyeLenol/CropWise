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


def test_ui_uses_local_context_without_live_translation():
    app=(ROOT/'web/src/App.tsx').read_text()
    i18n=(ROOT/'web/src/i18n.tsx').read_text()
    home=(ROOT/'web/src/pages/DashboardPage.tsx').read_text()
    assert '<I18nProvider' in app
    # Check use of the hook regardless of whitespace or code formatting.
    import re
    assert 'const t=useT();' in home or 'const t = useT();' in home
    assert "t('rainAmount',{amount:" in home
    assert 'fetch(' not in i18n and 'httpx' not in i18n
    assert 'document.documentElement.lang' in i18n
    assert "vars[name]===undefined?'—':String(vars[name])" in i18n
    assert 'window.google' not in i18n
