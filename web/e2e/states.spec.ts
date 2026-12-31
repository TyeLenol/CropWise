import {expect,test,type Page} from '@playwright/test';
import {addFarm,nav,onboard,open,pickTownAndCrops} from './helpers';

test.use({viewport:{width:1440,height:900}});

/** Everything that can be pressed or filled in, but looks the same with the mouse on it. */
async function dull(page:Page){
  await page.addStyleTag({content:'*,*:before,*:after{transition:none!important;animation:none!important}'});
  const out=new Set<string>();
  const look=(el:Element)=>[...(el.tagName==='SELECT'?[el.parentElement!]:[]),el,...el.querySelectorAll('*')].map(e=>{
    const s=getComputedStyle(e);
    return [s.backgroundColor,s.borderColor,s.color,s.boxShadow,s.transform,s.textDecorationLine,s.filter].join();
  }).join('|');
  const all=page.locator('button:visible,select:visible,input:visible,summary:visible,a:visible').filter({hasNot:page.locator('.leaflet-container')});
  // Long lists repeat the same row, so the first few of each kind are enough.
  const kinds=new Map<string,number>();
  for(const el of await all.elementHandles()){
    const kind=await el.evaluate(e=>`${e.tagName}.${e.className}.${e.parentElement?.className}`);
    kinds.set(kind,(kinds.get(kind)||0)+1);
    if(kinds.get(kind)!>3)continue;
    const skip=await el.evaluate(e=>(e as HTMLButtonElement).disabled||e.getAttribute('aria-disabled')==='true'||!!e.closest('.leaflet-container,.skip-link')||e.className==='skip-link'||(!!document.querySelector('dialog[open]')&&!e.closest('dialog')));
    if(skip)continue;
    await el.scrollIntoViewIfNeeded();
    await page.mouse.move(720,1);
    const before=await el.evaluate(look);
    await el.hover({timeout:3000,force:true});
    const cursor=await el.evaluate(e=>[e.matches(':hover'),getComputedStyle(e).cursor,e.tagName].join());
    if(await el.evaluate(look)===before)out.add(await el.evaluate(e=>`no change: ${e.tagName.toLowerCase()}.${e.className} "${(e as HTMLElement).innerText?.slice(0,24).replace(/\n/g,' ')}"`)+` ${cursor.split(',')[0]}`);
    if(/pointer/.test(cursor)===false&&!/INPUT/.test(cursor))out.add(await el.evaluate(e=>`no hand pointer: ${e.tagName.toLowerCase()}.${e.className}`));
  }
  return [...out];
}

async function toCrops(page:Page){
  await onboard(page);
  await page.click('.demo-town-list button:has-text("Techiman")');
  await page.click('.form-actions .cw-primary');
  await page.locator('.season-tile').first().waitFor();
}
async function withPlan(page:Page){
  await onboard(page);
  await addFarm(page,{town:'Techiman',crops:['Maize','Cowpea']});
}
async function home(page:Page){
  await withPlan(page);
  await page.click('.plan-choose-btn');
  await page.locator('.wx-days').waitFor();
}
const reacts=async(page:Page)=>expect(await dull(page)).toEqual([]);

/** Buttons and boxes that touch what is above them, or the edge of the box they are in. */
const squeezed=(page:Page)=>page.evaluate(()=>{
  const name=(e:Element)=>`${e.tagName.toLowerCase()} "${((e as HTMLElement).innerText||e.id).slice(0,24).replace(/\n/g,' ')}"`;
  const shown=[...document.querySelectorAll('main button,main select,main input,main .rotation-timeline,main .price-table-wrap')]
    .filter(e=>e.checkVisibility()&&!e.closest('.leaflet-container,.stage-nav')).map(e=>({e,r:e.getBoundingClientRect()})).filter(x=>x.r.width>1);
  const out:string[]=[];
  for(const a of shown){
    for(const b of shown){
      if(a===b||a.e.contains(b.e)||b.e.contains(a.e))continue;
      const gap=b.r.top-a.r.bottom,beside=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left);
      if(beside>4&&gap>-20&&gap<6)out.push(`${gap.toFixed()}px: ${name(a.e)} then ${name(b.e)}`);
    }
    const box=a.e.closest('details[open],.home-card,.cw-panel');
    if(box&&a.r.left-box.getBoundingClientRect().left<8)out.push(`at the edge: ${name(a.e)}`);
  }
  return out;
});
for(const [size,viewport] of [['computer',{width:1440,height:900}],['phone',{width:390,height:844}]] as const)test.describe(`nothing is squeezed on a ${size}`,()=>{
  test.use({viewport});
  const roomy=async(page:Page)=>{
    await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true;}));
    await expect.poll(()=>squeezed(page)).toEqual([]);
  };
  test('crops',async({page})=>{
    await toCrops(page);await page.click('.form-actions .cw-primary');
    await page.locator('.crop-tile').first().waitFor();await roomy(page);
  });
  test('the corners of a field',async({page})=>{
    await onboard(page);await page.click('.action-tile--satellite');await page.click('.map-corners summary');
    await page.getByLabel('Latitude').fill('7.59');await page.getByLabel('Longitude').fill('-1.93');
    await page.getByRole('button',{name:'Add this corner'}).click();await page.locator('.map-corners li').waitFor();await roomy(page);
  });
  test('the plan, home and the market',async({page})=>{
    await withPlan(page);await roomy(page);await page.locator('.finance-compare').waitFor({state:'attached'});await roomy(page);
    await page.click('.plan-choose-btn');await page.locator('.wx-days').waitFor();await roomy(page);
    await nav(page,'Market');await page.locator('.price-row-btn').first().waitFor();await roomy(page);
  });
});

test.describe('everything reacts to the mouse',()=>{
  test('language and introduction',async({page})=>{
    await open(page);await reacts(page);
    await page.click('.language-main-choice');await reacts(page);
  });
  test('farm location',async({page})=>{await onboard(page);await reacts(page);});
  test('seasons and crops',async({page})=>{
    await toCrops(page);await reacts(page);
    await page.click('.form-actions .cw-primary');
    await page.locator('.crop-tile').first().click();await reacts(page);
  });
  test('questions about the field',async({page})=>{
    await onboard(page);
    await pickTownAndCrops(page,{town:'Techiman',crops:['Maize','Cowpea']});
    await page.click('text=Yes, a crop is growing');await reacts(page);
  });
  test('the plan',async({page})=>{
    await withPlan(page);
    await page.locator('summary',{hasText:'Market prices and money estimates'}).click();
    await page.locator('summary',{hasText:'Compare possible income'}).click();
    await reacts(page);
  });
  test('home, and the side menu clearly',async({page})=>{
    await home(page);
    const farms=page.locator('.cw-bottom-nav button',{hasText:'My farms'});
    await farms.hover();await page.waitForTimeout(300);
    const [on,panel]=await farms.evaluate(e=>[e,e.parentElement!].map(x=>getComputedStyle(x).backgroundColor.match(/\d+/g)!.slice(0,3).map(Number)));
    // Faint enough to miss is the same as no change.
    expect(on.reduce((sum,v,i)=>sum+Math.abs(v-panel[i]),0)).toBeGreaterThan(60);
    await reacts(page);
  });
  test('farms, the delete question and one farm',async({page})=>{
    await home(page);
    await nav(page,'My farms');await page.locator('.farm-tile-open').waitFor();await reacts(page);
    await page.click('.farm-delete-btn');await reacts(page);
    await page.keyboard.press('Escape');
    await page.click('.farm-tile-open');await page.locator('.detail-list').waitFor();await reacts(page);
  });
  test('map',async({page})=>{
    await onboard(page);
    await page.click('.action-tile--satellite');await page.click('.map-corners summary');await reacts(page);
  });
  test('map with a saved farm',async({page})=>{
    await onboard(page);
    await page.click('.action-tile--satellite');await page.click('.map-corners summary');
    await page.getByLabel('What do you call this farm?').fill('My farm');
    for(const [lat,lon] of [['7.590','-1.930'],['7.590','-1.928'],['7.592','-1.928']]){
      await page.getByLabel('Latitude').fill(lat);await page.getByLabel('Longitude').fill(lon);
      await page.getByRole('button',{name:'Add this corner'}).click();
    }
    await page.locator('.farm-drawing .cw-primary').click();
    await page.locator('.saved-farm-list li').waitFor();
    await expect(page.locator('.saved-farms-head .cw-primary')).toHaveText('Add New Farm');
    await reacts(page);
  });
  test('market',async({page})=>{
    await home(page);
    await nav(page,'Market');await page.getByLabel('Filter prices by crop name').fill('Cassava');
    await page.locator('.price-row-btn').first().waitFor();await page.waitForTimeout(600);await reacts(page);
  });
  test('settings, also in high contrast',async({page})=>{
    await home(page);
    await page.click('.nav-settings');await page.locator('.settings-reset').waitFor();await reacts(page);
    await page.locator('button',{hasText:'High contrast'}).click();await reacts(page);
  });
});

test.describe('answers that need fixing',()=>{
  test('a farm needs a place and a name',async({page})=>{
    await onboard(page);
    const town=page.locator('#townSearch');
    await page.click('.form-actions .cw-primary');
    await expect(town).toBeFocused();
    await expect(town).toHaveAccessibleDescription(/Show us where your farm is first/);
    await town.fill('E');
    await expect(town).not.toHaveAttribute('aria-invalid','true');
    await town.press('Enter');
    await expect(town).toHaveAccessibleDescription(/at least two letters/);
    await page.click('.demo-town-list button');
    await expect(town).not.toHaveAttribute('aria-invalid','true');
    const name=page.getByLabel('What do you call this farm?');
    await name.fill('');await name.blur();
    await expect(name).toHaveAccessibleDescription(/Give your farm a name/);
    await page.click('.form-actions .cw-primary');
    await expect(name).toBeFocused();
    await name.fill('Mampong field');
    await expect(name).not.toHaveAttribute('aria-invalid','true');
  });

  test('two crops, then each question, before a plan',async({page})=>{
    await toCrops(page);
    await page.click('.form-actions .cw-primary');
    await page.locator('.crop-tile').first().waitFor();
    await page.click('.form-actions .cw-primary');
    await expect(page.locator('.shortlist-panel [role=alert]')).toBeVisible();
    await page.locator('.crop-tile').nth(0).click();await page.locator('.crop-tile').nth(1).click();
    await expect(page.locator('.shortlist-panel [role=alert]')).toHaveCount(0);
    await page.click('.form-actions .cw-primary');
    await page.getByRole('group',{name:'Was a crop grown here recently?'}).waitFor();
    await page.click('.form-actions .cw-primary');
    const past=page.getByRole('group',{name:'Was a crop grown here recently?'});
    await expect(past).toBeFocused();
    await expect(page.locator('.question-group.has-problem')).toHaveCount(2);
    await page.click('text=Yes, a crop was here');
    await expect(page.locator('.question-group.has-problem')).toHaveCount(1);
    await expect(page.getByLabel('Most recent crop')).toHaveAccessibleDescription('Choose the crop that was here.');
  });

  test('impossible numbers are explained when the box is left',async({page})=>{
    await home(page);
    await nav(page,'Market');
    const land=page.getByLabel('Land (acres)'),costs=page.getByLabel('Costs (GH₵ per acre)');
    await land.fill('-2');
    await expect(land).not.toHaveAttribute('aria-invalid','true');
    await land.blur();
    await expect(land).toHaveAccessibleDescription('Type a number above 0.');
    await land.pressSequentially('5');
    await expect(land).not.toHaveAttribute('aria-invalid','true');
    await costs.fill('0');await costs.blur();
    await expect(costs).not.toHaveAttribute('aria-invalid','true');
  });

  test('comparing plans says which box is missing',async({page})=>{
    await withPlan(page);
    await page.locator('summary',{hasText:'Market prices and money estimates'}).click();
    await page.locator('summary',{hasText:'Compare possible income'}).click();
    await page.getByRole('button',{name:'Compare the plans'}).click();
    const land=page.getByLabel('Land you will plant (acres)');
    await expect(land).toBeFocused();
    await land.fill('2');
    await page.getByLabel('Maize: Harvest you expect per acre').fill('8');
    await page.getByRole('button',{name:'Compare the plans'}).click();
    await expect(page.getByLabel('Maize: Costs per acre (GH₵): seed, labour, fertiliser')).toBeFocused();
    await expect(page.getByText('Fill this in too').first()).toBeVisible();
  });

  test('a field on the map needs three corners and real numbers',async({page})=>{
    await onboard(page);
    await page.click('.action-tile--satellite');
    await page.locator('.farm-drawing .cw-primary').click();
    await expect(page.getByRole('alert')).toContainText('Mark at least 3 corners');
    await page.click('.map-corners summary');
    await page.getByLabel('Latitude').fill('200');
    await page.getByRole('button',{name:'Add this corner'}).click();
    await expect(page.getByLabel('Latitude')).toBeFocused();
    await expect(page.getByLabel('Latitude')).toHaveAccessibleDescription(/between -90 and 90/);
    await expect(page.getByLabel('Longitude')).toHaveAccessibleDescription(/between -180 and 180/);
  });
});
