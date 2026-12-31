import {ShieldCheck} from 'lucide-react';
import {useT} from '../i18n';

/**
 * "How Agronex works": who makes it, where each number comes from, and what
 * Agronex will never ask for. Mirrors "The honest part" in the README.
 */
const SOURCES: Array<{name: string; gives: string; isNot: string}> = [
  {name: 'NASA POWER', gives: 'Typical monthly rain and temperature for your area, used to find the rainy seasons', isNot: 'Today’s weather or a reading from your field'},
  {name: 'Open-Meteo', gives: 'The 7-day forecast, humidity and a modelled topsoil moisture estimate', isNot: 'NASA satellite observations'},
  {name: 'NASA SMAP and GPM', gives: 'Satellite soil moisture (about 9 km cells) and yesterday’s estimated rain, when available', isNot: 'A sensor or rain gauge in your field'},
  {name: 'Ghana MoFA SRID', gives: 'Recorded market prices, each with its date', isNot: 'Today’s price or a price forecast'},
];

export function HowItWorks({className = ''}: {className?: string}) {
  const t = useT();
  return (
    <section className={`how-it-works ${className}`} aria-labelledby="how-title">
      <h2 id="how-title">{t('How Agronex works')}</h2>
      <p>
        {t('Agronex is made by the Agronex team, a student group that started it at the NASA Space Apps Challenge. It helps you plan; it does not replace your own judgment or an extension officer.')}
      </p>
      <h3>{t('Where the numbers come from')}</h3>
      <dl className="how-sources">
        {SOURCES.map(s => (
          <div key={s.name}>
            <dt>{s.name}</dt>
            <dd>{t(s.gives)}. <span>{t('This is not')}: {t(s.isNot)}.</span></dd>
          </div>
        ))}
      </dl>
      <p className="how-note">
        {t('Crop scores compare options using crop thresholds we curated from published guidance. They have not been tested in field trials and do not predict a harvest. Twi and Ewe text are drafts that native speakers have not reviewed yet.')}
      </p>
      <p className="how-promise">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          <strong>{t('Agronex is free and needs no account.')}</strong> {t('We will never ask you for money, a mobile money PIN or a password. If anyone does in our name, it is not us.')}
        </span>
      </p>
    </section>
  );
}
