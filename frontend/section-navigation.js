"use strict";
/* UI navigation only; reuse existing stage loaders, autosave and rotation endpoints. */
(() => {
  const menu = document.getElementById("sectionMenu");
  const toggle = document.getElementById("sectionMenuBtn");
  const feedback = document.getElementById("sectionMenuMessage");
  const buttons = [...menu.querySelectorAll("[data-section]")];
  let busy = false;

  function closeMenu() {
    menu.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  }
  function message(text) {
    feedback.textContent = text;
    feedback.hidden = false;
  }
  function current() { return Number(sessionStorage.getItem("cropwise.activeStep") || 1); }
  function sameLocation(a, b) {
    return !!a && !!b && Math.abs(a.latitude-b.latitude) < 0.00015 &&
      Math.abs(a.longitude-b.longitude) < 0.00015;
  }
  function updateMenu() {
    const step = current();
    for (const button of buttons) {
      const target = Number(button.dataset.section);
      const active = step === target;
      button.classList.toggle("is-current", active);
      if (active) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      const state = button.querySelector(".section-menu-state");
      state.textContent = active ? "Here" : target === 1 ? "" : target === 2 && !chosenLocation ? "·" :
        target === 3 && !cropReport ? "·" :
        target === 4 && !localStorage.getItem("cropwise.stage4.session") ? "·" :
        target === 5 ? "·" : "✓";
    }
  }
  toggle.addEventListener("click", () => {
    if (menu.hidden) {
      menu.hidden = false;
      feedback.hidden = true;
      updateMenu();
    } else closeMenu();
  });
  document.addEventListener("click", (e) => {
    if (!document.getElementById("sectionNav").contains(e.target)) closeMenu();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {closeMenu();toggle.focus();}
  });
  document.addEventListener("cropwise:step-changed", updateMenu);
  async function navigateTo(target) {
    if (busy) return;
    busy = true;
    buttons.forEach(b => b.disabled = true);
    feedback.hidden = true;
    try {
      if (target === current()) {closeMenu();return;}
      if (target > 1 && !chosenLocation && !localStorage.getItem("cropwise.stage4.session")) {
        message("Select your farm location first.");return;
      }
      if (target === 3 && !chosenLocation) {
        message("Select a location before browsing crops.");return;
      }
      if (target === 4 && !localStorage.getItem("cropwise.stage4.session") &&
          (!cropReport?.seasons?.length || selectedCropIds.size < 2)) {
        message("Choose at least two crops in Crop Selection to begin your Farm Profile.");return;
      }
      if (target === 5) {
        if (current() === 4 && /Saving|Save failed|Please fix/i.test(
          document.getElementById("farmAutoSave").textContent)) {
          message("Finish saving your Farm Profile before opening the rotation plan.");return;
        }
        const id = localStorage.getItem("cropwise.stage4.session");
        if (!id) {message("Save your Farm Profile first to view a rotation plan.");return;}
        // Verify the record on the real backend. Drafts must not unlock Stage 5.
        const resp = await fetch(`/api/farm-profile?session_id=${encodeURIComponent(id)}`);
        if (!resp.ok) throw new Error("Could not check your saved Farm Profile. Try again.");
        const saved = await resp.json();
        if (!saved.completed) {message("Finish and save the Farm Profile before opening your rotation plan.");return;}
      }

      const from = current();
      document.dispatchEvent(new CustomEvent("cropwise:section-leave", {detail: {from, to: target}}));
      if (target === 1) { climateRequestId++; cropRequestId++; showStep(1); }
      if (target === 2) {
        if (!chosenLocation) {message("Select your farm location first.");return;}
        cropRequestId++;
        if (!document.getElementById("climateResults").hidden &&
            sameLocation(climateReportLocation, chosenLocation)) showStep(2);
        else await loadClimate();
      }
      if (target === 3) {
        climateRequestId++;
        if (cropReport && !document.getElementById("cropResults").hidden &&
            sameLocation(cropReport.location, chosenLocation)) showStep(3);
        else if (chosenLocation) await loadCrops();
      }
      if (target === 4) {
        // Cancels in-flight responses without discarding completed results.
        climateRequestId++; cropRequestId++;
        closeMenu();
        document.dispatchEvent(new Event("cropwise:open-farm-section"));
      }
      if (target === 5) {
        climateRequestId++; cropRequestId++;
        closeMenu();
        document.dispatchEvent(new Event("cropwise:open-plan-section"));
      }
      if (target < 4) closeMenu();
    } catch (error) {
      message(error.message || "Unable to switch sections. Try again.");
    } finally {
      busy = false;
      buttons.forEach(b => b.disabled = false);
      updateMenu();
    }
  }
  for (const button of buttons) {
    button.addEventListener("click", () => navigateTo(Number(button.dataset.section)));
  }
  updateMenu();
})();
