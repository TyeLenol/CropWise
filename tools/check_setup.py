"""Print safe configuration diagnostics without revealing credentials."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend import config
from backend import khaya
import os
print('\nCropWise — connection checklist')
print('--------------------------------')
print('Private .env file:', 'found' if (config.ROOT/'.env').is_file() else 'missing (copy .env.example to .env or run ./cropwise.sh setup)')
print('Khaya translation + TTS:', 'key configured (not yet tested)' if config.khaya_key() else 'needs key')
print('Khaya key source:', config.khaya_key_source())
print('NASA POWER:', 'no key required')
print('Open-Meteo:', 'no key required')
print('NASA SMAP / GPM Earth Engine:', 'project configured (auth still needs checking)' if os.getenv('CROPWISE_EE_PROJECT') else 'optional project missing')
print('Ghana MoFA prices:', 'CSV download/import needed; no API key')
print('Local Khaya usage guard:', str(config.khaya_monthly_limit())+' uncached requests per UTC month (0 = disabled)')
print('\nThis check DOES NOT call Khaya. Test an actual translation in the running app.')
