import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import { canSee } from '../utils/portalAccess';
import './Dashboard.css';
import './Reports.css';
import './Direction.css';

const PRESETS = [
  { id: 'today', label: 'Aujourd’hui' },
  { id: '7', label: '7 jours' },
  { id: '30', label: '30 jours' },
  { id: 'month', label: 'Ce mois' },
];

const BLOCAGES = [
  { id: 'sam', label: 'Validation SAM' },
  { id: 'cam', label: 'Validation CAM' },
  { id: 'pam', label: 'Validation PAM' },
  { id: 'cps', label: 'Échec Moov Money' },
  { id: 'livraison', label: 'QR non remis' },
];

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function rangeFor(preset) {
  const end = startOfDay(new Date());
  const start = startOfDay(new Date());
  if (preset === '7') start.setDate(start.getDate() - 6);
  if (preset === '30') start.setDate(start.getDate() - 29);
  if (preset === 'month') start.setDate(1);
  return { start, end };
}

function nombre(value) {
  return new Intl.NumberFormat('fr-FR').format(value || 0);
}

const Direction = () => {
  const navigate = useNavigate();
  const initial = rangeFor('month');
  const [preset, setPreset] = useState('month');
  const [startDate, setStartDate] = useState(initial.start);
  const [endDate, setEndDate] = useState(initial.end);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [blocage, setBlocage] = useState('sam');
  const peutOuvrir = canSee('marchands') || canSee('validation');

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const token = localStorage.getItem('token');
        if (!token) throw new Error('Authentification requise.');
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        const res = await axios.get(`${API_BASE_URL}/api/direction`, {
          headers: { 'x-auth-token': token },
          params: { startDate: start.toISOString(), endDate: end.toISOString() },
        });
        if (!ignore) setData(res.data);
      } catch (err) {
        if (!ignore) {
          setData(null);
          setError(err.response?.data?.msg || 'Le tableau de direction n’a pas pu être chargé.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    load();
    return () => { ignore = true; };
  }, [startDate, endDate]);

  const applyPreset = (id) => {
    const range = rangeFor(id);
    setPreset(id);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const production = data?.production || {};
  const entonnoir = data?.entonnoir;
  const choisi = data?.blocages?.[blocage] || { total: 0, dossiers: [] };
  const etapes = entonnoir ? [
    { label: 'SAM', detail: 'sur les dossiers enrôlés', ...entonnoir.sam },
    { label: 'CAM', detail: 'sur les marchands Gros', ...entonnoir.cam },
    { label: 'PAM', detail: 'sur les dossiers enrôlés', ...entonnoir.pam },
    { label: 'Créés', detail: 'compte Moov Money ouvert', ...entonnoir.crees },
    { label: 'QR remis', detail: 'livrés à l’agent', ...entonnoir.livres },
  ] : [];

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content">
        <header className="main-header">
          <div>
            <h1>Direction</h1>
            <p className="reports-lead">
              La production de la période, l’avancement des dossiers enrôlés, et ce qui attend depuis plus de 24 heures.
            </p>
          </div>
        </header>

        <div className="reports-period">
          <span className="reports-period-label">Période</span>
          <div className="reports-chips">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={preset === item.id ? 'is-active' : ''}
                onClick={() => applyPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading && <p className="direction-status">Chargement…</p>}
        {error && <div className="alert alert-danger">{error}</div>}

        {data && (
          <>
            <section className="direction-section">
              <h2>Production</h2>
              <p>Ce qui s’est passé sur la période, y compris des dossiers enrôlés avant.</p>
              <div className="direction-kpis">
                <Kpi label="Enrôlés" value={production.enroles} />
                <Kpi label="Validés terrain" value={production.validesTerrain} />
                <Kpi label="Créés" value={production.crees} />
                <Kpi label="Livrés" value={production.livres} />
                <Kpi label="Renvoyés en correction" value={production.rejetes} />
              </div>
            </section>

            <section className="direction-section">
              <h2>Entonnoir</h2>
              <p>
                {nombre(entonnoir.enroles)} dossier{entonnoir.enroles > 1 ? 's' : ''} enrôlé{entonnoir.enroles > 1 ? 's' : ''} sur la période, et jusqu’où ils sont allés.
              </p>
              <div className="funnel">
                {etapes.map((etape) => (
                  <div key={etape.label} className="funnel-row">
                    <div className="funnel-label">
                      <strong>{etape.label}</strong>
                      <span>{etape.detail}</span>
                    </div>
                    <div className="funnel-track" aria-hidden="true">
                      <span style={{ width: `${etape.base ? etape.part : 0}%` }} />
                    </div>
                    <div className="funnel-value">
                      <strong>{nombre(etape.passes)}</strong>
                      <span>{etape.base ? `${etape.part} %` : '—'}</span>
                    </div>
                  </div>
                ))}
              </div>
              {entonnoir.ecart && <p className="funnel-gap">{entonnoir.ecart}</p>}
            </section>

            <section className="direction-section">
              <h2>Blocages</h2>
              <p>Situation actuelle, indépendante de la période. Dossiers en attente depuis plus de 24 heures.</p>
              <div className="direction-kpis">
                {BLOCAGES.map((item) => {
                  const bucket = data.blocages[item.id] || { total: 0 };
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={blocage === item.id ? 'kpi-button is-active' : 'kpi-button'}
                      aria-pressed={blocage === item.id}
                      onClick={() => setBlocage(item.id)}
                    >
                      <span>{item.label}</span>
                      <strong>{nombre(bucket.total)}</strong>
                    </button>
                  );
                })}
              </div>
              {choisi.total === 0 ? (
                <p className="direction-status">Aucun dossier en attente depuis plus de 24 heures à cette étape.</p>
              ) : (
                <>
                  {choisi.total > choisi.dossiers.length && (
                    <p className="direction-status">
                      {nombre(choisi.dossiers.length)} dossiers les plus en retard, sur {nombre(choisi.total)}.
                    </p>
                  )}
                  <ul className="blocage-list">
                    {choisi.dossiers.map((dossier) => (
                      <li key={dossier.id}>
                        <button
                          type="button"
                          disabled={!peutOuvrir}
                          onClick={() => peutOuvrir && navigate(`/merchants/${dossier.id}`)}
                        >
                          <strong>{dossier.nom}</strong>
                          <span>{dossier.lieu || 'Lieu non renseigné'}</span>
                          <em>depuis {nombre(dossier.heures)} h</em>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <ObjectifsBloc
              objectifs={data.objectifs}
              onRegler={localStorage.getItem('userRole') === 'admin' ? () => navigate('/settings?section=objectifs') : null}
            />

            <section className="direction-section">
              <h2>PAM</h2>
              <p>Enrôlements, créations et livraisons de la période.</p>
              <Tableau lignes={data.pam} vide="Aucun PAM enregistré." />
            </section>

            <section className="direction-section">
              <h2>Wilayas</h2>
              <p>Même lecture, pour les wilayas où il s’est passé quelque chose.</p>
              <Tableau lignes={data.wilayas} vide="Aucune wilaya sur cette période." />
            </section>
          </>
        )}
      </main>
    </div>
  );
};

function Kpi({ label, value }) {
  return (
    <article className="kpi">
      <span>{label}</span>
      <strong>{nombre(value)}</strong>
    </article>
  );
}

function ObjectifsBloc({ objectifs, onRegler }) {
  const cibles = objectifs?.cibles || {};
  const fixe = [cibles.mois, cibles.semestre, cibles.annee].some((valeur) => Number.isInteger(valeur));
  const periodes = objectifs?.periodes || {};
  return (
    <section className="direction-section">
      <h2>Objectifs</h2>
      <p>
        {fixe
          ? `Même cible pour chaque PAM, en marchands ${String(objectifs.indicateurLabel || '').toLowerCase()}. Le dernier chiffre est l’estimation de fin de période au rythme actuel.`
          : 'Aucune cible n’est fixée. Elle se règle dans Paramètres.'}
      </p>
      {onRegler && (
        <button type="button" className="direction-link" onClick={onRegler}>
          Régler les objectifs
        </button>
      )}
      {fixe && (
        <div className="direction-table-wrap">
          <table className="direction-table">
            <thead>
              <tr>
                <th>PAM</th>
                <th>Mois{periodes.mois ? ` · ${periodes.mois}` : ''}</th>
                <th>6 mois{periodes.semestre ? ` · ${periodes.semestre}` : ''}</th>
                <th>Année{periodes.annee ? ` · ${periodes.annee}` : ''}</th>
              </tr>
            </thead>
            <tbody>
              {(objectifs.pams || []).map((pam) => (
                <tr key={pam.nom}>
                  <th scope="row">{pam.nom}</th>
                  <td><Cellule mesure={pam.mois} /></td>
                  <td><Cellule mesure={pam.semestre} /></td>
                  <td><Cellule mesure={pam.annee} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const RYTHME = {
  avance: 'En avance',
  rythme: 'Dans le rythme',
  retard: 'En retard',
  atteint: 'Atteint',
  depasse: 'Dépassé',
};

function Cellule({ mesure }) {
  if (!mesure || !Number.isInteger(mesure.objectif)) return '—';
  return (
    <span className="objectif-cell">
      <strong>{nombre(mesure.realise)} / {nombre(mesure.objectif)}</strong>
      {!mesure.clos && Number.isInteger(mesure.projection) && (
        <span>Fin ~ {nombre(mesure.projection)}</span>
      )}
      <span className={`rythme rythme-${mesure.statut}`}>{RYTHME[mesure.statut] || ''}</span>
    </span>
  );
}

function Tableau({ lignes, vide }) {
  if (!lignes.length) return <p className="direction-status">{vide}</p>;
  return (
    <div className="direction-table-wrap">
      <table className="direction-table">
        <thead>
          <tr>
            <th>Nom</th>
            <th>Enrôlés</th>
            <th>Créés</th>
            <th>Livrés</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne) => (
            <tr key={ligne.nom}>
              <th scope="row">{ligne.nom}</th>
              <td>{nombre(ligne.enroles)}</td>
              <td>{nombre(ligne.crees)}</td>
              <td>{nombre(ligne.livres)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Direction;
