import {expect,test} from '@playwright/test';
import {addFarm,answer,nav,onboard,planCrops} from './helpers';

const TECHIMAN={town:'Techiman',crops:['Maize','Cowpea']};
const TAMALE={town:'Tamale',crops:['Sorghum','Groundnut']};

test('each farm gets a plan of its own',async({page})=>{
  await onboard(page);
  await addFarm(page,TECHIMAN);
  await page.click('.plan-choose-btn');
  await expect(page.locator('.eco-home')).toBeVisible();
  await page.click('.eco-location');
  await page.click('text=Add new farm');
  await addFarm(page,TAMALE);
  const crops=await planCrops(page);
  expect(crops).toContain('Sorghum');
  expect(crops).not.toContain('Cowpea');
  // A new farm still has its plans to compare, even though another farm is finished.
  await expect(page.locator('.compare-option').first()).toBeVisible();
});

test('the chosen plan is the one Home uses, also after a reload',async({page})=>{
  await onboard(page);
  await addFarm(page,TECHIMAN);
  const last=page.locator('.compare-option').last();
  const name=await last.locator('strong').innerText();
  await last.click();
  await page.click('.plan-choose-btn');
  await expect(page.locator('#home-plan-title')).toHaveText(name);
  await page.reload();
  await expect(page.locator('#home-plan-title')).toHaveText(name);
});

test('changed answers make a new plan',async({page})=>{
  await onboard(page);
  await addFarm(page,TECHIMAN);
  await page.click('.plan-choose-btn');
  await nav(page,'My farms');
  await page.locator('.farm-list-page button',{hasText:'Techiman'}).first().click();
  await page.getByRole('button',{name:/edit/i}).first().click();
  const made=page.waitForRequest(r=>r.url().endsWith('/api/rotation/generate'));
  await answer(page,{goal:'Build healthier soil',rest:'Keep farming'});
  await made;
  await expect(page.locator('.compare-option').first()).toBeVisible();
});

test('a growing crop needs a harvest month from the farmer',async({page})=>{
  const d=new Date();const next=new Date(d.getFullYear(),d.getMonth()+3,1);
  await onboard(page);
  await addFarm(page,{...TECHIMAN,growing:{crop:'cassava',month:next.toLocaleDateString('en-GH',{month:'long',year:'numeric'})}});
  const crop=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('Agronex.savedProfile.')).map(([,v])=>JSON.parse(v as string).farmProfile.currentCrop)[0]);
  expect(crop.expectedHarvestMonth).toBe(next.getMonth()+1);
});
