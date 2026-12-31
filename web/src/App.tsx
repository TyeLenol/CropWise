import {lazy,Suspense,useEffect,useRef,useState,type MouseEvent} from 'react';
import {AppHeader} from './components/AppHeader';
import {FarmSwitcher} from './components/FarmSwitcher';
import {LanguageGate} from './components/LanguageGate';
import {MainNav} from './components/MainNav';
import {Onboarding} from './components/Onboarding';
import {PageBoundary} from './components/PageBoundary';
import {SettingsSheet} from './components/SettingsSheet';
import {SetupHeader} from './components/SetupHeader';
import {Button,Loading,Status} from './components/UI';
import {useFarmSession} from './hooks/useFarmSession';
import {usePreferences,type Preferences} from './hooks/usePreferences';
import {I18nProvider,text} from './i18n';
import {ClimatePage} from './pages/ClimatePage';
import {CropsPage} from './pages/CropsPage';
import {DashboardPage} from './pages/DashboardPage';
import {FarmPage} from './pages/FarmPage';
import {LocationPage} from './pages/LocationPage';
import {isAlreadyOnboarded,keys,setStorageItem} from './storage';

// Pages a farmer may not open on this visit are downloaded when first needed.
const FarmListPage=lazy(()=>import('./pages/FarmListPage').then(m=>({default:m.FarmListPage})));
const FarmDetailPage=lazy(()=>import('./pages/FarmDetailPage').then(m=>({default:m.FarmDetailPage})));
const FarmMapPage=lazy(()=>import('./pages/FarmMapPage').then(m=>({default:m.FarmMapPage})));
const MarketPage=lazy(()=>import('./pages/MarketPage').then(m=>({default:m.MarketPage})));
const RotationPage=lazy(()=>import('./pages/RotationPage').then(m=>({default:m.RotationPage})));
const SettingsPage=lazy(()=>import('./pages/SettingsPage').then(m=>({default:m.SettingsPage})));

export default function App(){
  const prefs=usePreferences();
  const [onboarded,setOnboarded]=useState(isAlreadyOnboarded);
  const {language}=prefs;
  return (
    <I18nProvider language={language||'en'}>
      {!language?<div className="cw-app"><LanguageGate onPick={prefs.changeLanguage}/></div>
       :!onboarded?(
        <div className="cw-app">
          <Onboarding prefs={prefs} onDone={()=>{setStorageItem(keys.onboarded,'true');setOnboarded(true);}} onBackToLanguage={()=>prefs.changeLanguage(null)}/>
        </div>
       ):<FarmApp prefs={prefs} />}
    </I18nProvider>
  );
}

function FarmApp({prefs}:{prefs:Preferences}){
  const s=useFarmSession();
  const {nav,field,plan}=s;
  const {view,step}=nav;
  const language=prefs.language||'en';
  const [switcherOpen,setSwitcherOpen]=useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const detail=s.farms.find(f=>f.id===nav.farmId);
  const inApp=s.setupDone&&(view!=='wizard'||step===5);

  // WCAG 2.4.3: on a new page, move keyboard and screen-reader focus to its heading.
  const main=useRef<HTMLElement>(null),opened=useRef(false);
  useEffect(()=>{
    if(!opened.current){opened.current=true;return;}
    const frame=requestAnimationFrame(()=>{
      const heading=main.current?.querySelector<HTMLElement>('h1')||main.current;
      if(!heading||document.querySelector('dialog[open]'))return;
      if(!heading.hasAttribute('tabindex'))heading.setAttribute('tabindex','-1');
      heading.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[view,step,nav.farmId]);

  const skip=(e:MouseEvent)=>{e.preventDefault();main.current?.focus();};
  // Laptops get a settings page. Phones keep the quick sheet.
  const openSettings=()=>window.matchMedia('(min-width: 64rem)').matches?nav.goTo('settings'):setSettingsOpen(true);

  function page(){
    if(view==='home')return (
      <DashboardPage
        location={s.location} climate={field.climate} rotation={plan.rotation} profile={s.profile} catalog={s.catalog}
        answersChanged={!!s.saved&&!s.saved.completed&&!plan.rotation&&!!s.profile?.goal}
        activeFarmName={s.activeFarmName}
        onSwitchFarm={()=>setSwitcherOpen(true)} onLocation={s.beginFarm} onMap={()=>nav.goTo('farms')}
        onCrops={()=>s.visit(3)} onPlan={()=>s.visit(5)} onMarkets={()=>nav.goTo('market')}
      />
    );
    if(view==='farm-map')return (
      <FarmMapPage
        location={s.newPlace} farms={s.farms} onChanged={s.refreshFarms} activeFarmId={s.addingFarm?null:s.activeFarmId}
        existingPlannerSessionId={s.saved&&!s.activeFarmId&&!s.addingFarm?s.sessionId:null} newFarmName={s.newFarmName}
        onOpenFarm={f=>void s.activate(f)} onAddFarm={s.beginFarm}
        onViewFarm={f=>nav.goTo('farm-detail',f.id)} onDelete={s.removeFarm}
        onContinue={f=>void s.activate(f)}
      />
    );
    if(view==='farm-detail'&&detail)return (
      <FarmDetailPage
        key={detail.id} farm={detail} catalog={s.catalog} onBack={()=>nav.goTo('farms')}
        onSwitch={()=>void s.activate(detail)}
        onEdit={()=>void s.activate(detail,r=>nav.go(r?4:2))}
        onBoundary={()=>void s.activate(detail,()=>nav.goTo('farm-map'))}
        onDelete={async()=>{await s.removeFarm(detail.id);nav.open({view:'farms',step},true);}}
      />
    );
    if(view==='farms'||view==='farm-detail')return (
      <FarmListPage
        farms={s.farms} error={s.farmsError} onRetry={()=>void s.refreshFarms()} activeFarmId={s.activeFarmId}
        onSelectFarm={f=>nav.goTo('farm-detail',f.id)} onAddFarm={s.beginFarm} onOpenMap={()=>nav.goTo('farm-map')} onDeleteFarm={s.removeFarm}
      />
    );
    if(view==='market')return <MarketPage onBack={()=>nav.goTo('home')}/>;
    if(view==='settings')return <SettingsPage prefs={prefs} onBack={()=>nav.goTo('home')}/>;
    return (
      <>
        {step<=3&&<SetupHeader step={step} adding={s.addingFarm||(s.setupDone&&step>1)} onStep={s.visit} onLeave={s.setupDone?()=>nav.goTo('home'):undefined}/>}
        <div className="stage-content">
          {step===1&&(
            <LocationPage
              location={s.newPlace} onSelect={s.pickPlace} busy={s.farmBusy} error={s.farmError}
              farmName={s.setupActive&&!(s.activeFarmId&&!s.addingFarm)?s.newFarmName:undefined} onFarmName={s.setNewFarmName}
              onNext={()=>s.activeFarmId&&!s.addingFarm?nav.go(2):void s.createPointFarm()}
              onGoToMap={()=>nav.goTo('farm-map')}
            />
          )}
          {step===2&&(
            <ClimatePage climate={field.climate} location={s.location} loading={field.climateBusy} error={field.climateError}
              onBack={()=>nav.go(1)} onNext={()=>nav.go(3)} onRetry={()=>s.location&&void field.fetchClimate(s.location)}/>
          )}
          {step===3&&(
            <CropsPage
              report={field.cropReport} loading={field.cropBusy} error={field.cropError} selected={s.selected} busy={s.farmBusy}
              onToggle={id=>s.setSelected(all=>all.includes(id)?all.filter(x=>x!==id):[...all,id])}
              onBack={()=>nav.go(2)} onNext={()=>void s.startQuestions()}
              onRecalculate={()=>s.location&&void field.fetchCrops(s.location,s.soil,s.irrigation)}
              soil={s.soil} setSoil={s.setSoil} irrigation={s.irrigation} setIrrigation={s.setIrrigation}
            />
          )}
          {step===4&&(s.saved&&s.profile?(
            <FarmPage
              saved={s.saved} profile={s.profile} onChange={s.updateProfile} catalog={s.catalog}
              screen={s.farmScreen} setScreen={s.setFarmScreen} saveState={s.saveLabel} busy={s.farmBusy}
              onFinalize={s.finish} onBack={()=>nav.go(3)} onSaveNow={s.saveNow} error={s.farmError}
            />
          ):(
            <div className="stack">
              <Status type="warn">{s.farmError||text('Choose at least two crops first.',language)}</Status>
              <Button kind="outline" onClick={()=>nav.go(3)}>{text('chooseCrops',language)}</Button>
            </div>
          ))}
          {step===5&&(
            <RotationPage
              report={plan.rotation} climate={field.climate} profile={s.profile} loading={plan.planBusy} error={plan.planError}
              onBack={()=>plan.rotation?.chosenOptionId?nav.goTo('home'):nav.go(4)}
              onGenerate={()=>void s.regenerate()} onUpdate={plan.setRotation} sessionId={s.sessionId} catalog={s.catalog}
              saved={s.saved} onChoose={id=>void s.choosePlan(id)}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <div className={['cw-app',inApp&&'has-sidenav',prefs.navCollapsed&&'nav-collapsed',view==='home'&&'is-home'].filter(Boolean).join(' ')}>
      <a className="skip-link" href="#main-content" onClick={skip}>{text('Skip to main content',language)}</a>
      <AppHeader language={language} onLanguage={prefs.changeLanguage} onHome={()=>s.setupDone?nav.goTo('home'):nav.go(1)}/>
      <main className="main-wrap" id="main-content" tabIndex={-1} ref={main}>
        <PageBoundary key={view+step+(nav.farmId||'')}>
          <Suspense fallback={<Loading/>}>{page()}</Suspense>
        </PageBoundary>
      </main>
      {inApp&&(
        <MainNav view={view} collapsed={prefs.navCollapsed} settingsOpen={settingsOpen} onGo={v=>nav.goTo(v)} onSettings={openSettings} onCollapse={prefs.toggleNavCollapsed}/>
      )}
      {switcherOpen&&(
        <FarmSwitcher
          farms={s.farms} activeFarmId={s.activeFarmId} onClose={()=>setSwitcherOpen(false)}
          onPick={f=>{setSwitcherOpen(false);if(f.id!==s.activeFarmId)void s.activate(f);}}
          onAdd={()=>{setSwitcherOpen(false);s.beginFarm();}}
        />
      )}
      {settingsOpen&&<SettingsSheet prefs={prefs} location={s.activeFarmName||s.location?.label||null} onClose={()=>setSettingsOpen(false)}/>}
    </div>
  );
}
