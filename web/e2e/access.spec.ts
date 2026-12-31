import {expect,test,type Page} from '@playwright/test';
import {addFarm,nav,onboard,open} from './helpers';

/** Buttons that are too small to press, or whose spoken name leaves out the words on them. */
const problems=(page:Page)=>page.evaluate(()=>{
  const out:string[]=[];
  const clean=(s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}%]+/gu,' ').trim();
  for(const el of document.querySelectorAll<HTMLElement>('main button, header button, nav button, select, summary')){
    if(!el.checkVisibility()||el.closest('.leaflet-container'))continue;
    const r=el.getBoundingClientRect(),words=clean(el.innerText||''),label=el.getAttribute('aria-label');
    // The seven days of the forecast share one row, so on a small phone each is a little narrower.
    if(r.height<43.5||(r.width<43.5&&!el.closest('.wx-days')))out.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${words||el.className}`);
    if(!words&&!label&&!(el as HTMLSelectElement).labels?.length)out.push(`no name ${el.className}`);
    if(label&&words&&el.tagName==='BUTTON'&&!clean(label).startsWith(words))out.push(`name "${label}" does not start with "${words}"`);
  }
  if(document.documentElement.scrollWidth>innerWidth)out.push('page is wider than the screen');
  return out;
});

test('every page has big enough, named buttons',async({page})=>{
  await open(page);
  expect(await problems(page)).toEqual([]);
  await page.click('.language-main-choice');expect(await problems(page)).toEqual([]);
  await page.click('.ob-next');expect(await problems(page)).toEqual([]);
  await page.click('.ob-next');expect(await problems(page)).toEqual([]);
  await addFarm(page,{town:'Techiman',crops:['Maize','Cowpea']});
  expect(await problems(page)).toEqual([]);
  await page.click('.plan-choose-btn');
  await expect(page.locator('.wx-days')).toBeVisible();
  expect(await problems(page)).toEqual([]);
  for(const [name,ready] of [['My farms','.farm-tile-open'],['Market','.market-income-page']]){
    await nav(page,name);await page.locator(ready).first().waitFor();
    expect(await problems(page)).toEqual([]);
  }
  await nav(page,'My farms');await page.click('.farm-tile-open');await page.locator('.detail-list').waitFor();
  expect(await problems(page)).toEqual([]);
});

test('settings opens, keeps focus inside and closes by keyboard',async({page})=>{
  await onboard(page);
  await addFarm(page,{town:'Techiman',crops:['Maize','Cowpea']});
  await page.click('.plan-choose-btn');
  await page.locator('.nav-settings').press('Enter');
  await expect(page.locator('dialog .settings-sheet')).toBeVisible();
  for(let i=0;i<15;i++){
    await page.keyboard.press('Tab');
    expect(await page.evaluate(()=>document.activeElement===document.body||!!document.activeElement?.closest('dialog'))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('.nav-settings')).toBeFocused();
});

test('the skip link goes to the page without changing it',async({page})=>{
  await onboard(page);
  await page.locator('.skip-link').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  await expect(page.getByRole('heading',{name:'Where is your farm?'})).toBeVisible();
});

test.describe('without a connection',()=>{
  test.use({serviceWorkers:'allow'});
  test('the app and the saved plan open',async({page,context})=>{
    await onboard(page);
    await addFarm(page,{town:'Techiman',crops:['Maize','Cowpea']});
    await page.click('.plan-choose-btn');
    const plan=await page.locator('#home-plan-title').innerText();
    await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
    await context.setOffline(true);
    // The forecast stand-in would still answer, so cut it off as well.
    await page.route('**/api/**',r=>r.abort());
    await page.reload();
    await expect(page.locator('#home-plan-title')).toHaveText(plan);
    await expect(page.locator('.eco-advisory')).toContainText('We could not check the weather');
    await page.locator('.plan-preview-head button').click();
    await expect(page.locator('.timeline-row').first()).toBeVisible();
    await nav(page,'Market');
    await expect(page.locator('.market-income-page')).toBeVisible();
  });
});

test('in Twi, texts that are still English are marked as English',async({page})=>{
  await open(page);
  await page.getByRole('button',{name:/Asante Twi/}).first().click();
  await expect(page.locator('html')).toHaveAttribute('lang','ak');
  const heading=page.getByText('Your farm, made clearer.');
  await expect(heading).toHaveAttribute('lang','en');
});

test.describe('on a computer',()=>{
  test.use({viewport:{width:1440,height:900}});
  test('the logo and its name sit on the left of the menu and lead home',async({page})=>{
    await onboard(page);
    await addFarm(page,{town:'Techiman',crops:['Maize','Cowpea']});
    await page.click('.plan-choose-btn');
    await nav(page,'Market');
    const brand=page.getByRole('button',{name:'Agronex, Home'});
    const name=brand.getByText('AGRONEX');
    await expect(name).toBeVisible();
    const left=async(s:string)=>(await page.locator(s).first().boundingBox())!.x;
    expect(Math.abs(await left('.brand img')-await left('.cw-bottom-nav svg'))).toBeLessThan(6);
    expect(await problems(page)).toEqual([]);
    // The slim menu has room for the logo only, but the button keeps its spoken name.
    await page.click('.nav-collapse');
    await expect(name).toBeHidden();
    await brand.press('Enter');
    await expect(page.locator('#home-plan-title')).toBeVisible();
  });
});

for(const width of [320,360,390])test(`the header does not overlap on a ${width}px phone`,async({page})=>{
  await page.setViewportSize({width,height:780});
  await onboard(page);
  const gaps=await page.evaluate(()=>{
    const box=(s:string)=>document.querySelector(s)!.getBoundingClientRect();
    const brand=box('.brand'),word=box('.brand span'),pill=box('.header-language');
    return {pill:pill.left-brand.right,word:word.top<brand.bottom?pill.left-word.right:0};
  });
  expect(gaps.pill).toBeGreaterThanOrEqual(0);
  expect(gaps.word).toBeGreaterThanOrEqual(0);
});
