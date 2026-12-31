import {useCallback,useRef,useState} from 'react';
import {api,post,query} from '../api';
import {read,sameLocation,store} from '../storage';
import type {Climate,CropReport,Location} from '../types';

type Point={latitude:number;longitude:number};
const KEY='Agronex.climates',KEEP=5;
const message=(e:unknown)=>e instanceof Error?e.message:String(e);

/** The rainy seasons of the last few places, so Home can show them at once and without a connection. */
const remembered=(p:Point|null)=>read<Climate[]>(KEY,[]).find(c=>sameLocation(c.location,p))||null;
const remember=(c:Climate)=>store(KEY,[c,...read<Climate[]>(KEY,[]).filter(x=>!sameLocation(x.location,c.location))].slice(0,KEEP));

/** Rainy seasons and crop matches for the open farm. Each has its own request, so neither cancels the other. */
export function useFieldData(initial:Location|null){
  const [climate,setClimate]=useState<Climate|null>(()=>remembered(initial));
  const [climateBusy,setClimateBusy]=useState(false),[climateError,setClimateError]=useState('');
  const [cropReport,setCropReport]=useState<CropReport|null>(null);
  const [cropBusy,setCropBusy]=useState(false),[cropError,setCropError]=useState('');
  const climateTurn=useRef(0),cropTurn=useRef(0);
  const askedFor=useRef<Point|null>(null);

  const fetchClimate=useCallback(async(l:Point)=>{
    const turn=++climateTurn.current;
    askedFor.current=l;
    // Show what we know at once, and ask again in the background in case NASA has newer records.
    const known=remembered(l);
    setClimate(known);setClimateError('');setClimateBusy(!known);
    try{
      const r=await api<Climate>(`/api/climate?lat=${query(l.latitude)}&lon=${query(l.longitude)}`,{},60000);
      if(turn===climateTurn.current)setClimate(r);
      if(r.seasons.seasons.length)remember(r);
    }catch(e){
      if(turn===climateTurn.current&&!known)setClimateError(message(e));
    }finally{if(turn===climateTurn.current)setClimateBusy(false);}
  },[]);

  const fetchCrops=useCallback(async(l:Point,soil:string,irrigation:boolean)=>{
    const turn=++cropTurn.current;
    setCropBusy(true);setCropError('');
    try{
      const r=await post<CropReport>('/api/suitability',{latitude:l.latitude,longitude:l.longitude,soil_type:soil,irrigation,farm_size_hectares:null},60000);
      if(turn===cropTurn.current)setCropReport(r);
    }catch(e){
      if(turn===cropTurn.current){setCropError(message(e));setCropReport(null);}
    }finally{if(turn===cropTurn.current)setCropBusy(false);}
  },[]);

  /** Another farm is opened: drop answers still on their way and show what we know of the new place. */
  const reset=useCallback((l:Point|null)=>{
    cropTurn.current++;
    // The seasons of the same place may still be on their way, as when a new farm has just been named.
    if(!sameLocation(askedFor.current,l)){
      climateTurn.current++;askedFor.current=null;
      setClimate(remembered(l));setClimateBusy(false);setClimateError('');
    }
    setCropReport(null);setCropBusy(false);setCropError('');
  },[]);

  return {climate,climateBusy,climateError,cropReport,cropBusy,cropError,setCropError,fetchClimate,fetchCrops,reset};
}
