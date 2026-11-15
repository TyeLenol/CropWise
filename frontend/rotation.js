"use strict";
/* Stage 5 only. Earlier-stage inputs and scoring are not modified. */
(() => {
  const $ = (id) => document.getElementById(id);
  const PROFILE_SESSION = "cropwise.stage4.session";
  const state = { sessionId: null, report: null, selected: null, profile: null, saving: false };
  const setStatus = (message, kind="info") => {
    const el = $("planStatus"); el.textContent=message; el.className=`status ${kind}`; el.hidden=false;
  };
  async function call(path, payload) {
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),180000);
    try {
      const resp = await fetch(path, {
        method: payload===undefined?"GET":"POST",
        headers:payload===undefined?{}:{"Content-Type":"application/json"},
        body:payload===undefined?undefined:JSON.stringify(payload), signal:controller.signal
      });
      const body = await resp.json();
      if (!resp.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Server returned ${resp.status}.`);
      return body;
    } catch(e) {
      if (e.name==="AbortError") throw new Error("Request timed out. Check your internet connection and try again.");
      throw e;
    } finally { clearTimeout(timeout); }
  }
  async function openPlan(givenId) {
    state.sessionId=givenId||localStorage.getItem(PROFILE_SESSION);
    if (!state.sessionId) {setStatus("No saved Farm Profile. Complete Stage 4 first.","error");return;}
    showStep(5);
    $("planResults").hidden=true;
    $("planLoading").hidden=false;
    $("planStatus").hidden=true;
    try {
      const profile=await call(`/api/farm-profile?session_id=${encodeURIComponent(state.sessionId)}`);
      if (!profile.completed) throw new Error("Your Farm Profile is not complete. Go back to Stage 4 and save it.");
      state.profile=profile.farmProfile;
      try {
        state.report=await call(`/api/rotation?session_id=${encodeURIComponent(state.sessionId)}`);
        state.selected=state.report.options[0]?.id;
        render();
      } catch(e) {
        if (!e.message.includes("No current saved rotation plan")) throw e;
        await generate();
      }
    } catch(e) {setStatus(e.message,"error");} finally { $("planLoading").hidden=true; }
  }
  async function generate() {
    if(!state.sessionId) throw new Error("Complete your Farm Profile first.");
    $("planLoading").hidden=false;
    $("planStatus").hidden=true;
    $("planGenerateBtn").disabled=true;
    try {
      state.report=await call("/api/rotation/generate",{sessionId:state.sessionId});
      state.selected=state.report.options[0]?.id;
      render();
    } catch(e){$("planResults").hidden=true;setStatus(e.message,"error");}
    finally {$("planLoading").hidden=true;$("planGenerateBtn").disabled=false;}
  }
  const current = () => (state.report?.options||[]).find(o=>o.id===state.selected);
  function optionCard(option) {
    const button=document.createElement("button");button.type="button";
    button.className=`plan-choice ${state.selected===option.id?"active":""}`;
    button.setAttribute("aria-pressed",String(state.selected===option.id));
    const title=document.createElement("strong");title.textContent=option.name;
    const summary=document.createElement("span");
    summary.textContent=`${option.seasons.length} seasons · ${option.soilHealth.families} families · ${option.soilHealth.restShare}% resting`;
    const hint=document.createElement("small");hint.textContent=`Soil-health planning index ${option.soilHealth.index}/100 (illustrative)`;
    button.append(title,summary,hint);
    button.addEventListener("click",()=>{state.selected=option.id;render();});
    return button;
  }
  function cropSelector(item,option,idx) {
    const select=document.createElement("select");select.className="plan-swap-select";
    select.setAttribute("aria-label",`Swap crop in season ${idx+1}`);
    const permitted=new Set([...(state.profile.mustGrow||[]),...(option.addedCrops||[])]);
    if (state.profile.fallowPreference!=="no_fallow")permitted.add("soil_rest");
    const choices=[...permitted].sort((a,b)=>a.localeCompare(b));
    for(const id of choices) {
      const opt=document.createElement("option");opt.value=id;
      const old=option.seasons.find(x=>x.action===id);
      opt.textContent=id==="soil_rest"?"🌿 Soil rest / cover":old?.cropName||id.replaceAll("-"," ");
      select.append(opt);
    }
    select.value=item.action;
    select.addEventListener("change",async()=>{
      const nextAction=select.value;select.disabled=true;
      const original=item.action;
      $("planSwapError").hidden=true;
      const actions=option.seasons.map(s=>s.action);actions[idx]=nextAction;
      try {
        const result=await call("/api/rotation/swap",{
          sessionId:state.sessionId,optionId:option.id,actions
        });
        if(!result.valid){
          $("planSwapError").textContent="This swap cannot be saved: "+result.errors.join(" ");
          $("planSwapError").hidden=false;
          select.value=original;
          return;
        }
        state.report.options=state.report.options.map(o=>o.id===result.option.id?result.option:o);
        render();
      }catch(e){select.value=original;$("planSwapError").textContent=e.message;$("planSwapError").hidden=false;}
      finally{select.disabled=false;}
    });
    return select;
  }
  function renderTimeline(option){
    const wrap=$("planTimeline");wrap.replaceChildren();
    option.seasons.forEach((item,index)=>{
      const row=document.createElement("article");row.className=`plan-season ${item.action==="soil_rest"?"plan-rest":""}`;
      const side=document.createElement("div");side.className="plan-date";
      const year=document.createElement("strong");year.textContent=String(item.year);
      const label=document.createElement("span");label.textContent=`${item.season} · ${item.monthRange}`;
      side.append(year,label);
      const body=document.createElement("div");body.className="plan-season-body";
      const header=document.createElement("div");header.className="plan-season-head";
      const h=document.createElement("h5");h.textContent=(item.action==="soil_rest"?"🌿 ":"🌾 ")+item.cropName;
      const score=document.createElement("span");score.className="plan-score";
      score.textContent=item.score===null?"Soil rest":`Climate match ${item.score}/100`;
      header.append(h,score);
      const desc=document.createElement("p");desc.textContent=item.why;
      const chips=document.createElement("div");chips.className="plan-details";
      const details=[item.plantingWindow?`Plant: ${item.plantingWindow}`:`Rest: ${item.monthRange}`,
        item.harvestWindow?`Harvest: ${item.harvestWindow}`:null,
        item.cycleDays?`${item.cycleDays} days`:null,
        item.nitrogenRole?`Soil: ${item.nitrogenRole}`:null,
        item.soilHealthAddition?"Added for soil health · removable":null].filter(Boolean);
      details.forEach(text=>{const chip=document.createElement("span");chip.textContent=text;chips.append(chip);});
      const pest=document.createElement("details");pest.className="plan-caution";
      const sum=document.createElement("summary");sum.textContent="Pests, risks and practical tips";
      const p=document.createElement("p");p.textContent=(item.pests.length?`Watch for: ${item.pests.join(", ")}. `:"")+
        `Spacing: ${item.spacing}. `+(item.riskNotes.length?item.riskNotes.join(" "):"No additional climate-risk flag from this screening rule.");
      pest.append(sum,p);
      const swapLabel=document.createElement("label");swapLabel.className="plan-swap-label";swapLabel.textContent="Change this season";
      swapLabel.append(cropSelector(item,option,index));
      body.append(header,chips,desc,pest,swapLabel);
      row.append(side,body);wrap.append(row);
    });
  }
  function render(){
    if(!state.report)return;
    $("planResults").hidden=false;
    $("planStatus").hidden=true;
    $("planDataSource").textContent=`${state.report.climatePeriod} · ${state.report.seasonCount} seasons · NASA ${state.report.climateSource}`;
    const choices=$("planChoices");choices.replaceChildren();
    for(const o of state.report.options)choices.append(optionCard(o));
    const option=current();if(!option)return;
    $("planSummary").replaceChildren();
    const summary=document.createElement("p");
    summary.textContent=`${option.name}: ${option.soilHealth.families} different crop families, ${option.soilHealth.fixerShare}% of growing-season slots with nitrogen-fixing crops, ${option.soilHealth.restShare}% with rest. Index ${option.soilHealth.index}/100 is an illustrative planning indicator, not a soil-test result.`;
    $("planSummary").append(summary);
    renderTimeline(option);
    const important=$("planKeyWarnings");important.replaceChildren();
    important.hidden=!state.report.warnings.length;
    if(state.report.warnings.length){
      const head=document.createElement("strong");head.textContent="Important planning notes";important.append(head);
      const brief=document.createElement("p");brief.textContent=state.report.warnings[0];important.append(brief);
    }
    const warnings=$("planWarnings");warnings.replaceChildren();
    for(const caution of state.report.warnings){const para=document.createElement("p");para.textContent=`⚠ ${caution}`;warnings.append(para);}
    if(state.report.options.length===1){
      const note=document.createElement("p");note.className="field-hint";
      note.textContent="Only one distinct plan satisfies the active rules and your crop choices. To compare more strategies, add more short-season crops from different botanical families in your Farm Profile.";
      choices.append(note);
    }
  }
  $("planGenerateBtn").addEventListener("click",()=>generate());
  $("planBackBtn").addEventListener("click",()=>{showStep(4);$("farmBody").hidden=false;});
  $("resumeStage5Btn").addEventListener("click",()=>openPlan());
  document.addEventListener("cropwise:profile-saved",e=>openPlan(e.detail.sessionId));
  document.addEventListener("cropwise:open-plan-section", () => {
    const id = localStorage.getItem(PROFILE_SESSION);
    if (state.report && state.sessionId === id) {
      showStep(5); render();
    } else {
      openPlan(id);
    }
  });
  $("planPrintBtn").addEventListener("click",()=>window.print());
  $("planPdfBtn").addEventListener("click",async()=>{
    const opt=current();if(!opt)return;
    $("planPdfBtn").disabled=true;
    try{
      const r=await fetch("/api/rotation/pdf",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({sessionId:state.sessionId,optionId:opt.id})});
      if(!r.ok){const data=await r.json();throw new Error(data.detail||"PDF export failed.");}
      const blob=await r.blob();const url=URL.createObjectURL(blob);
      const a=document.createElement("a");a.href=url;a.download="CropWise_Rotation_Plan.pdf";
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
    }catch(e){setStatus(e.message,"error");}
    finally{$("planPdfBtn").disabled=false;}
  });
})();
