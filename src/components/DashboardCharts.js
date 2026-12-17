import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faChartLine, faChartPie, faScaleBalanced } from '@fortawesome/free-solid-svg-icons';

export const SERIES = [
  { id: 'enroles', label: 'Enrôlés', color: '#0063A8' },
  { id: 'validesTerrain', label: 'Validés terrain', color: '#F36B21' },
  { id: 'crees', label: 'Créés', color: '#16A34A' },
  { id: 'livres', label: 'Livrés', color: '#7C3AED' },
  { id: 'rejets', label: 'Renvois', color: '#DC2626' },
];

const PERIODES = [
  { id: '30j', label: '30 jours', precedent: '30 jours précédents' },
  { id: '12m', label: '12 mois', precedent: '12 mois précédents' },
];

export function libellePrecedent(periode) {
  return (PERIODES.find((p) => p.id === periode) || PERIODES[0]).precedent;
}

const nombre = (value) => new Intl.NumberFormat('fr-FR').format(value || 0);

function etiquette(cle, granularite) {
  if (!cle) return '';
  if (granularite === 'mois') {
    const [annee, mois] = cle.split('-').map(Number);
    return new Intl.DateTimeFormat('fr-FR', { month: 'short', year: '2-digit', timeZone: 'UTC' })
      .format(new Date(Date.UTC(annee, mois - 1, 1)));
  }
  const [annee, mois, jour] = cle.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(annee, mois - 1, jour)));
}

export function variation(actuel, precedent) {
  if (!Number.isFinite(actuel) || !Number.isFinite(precedent)) return null;
  if (precedent === 0) return actuel === 0 ? { pct: 0, sens: 0 } : { pct: null, sens: 1 };
  const pct = ((actuel - precedent) / precedent) * 100;
  return { pct, sens: pct > 0.05 ? 1 : pct < -0.05 ? -1 : 0 };
}

export function Variation({ actuel, precedent, inverse = false, suffixe }) {
  const v = variation(actuel, precedent);
  if (!v) return null;
  const bon = inverse ? v.sens < 0 : v.sens > 0;
  const mauvais = inverse ? v.sens > 0 : v.sens < 0;
  const classe = bon ? 'is-good' : mauvais ? 'is-bad' : 'is-flat';
  const fleche = v.sens > 0 ? '▲' : v.sens < 0 ? '▼' : '■';
  const texte = v.pct === null ? 'nouveau' : `${v.pct > 0 ? '+' : ''}${v.pct.toFixed(1).replace('.', ',')} %`;
  return (
    <span className={`dash-trend ${classe}`} title={`${nombre(actuel)} contre ${nombre(precedent)}`}>
      <b>{fleche}</b> {texte}
      {suffixe && <i>{suffixe}</i>}
    </span>
  );
}

function Vide({ icone, titre, texte }) {
  return (
    <div className="dash-empty">
      <span><FontAwesomeIcon icon={icone} /></span>
      <strong>{titre}</strong>
      <p>{texte}</p>
    </div>
  );
}

function InfoBulle({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="dash-tooltip">
      <strong>{label}</strong>
      {payload.map((item) => (
        <span key={item.dataKey}>
          <i style={{ background: item.color }} />
          {item.name}
          <b>{nombre(item.value)}</b>
        </span>
      ))}
    </div>
  );
}

export function TendanceChart({ tendances, erreur, chargement, periode, onPeriode }) {
  const [masquees, setMasquees] = useState(() => new Set(['rejets']));
  const donnees = useMemo(
    () => (tendances?.points || []).map((p) => ({ ...p, label: etiquette(p.cle, tendances.granularite) })),
    [tendances],
  );
  const vide = !donnees.length || donnees.every((p) => SERIES.every((s) => !p[s.id]));

  const basculer = (id) => setMasquees((avant) => {
    const suite = new Set(avant);
    if (suite.has(id)) suite.delete(id);
    else suite.add(id);
    return suite;
  });

  return (
    <section className="dash-card dash-chart-card">
      <header className="dash-card-head">
        <div>
          <h2>Évolution des enrôlements et validations</h2>
          <p>{tendances?.granularite === 'mois' ? 'Par mois' : 'Par jour'}, à la date de chaque étape.</p>
        </div>
        <div className="dash-segment" role="tablist" aria-label="Période">
          {PERIODES.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={periode === p.id}
              className={periode === p.id ? 'is-active' : ''}
              onClick={() => onPeriode(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>
      <div className="dash-chips">
        {SERIES.map((s) => (
          <button
            key={s.id}
            type="button"
            className={masquees.has(s.id) ? 'is-off' : ''}
            aria-pressed={!masquees.has(s.id)}
            onClick={() => basculer(s.id)}
          >
            <i style={{ background: s.color }} />
            {s.label}
            {tendances?.totaux && <b>{nombre(tendances.totaux[s.id])}</b>}
          </button>
        ))}
      </div>
      <div className="dash-chart-body">
        {chargement && !tendances ? (
          <div className="dash-skeleton" />
        ) : erreur ? (
          <Vide icone={faChartLine} titre="Historique indisponible" texte={erreur} />
        ) : vide ? (
          <Vide icone={faChartLine} titre="Aucune activité sur la période" texte="Les courbes apparaîtront dès les premiers dossiers." />
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={donnees} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                {SERIES.map((s) => (
                  <linearGradient key={s.id} id={`grad-${s.id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke="#eef2f6" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} interval="preserveStartEnd" minTickGap={18} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip content={<InfoBulle />} cursor={{ stroke: '#cbd5e1', strokeDasharray: '4 4' }} />
              {SERIES.filter((s) => !masquees.has(s.id)).map((s) => (
                <Area
                  key={s.id}
                  type="monotone"
                  dataKey={s.id}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2.2}
                  fill={`url(#grad-${s.id})`}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}

export function RepartitionChart({ stats }) {
  const parts = [
    { label: 'Créés', value: stats.crees || 0, color: '#0063A8' },
    { label: 'Livrés', value: stats.livré || 0, color: '#16A34A' },
    { label: 'En validation terrain', value: stats.enValidation || 0, color: '#F36B21' },
    { label: 'Validé par superviseur', value: stats.validationFinale || 0, color: '#7C3AED' },
    { label: 'À corriger', value: stats.aCorriger || 0, color: '#DC2626' },
    { label: 'Rejeté définitivement', value: stats.rejeteDefinitif || 0, color: '#7F1D1D' },
  ];
  const total = parts.reduce((sum, part) => sum + part.value, 0);

  return (
    <section className="dash-card">
      <header className="dash-card-head">
        <div>
          <h2>Répartition des statuts</h2>
          <p>Tous les dossiers, à ce jour.</p>
        </div>
      </header>
      {total === 0 ? (
        <Vide icone={faChartPie} titre="Aucun dossier" texte="La répartition s’affichera après le premier enrôlement." />
      ) : (
        <div className="dash-pie">
          <div className="dash-pie-chart">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie
                  data={parts.filter((p) => p.value > 0)}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={2}
                  stroke="none"
                >
                  {parts.filter((p) => p.value > 0).map((p) => <Cell key={p.label} fill={p.color} />)}
                </Pie>
                <Tooltip formatter={(value, name) => [nombre(value), name]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="dash-pie-center">
              <strong>{nombre(total)}</strong>
              <span>dossiers</span>
            </div>
          </div>
          <ul className="dash-legend">
            {parts.map((part) => (
              <li key={part.label}>
                <i style={{ background: part.color }} />
                <span>{part.label}</span>
                <strong>{nombre(part.value)}</strong>
                <em>{((part.value / total) * 100).toFixed(1).replace('.', ',')} %</em>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function ComparaisonChart({ tendances, erreur, periode }) {
  const lignes = SERIES.map((s) => ({
    ...s,
    actuel: tendances?.totaux?.[s.id] || 0,
    precedent: tendances?.precedent?.[s.id] || 0,
  }));
  const vide = !tendances || lignes.every((l) => !l.actuel && !l.precedent);
  const precedent = libellePrecedent(periode);

  return (
    <section className="dash-card">
      <header className="dash-card-head">
        <div>
          <h2>Comparaison des périodes</h2>
          <p>{(PERIODES.find((p) => p.id === periode) || PERIODES[0]).label} glissants, contre les {precedent}.</p>
        </div>
      </header>
      {erreur ? (
        <Vide icone={faScaleBalanced} titre="Comparaison indisponible" texte={erreur} />
      ) : vide ? (
        <Vide icone={faScaleBalanced} titre="Rien à comparer" texte="Aucune activité sur ces deux périodes." />
      ) : (
        <div className="dash-compare">
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={lignes} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={4}>
              <CartesianGrid stroke="#eef2f6" vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 11 }} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip content={<InfoBulle />} cursor={{ fill: '#f1f5f9' }} />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#64748b' }} />
              <Bar dataKey="precedent" name="Période précédente" fill="#cbd5e1" radius={[6, 6, 0, 0]} maxBarSize={22} />
              <Bar dataKey="actuel" name="Période actuelle" radius={[6, 6, 0, 0]} maxBarSize={22}>
                {lignes.map((l) => <Cell key={l.id} fill={l.color} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <ul className="dash-compare-list">
            {lignes.map((l) => (
              <li key={l.id}>
                <i style={{ background: l.color }} />
                <span>{l.label}</span>
                <strong>{nombre(l.actuel)}</strong>
                <Variation actuel={l.actuel} precedent={l.precedent} inverse={l.id === 'rejets'} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
