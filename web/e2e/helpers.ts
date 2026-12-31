import {expect,type Page} from '@playwright/test';

export const DAY=(weatherCode:number|null,rainMm=0)=>({date:'2030-05-01',highC:33,lowC:23,rainMm,rainProbability:40,weatherCode});
export const weather=(codes:(number|null)[]=[61,80,null,0,2,95,45])=>({
  source:'test',updatedAt:'2030-05-01T09:00',timezone:'Africa/Accra',
  current:{temperatureC:29,humidity:70,precipitationMm:0,weatherCode:codes[0],windKmh:8,pressureHpa:1011},
  days:codes.map((c,i)=>({...DAY(c,i),date:`2030-05-0${i+1}`})),
  advisory:{title:'Little rain in the short-term forecast',message:'Check the soil near the roots.',level:'info',evidence:'test'}
});

export async function open(page:Page,forecast=weather()){
  await page.route(u=>!u.href.startsWith('http://127.0.0.1')&&!/^(blob|data):/.test(u.href),r=>r.abort());
  await page.route('**/api/weather**',r=>r.fulfill({json:forecast}));
  await page.route('**/api/language/**',r=>r.fulfill({status:503,json:{detail:'off'}}));
  await page.goto('/app');
}
export async function onboard(page:Page){
  await open(page);
  await page.click('.language-main-choice');
  await page.click('.ob-next');
  await page.click('.ob-next');
}
type Answers={town:string;crops:string[];goal?:string;rest?:string;growing?:{crop:string;month:string}};
export async function pickTownAndCrops(page:Page,{town,crops}:Answers){
  await page.click(`.demo-town-list button:has-text("${town}")`);
  await page.click('.form-actions .cw-primary');
  await expect(page.locator('.season-tile').first()).toBeVisible({timeout:30_000});
  await page.click('.form-actions .cw-primary');
  await expect(page.locator('.crop-tile').first()).toBeVisible({timeout:30_000});
  for(const crop of crops){
    await page.getByLabel('Search crops').fill(crop);
    await page.locator('.crop-tile',{has:page.locator(`strong:text-is("${crop}")`)}).click();
  }
  await page.click('.form-actions .cw-primary');
}
export async function answer(page:Page,{goal='Balance my priorities',rest='Use a short cover crop',growing}:Partial<Answers>){
  await page.click('text=No, this is a new or resting field');
  if(growing){
    await page.click('text=Yes, a crop is growing');
    await page.getByLabel('Crop growing now').selectOption(growing.crop);
    await page.click('.form-actions .cw-primary');
    await expect(page.getByText('Choose the month you expect to harvest.')).toBeVisible();
    await page.getByLabel('When will you harvest it?').selectOption({label:growing.month});
  }else await page.click('text=No, the field is ready');
  await page.click('.form-actions .cw-primary');
  await page.click(`text=${goal}`);
  await page.click(`text=${rest}`);
  await page.click('.form-actions .cw-primary');
  await expect(page.locator('.timeline-row').first()).toBeVisible({timeout:30_000});
}
export async function addFarm(page:Page,a:Answers){await pickTownAndCrops(page,a);await answer(page,a);}
export const nav=(page:Page,name:string)=>page.locator('.cw-bottom-nav button',{hasText:name}).click();
export const planCrops=async(page:Page)=>{
  const more=page.getByRole('button',{name:/View all/i});
  if(await more.count())await more.click();
  return page.locator('.timeline-row h3').allInnerTexts();
};
/** What a serverless restart does to a farm: the server forgets everything about it. */
export async function forgetOnServer(page:Page){
  const s=await page.evaluate(()=>({token:localStorage['Agronex.anonymous.map.session'],farm:localStorage['Agronex.active-mapped-farm']}));
  const r=await page.request.delete(`/api/mapped-farms/${s.farm}`,{headers:{'X-Agronex-Session':s.token}});
  expect(r.ok()).toBeTruthy();
}
