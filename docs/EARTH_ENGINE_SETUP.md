# CropWise — Connect real NASA SMAP and GPM to the demo

These are **two real NASA products**, available through a **Google Earth Engine** account. Without authorization, the dashboard explicitly reports `needs_setup`. No values are fabricated.

## Windows / VS Code (local demo)

1. Register an Earth Engine account/project via <https://earthengine.google.com/> and enable the **Earth Engine API** in your Google Cloud project. Verify you have permission to use the project for a non-commercial hackathon demo; eligibility, quotas and policies are controlled by Google.
2. In PowerShell from the project root, install the optional package in your existing virtual environment:

   ```powershell
   python -m pip install -r requirements-satellite.txt
   ```

3. Tell CropWise your Earth Engine Cloud project ID. Replace `your-real-project-id` with the ID from Cloud Console:

   ```powershell
   $env:CROPWISE_EE_PROJECT = "your-real-project-id"
   ```

4. Authorize **on your own computer**:

   ```powershell
   python -c "import ee; ee.Authenticate(auth_mode='localhost'); ee.Initialize(project='$env:CROPWISE_EE_PROJECT'); print('Earth Engine authorized')"
   ```

   A browser sign-in may open. Use your account; **never paste passwords, access tokens or service-account private keys into chat**. Local Earth Engine credentials are stored in your user profile and reused when possible.

5. In that **same** PowerShell terminal start the server:

   ```powershell
   python -m uvicorn backend.main:app --reload
   ```

6. Open your CropWise dashboard and click **Recheck satellite data**. If a recent quality-controlled observation is available, SMAP topsoil moisture and previous-day GPM rainfall will appear with their observation dates.

To preserve the project ID for new PowerShell sessions, set the `CROPWISE_EE_PROJECT` environment variable in Windows User Environment Variables, then restart VS Code. Do not save secrets in code or upload them to GitHub.

## Server deployment (later)

Use a registered service account with Earth Engine permissions and set `GOOGLE_APPLICATION_CREDENTIALS` securely on the server. Set `CROPWISE_EE_PROJECT`. Do **not** commit credentials or private JSON keys to the repository. See <https://developers.google.com/earth-engine/guides/service_account>.

## Important data semantics

**NASA SMAP**: `NASA/SMAP/SPL3SMP_E/006` with `soil_moisture_am` (m³/m³) and `retrieval_qual_flag_am == 0`. Newest valid observation from the past 16 days. ~9 km posted grid; effective sensing footprint is coarser. Recent data may be missing.

**NASA GPM IMERG V07**: `NASA/GPM_L3/IMERG_V07`, half-hourly `precipitation` in mm/hour. The backend sums all valid half-hour images for the **previous full UTC day**, converting mm/h to mm by multiplying by 0.5. If fewer than 40 of the expected ~48 half-hourly images are present, the app reports the daily total as unavailable rather than falsely implying a complete day.

**Open-Meteo modelled soil moisture**: Separate, free model context from the `current` forecast's `soil_moisture_0_to_1cm` field. Clearly labelled **not NASA SMAP**. It is not a field measurement and must not be interpreted as a root-zone irrigation command.

**We do not directly diagnose crop water stress** from SMAP or modelled soil moisture. Soil type, depth, crop type and growth stage matter. An agricultural extension officer or a direct field observation is required before irrigating.

### Sources

- <https://developers.google.com/earth-engine/guides/auth>
- <https://developers.google.com/earth-engine/datasets/catalog/NASA_SMAP_SPL3SMP_E_006>
- <https://developers.google.com/earth-engine/datasets/catalog/NASA_GPM_L3_IMERG_V07>
- <https://open-meteo.com/en/docs>
