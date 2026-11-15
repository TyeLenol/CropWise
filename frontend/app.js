"use strict";

const $ = (id) => document.getElementById(id);
let chosenLocation = null;
let skipAutomaticLocation = false;
let geoRequestInProgress = false;

function status(message, kind = "info") {
  const element = $("status");
  element.textContent = message;
  element.className = `status ${kind}`;
  element.hidden = false;
}

function clearStatus() {
  $("status").hidden = true;
}

function locationIsValid(lat, lon) {
  return Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

function selectLocation(lat, lon, label, source) {
  if (!locationIsValid(lat, lon)) {
    status("Invalid coordinates. Latitude must be -90 to 90, longitude -180 to 180.", "error");
    return;
  }
  chosenLocation = { latitude: lat, longitude: lon, label: label || null, source };
  try { sessionStorage.setItem("cropwise.stage1.location", JSON.stringify(chosenLocation)); } catch(_err) {}
  $("latitude").value = String(lat);
  $("longitude").value = String(lon);
  $("placeLabel").value = label || "";
  $("selectedName").textContent = label || "Place name not available — coordinates selected";
  $("selectedCoords").textContent = `${lat.toFixed(5)}° latitude  ·  ${lon.toFixed(5)}° longitude`;
  $("selectedSource").textContent = `Selected using ${source}. You may edit the coordinates above.`;
  $("selectedCard").hidden = false;
  $("footerInfo").textContent = "Location confirmed ✓  Ready to analyze the climate for this location.";
  $("searchResults").hidden = true;
  clearStatus();
  $("nextBtn").disabled = false;
  $("nextBtn").classList.add("primary");
  $("nextBtn").classList.remove("next-button");
}

async function apiGet(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch(path, { signal: controller.signal });
    const body = await response.json();
    if (!response.ok) {
      throw new Error(typeof body.detail === "string" ? body.detail : "Unable to reach the location service.");
    }
    return body;
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("Location search took too long. Try again or enter coordinates manually.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function findMyLocation() {
  if (geoRequestInProgress) return;
  skipAutomaticLocation = true;
  if (!navigator.geolocation || !window.isSecureContext) {
    status("Your browser cannot access location here. Search for a town or enter coordinates manually.", "warning");
    return;
  }
  geoRequestInProgress = true;
  $("geoBtn").disabled = true;
  status("Asking your browser for your location…");

  navigator.geolocation.getCurrentPosition(async (position) => {
    geoRequestInProgress = false;
    $("geoBtn").disabled = false;
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    selectLocation(lat, lon, null, "browser location");
    status("Coordinates detected. Looking up a nearby place name…");
    try {
      const place = await apiGet(`/api/reverse?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
      selectLocation(lat, lon, place.label || null, "browser location");
      if (!place.label) status("Coordinates found, but no nearby place name is available. You can enter a name manually.", "warning");
    } catch (error) {
      status(`${error.message} Your coordinates are still selected.`, "warning");
    }
  }, (error) => {
    geoRequestInProgress = false;
    $("geoBtn").disabled = false;
    const reasons = {
      1: "Location permission was denied.",
      2: "Your device could not determine its location.",
      3: "Finding your location took too long."
    };
    status(`${reasons[error.code] || "Location could not be detected."} Please search for a place or enter coordinates.`, "warning");
  }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 180000 });
}

$("geoBtn").addEventListener("click", findMyLocation);
$("searchInsteadBtn").addEventListener("click", () => {
  skipAutomaticLocation = true;
  $("placeSearch").focus();
  $("searchAnchor").scrollIntoView({behavior:"smooth",block:"center"});
});
$("manualInsteadBtn").addEventListener("click", () => {
  skipAutomaticLocation = true;
  $("advancedLocation").open = true;
  $("latitude").focus();
  status("No problem. Enter your farm coordinates below, or search for a nearby town.");
});

$("placeSearch").addEventListener("input", () => { skipAutomaticLocation = true; });
$("manualForm").addEventListener("submit", (event) => {
  event.preventDefault();
  skipAutomaticLocation = true;
  const latText = $("latitude").value.trim();
  const lonText = $("longitude").value.trim();
  if (!latText || !lonText) {
    status("Enter both the latitude and longitude.", "error");
    return;
  }
  const lat = Number(latText);
  const lon = Number(lonText);
  selectLocation(lat, lon, $("placeLabel").value.trim() || null, "manual coordinates");
});

$("searchForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  skipAutomaticLocation = true;
  const query = $("placeSearch").value.trim();
  if (query.length < 2) {
    status("Enter at least two letters to search for a place.", "error");
    return;
  }
  $("searchBtn").disabled = true;
  $("searchBtn").textContent = "Searching…";
  $("searchResults").hidden = true;
  status("Searching the place-name database…");
  try {
    const result = await apiGet(`/api/geocode?q=${encodeURIComponent(query)}`);
    const list = $("searchResults");
    list.replaceChildren();
    if (!result.results.length) {
      status("No matching places found. Try adding a country or enter coordinates manually.", "warning");
      return;
    }
    for (const place of result.results) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-result";
      const name = document.createElement("span");
      name.textContent = place.label;
      const coordinates = document.createElement("span");
      coordinates.className = "result-coords";
      coordinates.textContent = `${place.latitude.toFixed(3)}, ${place.longitude.toFixed(3)}`;
      btn.append(name, coordinates);
      btn.addEventListener("click", () => selectLocation(place.latitude, place.longitude, place.label, "place search"));
      list.append(btn);
    }
    list.hidden = false;
    clearStatus();
  } catch (error) {
    status(error.message + " You can still enter coordinates manually.", "error");
  } finally {
    $("searchBtn").disabled = false;
    $("searchBtn").textContent = "Search";
  }
});

// Navigation and climate rendering are implemented below.

// Show the explanation first. Then, on page load, request location unless
// the farmer has already chosen to use a fallback. Browser permission remains
// under the farmer's control. A direct button is also available for browsers
// that require a user gesture.
setTimeout(() => {
  if (!skipAutomaticLocation && !chosenLocation) findMyLocation();
}, 1800);


// Stage 2: actual NASA POWER responses only. Never insert invented chart values.
let rainChartInstance = null;
let tempChartInstance = null;
let climateReportLocation = null;
let climateRequestId = 0;
function climateMessage(message, kind = "info") {
  const el = $("climateStatus");
  el.textContent = message;
  el.className = `status ${kind}`;
  el.hidden = false;
}
function fmt(value, unit = "") {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}` : "Not available";
}
function monthLabel(i) {
  return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i - 1] || "?";
}
let currentStep = 1;
function showStep(step) {
  currentStep = step;
  try {sessionStorage.setItem("cropwise.activeStep",String(step));} catch(_err) {}
  $("locationBody").hidden = step !== 1;
  $("climateBody").hidden = step !== 2;
  $("cropBody").hidden = step !== 3;
  $("farmBody").hidden = step !== 4;
  $("planBody").hidden = step !== 5;
  $("progressNumber").textContent = `0${step}`;
  $("progressFill").style.width = `${step * 20}%`;
  $("progressTrack").setAttribute("aria-label", `Step ${step} of 5`);
  $("stepOne").classList.toggle("active", step === 1);
  $("stepTwo").classList.toggle("active", step === 2);
  $("stepThree").classList.toggle("active", step === 3);
  $("stepFour").classList.toggle("active", step === 4);
  $("stepFive").classList.toggle("active", step === 5);
  ["stepOne","stepTwo","stepThree","stepFour","stepFive"].forEach((id,i)=>$(id).classList.toggle("complete",i+1<step));
  $("wizardHeading").textContent = step === 5 ? "Your planting plan" : step === 4 ? "Your farm profile" :
    step === 3 ? "Find the right crops" :
    step === 2 ? "Your local climate" : "Start with your location";
  $("backBtn").hidden = step === 1 || step === 4 || step === 5;
  $("backBtn").textContent = step === 3 ? "← Back to climate" : "← Change location";
  $("nextBtn").hidden = step !== 1;
  $("footerInfo").textContent = step === 5 ? "Seasonal rotation planning is experimental. Verify crop and soil health advice locally." : step === 4 ? "Your farm answers will be saved for Stage 5. No rotation plan is created here." :
    step === 3 ? "Step 4: collect your farm profile before building a rotation plan." :
    step === 2 ? "Review your climate and continue to crop matching." :
    chosenLocation ? "Location selected. Ready for climate analysis." : "Start by choosing your farm's location.";
  document.dispatchEvent(new CustomEvent("cropwise:step-changed", { detail: { step } }));
  document.querySelector(".wizard").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderClimate(result) {
  climateReportLocation = result.location || null;
  const seasonal = result.seasons;
  cropReport = null; // Recompute rankings if climate data changed.
  $("climateResults").hidden = false;
  $("solarUnit").textContent = result.units?.solar || "not supplied";
  $("climateStatus").hidden = true;
  $("retryClimateBtn").hidden = true;
  $("dataPeriod").textContent = result.primary_source === "recent_five_years"
    ? `Measured climate averages · ${result.period}`
    : `Historical NASA climatology fallback · ${result.period}`;
  $("annualRain").textContent = fmt(result.annual_rainfall_mm);
  $("meanTemp").textContent = fmt(result.avg_temperature_c);
  $("seasonCount").textContent = String(seasonal.seasons.length);
  $("climateStory").textContent = seasonal.seasons.length ?
    `NASA climate records indicate ${seasonal.seasons.length} potential growing ${seasonal.seasons.length===1 ? "period" : "periods"} for this location. Explore each season below before choosing crops. These are regional planning estimates, not field measurements.` :
    "The current rainfall-screening rule did not identify a reliable rain-fed growing period here. This does not mean farming is impossible; local conditions and irrigation matter.";
  $("seasonMethod").textContent = seasonal.method;
  const seasons = $("seasonCards");
  seasons.replaceChildren();
  if (!seasonal.seasons.length) {
    const empty = document.createElement("div");
    empty.className = "status warning";
    empty.textContent = "No reliable rain-fed growing period detected by the current rule. This does not prove farming is impossible: irrigation, drainage and local crop advice matter.";
    seasons.append(empty);
  }
  for (const season of seasonal.seasons) {
    const card = document.createElement("article");
    card.className = "season-card";
    const title = document.createElement("strong");
    title.textContent = `${season.label} · ${season.start_name}–${season.end_name}`;
    const info = document.createElement("p");
    info.textContent = `${season.length_days} days (typical) · ${fmt(season.rainfall_mm, " mm")} rainfall · ${fmt(season.avg_temperature_c, " °C")} mean temperature`;
    const sub = document.createElement("small");
    sub.textContent = `Months: ${season.months.map(monthLabel).join(", ")}`;
    card.append(title, info, sub);
    seasons.append(card);
  }
  const extra = [];
  if (seasonal.rainfall_lull_months?.length) {
    extra.push(`Rainfall transition: ${seasonal.rainfall_lull_months.map(monthLabel).join(", ")}. Rainfall drops between two peaks, but the transition is NOT necessarily dry; consult local planting guidance.`);
  }
  if (seasonal.frost_risk_months?.length) extra.push(`Possible frost risk (monthly mean minimum below 2°C): ${seasonal.frost_risk_months.map(monthLabel).join(", ")}.`);
  if (seasonal.dry_months?.length) extra.push(`Drier months: ${seasonal.dry_months.map(monthLabel).join(", ")}.`);
  extra.push(...result.warnings);
  $("climateWarnings").hidden = !extra.length;
  $("climateWarnings").textContent = extra.join(" ");
  const tbody = $("monthRows");
  tbody.replaceChildren();
  for (const row of result.monthly) {
    const tr = document.createElement("tr");
    for (const item of [row.name, row.PRECTOTCORR, row.T2M, row.T2M_MIN, row.T2M_MAX, row.RH2M, row.ALLSKY_SFC_SW_DWN]) {
      const td = document.createElement("td");
      td.textContent = typeof item === "number" ? fmt(item) : item ?? "—";
      tr.append(td);
    }
    tbody.append(tr);
  }
  if (rainChartInstance) rainChartInstance.destroy();
  if (tempChartInstance) tempChartInstance.destroy();
  if (typeof window.Chart === "undefined") {
    $("chartFallback").hidden = false;
    $("rainChart").hidden = true;
    $("tempChart").hidden = true;
    drawSimpleBars("rainChart", result.monthly, "PRECTOTCORR", "mm");
    drawSimpleBars("tempChart", result.monthly, "T2M", "°C");
    return;
  }
  for (const id of ["rainChart", "tempChart"]) {
    const fallback = $(id).parentElement.querySelector(".native-chart");
    if (fallback) fallback.remove();
  }
  $("chartFallback").hidden = true;
  $("rainChart").hidden = false;
  $("tempChart").hidden = false;
  const labels = result.monthly.map(row => row.name);
  rainChartInstance = new Chart($("rainChart"), {
    type: "bar",
    data: { labels, datasets: [{ label: "Monthly rainfall (mm)", data: result.monthly.map(r => r.PRECTOTCORR), backgroundColor: "#248754", borderRadius: 4 }] },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, title: { display: true, text: "mm/month" } } }, plugins: { legend: { display: false } } }
  });
  tempChartInstance = new Chart($("tempChart"), {
    type: "line",
    data: { labels, datasets: [{ label: "Air temperature (°C)", data: result.monthly.map(r => r.T2M), borderColor: "#d49a49", backgroundColor: "#d49a49", tension: 0.3 }] },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { title: { display: true, text: "°C" } } }, plugins: { legend: { display: false } } }
  });
}

function drawSimpleBars(canvasId, monthly, field, unit) {
  const canvas = $(canvasId);
  const parent = canvas.parentElement;
  parent.querySelector(".native-chart")?.remove();
  const chart = document.createElement("div");
  chart.className = "native-chart";
  const values = monthly.map(r => typeof r[field] === "number" ? r[field] : null);
  const valid = values.filter(v => v !== null);
  const low = field === "T2M" ? Math.min(0, ...valid) : 0;
  const high = valid.length ? Math.max(...valid) : 1;
  const spread = Math.max(1, high - low);
  for (let i = 0; i < 12; i++) {
    const col = document.createElement("div");
    col.className = "native-col";
    const count = document.createElement("span");
    count.className = "native-value";
    count.textContent = values[i] === null ? "—" : String(Math.round(values[i]));
    const pillar = document.createElement("div");
    pillar.className = "native-bar" + (field === "T2M" ? " temperature" : "");
    pillar.style.height = values[i] === null ? "1px" : `${Math.max(2, 100 * (values[i] - low) / spread)}%`;
    pillar.title = `${monthLabel(i+1)}: ${values[i] === null ? "No data" : `${values[i]} ${unit}`}`;
    const month = document.createElement("small");
    month.textContent = monthLabel(i + 1);
    col.append(count, pillar, month);
    chart.append(col);
  }
  parent.append(chart);
}

async function loadClimate() {
  if (!chosenLocation) { status("Please select a location first.", "error"); return; }
  const requestId = ++climateRequestId;
  showStep(2);
  $("climateLocation").textContent = `Climate near ${chosenLocation.label || "your selected point"} (${chosenLocation.latitude.toFixed(4)}, ${chosenLocation.longitude.toFixed(4)}).`;
  $("climateResults").hidden = true;
  $("climateStatus").hidden = true;
  $("retryClimateBtn").hidden = true;
  $("climateLoading").hidden = false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 200000);
  try {
    const url = `/api/climate?lat=${encodeURIComponent(chosenLocation.latitude)}&lon=${encodeURIComponent(chosenLocation.longitude)}`;
    const response = await fetch(url, { signal: controller.signal });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || `Climate request returned HTTP ${response.status}.`);
    if (requestId === climateRequestId) renderClimate(body);
  } catch (error) {
    if (requestId !== climateRequestId) return;
    const explanation = error.name === "AbortError" ? "NASA climate retrieval timed out." : error.message;
    climateMessage(`${explanation} Go back to correct the coordinates, or try again. The app will not invent climate values.`, "error");
    $("retryClimateBtn").hidden = false;
  } finally {
    clearTimeout(timeout);
    if (requestId === climateRequestId) $("climateLoading").hidden = true;
  }
}

$("nextBtn").addEventListener("click", loadClimate);
$("backBtn").addEventListener("click", () => {
  if (currentStep === 3) { cropRequestId += 1; showStep(2); }
  else { climateRequestId += 1; showStep(1); }
});

$("retryClimateBtn").addEventListener("click", loadClimate);

// Stage 3: score profiles using NASA values fetched and cached by Python only.
let cropReport = null;
let cropRequestId = 0;
const selectedCropIds = new Set();
let expandedCropList = false;
const categoryIcons = {
  "cereals": "🌾", "legumes": "🫘", "roots and tubers": "🥔",
  "vegetables": "🥬", "cash and spices": "🌿"
};

function cropMessage(message, kind = "info") {
  const el = $("cropStatus");
  el.textContent = message;
  el.className = `status ${kind}`;
  el.hidden = false;
}

function setSelection(id, name, checked) {
  if (checked) selectedCropIds.add(id); else selectedCropIds.delete(id);
  try {sessionStorage.setItem("cropwise.stage3.shortlist",JSON.stringify([...selectedCropIds]));} catch(_err) {}
  renderSelection();
  // Render again to synchronize cards in both seasons.
  renderCropCards();
}

function renderSelection() {
  $("cropSelectionCount").textContent = `${selectedCropIds.size} selected`;
  const tags = $("selectedCropTags");
  tags.replaceChildren();
  const byId = new Map((cropReport?.seasons || []).flatMap(s => s.crops.map(c => [c.id, c])));
  for (const id of selectedCropIds) {
    const crop = byId.get(id);
    if (!crop) continue;
    const tag = document.createElement("button");
    tag.type = "button";
    tag.className = "crop-tag";
    tag.textContent = `${crop.name} ×`;
    tag.title = `Remove ${crop.name}`;
    tag.addEventListener("click", () => setSelection(id, crop.name, false));
    tags.append(tag);
  }
  const hint = $("cropSelectionHint");
  hint.className = `status ${selectedCropIds.size < 2 ? "warning" : ""}`;
  hint.textContent = selectedCropIds.size < 2
    ? `Choose ${2 - selectedCropIds.size} more different crop${selectedCropIds.size === 1 ? "" : "s"} to have at least two for a rotation.`
    : `You have ${selectedCropIds.size} crops in your shortlist. This is not yet a validated rotation plan.`;
}

function renderCropCards() {
  if (!cropReport || !cropReport.seasons.length) return;
  const seasonId = Number($("cropSeasonSelect").value);
  const season = cropReport.seasons.find(s => s.id === seasonId) || cropReport.seasons[0];
  const category = $("cropCategorySelect").value;
  const q = $("cropSearch").value.trim().toLowerCase();
  const crops = season.crops.filter(c => (category === "all" || c.category === category) &&
    (!q || `${c.name} ${c.family} ${c.category}`.toLowerCase().includes(q)));
  $("cropMatchCount").textContent = `${crops.length} of ${cropReport.catalog_size} profiles`;
  const visible = expandedCropList ? crops : crops.slice(0, 18);
  const cards = $("cropCards");
  cards.replaceChildren();
  for (const crop of visible) {
    const card = document.createElement("article");
    card.className = `crop-card ${selectedCropIds.has(crop.id) ? "chosen" : ""}`;
    const head = document.createElement("div"); head.className = "crop-card-head";
    const nameBox = document.createElement("div"); nameBox.className = "crop-card-name";
    const icon = document.createElement("span"); icon.className = "crop-icon";
    const individualIcons={"maize":"🌽","cocoa":"🍫","coffee":"☕","rice":"🌾","cassava":"🥔","tomato":"🍅","pepper":"🌶️","cabbage":"🥬","carrot":"🥕","onion":"🧅","potato":"🥔","sweet potato":"🍠","groundnut":"🥜","banana":"🍌","plantain":"🍌","orange":"🍊","pineapple":"🍍","soybean":"🫘","cowpea":"🫘","okra":"🌱"};
    icon.textContent = individualIcons[crop.id] || categoryIcons[crop.category] || "🌱";
    const words = document.createElement("div");
    const name = document.createElement("strong"); name.textContent = crop.name;
    const kind = document.createElement("small"); kind.textContent = `${crop.category} · ${crop.cycle_days} days`;
    words.append(name, kind); nameBox.append(icon, words);
    const score = document.createElement("div"); score.className = "crop-score";
    const number = document.createElement("b"); number.textContent = `${crop.score}/100`;
    const label = document.createElement("small");
    const displayLabels = {"Excellent":"Excellent Fit","Good":"Good Fit","Marginal":"Possible","Poor":"Not Recommended"};
    label.textContent = displayLabels[crop.suitability] || crop.suitability;
    score.classList.add(crop.suitability === "Excellent" ? "fit-excellent" : crop.suitability === "Good" ? "fit-good" : crop.suitability === "Marginal" ? "fit-possible" : "fit-poor");
    score.append(number,label); head.append(nameBox,score);
    const notes = document.createElement("p"); notes.className = "crop-card-summary";
    notes.textContent = crop.fits_season
      ? `${crop.indicative_planting_month}–${crop.indicative_harvest_month} typical window · ${crop.nitrogen_role}`
      : `Too long for this ${season.length_days}-day season`;
    const reasoning = document.createElement("details"); reasoning.className = "crop-reasons";
    const summary = document.createElement("summary"); summary.textContent = "Why this score?";
    const list = document.createElement("ul");
    for (const reason of crop.reasons) { const item = document.createElement("li"); item.textContent = reason; list.append(item); }
    const pest = document.createElement("li"); pest.textContent = `Watch for: ${crop.common_pests_diseases.join(", ")}.`;
    list.append(pest); reasoning.append(summary,list);
    const choose = document.createElement("button");
    choose.type = "button";
    choose.className = `button ${selectedCropIds.has(crop.id) ? "outline" : "primary"} crop-choose`;
    choose.setAttribute("aria-pressed", String(selectedCropIds.has(crop.id)));
    choose.textContent = selectedCropIds.has(crop.id) ? "✓ Selected · Remove" : "+ Add to shortlist";
    choose.addEventListener("click", () => setSelection(crop.id, crop.name, !selectedCropIds.has(crop.id)));
    card.append(head,notes,reasoning,choose); cards.append(card);
  }
  const more = $("showMoreCropsBtn");
  more.hidden = crops.length <= 18;
  more.textContent = expandedCropList ? "Show top 18 crops" : `Show all ${crops.length} matching crops`;
}

function renderCrops(result) {
  cropReport = result;
  $("cropLoading").hidden = true;
  $("cropStatus").hidden = true;
  $("retryCropsBtn").hidden = true;
  $("cropResults").hidden = false;
  $("cropDataPeriod").textContent = `${result.catalog_size || 0} crop profiles · NASA ${result.period}`;
  $("cropWarning").textContent = result.warning;
  const seasonSelect = $("cropSeasonSelect");
  seasonSelect.replaceChildren();
  for (const season of result.seasons) {
    const option = document.createElement("option");
    option.value = String(season.id);
    option.textContent = `${season.label}: ${season.start_name}–${season.end_name} (${season.length_days} days)`;
    seasonSelect.append(option);
  }
  if (!result.seasons.length) {
    $("cropCards").replaceChildren();
    $("cropMatchCount").textContent = "No reliably detected growing periods";
    cropMessage(result.warning, "warning");
    return;
  }
  expandedCropList = false;
  renderCropCards();
  renderSelection();
}

async function loadCrops() {
  if (!chosenLocation) { showStep(1); return; }
  const requestId = ++cropRequestId;
  showStep(3);
  $("cropResults").hidden = true;
  $("cropStatus").hidden = true;
  $("retryCropsBtn").hidden = true;
  $("cropLoading").hidden = false;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 200000);
  try {
    const response = await fetch("/api/suitability", {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        latitude: chosenLocation.latitude, longitude: chosenLocation.longitude,
        soil_type: $("soilType").value,
        irrigation: $("irrigation").value === "yes",
        farm_size_hectares: $("farmSize").value ? Number($("farmSize").value) : null
      })
    });
    const body = await response.json();
    if (!response.ok) throw new Error(body.detail || `Crop analysis error (${response.status}).`);
    if (requestId === cropRequestId) renderCrops(body);
  } catch (error) {
    if (requestId !== cropRequestId) return;
    cropMessage(`${error.name === "AbortError" ? "Crop analysis timed out." : error.message} Go back and check your location or retry. No crop scores were invented.`, "error");
    $("retryCropsBtn").hidden = false;
  } finally {
    clearTimeout(timeout);
    if (requestId === cropRequestId) $("cropLoading").hidden = true;
  }
}

$("continueCropBtn").addEventListener("click", loadCrops);
$("retryCropsBtn").addEventListener("click", loadCrops);
$("cropSeasonSelect").addEventListener("change", () => { expandedCropList = false; renderCropCards(); });
$("cropCategorySelect").addEventListener("change", () => { expandedCropList = false; renderCropCards(); });
$("cropSearch").addEventListener("input", () => { expandedCropList = false; renderCropCards(); });
$("showMoreCropsBtn").addEventListener("click", () => { expandedCropList = !expandedCropList; renderCropCards(); });

// Lightweight same-tab refresh recovery. Network data is still requested from
// the existing backend, never restored as synthetic climate/suitability values.
try {
  const remembered=JSON.parse(sessionStorage.getItem("cropwise.stage1.location") || "null");
  const prior=Number(sessionStorage.getItem("cropwise.activeStep") || 1);
  if(remembered && locationIsValid(remembered.latitude,remembered.longitude)) {
    skipAutomaticLocation=true;
    selectLocation(remembered.latitude,remembered.longitude,remembered.label,remembered.source || "previous choice");
    const savedCrops=JSON.parse(sessionStorage.getItem("cropwise.stage3.shortlist") || "[]");
    if(Array.isArray(savedCrops)) savedCrops.filter(x=>typeof x==="string").forEach(id=>selectedCropIds.add(id));
    if(prior===2 || prior===3) {
      loadClimate().then(()=>{if(prior===3 && !$("climateResults").hidden) loadCrops();});
    }
  }
} catch(_restoreError) { /* Browser session storage is optional. */ }
