"""Build the explicitly labelled *prototype* agronomic catalog.

These numbers are editable screening assumptions, NOT a claim to be a verified
crop-by-crop extract from FAO EcoCrop. Ecocrop was used for schema inspiration.
The published FAO original reports *annual* precipitation requirements; the
values here are manually curated *per-cycle* screening ranges and must be
validated by an agronomist before farming decisions.
"""
import json
from pathlib import Path

# Name | family | category | days | temp optimum | cycle-rain optimum | soils
# | roots | nitrogen | drought | frost | pest/disease warnings
# Temperature in deg C, per-cycle rain in mm. Farm-level cultivar may differ.
ROWS = [
("Maize", "Poaceae", "cereals", 110, (20,30),(400,750),"loam,clay", "medium","heavy feeder","medium",False,"Fall armyworm, maize streak virus"),
("Rice", "Poaceae", "cereals", 125,(22,32),(650,1300),"clay,loam","shallow","heavy feeder","low",False,"Rice blast, stem borers"),
("Sorghum", "Poaceae", "cereals", 110,(22,33),(280,620),"loam,sandy","deep","light feeder","high",False,"Bird damage, anthracnose"),
("Pearl millet", "Poaceae", "cereals", 95,(25,35),(220,500),"sandy,loam","deep","light feeder","high",False,"Downy mildew, head miner"),
("Finger millet", "Poaceae", "cereals", 110,(18,28),(350,750),"loam,sandy","medium","light feeder","medium",False,"Blast, shoot fly"),
("Wheat", "Poaceae", "cereals", 120,(12,24),(300,650),"loam,clay","medium","heavy feeder","medium",True,"Rust, aphids"),
("Barley", "Poaceae", "cereals", 110,(10,24),(250,550),"loam,clay","medium","light feeder","high",True,"Net blotch, powdery mildew"),
("Oats", "Poaceae", "cereals", 110,(12,23),(350,750),"loam,clay","medium","light feeder","medium",True,"Crown rust, aphids"),
("Teff", "Poaceae", "cereals", 100,(16,28),(280,650),"loam,clay","shallow","light feeder","medium",False,"Rust, lodging"),
("Fonio", "Poaceae", "cereals", 85,(23,32),(250,550),"sandy,loam","shallow","light feeder","high",False,"Bird damage, lodging"),
("Cowpea", "Fabaceae", "legumes", 75,(22,32),(260,580),"sandy,loam","deep","fixer","high",False,"Aphids, pod borers"),
("Soybean", "Fabaceae", "legumes", 110,(20,30),(350,700),"loam,clay","medium","fixer","medium",False,"Soybean rust, pod borers"),
("Groundnut", "Fabaceae", "legumes", 105,(22,31),(300,650),"sandy,loam","medium","fixer","medium",False,"Leaf spot, aflatoxin"),
("Common bean", "Fabaceae", "legumes", 85,(16,26),(300,600),"loam","shallow","fixer","medium",False,"Bean fly, angular leaf spot"),
("Pigeon pea", "Fabaceae", "legumes", 180,(20,32),(400,850),"loam,sandy","deep","fixer","high",False,"Pod borer, fusarium wilt"),
("Chickpea", "Fabaceae", "legumes", 105,(15,27),(250,500),"loam,clay","deep","fixer","high",True,"Ascochyta blight, pod borer"),
("Lentil", "Fabaceae", "legumes", 100,(12,25),(220,500),"loam,clay","shallow","fixer","medium",True,"Rust, ascochyta blight"),
("Mung bean", "Fabaceae", "legumes", 70,(23,32),(280,550),"loam,sandy","shallow","fixer","medium",False,"Yellow mosaic virus, whitefly"),
("Bambara groundnut", "Fabaceae", "legumes", 125,(23,33),(300,650),"sandy,loam","medium","fixer","high",False,"Leaf spot, termites"),
("Field pea", "Fabaceae", "legumes", 95,(12,24),(300,600),"loam,clay","shallow","fixer","medium",True,"Powdery mildew, pea weevil"),
("Sweet potato", "Convolvulaceae", "roots and tubers", 115,(21,30),(450,800),"sandy,loam","medium","light feeder","medium",False,"Sweet potato weevil, viruses"),
("Cassava", "Euphorbiaceae", "roots and tubers", 300,(23,32),(650,1200),"sandy,loam","deep","light feeder","high",False,"Cassava mosaic, mealybugs"),
("Yam", "Dioscoreaceae", "roots and tubers", 240,(23,31),(900,1500),"loam","deep","heavy feeder","low",False,"Yam mosaic, anthracnose"),
("Irish potato", "Solanaceae", "roots and tubers", 105,(14,22),(350,650),"loam,sandy","shallow","heavy feeder","medium",True,"Late blight, potato tuber moth"),
("Taro", "Araceae", "roots and tubers", 210,(23,30),(1000,1800),"loam,clay","shallow","heavy feeder","low",False,"Taro leaf blight, root rot"),
("Cocoyam", "Araceae", "roots and tubers", 220,(23,31),(1000,1700),"loam,clay","shallow","heavy feeder","low",False,"Root rot, leaf blight"),
("Carrot", "Apiaceae", "roots and tubers", 90,(15,24),(250,550),"sandy,loam","deep","light feeder","medium",True,"Root-knot nematode, leaf blight"),
("Beetroot", "Amaranthaceae", "roots and tubers", 80,(15,25),(300,600),"loam,sandy","medium","light feeder","medium",True,"Cercospora leaf spot, aphids"),
("Radish", "Brassicaceae", "roots and tubers", 45,(12,24),(180,400),"sandy,loam","shallow","light feeder","medium",True,"Flea beetles, root maggots"),
("Turnip", "Brassicaceae", "roots and tubers", 65,(12,23),(250,450),"loam,sandy","shallow","light feeder","medium",True,"Clubroot, flea beetles"),
("Tomato", "Solanaceae", "vegetables", 105,(19,28),(350,700),"loam,sandy","medium","heavy feeder","medium",False,"Late blight, fruit borer"),
("Sweet pepper", "Solanaceae", "vegetables", 105,(20,29),(350,650),"loam","medium","heavy feeder","medium",False,"Anthracnose, aphids"),
("Chilli pepper", "Solanaceae", "vegetables", 120,(21,31),(350,650),"loam,sandy","medium","heavy feeder","medium",False,"Thrips, bacterial wilt"),
("Eggplant", "Solanaceae", "vegetables", 125,(22,31),(350,700),"loam,clay","medium","heavy feeder","medium",False,"Fruit borer, bacterial wilt"),
("Okra", "Malvaceae", "vegetables", 85,(23,33),(300,650),"sandy,loam","medium","light feeder","high",False,"Flea beetles, yellow vein mosaic"),
("Cabbage", "Brassicaceae", "vegetables", 100,(14,24),(350,650),"loam,clay","shallow","heavy feeder","medium",True,"Diamondback moth, black rot"),
("Kale", "Brassicaceae", "vegetables", 85,(12,24),(300,600),"loam,clay","shallow","heavy feeder","medium",True,"Aphids, clubroot"),
("Cauliflower", "Brassicaceae", "vegetables", 110,(14,23),(350,650),"loam","shallow","heavy feeder","medium",True,"Diamondback moth, black rot"),
("Lettuce", "Asteraceae", "vegetables", 55,(13,23),(180,380),"loam,sandy","shallow","light feeder","low",True,"Downy mildew, aphids"),
("Spinach", "Amaranthaceae", "vegetables", 50,(12,24),(200,420),"loam","shallow","light feeder","medium",True,"Leaf miner, downy mildew"),
("Amaranth greens", "Amaranthaceae", "vegetables", 50,(23,33),(200,460),"loam,sandy","shallow","light feeder","medium",False,"Leaf miner, flea beetles"),
("Onion", "Amaryllidaceae", "vegetables", 120,(15,27),(300,600),"sandy,loam","shallow","light feeder","medium",True,"Thrips, downy mildew"),
("Garlic", "Amaryllidaceae", "vegetables", 145,(12,24),(280,500),"sandy,loam","shallow","light feeder","medium",True,"White rot, thrips"),
("Cucumber", "Cucurbitaceae", "vegetables", 65,(22,31),(250,520),"loam,sandy","shallow","heavy feeder","low",False,"Downy mildew, cucumber beetles"),
("Pumpkin", "Cucurbitaceae", "vegetables", 105,(22,32),(350,750),"loam","medium","light feeder","medium",False,"Powdery mildew, fruit fly"),
("Watermelon", "Cucurbitaceae", "vegetables", 90,(23,33),(300,600),"sandy,loam","deep","light feeder","medium",False,"Fruit fly, powdery mildew"),
("Muskmelon", "Cucurbitaceae", "vegetables", 85,(22,33),(260,550),"sandy,loam","medium","light feeder","medium",False,"Powdery mildew, aphids"),
("Green beans", "Fabaceae", "vegetables", 65,(17,27),(250,500),"loam","shallow","fixer","medium",False,"Bean rust, aphids"),
("Garden egg", "Solanaceae", "vegetables", 110,(23,32),(350,700),"loam,sandy","medium","heavy feeder","medium",False,"Fruit borer, bacterial wilt"),
("Ginger", "Zingiberaceae", "cash and spices", 230,(22,30),(900,1600),"loam","shallow","heavy feeder","low",False,"Rhizome rot, bacterial wilt"),
("Turmeric", "Zingiberaceae", "cash and spices", 240,(22,30),(850,1500),"loam","shallow","heavy feeder","low",False,"Rhizome rot, leaf spot"),
("Sesame", "Pedaliaceae", "cash and spices", 105,(24,34),(250,500),"sandy,loam","deep","light feeder","high",False,"Leaf spot, gall midge"),
("Sunflower", "Asteraceae", "cash and spices", 115,(18,29),(350,700),"loam,clay","deep","heavy feeder","medium",False,"Rust, birds"),
("Cotton", "Malvaceae", "cash and spices", 160,(22,33),(450,850),"loam,clay","deep","heavy feeder","medium",False,"Bollworm, cotton leaf curl virus"),
("Sugarcane", "Poaceae", "cash and spices", 360,(23,32),(1100,2000),"loam,clay","deep","heavy feeder","low",False,"Smuts, borers"),
("Cocoa", "Malvaceae", "cash and spices", 1095,(21,30),(1800,2800),"loam,clay","deep","heavy feeder","low",False,"Black pod, capsids"),
("Coffee arabica", "Rubiaceae", "cash and spices", 1095,(16,24),(1100,2000),"loam","deep","heavy feeder","low",False,"Coffee leaf rust, berry borer"),
("Plantain", "Musaceae", "cash and spices", 300,(23,32),(1400,2400),"loam,clay","shallow","heavy feeder","low",False,"Black Sigatoka, nematodes"),
("Banana", "Musaceae", "cash and spices", 300,(23,32),(1400,2400),"loam,clay","shallow","heavy feeder","low",False,"Panama disease, Sigatoka"),
("Pineapple", "Bromeliaceae", "cash and spices", 450,(22,31),(750,1500),"sandy,loam","shallow","light feeder","high",False,"Mealybug wilt, heart rot"),
]


def make_profile(row):
    name, family, category, days, temps, rain, soils, roots, nitrogen, drought, frost, pests = row
    tlo, thi = temps
    rlo, rhi = rain
    abs_t_low = max(-5, tlo - (7 if frost else 9))
    abs_t_high = min(45, thi + 7)
    abs_r_low = max(60, round(rlo * 0.55))
    abs_r_high = round(rhi * 1.7)
    return {
        "id": name.lower().replace(" ", "-") , "name": name,
        "family": family, "category": category,
        "temperature_c": {"absolute_min": abs_t_low, "optimal_min": tlo,
                          "optimal_max": thi, "absolute_max": abs_t_high},
        "rainfall_cycle_mm": {"absolute_min": abs_r_low,"optimal_min": rlo,
                              "optimal_max": rhi,"absolute_max": abs_r_high},
        "cycle_days": days,
        "frost_tolerant": frost, "drought_tolerance": drought,
        "preferred_soils": soils.split(","), "root_depth": roots,
        "nitrogen_role": nitrogen,
        "common_pests_diseases": [p.strip() for p in pests.split(",")],
        "data_status": "prototype_unvalidated" ,
    }

path = Path(__file__).resolve().parents[1] / "data" / "crops.json"
path.write_text(json.dumps({"metadata": {
    "title": "CropWise prototype crop screening assumptions",
    "status": "unvalidated_prototype_ranges",
    "method": "Manually curated typical values with derived broad absolute screening bounds; NOT an exact FAO EcoCrop data extract.",
    "temperature_units": "degrees Celsius", "rainfall_units": "mm over crop cycle",
    "limitations": "Varieties, planting dates, drainage, pests and soil fertility can change suitability. Multi-year perennials cannot be planted and harvested in a single season.",
    "reference": "FAO EcoCrop schema inspiration: https://www.fao.org/geospatial/data-and-tools/data-portals/ecocrop/en"
}, "crops": [make_profile(r) for r in ROWS]}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote {len(ROWS)} crop profiles: {path}")
