"""Keeps the planting plan of each farm, and which option the farmer picked."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from backend import farm_profile, rotation


def store_plan(saved, report):
    now = datetime.now(timezone.utc).isoformat()
    # Stamp the owner here, so no stored plan can lack one.
    report = dict(report, sessionId=saved['sessionId'], profileUpdatedAt=saved['updatedAt'], profileKey=saved['profileKey'])
    with farm_profile.db() as db:
        db.execute('''INSERT INTO rotation_plans (session_id,profile_updated_at,report_json,updated_at) VALUES (?,?,?,?)
                      ON CONFLICT(session_id) DO UPDATE SET profile_updated_at=excluded.profile_updated_at,
                      report_json=excluded.report_json, updated_at=excluded.updated_at''',
                   (saved['sessionId'], saved['updatedAt'], json.dumps(report), now))
    return report


def belongs_to(report, saved):
    """True only when this plan was made for this farm, from its current answers."""
    if not isinstance(report, dict) or report.get('sessionId') != saved['sessionId']:
        return False
    if report.get('profileKey'):
        return report['profileKey'] == saved['profileKey']
    # Plans saved before profileKey existed carry the time of the answers instead.
    return report.get('profileUpdatedAt') == saved['updatedAt']


def _checked_report(report):
    """Keep only a plan's known fields, with bounded sizes, from an untrusted copy."""
    problem = rotation.RotationError('This saved plan could not be restored. Please make the plan again.')
    options = report.get('options') if isinstance(report, dict) else None
    if not isinstance(options, list) or not 1 <= len(options) <= 8:
        raise problem
    ids = []
    for option in options:
        if not isinstance(option, dict) or not isinstance(option.get('id'), str) or not isinstance(option.get('name'), str):
            raise problem
        seasons, soil = option.get('seasons'), option.get('soilHealth')
        if len(option['id']) > 60 or len(option['name']) > 200 or not isinstance(seasons, list) or not 1 <= len(seasons) <= 48:
            raise problem
        if not isinstance(soil, dict) or type(soil.get('index')) is not int:
            raise problem
        for s in seasons:
            if not isinstance(s, dict) or s.get('action') not in rotation.CATALOG and s.get('action') != rotation.REST:
                raise problem
            if type(s.get('year')) is not int or not isinstance(s.get('riskNotes'), list):
                raise problem
            if any(not isinstance(s.get(k), str) or len(s[k]) > 1000 for k in ('season', 'cropName', 'monthRange', 'why')):
                raise problem
            if any(not isinstance(n, str) or len(n) > 1000 for n in s['riskNotes']):
                raise problem
            if any(s.get(k) is not None and (not isinstance(s[k], str) or len(s[k]) > 200) for k in ('plantingWindow', 'harvestWindow')):
                raise problem
        ids.append(option['id'])
    if report.get('chosenOptionId') not in (None, *ids):
        raise problem
    return report


def rehydrate_plan(session_id, report):
    """Put a plan back from the browser's copy, if it still fits this farm's answers."""
    saved = rotation.ensure_complete(session_id)
    current = get_plan(saved)
    if current:
        return current
    report = _checked_report(report)
    if not belongs_to(report, saved):
        raise rotation.RotationError('This plan was made from different farm answers. Please update your plan.')
    return store_plan(saved, report)


def get_plan(saved):
    with farm_profile.db() as db:
        row = db.execute('SELECT report_json FROM rotation_plans WHERE session_id=?', (saved['sessionId'],)).fetchone()
    report = json.loads(row[0]) if row else None
    return report if report and belongs_to(report, saved) else None


def choose(saved, option_id):
    """Remember which plan the farmer picked. Home, the summary and advice all follow it."""
    report = get_plan(saved)
    if not report or option_id not in [o['id'] for o in report['options']]:
        raise rotation.RotationError('That plan was not found. Please open your plan again.')
    return store_plan(saved, dict(report, chosenOptionId=option_id))


def chosen_option(report):
    options = report.get('options') or []
    return next((o for o in options if o['id'] == report.get('chosenOptionId')), options[0] if options else None)


def update_option(saved, option_id, seasons):
    report = get_plan(saved)
    if not report:
        raise rotation.RotationError('No current plan was saved. Generate a plan first.')
    for option in report['options']:
        if option['id'] == option_id:
            option['seasons'] = seasons
            option['soilHealth'] = rotation._soil_index(seasons)
            option['addedCrops'] = sorted({i['crop'] for i in seasons if i['soilHealthAddition']})
            return store_plan(saved, report)
    raise rotation.RotationError('Plan choice not found. Please generate a plan again.')
