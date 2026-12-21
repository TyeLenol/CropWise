import asyncio
from datetime import date

from backend import climate, services


def test_snapshots_cover_demo_towns():
    for name, lat, lon in [('tamale', 9.40, -0.84), ('techiman', 7.59, -1.93), ('ho', 6.60, 0.47)]:
        for dataset in ('monthly', 'climatology'):
            payload, info = climate.power_snapshot(dataset, lat, lon)
            assert payload is not None and info['name'] == name
    assert climate.power_snapshot('monthly', 5.0, 5.0) == (None, None)


def test_snapshot_used_only_when_nasa_fails(monkeypatch, tmp_path):
    monkeypatch.setattr(services, 'CACHE_PATH', tmp_path / 'cache.sqlite3')

    async def offline(*args, **kwargs):
        raise services.ProviderUnavailable('offline')
    monkeypatch.setattr(services, 'request_json', offline)
    report = asyncio.run(climate.climate_report(9.40, -0.84, today=date(2027, 6, 1)))
    assert any('saved copy of the NASA data' in w for w in report['warnings'])
    # The saved copy keeps the years it was downloaded for.
    assert report['period'].startswith('2021')
    # Tamale has one rainy season; this is the contrast the demo shows.
    assert len(report['seasons']['seasons']) == 1


def test_no_snapshot_means_no_data(monkeypatch, tmp_path):
    monkeypatch.setattr(services, 'CACHE_PATH', tmp_path / 'cache.sqlite3')

    async def offline(*args, **kwargs):
        raise services.ProviderUnavailable('offline')
    monkeypatch.setattr(services, 'request_json', offline)
    try:
        asyncio.run(climate.climate_report(5.0, 5.0))
    except services.ProviderUnavailable:
        return
    raise AssertionError('expected ProviderUnavailable when there is no live data and no saved copy')
