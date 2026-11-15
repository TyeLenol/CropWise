"use strict";
/* STAGE 4 ONLY. Does not produce, score, or modify a crop rotation plan. */
(() => {
  const el = (id) => document.getElementById(id);
  const KEY_SESSION = "cropwise.stage4.session";
  const KEY_DRAFT = "cropwise.stage4.draft";
  const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  const PEST_OPTIONS = [
    ["nematodes", "🪱 Nematodes", "Tiny worms that can damage crop roots"],
    ["wilt", "🥀 Bacterial or fungal wilt", "Plants wilt even when soil is moist"],
    ["stem_borer", "🐛 Armyworm or stem borers", "Caterpillars chew leaves or bore into stems"],
    ["striga", "🌿 Striga (witchweed)", "Parasitic weed that drains nutrients from crops"],
    ["heavy_weeds", "🌱 Heavy weeds", "Weeds compete with crops for water and nutrients"],
    ["none", "✅ None seen", "I have not seen these problems"],
    ["unsure", "❔ I'm not sure", "I cannot identify a pest or disease"],
  ];
  const REASONS = [["no_market","No market"],["no_seed","No seed available"],["dislike","Don't want it"],["too_much_work","Too much work"]];
  const screens = ["farmScreenA", "farmScreenC", "farmScreenB", "farmScreenReview"];
  const names = ["Your Farm Today", "Your Farming Conditions", "Your Farming Goals", "Review Your Farm Profile"];
  let sessionId = null, context = null, profile = null, catalog = [];
  let cropById = new Map(), byName = new Map(), screenIndex = 0;
  let saveTimer = null, saveQueue = Promise.resolve(), saveRevision = 0, isLoading = false;

  function emptyProfile(selectedIds = []) {
    return {
      history: [], lastCropState: null, currentState: null, currentCrop: null,
      startSeasonId: null, goal: null, mustGrow: [...selectedIds], exclude: [],
      fallowPreference: null, fallowWarning: false, horizonYears: 3,
      intercropping: null, soil: {type: null, drainage: null}, water: null,
      irrigationMonths: null, pests: null,
      inputs: {fertilizer: null, manure: null, organicOnly: null},
      labour: null, market: {channel: null, storage: null},
      plot: {size: null, unit: null, slope: null}, risk: null, unknownFields: [],
    };
  }
  const selected = (id) => el(id).value || null;
  const setValue = (id, value) => { el(id).value = value == null ? "" : String(value); };
  const check = (id, value) => { el(id).checked = Boolean(value); };
  function notify(message, kind="info") {
    el("farmFeedback").hidden = false;
    el("farmFeedback").className = `status ${kind}`;
    el("farmFeedback").textContent = message;
  }
  function clearNotice() { el("farmFeedback").hidden = true; }
  function labelOf(id) { return cropById.get(id)?.name || id || "Not sure"; }
  function cropFromText(text) {
    const raw = String(text || "").trim();
    if (!raw || raw.toLowerCase() === "not sure") return null;
    const id = cropById.has(raw) ? raw : byName.get(raw.toLowerCase());
    return id ? {crop: id, isOther: false} : {crop: raw, isOther: true};
  }
  function textOfCrop(crop) { return crop ? (crop.isOther ? crop.crop : labelOf(crop.crop)) : ""; }
  function buildCropLists() {
    const target = el("farmCropList"), only = el("farmCropOnly");
    target.replaceChildren(); only.replaceChildren();
    for (const crop of catalog) {
      for (const list of [target, only]) {
        const opt = document.createElement("option"); opt.value = crop.name;
        list.append(opt);
      }
    }
    for (const v of ["Nothing / this plot is new or empty", "Other (type it)"]) {
      const option = document.createElement("option"); option.value=v; target.append(option);
    }
  }
  function selectNearestSeason() {
    if (!context?.seasons?.length) return null;
    const month = new Date().getMonth() + 1;
    return [...context.seasons].sort((a,b) => {
      const dist = (s) => ((s.start_month - month + 12) % 12) || 12;
      return dist(a)-dist(b);
    })[0].id;
  }
  function ensureDatesAndSeasons() {
    const monthSelect = el("expectedHarvestMonth"); monthSelect.replaceChildren();
    const blank = document.createElement("option"); blank.value=""; blank.textContent="Choose month"; monthSelect.append(blank);
    const seasons = el("startSeason"); seasons.replaceChildren();
    const prompt = document.createElement("option");prompt.value="";prompt.textContent="Choose a detected season";seasons.append(prompt);
    for (let i=0;i<MONTHS.length;i++) {
      const opt=document.createElement("option");opt.value=String(i+1);opt.textContent=MONTHS[i];monthSelect.append(opt);
    }
    for (const s of context.seasons) {
      const opt=document.createElement("option");opt.value=String(s.id);
      opt.textContent=`🌦️ ${s.label}: ${s.start_name}–${s.end_name} (${s.length_days} days)`;
      seasons.append(opt);
    }
    const monthBox=el("irrigationMonths");monthBox.replaceChildren();
    MONTHS.forEach((name,i) => {
      const label=document.createElement("label"); label.className="farm-check";
      const input=document.createElement("input"); input.type="checkbox";input.value=String(i+1);input.name="irrigationMonth";
      label.append(input,document.createTextNode(` ${name.slice(0,3)}`));monthBox.append(label);
    });
    const pests=el("pestsChecks");pests.replaceChildren();
    for (const [value, text, explanation] of PEST_OPTIONS) {
      const label=document.createElement("label");label.className="farm-check farm-pest";
      const input=document.createElement("input");input.type="checkbox";input.value=value;input.name="pest";
      const wrapper=document.createElement("span");
      const strong=document.createElement("strong");strong.textContent=text;
      const small=document.createElement("small");small.textContent=explanation;
      wrapper.append(strong,small);label.append(input,wrapper);pests.append(label);
    }
  }
  function renderHistory() {
    const p=profile;
    setValue("lastCrop", p.lastCropState === "none" ? "Nothing / this plot is new or empty" : textOfCrop(p.history?.[0]));
    const last = p.history?.[0];
    setValue("lastHarvest", last?.harvested);
    setValue("olderCrop1",textOfCrop(p.history?.[1]));
    setValue("olderCrop2",textOfCrop(p.history?.[2]));
    setValue("currentState",p.currentState);
    setValue("currentCrop",textOfCrop(p.currentCrop));
    setValue("expectedHarvestMonth",p.currentCrop?.expectedHarvestMonth);
    setValue("startSeason",p.startSeasonId);
    updateHistoryPreview();
  }
  function updateHistoryPreview() {
    const lastText = selected("lastCrop") || "";
    const other = lastText === "Other (type it)";
    el("otherLastWrap").hidden = !other;
    el("lastHarvestWrap").hidden = lastText.startsWith("Nothing /");
    el("growingInputs").hidden = selected("currentState") !== "growing";
    const last=profile?.history?.[0], preview=el("lastCropPreview");
    preview.hidden = !last || profile.lastCropState !== "crop";
    if (!preview.hidden) {
      const c=cropById.get(last.crop);
      preview.textContent = c ? (c.family === "Poaceae" ?
        `💡 Preview only: ${c.name} is a grass. A future rotation should avoid planting another grass (like maize, sorghum, or millet) immediately afterward, and can consider a legume. No plan has been generated.` :
        `💡 Preview only: ${c.name} belongs to ${c.family}. A future plan should avoid immediately repeating this crop family, where practical.`) :
        `💡 Preview only: “${last.crop}” is not in our crop catalog. Its botanical family is unknown; Stage 5 must warn you and ask for local advice.`;
    }
  }
  function renderChipList(containerId, list, exclusion=false) {
    const container=el(containerId);container.replaceChildren();
    for (const entry of list || []) {
      const id=exclusion?entry.crop:entry;
      const wrap=document.createElement("span");wrap.className="farm-chip";
      const name=document.createElement("span");name.textContent=labelOf(id);wrap.append(name);
      if (exclusion) {
        const reason=document.createElement("select");reason.setAttribute("aria-label",`Reason for excluding ${labelOf(id)}`);
        for(const [key, text] of REASONS) {
          const o=document.createElement("option");o.value=key;o.textContent=text;reason.append(o);
        }
        reason.value=entry.reason;reason.addEventListener("change",()=>{entry.reason=reason.value;saveSoon();});wrap.append(reason);
      }
      const remove=document.createElement("button");remove.type="button";remove.textContent="×";
      remove.setAttribute("aria-label",`Remove ${labelOf(id)}`);
      remove.addEventListener("click",()=>{
        if (exclusion) profile.exclude=profile.exclude.filter(x=>x.crop!==id);
        else profile.mustGrow=profile.mustGrow.filter(x=>x!==id);
        renderChipList(containerId,exclusion?profile.exclude:profile.mustGrow,exclusion);
        saveSoon();
      });wrap.append(remove);container.append(wrap);
    }
  }
  function renderGoals() {
    setValue("farmGoal",profile.goal);
    renderChipList("mustGrowTags",profile.mustGrow || []);
    renderChipList("excludedTags",profile.exclude || [],true);
    check("excludeUnsure",profile.exclude===null);
    el("addExcludeCrop").disabled=profile.exclude===null;
    el("addExcludeBtn").disabled=profile.exclude===null;
    setValue("fallowPreference",profile.fallowPreference);
    setValue("horizonYears",profile.horizonYears ?? 3);
    setValue("intercropping",profile.intercropping);
    el("fallowWarning").hidden=profile.fallowPreference!=="no_fallow";
  }
  function renderOptional() {
    setValue("farmSoil",profile.soil?.type);
    setValue("farmDrainage",profile.soil?.drainage);
    setValue("farmWater",profile.water);
    const waterUsed=profile.water === "some_irrigation" || profile.water === "full_irrigation";
    el("irrigationMonthsWrap").hidden=!waterUsed;
    document.querySelectorAll('[name="irrigationMonth"]').forEach(i=>i.checked=(profile.irrigationMonths||[]).includes(Number(i.value)));
    document.querySelectorAll('[name="pest"]').forEach(i=>i.checked= i.value==="unsure" ? profile.pests===null : (profile.pests||[]).includes(i.value));
    const fert=profile.inputs?.fertilizer, manure=profile.inputs?.manure;
    setValue("farmFertilizer",fert===null||manure===null?"":fert&&manure?"both":fert?"chemical":manure?"manure":"neither");
    setValue("organicOnly",profile.inputs?.organicOnly === null ? "" : profile.inputs?.organicOnly ? "yes" : "no");
    setValue("farmLabour",profile.labour);
    setValue("marketChannel",profile.market?.channel);
    setValue("farmStorage",profile.market?.storage);
    setValue("plotSize",profile.plot?.size);
    setValue("plotUnit",profile.plot?.unit || "acres");
    setValue("plotSlope",profile.plot?.slope);
    setValue("farmRisk",profile.risk);
    const knownSoil=el("soilType").value;
    el("previousSoilHint").textContent = knownSoil !== "unknown" ? `From your earlier climate step: ${knownSoil}. Edit if needed.` : "";
  }
  function collectHistory() {
    let text=selected("lastCrop")?.trim() || "";
    if (text==="Other (type it)") text=selected("otherLastCrop")?.trim() || "";
    if (!text) {profile.lastCropState=null;profile.history=[];}
    else if (text.toLowerCase().startsWith("nothing")) {profile.lastCropState="none";profile.history=[];}
    else {
      profile.lastCropState="crop";
      const first=cropFromText(text);
      profile.history=first ? [{...first,harvested:selected("lastHarvest")}] : [];
      for (const id of ["olderCrop1","olderCrop2"]) {
        const crop=cropFromText(selected(id));
        if (crop) profile.history.push({...crop,harvested:null});
      }
    }
    profile.currentState=selected("currentState");
    profile.currentCrop=profile.currentState==="growing" ? cropFromText(selected("currentCrop")) : null;
    if (profile.currentCrop) profile.currentCrop.expectedHarvestMonth=selected("expectedHarvestMonth") ? Number(selected("expectedHarvestMonth")) : null;
    profile.startSeasonId=selected("startSeason") ? Number(selected("startSeason")) : null;
    updateHistoryPreview();
  }
  function collectGoals() {
    profile.goal=selected("farmGoal");
    profile.fallowPreference=selected("fallowPreference");
    profile.fallowWarning=profile.fallowPreference==="no_fallow";
    profile.horizonYears=Number(selected("horizonYears"));
    profile.intercropping=selected("intercropping");
    el("fallowWarning").hidden=!profile.fallowWarning;
  }
  function collectOptional() {
    profile.soil={type:selected("farmSoil"),drainage:selected("farmDrainage")};
    profile.water=selected("farmWater");
    profile.irrigationMonths=profile.water==="rain_only"?[]:
      (profile.water ? Array.from(document.querySelectorAll('[name="irrigationMonth"]:checked')).map(i=>Number(i.value)).sort((a,b)=>a-b) || null : null);
    if(profile.water && profile.water!=="rain_only" && !profile.irrigationMonths?.length)profile.irrigationMonths=null;
    el("irrigationMonthsWrap").hidden = !["some_irrigation","full_irrigation"].includes(profile.water);
    const selectedPests=Array.from(document.querySelectorAll('[name="pest"]:checked')).map(i=>i.value);
    profile.pests=selectedPests.includes("unsure") || !selectedPests.length ? null : selectedPests;
    const fert=selected("farmFertilizer");
    profile.inputs={
      fertilizer: fert ? ["chemical","both"].includes(fert) : null,
      manure: fert ? ["manure","both"].includes(fert) : null,
      organicOnly:selected("organicOnly")==="yes"?true:selected("organicOnly")==="no"?false:null,
    };
    profile.labour=selected("farmLabour");
    profile.market={channel:selected("marketChannel"),storage:selected("farmStorage")};
    const raw=selected("plotSize"), size=raw ? Number(raw) : null;
    profile.plot={size,unit:size===null?null:selected("plotUnit"),slope:selected("plotSlope")};
    profile.risk=selected("farmRisk");
  }
  function collect() {
    if (!profile) return;
    if(screenIndex===0)collectHistory();
    if(screenIndex===1)collectOptional();
    if(screenIndex===2)collectGoals();
  }
  function localBackup() {
    try {localStorage.setItem(KEY_DRAFT,JSON.stringify({sessionId, profile, savedAt:Date.now()}));}
    catch(_error){el("farmAutoSave").textContent="⚠️ Browser storage unavailable";}
  }
  async function postProfile(data,finalize=false) {
    const response=await fetch("/api/farm-profile",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({sessionId,farmProfile:data,finalize})
    });
    const body=await response.json();
    if(!response.ok)throw new Error(typeof body.detail==="string"?body.detail:`Server error ${response.status}`);
    return body;
  }
  function saveSoon() {
    if(!profile || !sessionId)return;
    localBackup();
    const version=++saveRevision;
    el("farmAutoSave").textContent="💾 Saving…";
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{
      const snapshot=JSON.parse(JSON.stringify(profile));
      saveQueue=saveQueue.catch(()=>{}).then(()=>postProfile(snapshot,false));
      saveQueue.then(()=>{if(version===saveRevision)el("farmAutoSave").textContent="✅ Saved";})
        .catch(err=>{if(version===saveRevision){el("farmAutoSave").textContent="⚠️ Save failed";notify(`Could not save on the server: ${err.message}. Your browser has a local copy.`,"error");}});
    },420);
  }
  function screenCheck(index) {
    if(index===0) {
      if(!profile.lastCropState)return "Choose the last crop grown (or 'Nothing' for a new plot).";
      if(profile.lastCropState==="crop" && (!profile.history[0] || !profile.history[0].harvested))return "Choose the crop and when it was last harvested.";
      if(!profile.currentState)return "Choose whether the plot is empty or growing something now.";
      if(profile.currentState==="growing" && (!profile.currentCrop || !profile.currentCrop.expectedHarvestMonth))return "Enter the crop growing now and its expected harvest month.";
      if(!profile.startSeasonId)return "Choose a detected growing season to start from.";
    }
    if(index===2) {
      if(!profile.goal)return "Choose your main farming goal.";
      if((profile.mustGrow||[]).length<2)return "Keep at least two different must-grow crops.";
      if(profile.exclude?.some(x=>profile.mustGrow.includes(x.crop)))return "A crop cannot be both wanted and excluded. Remove it from one list.";
      if(!profile.fallowPreference)return "Choose whether fallow or cover crops are acceptable.";
    }
    if(index===1) {
      if(profile.plot?.size !== null && (!Number.isFinite(profile.plot.size)||profile.plot.size<=0))return "Plot size must be a positive number, or leave it blank.";
      if(profile.pests?.includes("none") && profile.pests.length>1)return "Choose 'None' alone, or select the actual pests.";
    }
    return null;
  }
  function showFarmScreen(i) {
    screenIndex=i;clearNotice();
    try { sessionStorage.setItem("cropwise.stage4.layout", "premium-v1"); } catch(_err) {}
    screens.forEach((id,j)=>el(id).hidden=j!==i);
    el("farmProgressText").textContent=`${i+1} of 4 · ${names[i]}`;
    el("farmMiniFill").style.width=`${(i+1)*25}%`;
    el("farmSkip").hidden=i!==1;
    el("farmNext").textContent=i===3?"Create my rotation plan →":i===2?"Review answers →":"Continue →";
    el("farmNext").disabled=false;
    if(i===3)renderReview();
    el("farmBody").scrollIntoView({behavior:"smooth",block:"start"});
  }
  function reviewSection(title, content, section) {
    const box=document.createElement("div");box.className="farm-review-card";
    const header=document.createElement("div");header.className="farm-review-head";
    const h=document.createElement("h5");h.textContent=title;
    const edit=document.createElement("button");edit.className="button outline";edit.type="button";edit.textContent="Edit";
    edit.addEventListener("click",()=>showFarmScreen(section));header.append(h,edit);
    const body=document.createElement("p");body.textContent=content;box.append(header,body);return box;
  }
  function renderReview() {
    const hist=profile.history?.map(x=>textOfCrop(x)).join(" → ") || "New / previously empty plot";
    const season=context.seasons.find(s=>s.id===profile.startSeasonId);
    const rows=[
      ["🌿 Plot history",`Earlier crops: ${hist}. Now: ${profile.currentState==="growing"?textOfCrop(profile.currentCrop):"empty"}. Start: ${season?season.start_name+"–"+season.end_name:"not chosen"}.`,0],
      ["🌤️ Farming conditions",`Soil: ${profile.soil?.type||"unknown"}; drainage: ${profile.soil?.drainage||"unknown"}; water: ${profile.water||"unknown"}; pests: ${(profile.pests||[]).join(", ")||"unknown"}; plot: ${profile.plot?.size?profile.plot.size+" "+profile.plot.unit:"unknown size"}.`,1],
      ["🎯 Farming goals",`Goal: ${profile.goal||"not chosen"}. Must grow: ${(profile.mustGrow||[]).map(labelOf).join(", ")}. Excluded: ${(profile.exclude||[]).map(x=>labelOf(x.crop)).join(", ")||"none specified"}. Rest: ${profile.fallowPreference||"not chosen"}. ${profile.horizonYears} years.`,2],
    ];
    const wrap=el("farmReviewCards");wrap.replaceChildren();rows.forEach(([title,body,index])=>wrap.append(reviewSection(title,body,index)));
    el("farmRawJson").textContent="Press 'Create my rotation plan' to validate and save the final JSON. No rotation will be generated in Stage 4.";
  }
  async function next() {
    collect();localBackup();
    if(screenIndex<3) {
      const error=screenCheck(screenIndex);if(error){notify(error,"error");return;}
      saveSoon();showFarmScreen(screenIndex+1);return;
    }
    el("farmNext").disabled=true;
    el("farmAutoSave").textContent="💾 Validating on server…";
    clearTimeout(saveTimer);
    try {
      await saveQueue.catch(()=>{});
      const response=await postProfile(JSON.parse(JSON.stringify(profile)),true);
      profile=response.farmProfile;
      localBackup();
      el("farmAutoSave").textContent="✅ Saved for Stage 5";
      el("farmSavedNotice").textContent="✅ Your Farm Profile has been validated and saved for Stage 5. The rotation plan has NOT been generated.";
      el("farmRawJson").textContent=JSON.stringify(profile,null,2);
      el("farmNext").textContent="✅ Profile saved";
      notify("Farm Profile saved. Opening your rotation planner…","info");
      el("resumeStage5Btn").hidden=false;
      document.dispatchEvent(new CustomEvent("cropwise:profile-saved",{detail:{sessionId}}));
    } catch(error) {notify(error.message,"error");el("farmAutoSave").textContent="⚠️ Please fix these answers";el("farmNext").disabled=false;}
  }
  async function getSavedContext() {
    const id=localStorage.getItem(KEY_SESSION);
    if(!id)return;
    try {
      skipAutomaticLocation = true;
      const response=await fetch(`/api/farm-profile?session_id=${encodeURIComponent(id)}`);
      if(!response.ok)return;
      const saved=await response.json();
      sessionId=id;context=saved.context;
      let draft=null;
      try { const cached=JSON.parse(localStorage.getItem(KEY_DRAFT)||"null");if(cached?.sessionId===sessionId)draft=cached.profile; } catch(_err){}
      profile=draft||saved.farmProfile||emptyProfile(context.selectedCrops);
      await activate();
      const fallback=screenCheck(0)?0:screenCheck(2)?2:1;
      // Refresh recovery returns to the last unfinished question section.
      let previous=Number(sessionStorage.getItem('cropwise.stage4.screen'));
      // Older releases used Goals on screen 2 and Conditions on screen 3.
      // Translate the remembered position without changing the saved profile JSON.
      if(sessionStorage.getItem('cropwise.stage4.layout') !== 'premium-v1') {
        if(previous===1) previous=2; else if(previous===2) previous=1;
      }
      showFarmScreen(Number.isInteger(previous)&&previous>=0&&previous<=3?previous:fallback);
      if(saved.completed) {showFarmScreen(3);el("farmRawJson").textContent=JSON.stringify(saved.farmProfile,null,2);el("resumeStage5Btn").hidden=false;
        if(sessionStorage.getItem("cropwise.activeStep")==="5") setTimeout(()=>document.dispatchEvent(new CustomEvent("cropwise:profile-saved",{detail:{sessionId}})),0);
      }
      el("farmAutoSave").textContent="✅ Answers restored";
      skipAutomaticLocation=true;
    } catch(error){ /* Existing Stages 1–3 remain available if restore fails. */ }
  }
  async function initializeFromStage3() {
    if(isLoading)return;
    if(!cropReport?.seasons?.length||selectedCropIds.size<2) {
      el("startFarmStatus").hidden=false;el("startFarmStatus").className="status error";
      el("startFarmStatus").textContent="Please finish crop matching and select at least two crops first.";return;
    }
    isLoading=true;el("startFarmBtn").disabled=true;
    el("startFarmStatus").hidden=false;el("startFarmStatus").className="status";
    el("startFarmStatus").textContent="Verifying your growing seasons with saved NASA data…";
    let id=localStorage.getItem(KEY_SESSION);
    if(!id||!/^[-a-f0-9]{36}$/i.test(id))id=crypto.randomUUID();
    try {
      let response=await fetch("/api/farm-profile/context",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({sessionId:id,latitude:chosenLocation.latitude,longitude:chosenLocation.longitude,
          selectedCrops:Array.from(selectedCropIds)})
      });
      if(response.status===422 && (await response.clone().text()).includes("changed")) {
        // A different location genuinely needs a separate profile session.
        id=crypto.randomUUID();
        response=await fetch("/api/farm-profile/context",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({sessionId:id,latitude:chosenLocation.latitude,longitude:chosenLocation.longitude,
            selectedCrops:Array.from(selectedCropIds)})
        });
      }
      const data=await response.json();
      if(!response.ok)throw new Error(data.detail||`Could not initialize the profile (${response.status}).`);
      sessionId=id;context=data.context;
      localStorage.setItem(KEY_SESSION,sessionId);
      const cached=JSON.parse(localStorage.getItem(KEY_DRAFT)||"null");
      profile=(cached?.sessionId===sessionId&&cached.profile)||data.farmProfile||emptyProfile(context.selectedCrops);
      if(!data.farmProfile && (!cached || cached.sessionId!==sessionId)) {
        const soil=el("soilType").value;
        profile.soil.type=soil==="unknown"?null:soil;
        profile.water=el("irrigation").value==="no"?"rain_only":null;
      }
      await activate();showFarmScreen(0);saveSoon();
    }catch(err){el("startFarmStatus").className="status error";el("startFarmStatus").textContent=err.message+" Stages 1–3 are still available.";}
    finally{isLoading=false;el("startFarmBtn").disabled=false;}
  }
  async function activate() {
    // The crop catalog comes exclusively from Stage 3's existing backend.
    const response=await fetch("/api/crops");
    if(!response.ok)throw new Error("Crop catalog is unavailable. Try again.");
    const returned=await response.json();
    catalog=returned.crops;
    cropById=new Map(catalog.map(c=>[c.id,c]));
    byName=new Map(catalog.map(c=>[c.name.toLowerCase(),c.id]));
    buildCropLists();ensureDatesAndSeasons();
    if(profile.startSeasonId==null)profile.startSeasonId=selectNearestSeason();
    renderHistory();renderGoals();renderOptional();
    showStep(4);
    skipAutomaticLocation=true;
  }

  // Section menu hooks: reuse existing Stage 4 autosave and restore paths.
  // This only controls navigation and does not alter the Farm Profile schema.
  document.addEventListener("cropwise:section-leave", (event) => {
    if (event.detail?.from === 4 && profile && sessionId) {
      const before = JSON.stringify(profile);
      collect(); localBackup();
      // Do not invalidate an already-finalized profile by saving it again
      // when the user is merely navigating back to the plan.
      if (JSON.stringify(profile) !== before) saveSoon();
      try { sessionStorage.setItem("cropwise.stage4.screen", String(screenIndex)); } catch (_err) {}
    }
  });
  document.addEventListener("cropwise:open-farm-section", async () => {
    const matchesSelectedLocation = !chosenLocation || !context?.location ||
      (Math.abs(context.location.latitude - chosenLocation.latitude) < 0.00015 &&
       Math.abs(context.location.longitude - chosenLocation.longitude) < 0.00015);
    if (context && profile && catalog.length && matchesSelectedLocation) {
      showStep(4);
      showFarmScreen(screenIndex);
      return;
    }
    if (!matchesSelectedLocation && cropReport?.seasons?.length && selectedCropIds.size >= 2) {
      await initializeFromStage3();
      return;
    }
    if (localStorage.getItem(KEY_SESSION)) {
      await getSavedContext();
      if (context && profile && catalog.length) {
        showStep(4);
        return;
      }
    }
    await initializeFromStage3();
  });

  // All controls in Stage 4 only; earlier stages' listeners are untouched.
  el("startFarmBtn").addEventListener("click",initializeFromStage3);
  el("farmNext").addEventListener("click",async()=>{await next();sessionStorage.setItem('cropwise.stage4.screen',String(screenIndex));});
  el("farmSkip").addEventListener("click",()=>{collect();saveSoon();showFarmScreen(2);sessionStorage.setItem('cropwise.stage4.screen','2');});
  el("farmBack").addEventListener("click",()=>{
    collect();saveSoon();
    if(screenIndex>0)showFarmScreen(screenIndex-1);
    else if(cropReport)showStep(3);
    else {showStep(1);notify("Your Stage 4 answers are saved. Redo location and crop matching to change earlier stages.","warning");}
    sessionStorage.setItem('cropwise.stage4.screen',String(screenIndex));
  });
  for(const id of ["lastCrop","otherLastCrop","lastHarvest","olderCrop1","olderCrop2","currentState","currentCrop","expectedHarvestMonth","startSeason"]) {
    el(id).addEventListener("input",()=>{collectHistory();saveSoon();});
    el(id).addEventListener("change",()=>{collectHistory();saveSoon();});
  }
  for(const id of ["farmGoal","fallowPreference","horizonYears","intercropping"]) {
    el(id).addEventListener("change",()=>{collectGoals();saveSoon();});
  }
  function addCrop(id, excludes) {
    const value=selected(id), crop=byName.get((value||"").toLowerCase())||(cropById.has(value)?value:null);
    if(!crop){notify("Choose a crop from the searchable list.","error");return;}
    if(excludes) {
      if(profile.mustGrow.includes(crop)) {notify("This crop is already in the must-grow list. Remove it there first.","error");return;}
      if(profile.exclude===null)profile.exclude=[];
      if(!profile.exclude.some(x=>x.crop===crop))profile.exclude.push({crop,reason:"no_market"});
      renderChipList("excludedTags",profile.exclude,true);
    } else {
      if(profile.exclude?.some(x=>x.crop===crop)) {notify("This crop is excluded. Remove it from the excluded list first.","error");return;}
      if(!profile.mustGrow.includes(crop))profile.mustGrow.push(crop);
      renderChipList("mustGrowTags",profile.mustGrow);
    }
    setValue(id,"");clearNotice();saveSoon();
  }
  el("addMustBtn").addEventListener("click",()=>addCrop("addMustCrop",false));
  el("addExcludeBtn").addEventListener("click",()=>addCrop("addExcludeCrop",true));
  for(const id of ["addMustCrop","addExcludeCrop"])el(id).addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addCrop(id,id==="addExcludeCrop");}});
  el("excludeUnsure").addEventListener("change",()=>{
    profile.exclude=el("excludeUnsure").checked?null:[];
    renderGoals();saveSoon();
  });
  for(const id of ["farmSoil","farmDrainage","farmWater","farmFertilizer","organicOnly","farmLabour","marketChannel","farmStorage","plotSize","plotUnit","plotSlope","farmRisk"]) {
    el(id).addEventListener("input",()=>{collectOptional();saveSoon();});
    el(id).addEventListener("change",()=>{collectOptional();saveSoon();});
  }
  el("irrigationMonths").addEventListener("change",()=>{collectOptional();saveSoon();});
  el("pestsChecks").addEventListener("change",e=>{
    if(e.target?.name==="pest" && e.target.checked) {
      if(e.target.value==="unsure"||e.target.value==="none")
        document.querySelectorAll('[name="pest"]').forEach(x=>{if(x!==e.target)x.checked=false;});
      else document.querySelectorAll('[name="pest"]').forEach(x=>{if(["none","unsure"].includes(x.value))x.checked=false;});
    }
    collectOptional();saveSoon();
  });
  el("farmDebug").addEventListener("toggle",async()=>{
    if (!el("farmDebug").open || !sessionId) return;
    try {
      clearTimeout(saveTimer);
      await saveQueue.catch(()=>{});
      if (!el("farmNext").disabled) {
        const saved=await postProfile(JSON.parse(JSON.stringify(profile)),false);
        el("farmRawJson").textContent=JSON.stringify(saved.farmProfile,null,2);
      } else {
        const response=await fetch(`/api/farm-profile?session_id=${encodeURIComponent(sessionId)}`);
        const saved=await response.json();
        el("farmRawJson").textContent=JSON.stringify(saved.farmProfile,null,2);
      }
    }catch(err){el("farmRawJson").textContent=`Cannot read saved JSON: ${err.message}`;}
  });
  getSavedContext();
})();
