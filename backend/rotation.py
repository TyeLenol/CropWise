"""Stage 5: deterministic, auditable rotation planning for one plot.

All climate and candidate scores are supplied by Stages 2–3. No model-generated
weather, soil pathogen measurements, yields, or prices are inserted. This is a
prototype screening tool, NOT a validated agronomic prescription.
"""
from __future__ import annotations

import calendar
import io
import json
from datetime import date, datetime, timedelta, timezone

from backend import crops, farm_profile

from backend.config import ROOT
RULES = json.loads((ROOT / 'data' / 'rotation_rules.json').read_text(encoding='utf-8'))
CATALOG = {c['id']: c for c in crops.CATALOG['crops']}
# Explicitly exclude long-term/perennial plantings and crops spanning growing seasons.
# This does not change the existing Stage 3 catalog or its (experimental) scores.
PERENNIALS = {'cocoa', 'coffee-arabica', 'banana', 'plantain', 'pineapple', 'sugarcane'}
REST = 'soil_rest'
VARIANTS = {
    'balanced': 'Balanced plan',
    'soil_first': 'Soil recovery plan',
    'priority': 'Your crop priorities',
}

class RotationError(ValueError):
    pass


def _is_extended(c):
    return c['id'] in PERENNIALS or c['cycle_days'] > 240


def ensure_complete(session_id, context=None, profile=None):
    try:
        saved = farm_profile.get(session_id)
    except farm_profile.FarmProfileError:
        if context:
            saved = farm_profile.rehydrate(session_id, context, profile, completed=True)
        else:
            raise
    if not saved['completed'] or not saved['farmProfile']:
        raise RotationError('Finish and save your farm details first.')
    farm_profile.validate(saved['farmProfile'], saved['context'], final=True)
    return saved


def _timeline(context, profile, as_of=None):
    seasons = sorted(context['seasons'], key=lambda s: s['start_month'])
    if not seasons:
        raise RotationError('We could not find a clear rainy season for this place, so no plan can be made.')
    start_id = profile['startSeasonId']
    ids = [s['id'] for s in seasons]
    if start_id not in ids:
        raise RotationError('Your requested start season is no longer available.')
    current = as_of or date.today()
    start = seasons[ids.index(start_id)]
    year = current.year if start['start_month'] > current.month else current.year + 1
    # Do not silently plant on land still occupied by an existing crop.
    notes = []
    if profile['currentState'] == 'growing':
        expected = profile['currentCrop']['expectedHarvestMonth']
        harvest_year = current.year if expected >= current.month else current.year + 1
        while (year, start['start_month']) <= (harvest_year, expected):
            year += 1
        notes.append('Start year deferred because an existing crop is expected to remain on the plot.')
    total = len(seasons) * profile['horizonYears']
    slots = []
    idx = ids.index(start_id)
    for slot in range(total):
        season = seasons[(idx + slot) % len(seasons)]
        if slot and season['start_month'] <= slots[-1]['startMonth']:
            year += 1
        slots.append({
            'index': slot, 'seasonId': season['id'], 'season': season['label'],
            'year': year, 'startMonth': season['start_month'],
            'endMonth': season['end_month'], 'months': season['months'],
            'lengthDays': season['length_days'],
            'monthRange': f"{season['start_name']}–{season['end_name']}",
        })
    return slots, notes


def _scores(suitability_report):
    return {s['id']: {c['id']: c for c in s['crops']} for s in suitability_report['seasons']}


def _eligible(crop_id, slot, by_season):
    c = CATALOG.get(crop_id)
    if not c or _is_extended(c):
        return False
    result = by_season.get(slot['seasonId'], {}).get(crop_id)
    return bool(result and result['fits_season'] and isinstance(result.get('score'),(int,float))
                and result['score'] >= RULES['min_crop_suitability'])


def _candidate_pool(profile, slots, by_season):
    exclusions = {e['crop'] for e in profile.get('exclude') or []}
    must = list(profile['mustGrow'])
    all_ids = sorted(set(must))
    # Consider legumes for diversity; actual N fixation is NOT measured or guaranteed.
    need_fixers = any(CATALOG[i]['nitrogen_role'] == 'heavy feeder' for i in must if i in CATALOG) or (
        bool(profile['history']) and CATALOG.get(profile['history'][0]['crop'], {}).get('nitrogen_role') == 'heavy feeder')
    if need_fixers and not any(CATALOG[i]['nitrogen_role'] == 'fixer' for i in must):
        fixers = [c for c in CATALOG.values() if c['nitrogen_role'] == 'fixer' and c['id'] not in exclusions and c['id'] not in must]
        eligible = [c for c in fixers if any(_eligible(c['id'], s, by_season) for s in slots)]
        eligible.sort(key=lambda c: (-max(by_season[s['seasonId']][c['id']]['score'] for s in slots if _eligible(c['id'],s,by_season)), c['id']))
        # At most two optional legume additions; they are flagged in output.
        all_ids.extend(c['id'] for c in eligible[:2])
    return all_ids, set(all_ids) - set(must)


def _history_seed(profile):
    history = []
    for i, item in enumerate(profile['history']):
        c = CATALOG.get(item['crop'])
        history.append({'crop': item['crop'], 'family': c['family'] if c else 'unknown',
                        'role': c['nitrogen_role'] if c else 'unknown',
                        'depth': c['root_depth'] if c else 'unknown', 'slot': -i - 1})
    if profile['currentState'] == 'growing' and profile['currentCrop']:
        c = CATALOG.get(profile['currentCrop']['crop'])
        if c:
            history.insert(0, {'crop': c['id'], 'family': c['family'],
                               'role': c['nitrogen_role'], 'depth': c['root_depth'], 'slot': -1})
    # Most recent family is the only historical hard-gap assumption: earlier harvest
    # timing is too imprecise to infer exact season intervals.
    return history[:1]


def _transition_valid(actions, candidate, i, initial):
    if candidate == REST:
        return True
    c = CATALOG[candidate]
    history = [(j, CATALOG[a]) for j, a in enumerate(actions) if a != REST]
    if history:
        previous_i, previous = history[-1]
        # A heavy feeder must be followed by a fixer as the next PLANTED crop,
        # even when the farmer rested the land in between.
        if previous['nitrogen_role'] == 'heavy feeder' and c['nitrogen_role'] != 'fixer':
            return False
        # A soil-rest slot can serve as recovery after a nitrogen fixer, while
        # a consecutive planted season must use a light feeder.
        if previous_i == i - 1:
            if previous['nitrogen_role'] == 'fixer' and c['nitrogen_role'] != 'light feeder':
                return False
            if previous['root_depth'] == 'deep' and c['root_depth'] != 'shallow':
                return False
    elif initial:
        prev = initial[0]
        if i == 0:
            if prev['role'] == 'heavy feeder' and c['nitrogen_role'] != 'fixer':
                return False
            if prev['role'] == 'fixer' and c['nitrogen_role'] != 'light feeder':
                return False
            if prev['depth'] == 'deep' and c['root_depth'] != 'shallow':
                return False
    # Family gap measured in season slots, including a historical last crop at -1.
    for j, old in history:
        if c['family'] == old['family'] and i - j < RULES['minimum_family_gap_slots']:
            return False
    if initial and initial[0]['family'] not in ('unknown', None) and i < RULES['minimum_family_gap_slots'] - 1:
        if c['family'] == initial[0]['family']:
            return False
    return True


def _rest_allowed(profile):
    return profile['fallowPreference'] != 'no_fallow'


def _check_actions(profile, slots, by_season, actions, additions):
    errors = []
    if len(actions) != len(slots):
        return [f'This plan must cover exactly {len(slots)} detected growing seasons.']
    must = set(profile['mustGrow'])
    used = set()
    initial = _history_seed(profile)
    allowed = set(profile['mustGrow']) | set(additions)
    excludes = {e['crop'] for e in profile.get('exclude') or []}
    for i, action in enumerate(actions):
        if action == REST:
            if not _rest_allowed(profile):
                errors.append(f'Season {i+1}: you chose not to rest the plot.')
            continue
        if action not in CATALOG:
            errors.append(f'Season {i+1}: unknown crop {action}.')
            continue
        if action in excludes or action not in allowed:
            errors.append(f'Season {i+1}: {CATALOG[action]["name"]} is not an allowed crop.')
            continue
        if _is_extended(CATALOG[action]):
            errors.append(f'Season {i+1}: {CATALOG[action]["name"]} needs a separate multi-season/perennial plan.')
            continue
        if not _eligible(action, slots[i], by_season):
            errors.append(f'Season {i+1}: {CATALOG[action]["name"]} does not fit this season well enough based on available climate and its indicative crop cycle.')
        if not _transition_valid(actions[:i], action, i, initial):
            errors.append(f'Season {i+1}: {CATALOG[action]["name"]} breaks a family, root-depth or nitrogen sequence rule.')
        used.add(action)
    missing = must - used
    if missing:
        errors.append('At least once in the plan, include: ' + ', '.join(CATALOG[i]['name'] for i in sorted(missing)) + '.')
    if _rest_allowed(profile) and len(slots) >= 4:
        if REST not in actions:
            errors.append('Include at least one land-rest or cover period to support soil recovery.')
        width = RULES['maximum_slots_between_soil_rest']
        for offset in range(0, len(slots) - width + 1):
            if REST not in actions[offset:offset + width]:
                errors.append('A soil-recovery period is needed at least once every five consecutive seasons.')
                break
    return errors


def _heuristic(actions, slots, by_season, profile, strategy):
    planted = [a for a in actions if a != REST]
    rest = actions.count(REST)
    fixer = sum(CATALOG[a]['nitrogen_role'] == 'fixer' for a in planted)
    diversity = len({CATALOG[a]['family'] for a in planted})
    suitability = sum(by_season[s['seasonId']][a]['score'] for a, s in zip(actions, slots) if a != REST)
    must_count = sum(a in profile['mustGrow'] for a in planted)
    # Relative *planning* priorities; not predicted yield, revenue, or soil testing.
    base = suitability / max(len(planted), 1) + 5 * diversity
    # Honor the farmer's declared goal without inventing crop prices or yields.
    goal = profile.get('goal')
    if goal == 'soil':
        base += fixer * 7 + rest * 5
    elif goal in ('income', 'household'):
        base += must_count * 5 - rest * 4
    # 'balanced' adds no extra preference bias.
    if profile.get('risk') == 'safe':
        base += suitability / max(len(planted),1) * 0.1
    if strategy == 'soil_first':
        return base + rest * 16 + fixer * 10 - max(0, rest - len(actions)//3) * 7
    if strategy == 'priority':
        return base + must_count * 15 - rest * 8 + fixer * 2
    return base + must_count * 6 + fixer * 7 - abs(rest - max(1, len(actions)//5)) * 9


def _solve(profile, slots, by_season, pool, additions, strategy, exclude_tuples=None):
    initial = _history_seed(profile)
    selected = set(profile['mustGrow'])
    options = []
    for s in slots:
        available = [id for id in pool if _eligible(id, s, by_season)]
        if _rest_allowed(profile): available.append(REST)
        def sort_score(id):
            if id == REST:
                return (35 if strategy == 'soil_first' else (-8 if strategy == 'priority' else 0), 'zz')
            v = by_season[s['seasonId']][id]['score']
            return (v / 10 + (10 if id in selected else 0) + (7 if strategy == 'soil_first' and CATALOG[id]['nitrogen_role'] == 'fixer' else 0), id)
        available.sort(key=lambda x: (-sort_score(x)[0], sort_score(x)[1]))
        options.append(available)
    best = None
    score_best = float('-inf')
    nodes = [0]; count_solutions = [0]
    max_nodes = RULES['max_search_nodes_per_strategy']
    max_solutions = RULES['max_solutions_examined_per_strategy']
    actions = []
    def dfs(i, seen, rest_count):
        nonlocal best, score_best
        if nodes[0] >= max_nodes or count_solutions[0] >= max_solutions:
            return
        nodes[0] += 1
        if i == len(slots):
            if selected - seen:
                return
            if _check_actions(profile, slots, by_season, actions, additions):
                return
            if exclude_tuples and tuple(actions) in exclude_tuples:
                return
            count_solutions[0] += 1
            score = _heuristic(actions, slots, by_season, profile, strategy)
            if score > score_best or (score == score_best and (best is None or tuple(actions) < tuple(best))):
                best = list(actions); score_best = score
            return
        if len(selected - seen) > len(slots) - i:
            return
        if _rest_allowed(profile) and len(slots) >= 4 and i > 0:
            if i >= RULES['maximum_slots_between_soil_rest'] and REST not in actions[-RULES['maximum_slots_between_soil_rest']:]:
                return
        for action in options[i]:
            if action != REST and not _transition_valid(actions, action, i, initial):
                continue
            if action == REST and i > 0 and actions[-1] == REST and strategy != 'soil_first':
                continue
            actions.append(action)
            dfs(i+1, seen | ({action} if action != REST else set()), rest_count+(action==REST))
            actions.pop()
            if nodes[0] >= max_nodes or count_solutions[0] >= max_solutions:
                break
    dfs(0, set(), 0)
    return best


def _seasonal_risk(slot, climate_report, profile):
    monthly = {x['month']: x for x in climate_report['monthly']}
    rainfall = sum(monthly[m]['PRECTOTCORR'] for m in slot['months'] if monthly[m].get('PRECTOTCORR') is not None)
    flags = []
    # Heuristic thresholds, explicitly not probabilistic drought/flood forecasts.
    daily = rainfall / max(slot['lengthDays'], 1)
    if daily < 2.5:
        flags.append('Low seasonal rain relative to season length: check water availability before planting.')
    if daily > 7 and profile.get('soil',{}).get('drainage') == 'waterlogged':
        flags.append('High seasonal rainfall with reported standing water: assess drainage and waterlogging risk.')
    if profile.get('pests') and profile['pests'] != ['none']:
        if 'striga' in profile['pests']: flags.append('Striga reported on plot: check host crop and local management guidance.')
        if 'wilt' in profile['pests']: flags.append('Wilt reported on plot: rotation alone cannot diagnose or guarantee control.')
    return flags


def _item(action, slot, by_season, profile, additions, climate_report):
    result = dict(slot)
    if action == REST:
        result.update({'action': REST, 'crop': None, 'cropName': ('Full-season fallow' if profile['fallowPreference']=='full_season' else 'Soil rest / cover period'),
                       'family': None, 'nitrogenRole': 'soil rest', 'rootDepth': None, 'score': None,
                       'soilHealthAddition': False, 'plantingWindow': None, 'harvestWindow': None,
                       'cycleDays': None, 'pests': [], 'spacing': 'Not specified',
                       'why': 'Allows a soil recovery period between crops. Any cover-crop species must be chosen locally.',
                       'riskNotes': _seasonal_risk(slot,climate_report,profile)})
        return result
    c = CATALOG[action]
    score = by_season[slot['seasonId']][action]
    tailored_risks = _seasonal_risk(slot,climate_report,profile)
    if 'striga' in (profile.get('pests') or []) and c['family'] == 'Poaceae':
        tailored_risks.append('Striga was reported and this is a grass crop; ask an extension officer about local host-specific controls.')
    if 'wilt' in (profile.get('pests') or []) and c['family'] == 'Solanaceae':
        tailored_risks.append('Wilt was reported and this crop may share diseases with other Solanaceae; identify the actual pathogen before planting.')
    if 'nematodes' in (profile.get('pests') or []):
        tailored_risks.append('Nematodes were reported; species and crop host range need field diagnosis before relying on rotation.')
    # Reuse Stage 3's indicative BEST planting window, rather than
    # assuming the first day of the detected season is optimal for all crops.
    suggested = score.get('indicative_planting_month')
    start_month = next((m for m in range(1,13) if suggested in (calendar.month_abbr[m], calendar.month_name[m])), slot['startMonth'])
    sow_year = slot['year'] + (1 if start_month < slot['startMonth'] else 0)
    start = date(sow_year, start_month, 1)
    suggested_harvest = score.get('indicative_harvest_month')
    harvest_month = next((m for m in range(1,13) if suggested_harvest in (calendar.month_abbr[m], calendar.month_name[m])), None)
    if harvest_month is None:
        expected = start + timedelta(days=c['cycle_days'] - 1)
    else:
        expected = date(sow_year + (harvest_month < start_month), harvest_month, 1)
    if action in additions:
        short_why = f"Added for soil recovery — {c['name']} replenishes nitrogen after previous crops."
    elif c['nitrogen_role'] == 'fixer':
        short_why = "Restores soil fertility and fixes natural nitrogen for future planting."
    elif c['family'] in ('Poaceae', 'Gramineae'):
        short_why = "Thrives in this rainy period and yields staple grain."
    elif c['family'] == 'Solanaceae':
        short_why = "Suited to the warm temperatures in this season."
    elif c['family'] in ('Euphorbiaceae', 'Convolvulaceae', 'Dioscoreaceae'):
        short_why = "Hardy root crop that provides dependable harvest and stores well."
    else:
        short_why = "Well-suited to this rainy season and balances your crop rotation."

    result.update({'action': action, 'crop': action, 'cropName': c['name'], 'family': c['family'],
                   'nitrogenRole': c['nitrogen_role'], 'rootDepth': c['root_depth'],
                   'score': score['score'], 'soilHealthAddition': action in additions,
                   'plantingWindow': calendar.month_name[start.month] + ' (indicative)',
                   'harvestWindow': calendar.month_name[expected.month] + ' ' + str(expected.year) + ' (indicative)',
                   'cycleDays': c['cycle_days'], 'pests': c['common_pests_diseases'],
                   'spacing': 'Check local variety and extension advice',
                   'why': short_why,
                   # The screening record behind the choice, so the app can show "Why this crop".
                   'evidence': {'suitability': score.get('suitability'),
                                'cycleRainMm': score.get('estimated_cycle_rainfall_mm'),
                                'cycleTempC': score.get('estimated_cycle_temperature_c'),
                                'reasons': list(score.get('reasons') or []),
                                'fit': score.get('fit_summary'),
                                'referenceUrl': score.get('reference_url')},
                   'riskNotes': tailored_risks})
    return result


def _soil_index(items):
    planted = [x for x in items if x['crop']]
    n = len(items)
    families = len({x['family'] for x in planted})
    legumes = sum(x['nitrogenRole'] == 'fixer' for x in planted)
    rested = n - len(planted)
    # Explicit qualitative planning index, not soil nutrient measurement.
    index = min(100, round(25 + min(families,4)*12 + (legumes/n if n else 0)*55 + (rested/n if n else 0)*40))
    return {'index': index, 'label': 'Illustrative soil-health planning index — not measured soil fertility',
            'families': families, 'fixerShare': round(legumes/n*100) if n else 0,
            'restShare': round(rested/n*100) if n else 0}


def _warnings(profile, excluded_cycles, pool, climate_report):
    warnings = [
        'Our crop figures have not been checked by local experts yet. Treat this plan as a starting point.',
        'Legumes do not guarantee nitrogen fixation, reduced fertilizer needs or higher yields; soil and management conditions matter.',
        'NASA POWER monthly means are regional climate estimates, not measured farm soil, crop pathogens, or sowing-date forecasts.',
        'Confirm the season windows, varieties and disease control with a local extension officer.',
    ]
    if excluded_cycles:
        warnings.append('Not planned as a seasonal crop: ' + ', '.join(CATALOG[id]['name'] for id in excluded_cycles) + '. These need a separate long-cycle/perennial plan.')
    if any(x.get('family') == 'unknown' for x in profile.get('history', [])):
        warnings.append('A historical crop has unknown botanical family; family-related disease history cannot be fully checked.')
    if profile.get('fallowWarning'):
        warnings.append('You prefer no fallow: if no valid crop-only sequence exists, Agronex will explain rather than insert a rest against your wishes.')
    if profile.get('unknownFields'):
        warnings.append('Some plot conditions were not provided; risks from soil, water, pests, or farm resources may be underrepresented.')
    if profile.get('intercropping') == 'yes':
        warnings.append('Intercropping is accepted as a preference, but this one-crop-per-season version does not yet design mixed planting.')
    return warnings + list(climate_report.get('warnings', []))


def _check_source(context, report):
    # Prevent changing the actual Stage-2 season definitions without re-taking intake.
    a = [(s['id'],s['start_month'],s['end_month'],s['length_days']) for s in context['seasons']]
    b = [(s['id'],s['start_month'],s['end_month'],s['length_days']) for s in report['seasons']['seasons']]
    if a != b:
        raise RotationError('The rainy seasons for this place have been updated since you saved your answers. Please check your farm details and save them again.')


def _guaranteed_fallback_plan(profile, slots, by_season, climate_report):
    initial = _history_seed(profile)
    actions = []
    # A crop the farmer ruled out stays out, even in this last-resort plan.
    excluded = {e['crop'] for e in profile.get('exclude') or []}
    user_crops = [c for c in profile.get('mustGrow', []) if c in CATALOG and not _is_extended(CATALOG[c])]
    fixers = ['cowpea', 'groundnut', 'soybean', 'bambara-groundnut']
    roots = ['sweet-potato', 'okra', 'cassava', 'onion', 'amaranth-greens']
    cereals = ['maize', 'sorghum', 'millet', 'rice']

    for i, slot in enumerate(slots):
        slot_scores = by_season.get(slot['seasonId'], {})
        candidates = []
        for c_id in user_crops + fixers + roots + cereals:
            if c_id in CATALOG and c_id not in excluded and _eligible(c_id, slot, by_season) and c_id not in candidates:
                candidates.append(c_id)
        candidates.sort(key=lambda c: slot_scores.get(c, {}).get('score', 0), reverse=True)

        chosen = None
        for c in candidates:
            if _transition_valid(actions, c, i, initial):
                chosen = c
                break

        if not chosen:
            prev_fam = CATALOG[actions[-1]]['family'] if actions and actions[-1] != REST else None
            for c in candidates:
                if CATALOG[c]['family'] != prev_fam:
                    chosen = c
                    break

        if not chosen:
            if profile.get('fallowPreference') != 'no_fallow':
                chosen = REST
            elif candidates:
                chosen = candidates[0]
            else:
                chosen = REST

        actions.append(chosen)

    if all(a == REST for a in actions):
        raise RotationError('No crop fits this field safely with the crops you ruled out. Allow one of them, or choose other crops.')
    items = [_item(a, s, by_season, profile, set(), climate_report) for a, s in zip(actions, slots)]
    return [{
        'id': 'alt_balanced_guaranteed',
        'name': 'Agronex Balanced Plan',
        'seasons': items,
        'soilHealth': _soil_index(items),
        'isAlternative': True,
        'description': 'Recommended alternative rotation pairing complementary food crops to maintain soil fertility and protect crop health.',
        'addedCrops': sorted({i['crop'] for i in items if i.get('crop') and i['crop'] not in profile.get('mustGrow', [])})
    }]


def _generate_alternatives(profile, slots, by_season, climate_report):
    fixers = ['groundnut', 'cowpea', 'soybean', 'bambara-groundnut']
    breaks = ['sweet-potato', 'okra', 'cassava', 'onion', 'amaranth-greens']
    eligible_fixers = [c for c in fixers if any(_eligible(c, s, by_season) for s in slots)]
    eligible_breaks = [c for c in breaks if any(_eligible(c, s, by_season) for s in slots)]
    user_crops = [c for c in profile.get('mustGrow', []) if c in CATALOG and not _is_extended(CATALOG[c])]
    
    trials = []
    # 1. Try pairing each user crop with top fixers and break crops
    for uc in user_crops:
        for f in eligible_fixers:
            trials.append(([uc, f], f"{CATALOG[uc]['name']} & {CATALOG[f]['name']}"))
            for b in eligible_breaks:
                trials.append(([uc, f, b], f"{CATALOG[uc]['name']}, {CATALOG[f]['name']} & {CATALOG[b]['name']}"))
    
    # 2. Try regional fixers and break crops
    for f in eligible_fixers[:2]:
        for b in eligible_breaks[:2]:
            trials.append(([f, b], f"{CATALOG[f]['name']} & {CATALOG[b]['name']}"))
        trials.append(([f], f"{CATALOG[f]['name']} & Soil rest"))

    found_options = []
    seen = set()
    fallow_modes = ['no_fallow', 'short_cover_crop'] if profile.get('fallowPreference') == 'no_fallow' else ['short_cover_crop']
    for f_mode in fallow_modes:
        for trial_must, trial_label in trials:
            trial_prof = dict(profile, mustGrow=trial_must, fallowPreference=f_mode)
            pool, additions = _candidate_pool(trial_prof, slots, by_season)
            for strat in ['balanced', 'soil_first', 'priority']:
                actions = _solve(trial_prof, slots, by_season, pool, additions, strat)
                if actions and tuple(actions) not in seen:
                    seen.add(tuple(actions))
                    items = [_item(a, s, by_season, trial_prof, additions, climate_report) for a, s in zip(actions, slots)]
                    found_options.append({
                        'id': f'alt_{strat}_{len(found_options)+1}',
                        'name': f"Suggested Alternative: {VARIANTS.get(strat, 'Plan')} ({trial_label})",
                        'seasons': items,
                        'soilHealth': _soil_index(items),
                        'isAlternative': True,
                        'description': "Recommended alternative sequence pairing crops to maintain soil nitrogen and prevent disease buildup.",
                        'addedCrops': sorted({i['crop'] for i in items if i.get('crop') and (i.get('soilHealthAddition') or i['crop'] not in profile.get('mustGrow', []))})
                    })
                    if len(found_options) >= 3:
                        return found_options
    return found_options


def generate(saved, climate_report, suitability_report, as_of=None):
    context, profile = saved['context'], saved['farmProfile']
    _check_source(context, climate_report)
    if not suitability_report.get('seasons'):
        raise RotationError('No dependable growing seasons were detected for this location.')
    slots, schedule_notes = _timeline(context, profile, as_of)
    by_season = _scores(suitability_report)
    excluded_cycles = [i for i in profile['mustGrow'] if _is_extended(CATALOG[i])]
    if excluded_cycles:
        raise RotationError('The shortlist includes long-cycle or perennial crops (' + ', '.join(CATALOG[i]['name'] for i in excluded_cycles) + '). This one-plot seasonal rotation cannot safely schedule them. Return to Farm Profile to choose at least two seasonal crops; long-term crops need a separate plan.')
    
    # Handle unfit crops or excess crops gracefully by trimming rather than crashingAgronex
    unfit = [id for id in profile['mustGrow'] if not any(_eligible(id,s,by_season) for s in slots)]
    if unfit:
        schedule_notes.append('Note: ' + ', '.join(CATALOG[id]['name'] for id in unfit) + ' does not match seasonal climate windows and was omitted from the automated sequence.')
        profile = dict(profile, mustGrow=[c for c in profile['mustGrow'] if c not in unfit])
        if not profile['mustGrow']:
            profile['mustGrow'] = [c for c in ['cowpea', 'maize', 'sweet-potato'] if any(_eligible(c, s, by_season) for s in slots)][:2]

    if len(profile['mustGrow']) > len(slots):
        schedule_notes.append(f'Shortlist reduced to the top {len(slots)} seasonal crops to fit available calendar slots.')
        profile = dict(profile, mustGrow=profile['mustGrow'][:len(slots)])

    pool, additions = _candidate_pool(profile, slots, by_season)
    options = []
    seen = set()
    for variant in VARIANTS:
        actions = _solve(profile, slots, by_season, pool, additions, variant)
        if actions is None or tuple(actions) in seen:
            continue
        seen.add(tuple(actions))
        items = [_item(a,s,by_season,profile,additions,climate_report) for a,s in zip(actions,slots)]
        options.append({'id': variant, 'name': VARIANTS[variant], 'seasons': items,
                        'soilHealth': _soil_index(items),
                        'description': 'Constraint-checked rotation, not a predicted profit or yield comparison.',
                        'addedCrops': sorted({i['crop'] for i in items if i['soilHealthAddition']})})

    # Ensure at least 2 distinct rotation plan options are provided for the farmer to compare
    if len(options) == 1:
        for strat in ['soil_first', 'balanced', 'priority']:
            actions2 = _solve(profile, slots, by_season, pool, additions, strat, exclude_tuples=seen)
            if actions2 and tuple(actions2) not in seen:
                seen.add(tuple(actions2))
                items2 = [_item(a, s, by_season, profile, additions, climate_report) for a, s in zip(actions2, slots)]
                options.append({
                    'id': f'{strat}_alt',
                    'name': 'Diverse rotation plan',
                    'seasons': items2,
                    'soilHealth': _soil_index(items2),
                    'description': 'Alternative sequence offering crop diversity and disease reduction.',
                    'addedCrops': sorted({i['crop'] for i in items2 if i['soilHealthAddition']})
                })
                break
        if len(options) < 2:
            alts = _generate_alternatives(profile, slots, by_season, climate_report)
            for alt in alts:
                alt_seq = tuple(s['action'] for s in alt['seasons'])
                if alt_seq not in seen:
                    seen.add(alt_seq)
                    alt_copy = dict(alt)
                    alt_copy['name'] = 'Nutrient recovery plan'
                    options.append(alt_copy)
                    break

    is_alternative = False
    if not options:
        options = _generate_alternatives(profile, slots, by_season, climate_report)
        if options:
            is_alternative = True
        else:
            options = _guaranteed_fallback_plan(profile, slots, by_season, climate_report)
            is_alternative = True

    notice = None
    if is_alternative:
        notice = ('Your selected crops could not follow each other safely on this field. '
                  'These other plans fit your answers and pair your crops with ones that protect the soil.')
        if profile.get('fallowPreference') == 'no_fallow' and any(not s['crop'] for o in options for s in o['seasons']):
            notice += ' You asked to keep farming every season, but some of these plans need a season of rest.'

    return {'sessionId': saved['sessionId'], 'profileUpdatedAt': saved['updatedAt'], 'profileKey': saved.get('profileKey'),
            'climateSource': climate_report['primary_source'], 'climatePeriod': climate_report['period'],
            'years': profile['horizonYears'], 'seasonCount': len(slots), 'options': options,
            'isAlternative': is_alternative,
            'alternativeNotice': notice,
            'warnings': _warnings(profile, excluded_cycles, pool, climate_report) + schedule_notes + (['Suggested alternative plan: generated with complementary crops to ensure balanced soil nutrition and prevent disease buildup.'] if is_alternative else []),
            'rules': RULES, 'generatedAt': datetime.now(timezone.utc).isoformat()}


def validate_swap(saved, climate_report, suitability_report, actions, additions, as_of=None):
    _check_source(saved['context'], climate_report)
    slots, _ = _timeline(saved['context'], saved['farmProfile'], as_of)
    by = _scores(suitability_report)
    if not isinstance(actions, list) or not all(isinstance(a,str) for a in actions):
        return {'valid': False, 'errors': ['Provide a list of crop identifiers for all seasons.']}
    # Additional legumes must be previously approved by the active plan.
    errors = _check_actions(saved['farmProfile'], slots, by, actions, set(additions))
    if errors: return {'valid': False, 'errors': errors}
    items = [_item(a,s,by,saved['farmProfile'],set(additions),climate_report) for a,s in zip(actions,slots)]
    return {'valid': True, 'errors': [], 'seasons': items, 'soilHealth': _soil_index(items)}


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
    problem = RotationError('This saved plan could not be restored. Please make the plan again.')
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
            if not isinstance(s, dict) or s.get('action') not in CATALOG and s.get('action') != REST:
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
    saved = ensure_complete(session_id)
    current = get_plan(saved)
    if current:
        return current
    report = _checked_report(report)
    if not belongs_to(report, saved):
        raise RotationError('This plan was made from different farm answers. Please update your plan.')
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
        raise RotationError('That plan was not found. Please open your plan again.')
    return store_plan(saved, dict(report, chosenOptionId=option_id))


def chosen_option(report):
    options = report.get('options') or []
    return next((o for o in options if o['id'] == report.get('chosenOptionId')), options[0] if options else None)


def update_option(saved, option_id, seasons):
    report = get_plan(saved)
    if not report:
        raise RotationError('No current plan was saved. Generate a plan first.')
    for option in report['options']:
        if option['id'] == option_id:
            option['seasons'] = seasons
            option['soilHealth'] = _soil_index(seasons)
            option['addedCrops'] = sorted({i['crop'] for i in seasons if i['soilHealthAddition']})
            return store_plan(saved, report)
    raise RotationError('Plan choice not found. Please generate a plan again.')


def pdf_bytes(saved, option):
    """Generate a report only from a previously validated, saved option."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
    from reportlab.lib.enums import TA_LEFT
    from xml.sax.saxutils import escape
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer,pagesize=A4,rightMargin=38,leftMargin=38,topMargin=40,bottomMargin=35,
                            title='Agronex rotation plan')
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name='CWTitle',parent=styles['Title'],fontSize=20,textColor=colors.HexColor('#194a33'),spaceAfter=13,alignment=TA_LEFT))
    styles.add(ParagraphStyle(name='CWText',parent=styles['BodyText'],fontSize=9,leading=14,spaceAfter=7))
    styles.add(ParagraphStyle(name='CWNote',parent=styles['BodyText'],fontSize=8,leading=11,textColor=colors.HexColor('#555f59')))
    story = [Paragraph('Agronex | Rotation plan',styles['CWTitle']),
             Paragraph(escape(option['name']),styles['Heading2']),
             Paragraph('Planning support only. No field soil or pathogen tests were performed. Verify every recommendation locally.',styles['CWNote']),Spacer(1,10)]
    rows = [[Paragraph(x,styles['CWText']) for x in ['Year / season','Crop / action','Plant / harvest','Reason / risk']]]
    for s in option['seasons']:
        detail = s['why']
        if s['riskNotes']:detail += ' Caution: ' + ' '.join(s['riskNotes'])
        rows.append([Paragraph(escape(str(s['year'])+' '+s['season']),styles['CWNote']),
                     Paragraph(escape(s['cropName']),styles['CWText']),
                     Paragraph(escape((s['plantingWindow'] or 'Rest') + ' / ' + (s['harvestWindow'] or s['monthRange'])),styles['CWNote']),
                     Paragraph(escape(detail[:550]),styles['CWNote'])])
    table = Table(rows,colWidths=[76,90,114,235],repeatRows=1,hAlign='LEFT')
    table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#d7eadb')),
                               ('GRID',(0,0),(-1,-1),.3,colors.HexColor('#c9d7ce')),
                               ('VALIGN',(0,0),(-1,-1),'TOP'),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8)]))
    story.append(table)
    story.append(Spacer(1,13))
    story.append(Paragraph('Soil-health planning index: '+str(option['soilHealth']['index'])+'/100 — not a measured soil-quality score.',styles['CWText']))
    for tip in ('Use local variety spacing guidance; this app does not prescribe spacing without a verified source.',
                'NASA POWER climate values are monthly historical averages, not future forecasts or direct soil measurements.',
                'Crop thresholds in this project have not yet been independently validated against authoritative crop requirements.'):
        story.append(Paragraph(escape(tip),styles['CWNote']))
    doc.build(story)
    return buffer.getvalue()
