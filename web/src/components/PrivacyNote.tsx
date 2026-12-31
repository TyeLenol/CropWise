import {useT} from '../i18n';

/** What is kept and where. Shown wherever the app speaks about saved farm data. */
export function PrivacyNote({className=''}:{className?:string}){
  const t=useT();
  return (
    <p className={className}>
      {t('Your farms, answers and plans are saved on this device and on our server, without your name. When you press Listen, the words read aloud may be sent to Khaya, an outside voice service.')}
    </p>
  );
}
