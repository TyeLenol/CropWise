import {Cloud,CloudDrizzle,CloudFog,CloudLightning,CloudOff,CloudRain,CloudSun,Snowflake,Sun,type LucideIcon} from 'lucide-react';

/** The WMO weather codes that Open-Meteo sends, with a phrase from the language files and a matching icon. */
type Sky={label:string;icon:LucideIcon;tone:'sun'|'cloud'|'rain'|'storm'|'none'};
const TABLE:[number[],Sky][]=[
  [[0],{label:'clearSky',icon:Sun,tone:'sun'}],
  [[1,2],{label:'partlyCloudy',icon:CloudSun,tone:'sun'}],
  [[3],{label:'overcast',icon:Cloud,tone:'cloud'}],
  [[45,48],{label:'foggyHazy',icon:CloudFog,tone:'cloud'}],
  [[51,53,55,56,57],{label:'lightDrizzle',icon:CloudDrizzle,tone:'rain'}],
  [[61,63,66,80,81],{label:'rainShowers',icon:CloudRain,tone:'rain'}],
  [[65,67,82],{label:'heavyRain',icon:CloudRain,tone:'rain'}],
  [[71,73,75,77,85,86],{label:'Snow',icon:Snowflake,tone:'cloud'}],
  [[95,96,99],{label:'thunderstorm',icon:CloudLightning,tone:'storm'}],
];
const NONE:Sky={label:'Not available',icon:CloudOff,tone:'none'};
export const sky=(code:number|null|undefined):Sky=>TABLE.find(([codes])=>codes.includes(code as number))?.[1]||NONE;
