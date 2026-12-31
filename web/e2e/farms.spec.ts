import {expect,test} from '@playwright/test';
import {addFarm,forgetOnServer,nav,onboard,open} from './helpers';

const TECHIMAN={town:'Techiman',crops:['Maize','Cowpea']};
const saved=(page:import('@playwright/test').Page)=>page.evaluate(()=>Object.keys(localStorage).filter(k=>/savedProfile|rotation\.|farms/.test(k)).length);

async function withPlan(page:import('@playwright/test').Page){
  await onboard(page);
  await addFarm(page,TECHIMAN);
  await page.click('.plan-choose-btn');
  await expect(page.locator('#home-plan-title')).toBeVisible();
}

test('a farm comes back after the server lost it',async({page})=>{
  await withPlan(page);
  const name=await page.locator('#home-plan-title').innerText();
  await forgetOnServer(page);
  await page.reload();
  await expect(page.locator('#home-plan-title')).toHaveText(name);
  await nav(page,'My farms');
  await expect(page.locator('.farm-tile-open')).toHaveCount(1);
  await page.click('.farm-tile-open');
  await expect(page.locator('.detail-list')).toContainText('Maize');
});

test('farms stay on screen when the server cannot be reached',async({page})=>{
  await withPlan(page);
  await page.route('**/api/**',r=>r.abort());
  await page.reload();
  await nav(page,'My farms');
  await expect(page.locator('.farm-tile-open')).toHaveCount(1);
  await expect(page.getByText('These are the farms saved on this device')).toBeVisible();
});

test('deleting the only farm removes it everywhere',async({page})=>{
  await withPlan(page);
  await nav(page,'My farms');
  await page.click('.farm-delete-btn');
  // Escape keeps the farm and gives focus back to the button.
  await page.keyboard.press('Escape');
  await expect(page.locator('.farm-delete-btn')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button',{name:'Cancel'})).toBeFocused();
  await page.locator('dialog .cw-danger').click();
  await expect(page.locator('.farm-empty-state')).toBeVisible();
  await page.reload();
  await expect(page.locator('.farm-empty-state')).toBeVisible();
  expect(await page.evaluate(()=>Object.keys(localStorage).some(k=>/savedProfile\.|rotation\./.test(k)))).toBe(false);
});

test('delete all my data clears the server too, and keeps everything if that fails',async({page})=>{
  await withPlan(page);
  await page.click('.nav-settings');
  await page.route('**/api/farm-data/delete',r=>r.abort());
  await page.click('.settings-reset');
  await page.locator('.confirm-box .cw-danger').click();
  await expect(page.locator('.confirm-box')).toContainText('Nothing was deleted');
  expect(await saved(page)).toBeGreaterThan(0);
  await page.unroute('**/api/farm-data/delete');
  const done=page.waitForResponse('**/api/farm-data/delete');
  await page.locator('.confirm-box .cw-danger').click();
  expect((await done).ok()).toBe(true);
  await expect(page.locator('.language-gate')).toBeVisible();
  expect(await saved(page)).toBe(0);
});

test('a link cannot wipe the farms',async({page})=>{
  await withPlan(page);
  for(const q of ['reset','reset=1','clear=1']){
    await page.goto(`/app?${q}`);
    await expect(page.locator('#home-plan-title')).toBeVisible();
  }
});

test('the Back button goes to the page before',async({page})=>{
  await withPlan(page);
  await nav(page,'Market');
  await nav(page,'My farms');
  await page.click('.farm-tile-open');
  await expect(page.locator('.farm-detail')).toBeVisible();
  await page.goBack();await expect(page.locator('.farm-list-page')).toBeVisible();
  await page.goBack();await expect(page.locator('.market-income-page')).toBeVisible();
  await page.goBack();await expect(page.locator('.eco-home')).toBeVisible();
});

test('a new farm says so, and can be left without losing the open one',async({page})=>{
  await withPlan(page);
  await nav(page,'My farms');
  await page.click('text=Add New Farm');
  await expect(page.getByText('Add another farm')).toBeVisible();
  await page.click('.demo-town-list button:has-text("Tamale")');
  await page.locator('.wizard-top').getByRole('button',{name:'Cancel'}).click();
  await expect(page.locator('.eco-location')).toContainText('Techiman');
});

test('a boundary can be drawn without tapping or dragging the map',async({page})=>{
  await withPlan(page);
  await nav(page,'My farms');
  await page.click('.farm-add-tile');
  await page.locator('.map-corners summary').click();
  for(const [lat,lng] of [['7.590','-1.930'],['7.592','-1.930'],['7.592','-1.928']]){
    await page.getByLabel('Latitude').fill(lat);
    await page.getByLabel('Longitude').fill(lng);
    await page.getByRole('button',{name:'Add this corner'}).press('Enter');
  }
  await page.getByRole('button',{name:'Add a corner at the cross'}).press('Enter');
  await page.getByRole('button',{name:'Remove corner 4'}).press('Enter');
  await expect(page.locator('.corner-pin')).toHaveCount(3);
  await page.getByRole('button',{name:'Save the new edge'}).click();
  await expect(page.getByText(/is saved, about [\d.]+ acres/)).toBeVisible();
  await expect(page.locator('.saved-farm-list')).toContainText('acres with boundary');
});

test('each weather code has a true name, and a missing one is not called clear',async({page})=>{
  await withPlan(page);
  const sky=page.locator('.weather-condition-desc'),days=page.locator('.wx-days button');
  for(const [i,words] of ['Rain showers','Rain showers','Not available','Clear sky','Partly cloudy','Thunderstorm','Foggy / Hazy'].entries()){
    await days.nth(i).click();
    await expect(sky).toHaveText(words);
  }
});

test('every crop can be found, and long ones say why they cannot be chosen',async({page})=>{
  await open(page);
  await page.click('.language-main-choice');await page.click('.ob-next');await page.click('.ob-next');
  await page.click('.demo-town-list button:has-text("Tamale")');await page.click('.form-actions .cw-primary');
  await page.locator('.season-tile').first().waitFor();await page.click('.form-actions .cw-primary');
  await page.getByLabel('Search crops').fill('Cassava');
  const cassava=page.locator('.crop-tile');
  await expect(cassava).toHaveCount(1);
  await expect(cassava).toContainText('longer than one rainy season');
  await cassava.click({force:true}); // marked as unavailable, so press it anyway
  await expect(cassava).toHaveAttribute('aria-pressed','false');
  await page.getByLabel('Search crops').fill('');
  await page.click('.show-all-crops');
  await expect(page.locator('.crop-tile')).toHaveCount(60);
  await expect(page.locator('.crop-tile strong').first()).toHaveText('Maize');
});

test('a plan can be made without choosing a legume',async({page})=>{
  await onboard(page);
  await addFarm(page,{town:'Techiman',crops:['Maize','Tomato']});
  await expect(page.locator('.timeline-row').first()).toBeVisible();
});

test('rainy seasons that take a while to arrive are still shown',async({page})=>{
  await onboard(page);
  await page.route('**/api/climate**',async r=>{await new Promise(done=>setTimeout(done,2500));await r.continue();});
  await page.click('.demo-town-list button:has-text("Techiman")');
  await page.click('.form-actions .cw-primary');
  await expect(page.getByText('Looking at the rainy seasons near your farm')).toBeVisible();
  await expect(page.locator('.season-tile')).toHaveCount(2);
});
