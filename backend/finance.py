"""Optional comparison of verified-price / farmer-assumed gross margin across saved rotations.
Returns incomplete (not estimated!) for any missing crop, rest cost or price.
"""
from __future__ import annotations

from backend import market_data


def compare_plan(report:dict, assumptions:dict, area_ha:float, rest_cost_ghs_per_ha:float | None=None):
    comparisons=[]
    for option in report.get('options',[]):
        missing=[]
        expense=0.0
        gross=0.0
        evidence=[]
        for row in option['seasons']:
            crop=row.get('crop')
            if not crop:
                if rest_cost_ghs_per_ha is None:
                    missing.append('the cost of resting the land in '+row['season'])
                else:
                    expense+=area_ha*rest_cost_ghs_per_ha
                continue
            a=assumptions.get(crop)
            if not isinstance(a,dict):
                missing.append('the harvest, costs and price for '+row.get('cropName',crop))
                continue
            try:
                y=float(a['yieldKgPerHa'])
                cost=float(a['variableCostGHSPerHa'])
                if not (0<y<=100000 and 0<=cost<=100000000):raise ValueError()
            except (ValueError,TypeError,KeyError):
                missing.append('a harvest and costs that look right for '+row.get('cropName',crop))
                continue
            key=(str(a.get('cropLabel','')).lower(),str(a.get('market','')).lower(),
                 str(a.get('observedAt','')),str(a.get('priceType','')))
            p=market_data.find_verified_price(key[0],key[1],key[2],key[3])
            if p is None or p['unit'].lower().replace(' ','') not in ('kg','ghs/kg','perkg','1kg','kilogram'):
                missing.append('a market price per kg for '+row.get('cropName',crop))
                continue
            gross+=y*area_ha*p['price']
            expense+=cost*area_ha
            evidence.append({'crop':crop,'market':p['market'],'priceGHSPerKg':p['price'],
                             'observedAt':p['observedAt'],'priceType':p['priceType'],'stale':p['stale']})
        comparisons.append({'optionId':option['id'],'name':option['name'],
            'complete':not missing,'missing':list(dict.fromkeys(missing)),
            'estimatedRevenueGHS':round(gross,2) if not missing else None,
            'estimatedGrossMarginGHS':round(gross-expense,2) if not missing else None,
            'pricesUsed':evidence if not missing else [],'basis':'Historical observed market prices + farmer-entered yield and costs; not a forecast.'})
    return {'plans':comparisons,'areaHectares':area_ha,
            'notice':'This is an estimate, not a promise. The prices are what traders were recorded charging at markets, which can differ from what a buyer pays you at the farm. Prices, harvests and costs change, and anything left empty is not counted as zero.'}
