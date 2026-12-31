import {expect,test,type Page} from '@playwright/test';
import {addFarm,nav,onboard} from './helpers';

const record=(crop:string,market:string,price:number,unit='kg')=>({source:'Test record',crop,market,observedAt:'2030-04-20',price,unit,priceType:'retail',currency:'GHS',stale:false,daysOld:11});

async function openMarket(page:Page,records:object[]){
  await page.route('**/api/markets**',r=>r.fulfill({json:{status:records.length?'available':'unavailable',records,notice:'Historical records.',sourcePage:'',setup:'',lastImportedAt:null}}));
  await onboard(page);
  await addFarm(page,{town:'Ho',crops:['Maize','Cowpea']});
  await page.click('.plan-choose-btn');
  await nav(page,'Market');
}
/** Anything past the right edge that cannot be scrolled to is lost to the farmer. */
const cutOff=(page:Page)=>page.evaluate(()=>[...document.querySelectorAll('.main-wrap *')].filter(e=>{
  const r=e.getBoundingClientRect();
  if(!r.width||r.right<=innerWidth+1)return false;
  for(let x:Element|null=e;x&&!x.matches('.main-wrap');x=x.parentElement)if(/auto|scroll/.test(getComputedStyle(x).overflowX))return false;
  return true;
}).map(e=>e.className||e.tagName));

test('prices can be reached on a phone',async({page})=>{
  await openMarket(page,[record('Maize','Kejetia (Kumasi) central market',5),record('Cowpea','Techiman',12)]);
  await expect(page.locator('.price-table')).toBeVisible();
  expect(await cutOff(page)).toEqual([]);
});

test('no prices are shown when none were recorded',async({page})=>{
  await openMarket(page,[]);
  await expect(page.getByText('No recorded prices to show yet')).toBeVisible();
  await expect(page.locator('.market-income-page')).not.toContainText(/GH₵ \d/);
  expect(await cutOff(page)).toEqual([]);
});

test('a bag price is never used as a price per kg',async({page})=>{
  await openMarket(page,[record('Maize','Techiman',450,'100 kg bag'),record('Cowpea','Techiman',12)]);
  await page.getByRole('button',{name:'Maize'}).click();
  await expect(page.getByLabel('Price (GH₵ per kg)')).toHaveValue('');
  await page.getByRole('button',{name:'Cowpea'}).click();
  await expect(page.getByLabel('Price (GH₵ per kg)')).toHaveValue('12');
  await page.getByLabel('Land (acres)').fill('2');
  await page.getByLabel('Harvest (kg per acre)').fill('100');
  await page.getByLabel('Costs (GH₵ per acre)').fill('200');
  await expect(page.locator('.calc-result-main dd').first()).toHaveText('GH₵ 2,000');
});

test('the Ministry prices load, say how old they are, and can all be searched',async({page})=>{
  await onboard(page);
  await addFarm(page,{town:'Ho',crops:['Maize','Cowpea']});
  await page.click('.plan-choose-btn');
  await nav(page,'Market');
  await expect(page.locator('.price-table tbody tr')).toHaveCount(60);
  await expect(page.locator('.market-prices-section')).toContainText('months old');
  await expect(page.locator('.market-prices-section')).toContainText('does not say what amount');
  await page.getByLabel('Filter prices by crop name').fill('maize');
  await page.getByLabel('Filter prices by market').fill('garu');
  await expect(page.locator('.price-table tbody tr').first()).toContainText('Garu');
  expect(await cutOff(page)).toEqual([]);
  await page.getByLabel('Filter prices by crop name').fill('dragon fruit');
  await expect(page.getByText('No prices match those filters.')).toBeVisible();
  await expect(page.getByLabel('Filter prices by crop name')).toBeVisible();
});

test('on a phone the price sits beside its crop without scrolling sideways',async({page})=>{
  await openMarket(page,[record('Chilli pepper, dried Legon 18','Tuesday Market, Accra',74.07)]);
  await expect(page.locator('.price-table .cost')).toBeInViewport({ratio:1});
});
