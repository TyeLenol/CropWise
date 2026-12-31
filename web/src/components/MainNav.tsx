import {House,MapPin,PanelLeftClose,PanelLeftOpen,Settings,Store} from 'lucide-react';
import type {ReactNode} from 'react';
import {useT} from '../i18n';
import type {View} from '../hooks/useNavigation';

/** Four main pages: a bar at the bottom on phones, a side menu on laptops. */
export function MainNav({view,collapsed,settingsOpen,onGo,onSettings,onCollapse}:{
  view:View;collapsed:boolean;settingsOpen:boolean;onGo:(v:View)=>void;onSettings:()=>void;onCollapse:()=>void;
}){
  const t=useT();
  const item=(name:string,icon:ReactNode,current:boolean,onClick:()=>void,extra:object={})=>(
    <button type="button" onClick={onClick} title={collapsed?t(name):undefined} aria-current={current?'page':undefined} {...extra}>
      {icon}<span className="nav-label">{t(name)}</span>
    </button>
  );
  return (
    <nav className="cw-bottom-nav" aria-label={t('Main menu')}>
      {item('home',<House size={20} aria-hidden="true"/>,view==='home',()=>onGo('home'))}
      {item('farms',<MapPin size={20} aria-hidden="true"/>,['farms','farm-detail','farm-map'].includes(view),()=>onGo('farms'))}
      {item('market',<Store size={20} aria-hidden="true"/>,view==='market',()=>onGo('market'))}
      {item('settings',<Settings size={20} aria-hidden="true"/>,settingsOpen||view==='settings',onSettings,{className:'nav-settings'})}
      {item(collapsed?'expandSidebar':'collapseSidebar',collapsed?<PanelLeftOpen size={20} aria-hidden="true"/>:<PanelLeftClose size={20} aria-hidden="true"/>,false,onCollapse,
        {className:'nav-collapse','aria-expanded':!collapsed})}
    </nav>
  );
}
