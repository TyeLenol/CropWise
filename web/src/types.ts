export type Location = {latitude:number;longitude:number;label:string|null;source:string};
export type Place = {name:string;label:string;latitude:number;longitude:number};
export type Season = {id:number;label:string;start_month:number;end_month:number;start_name:string;end_name:string;months:number[];length_days:number;rainfall_mm?:number;avg_temperature_c?:number};
export type Climate = {period:string;primary_source:string;location:{latitude:number;longitude:number};monthly:Monthly[];annual_rainfall_mm:number|null;avg_temperature_c:number|null;seasons:{seasons:Season[];method:string;rainfall_lull_months?:number[];frost_risk_months?:number[];dry_months?:number[]};units?:Record<string,string>;warnings:string[]};
export type Monthly = {month:number;name:string;T2M:number|null;T2M_MAX:number|null;T2M_MIN:number|null;PRECTOTCORR:number|null;RH2M:number|null;ALLSKY_SFC_SW_DWN:number|null};
export type Crop = {id:string;name:string;category:string;family:string;cycle_days:number;nitrogen_role:string;score:number|null;suitability:'Excellent'|'Good'|'Marginal'|'Poor'|'Needs longer assessment';screening_status?:'multi_season_not_ranked'|'preliminary_seasonal_match';reference_checked?:boolean;reference_url?:string|null;historical_annual_rainfall_mm?:number|null;fits_season:boolean;reasons:string[];indicative_planting_month:string;indicative_harvest_month:string;common_pests_diseases?:string[]};
export type CatalogCrop = {id:string;name:string;category:string;family:string;cycle_days:number};
export type CropReport = {period:string;source:string;warning:string;catalog_size:number;data_status:string;location:{latitude:number;longitude:number};seasons:Array<Season & {crops:Crop[]}>};
export type CropRef = {crop:string;isOther:boolean;family?:string;harvested?:string;expectedHarvestMonth?:number};
export type Exclude = {crop:string;reason:'no_market'|'no_seed'|'dislike'|'too_much_work'};
export type FarmProfile = {
 lastCropState:'crop'|'none'|null;history:CropRef[];currentState:'empty'|'growing'|null;currentCrop:CropRef|null;startSeasonId:number|null;
 goal:'income'|'household'|'soil'|'balanced'|null;mustGrow:string[];exclude:Exclude[]|null;fallowPreference:'full_season'|'short_cover_crop'|'no_fallow'|null;fallowWarning?:boolean;
 horizonYears:number;intercropping:'yes'|'no'|null;soil:{type:'sandy'|'loam'|'clay'|null;drainage:'fast'|'normal'|'waterlogged'|null};
 water:'rain_only'|'some_irrigation'|'full_irrigation'|null;irrigationMonths:number[]|null;pests:string[]|null;
 inputs:{fertilizer:boolean|null;manure:boolean|null;organicOnly:boolean|null};labour:'hand_tools'|'animal_traction'|'tractor'|null;
 market:{channel:'local_market'|'farm_buyers'|'cooperative'|'do_not_sell'|null;storage:'yes'|'no'|'some'|null};plot:{size:number|null;unit:'acres'|'hectares'|null;slope:'flat'|'gentle'|'steep'|null};risk:'safe'|'balanced'|'high'|null;unknownFields:string[]
};
export type SavedProfile = {sessionId:string;context:{location:{latitude:number;longitude:number};selectedCrops:string[];seasons:Season[];climatePeriod:string;climateSource:string};farmProfile:FarmProfile|null;completed:boolean;updatedAt:string;profileKey?:string|null};
export type RotationItem = {action:string;crop:string;cropName:string;seasonId:number;season:string;monthRange:string;year:number;score:number|null;why:string;plantingWindow:string|null;harvestWindow:string|null;cycleDays:number|null;nitrogenRole:string|null;pests:string[];riskNotes:string[];spacing:string;soilHealthAddition:boolean;family?:string|null;evidence?:{suitability:string|null;cycleRainMm:number|null;cycleTempC:number|null;reasons:string[];referenceUrl:string|null;fit?:{rain:'below'|'within'|'above';temperature:'below'|'within'|'above';soil:'unknown'|'match'|'mismatch';fits_season:boolean}|null}};
export type RotationOption = {id:string;name:string;seasons:RotationItem[];soilHealth:{index:number;families:number;fixerShare:number;restShare:number};addedCrops:string[]};
export type RotationReport = {sessionId:string;climatePeriod:string;climateSource:string;seasonCount:number;warnings:string[];options:RotationOption[];profileUpdatedAt?:string;profileKey?:string|null;chosenOptionId?:string|null;isAlternative?:boolean;alternativeNotice?:string|null};
export type Price={source:string;crop:string;market:string;observedAt:string;price:number;unit:string;priceType:string;currency:string;stale:boolean;daysOld:number};
