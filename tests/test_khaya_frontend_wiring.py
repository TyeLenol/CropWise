"""Sanity-check the distribution uses server proxy and language-first access."""
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

def test_proxy_only_from_frontend():
    speech=(ROOT/'web/src/components/AccessibilityBar.tsx').read_text()
    gate=(ROOT/'web/src/components/LanguageGate.tsx').read_text()
    translation=(ROOT/'web/src/components/LiveTranslation.tsx').read_text()
    for src in (speech,gate,translation):
        assert 'Ocp-Apim-Subscription-Key' not in src
        assert 'developer-api.khaya.ai' not in src
    assert '/api/language/speak' in speech and '/api/language/speak' in gate
    # Demo translation must never trigger expensive, failing API requests.
    assert '/api/language/translate-batch' not in translation
    assert "onState(language==='en'?'english':'demo')" in translation
    assert "import {text} from '../i18n'" in gate
    assert "I18nProvider" in (ROOT/'web/src/App.tsx').read_text()
    assert (ROOT/'web/src/locales/en.json').exists()


def test_backend_loads_private_env():
    main=(ROOT/'backend/main.py').read_text()
    assert 'from backend import config' in main
    assert "load_dotenv(ROOT/'.env'" in (ROOT/'backend/config.py').read_text()
    assert (ROOT/'SETUP_KEYS.bat').exists() and (ROOT/'CHECK_KEYS.bat').exists()
    # Local development MUST be allowed to have an untracked private .env.
    # Check the source template and Git ignore rule, not the developer's disk.
    ignored=(ROOT/'.gitignore').read_text().splitlines()
    assert '.env' in ignored
    template=(ROOT/'.env.example').read_text()
    assert 'CROPWISE_KHAYA_SUBSCRIPTION_KEY=' in template
    assert 'CROPWISE_KHAYA_SUBSCRIPTION_KEY=YOUR_' not in template
