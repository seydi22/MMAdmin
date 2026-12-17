import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faStore, faUsers, faHourglassHalf, faSitemap, faBan, faClock, faCircleCheck, faTruckFast, faPenToSquare,
  faUserTie, faUserGroup, faBullseye, faTriangleExclamation, faTrophy, faStopwatch, faArrowRight,
  faShieldHalved, faRotateLeft, faMapLocationDot, faPeopleGroup, faArrowTrendDown, faHourglassEnd,
  faChartColumn, faCalendarDay,
} from '@fortawesome/free-solid-svg-icons';
import Sidebar from '../components/Sidebar';
import RecentActivityLogs from '../components/RecentActivityLogs'; // Import the new component
import { TendanceChart, RepartitionChart, ComparaisonChart, Variation, libellePrecedent } from '../components/DashboardCharts';
import API_BASE_URL from '../config/apiConfig';
import { canSee, voirDashboard } from '../utils/portalAccess';
import { formatMsisdn } from '../utils/saisie';
import './Dashboard.css';

const Dashboard = () => {
  const [stats, setStats] = useState({});
  const [alertes, setAlertes] = useState({ terrain: [], finale: [], seuilHeures: 24 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userRole, setUserRole] = useState(() => localStorage.getItem('userRole'));
  const [fraudesOuvertes, setFraudesOuvertes] = useState(0);
  const [periode, setPeriode] = useState('30j');
  const [tendances, setTendances] = useState(null);
  const [tendancesErreur, setTendancesErreur] = useState('');
  const [tendancesChargement, setTendancesChargement] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!voirDashboard('dashboard-marchands')) return undefined;
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    let ignore = false;
    setTendancesChargement(true);
    axios.get(`${API_BASE_URL}/api/merchants/dashboard-tendances`, {
      headers: { 'x-auth-token': token },
      params: { periode },
    })
      .then((res) => {
        if (ignore) return;
        setTendances(res.data && Array.isArray(res.data.points) ? res.data : null);
        setTendancesErreur('');
      })
      .catch((err) => {
        if (ignore) return;
        setTendances(null);
        setTendancesErreur(err.response?.status === 404
          ? 'Le serveur ne fournit pas encore l’historique. Il sera visible après la mise à jour du backend.'
          : 'L’historique n’a pas pu être chargé.');
      })
      .finally(() => { if (!ignore) setTendancesChargement(false); });
    return () => { ignore = true; };
  }, [periode]);

  useEffect(() => {
    // Get user role from localStorage
    const role = localStorage.getItem('userRole');
    setUserRole(role);

    const fetchStats = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setError('Veuillez vous authentifier.');
        setLoading(false);
        return;
      }

      const config = {
        headers: { 'x-auth-token': token },
      };

      try {
        const [orgRes, merchantStatsRes, alertesRes] = await Promise.all([
          voirDashboard('dashboard-organisation')
            ? axios.get(`${API_BASE_URL}/api/organization`, config)
            : Promise.resolve({ data: {} }),
          voirDashboard('dashboard-marchands')
            ? axios.get(`${API_BASE_URL}/api/merchants/dashboard-stats`, config)
            : Promise.resolve({ data: {} }),
          voirDashboard('dashboard-alertes')
            ? axios.get(`${API_BASE_URL}/api/merchants/alertes-delai`, config)
            : Promise.resolve({ data: {} }),
        ]);

        const org = orgRes.data || {};
        const users = Array.isArray(org.users) ? org.users : [];
        const merchantStats = merchantStatsRes.data?.stats || {};

        setAlertes({
          terrain: alertesRes.data?.terrain || [],
          finale: alertesRes.data?.finale || [],
          seuilHeures: alertesRes.data?.seuilHeures || 24,
        });

        if (canSee('anti-fraude')) {
          try {
            const fraudeRes = await axios.get(`${API_BASE_URL}/api/alertes-fraude`, {
              ...config,
              params: { statut: 'ouverte' },
            });
            setFraudesOuvertes((fraudeRes.data.alertes || []).length);
          } catch (err) {
            setFraudesOuvertes(0);
          }
        }

        setStats({
          pams: (org.pams || []).length,
          sams: users.filter((user) => user.role === 'sam' && user.actif !== false).length,
          cams: users.filter((user) => user.role === 'cam' && user.actif !== false).length,
          equipes: users.filter((user) => user.role === 'aam' && user.actif !== false).length,
          totalMerchants: merchantStats.total || 0,
          enValidation: merchantStats['en attente'] || 0,
          validationFinale: merchantStats['validé_par_superviseur'] || 0,
          crees: merchantStats.cree || 0,
          aCorriger: merchantStats['rejeté'] || 0,
          livré: merchantStats['livré'] || 0,
          rejeteDefinitif: merchantStats['rejeté_définitivement'] || 0,
        });

      } catch (err) {
        setError('Erreur lors du chargement des données.');
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) return <div className="loading-container">Chargement...</div>;
  if (error) return <div className="error-container">{error}</div>;

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content">
        <header className="dash-header">
          <div>
            <h1>Dashboard</h1>
            <p>Vue globale de l’activité Moov Money.</p>
          </div>
          <div className="dash-user">
            <span>{userRole === 'backoffice' ? 'BO' : 'AD'}</span>
            <strong>{userRole === 'backoffice' ? 'Back-office' : 'Administrateur central'}</strong>
          </div>
        </header>
        {fraudesOuvertes > 0 && canSee('anti-fraude') && (
          <button type="button" className="delay-banner fraude-banner" onClick={() => navigate('/anti-fraude')}>
            {fraudesOuvertes} alerte{fraudesOuvertes > 1 ? 's' : ''} anti-fraude : des photos se ressemblent. Ouvrir la revue.
          </button>
        )}

        {voirDashboard('dashboard-marchands') && (
          <>
            <div className="dash-kpis">
              <Kpi
                titre="Marchands enrôlés"
                valeur={stats.totalMerchants || 0}
                ton="blue"
                icone={faStore}
                onClick={canSee('marchands') ? () => navigate('/merchants') : undefined}
                tendance={tendances && { actuel: tendances.totaux.enroles, precedent: tendances.precedent.enroles }}
                detail={tendances ? `${nombrePoint(tendances.totaux.enroles)} sur ${periode === '12m' ? '12 mois' : '30 jours'}` : 'Depuis le lancement'}
              />
              <Kpi
                titre="Créés"
                valeur={stats.crees || 0}
                ton="green"
                icone={faCircleCheck}
                tendance={tendances && { actuel: tendances.totaux.crees, precedent: tendances.precedent.crees }}
                detail={tendances ? `${nombrePoint(tendances.totaux.crees)} sur ${periode === '12m' ? '12 mois' : '30 jours'}` : 'Comptes Moov Money ouverts'}
              />
              <Kpi
                titre="En validation terrain"
                valeur={stats.enValidation || 0}
                ton="orange"
                icone={faClock}
                detail={`${nombrePoint(stats.validationFinale)} en validation finale`}
                onClick={canSee('validation') ? () => navigate('/merchants/pending-validation') : undefined}
              />
              <Kpi
                titre="Rejetés"
                valeur={(stats.aCorriger || 0) + (stats.rejeteDefinitif || 0)}
                ton="red"
                icone={faBan}
                tendance={tendances && { actuel: tendances.totaux.rejets, precedent: tendances.precedent.rejets, inverse: true }}
                detail={`${nombrePoint(stats.aCorriger)} à corriger · ${nombrePoint(stats.rejeteDefinitif)} définitifs`}
              />
            </div>
            {tendances && <p className="dash-kpi-note">Évolution : {periode === '12m' ? '12 derniers mois' : '30 derniers jours'} contre les {libellePrecedent(periode)}.</p>}

            <div className="dash-section-title">
              <h2>Analyse de l’activité</h2>
              <span>Données réelles, mises à jour à chaque chargement</span>
            </div>
            <section className="dash-analytics">
              <TendanceChart
                tendances={tendances}
                erreur={tendancesErreur}
                chargement={tendancesChargement}
                periode={periode}
                onPeriode={setPeriode}
              />
              <RepartitionChart stats={stats} />
              <ComparaisonChart tendances={tendances} erreur={tendancesErreur} periode={periode} />
              <section className="dash-card">
                <header className="dash-card-head">
                  <div>
                    <h2>Statuts détaillés</h2>
                    <p>Stock actuel des dossiers par étape.</p>
                  </div>
                </header>
                <ul className="dash-status-list">
                  <StatutLigne label="Validé par superviseur" valeur={stats.validationFinale} total={stats.totalMerchants} couleur="#7C3AED" icone={faHourglassHalf} onClick={canSee('validation') ? () => navigate('/merchants/pending-validation') : undefined} />
                  <StatutLigne label="En validation terrain" valeur={stats.enValidation} total={stats.totalMerchants} couleur="#F36B21" icone={faClock} />
                  <StatutLigne label="Créés" valeur={stats.crees} total={stats.totalMerchants} couleur="#0063A8" icone={faCircleCheck} />
                  <StatutLigne label="Livrés" valeur={stats.livré} total={stats.totalMerchants} couleur="#16A34A" icone={faTruckFast} />
                  <StatutLigne label="À corriger" valeur={stats.aCorriger} total={stats.totalMerchants} couleur="#DC2626" icone={faPenToSquare} />
                  <StatutLigne label="Rejeté définitivement" valeur={stats.rejeteDefinitif} total={stats.totalMerchants} couleur="#7F1D1D" icone={faBan} />
                </ul>
              </section>
            </section>
          </>
        )}

        {voirDashboard('dashboard-organisation') && (
          <section className="dash-network">
            <div className="dash-network-title">
              <span><FontAwesomeIcon icon={faSitemap} /></span>
              <div>
                <h2>Réseau</h2>
                <p>Structure active</p>
              </div>
            </div>
            {[
              ['PAM', stats?.pams, faSitemap],
              ['SAM', stats?.sams, faUserTie],
              ['CAM', stats?.cams, faUserGroup],
              ['Équipes', stats?.equipes, faUsers],
            ].map(([label, valeur, icone]) => (
              <button
                key={label}
                type="button"
                className="dash-network-item"
                disabled={!canSee('organisation')}
                onClick={() => canSee('organisation') && navigate('/organisation')}
              >
                <FontAwesomeIcon icon={icone} />
                <span>{label}</span>
                <strong>{nombrePoint(valeur)}</strong>
              </button>
            ))}
          </section>
        )}

        {canSee('direction') && (
          <PointDuMatin
            onOpen={() => navigate('/direction')}
            peutOuvrir={canSee('marchands') || canSee('validation')}
            onDossier={(id) => navigate(`/merchants/${id}`)}
          />
        )}

        {voirDashboard('dashboard-alertes') && (
          <DelayAlerts alertes={alertes} onOpen={(id) => navigate(`/merchants/${id}`)} onFinale={() => navigate('/merchants/pending-validation')} />
        )}

        {voirDashboard('dashboard-activite') && <RecentActivityLogs />}

        {userRole === 'backoffice' && !voirDashboard('dashboard-organisation') && !voirDashboard('dashboard-marchands') && !voirDashboard('dashboard-alertes') && !voirDashboard('dashboard-activite') && (
          <p className="delay-empty">Les blocs de ce tableau de bord se choisissent dans Paramètres, comptes back-office.</p>
        )}

        {canSee('validation') && <div className="card mt-4">
          <div className="card-header d-flex justify-content-between align-items-center">
            <h3>Raccourcis</h3>
            <button
              className="btn btn-primary"
              onClick={() => navigate('/merchants/pending-validation')}
            >
              Voir les marchands à valider
            </button>
          </div>
        </div>}
      </main>
    </div>
  );
};

function Kpi({ titre, valeur, ton, icone, detail, onClick, tendance }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className={`dash-kpi is-${ton}${onClick ? ' is-link' : ''}`} onClick={onClick}>
      <div className="dash-kpi-top">
        <span className="dash-kpi-label">{titre}</span>
        <span className="dash-kpi-icon"><FontAwesomeIcon icon={icone} /></span>
      </div>
      <strong className="dash-kpi-value">{nombrePoint(valeur)}</strong>
      <div className="dash-kpi-foot">
        {tendance && (
          <Variation
            actuel={tendance.actuel}
            precedent={tendance.precedent}
            inverse={tendance.inverse}
            suffixe={tendance.inverse ? 'renvois' : undefined}
          />
        )}
        {detail && <em>{detail}</em>}
      </div>
    </Tag>
  );
}

function StatutLigne({ label, valeur, total, couleur, icone, onClick }) {
  const part = total ? Math.min(100, ((valeur || 0) / total) * 100) : 0;
  const Tag = onClick ? 'button' : 'div';
  return (
    <li>
      <Tag type={onClick ? 'button' : undefined} className="dash-status" onClick={onClick}>
        <span className="dash-status-icon" style={{ color: couleur, background: `${couleur}14` }}>
          <FontAwesomeIcon icon={icone} />
        </span>
        <span className="dash-status-label">{label}</span>
        <strong>{nombrePoint(valeur)}</strong>
        <span className="dash-status-bar"><i style={{ width: `${part}%`, background: couleur }} /></span>
        <em>{part.toFixed(1).replace('.', ',')} %</em>
      </Tag>
    </li>
  );
}

const TON_RYTHME = {
  avance: 'good',
  rythme: 'good',
  atteint: 'good',
  depasse: 'good',
  retard: 'bad',
};

function ObjectifCarte({ titre, periode, realise, objectif, statut, indicateur, onOpen, children }) {
  const avecCible = Number.isInteger(objectif) && objectif > 0;
  const pct = avecCible ? (realise / objectif) * 100 : null;
  const ton = avecCible ? (TON_RYTHME[statut] || (pct >= 100 ? 'good' : 'neutral')) : 'neutral';
  const reste = avecCible ? Math.max(0, objectif - realise) : 0;
  return (
    <button type="button" className={`goal-card is-${ton}`} onClick={onOpen}>
      <div className="goal-top">
        <span className="goal-icon"><FontAwesomeIcon icon={faBullseye} /></span>
        <div>
          <span className="goal-title">{titre}</span>
          {periode && <span className="goal-period">{periode}</span>}
        </div>
        {avecCible && <b className="goal-pct">{pct.toFixed(0)} %</b>}
      </div>
      <div className="goal-figures">
        <strong>{nombrePoint(realise)}</strong>
        <span>{avecCible ? `/ ${nombrePoint(objectif)}` : (indicateur || 'réalisés')}</span>
      </div>
      {avecCible ? (
        <>
          <div className="goal-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(pct, 100))}>
            <i style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
          <div className="goal-foot">
            {statut && <span className={`goal-badge is-${ton}`}>{RYTHME_POINT[statut] || statut}</span>}
            <span className="goal-note">
              {reste > 0 ? `Reste ${nombrePoint(reste)}` : 'Objectif atteint'}
            </span>
          </div>
        </>
      ) : (
        <span className="goal-note">Aucun objectif fixé pour cette période.</span>
      )}
      {children}
    </button>
  );
}

function AlerteTuile({ icone, label, valeur, detail, niveau, actif, onClick }) {
  return (
    <button
      type="button"
      className={`alert-tile is-${valeur > 0 ? niveau : 'ok'}${actif ? ' is-active' : ''}`}
      aria-pressed={actif}
      onClick={onClick}
    >
      <span className="alert-tile-icon"><FontAwesomeIcon icon={icone} /></span>
      <span className="alert-tile-body">
        <span>{label}</span>
        <strong>{typeof valeur === 'number' ? nombrePoint(valeur) : valeur}</strong>
        {detail && <em>{detail}</em>}
      </span>
    </button>
  );
}

function Classement({ titre, icone, data, ouvert, onToggle, unite = 'enrôlés', sousTitre }) {
  const lignes = data.lignes || [];
  const visibles = ouvert ? lignes : lignes.slice(0, 5);
  const max = Math.max(1, ...lignes.map((l) => l.enroles || 0));
  return (
    <section className="rank-card">
      <header>
        <span className="rank-icon"><FontAwesomeIcon icon={icone} /></span>
        <div>
          <h4>{titre}</h4>
          <p>{sousTitre || `${nombrePoint(data.total)} actifs ce mois`}</p>
        </div>
      </header>
      {lignes.length === 0 ? (
        <p className="rank-empty">Aucune activité ce mois.</p>
      ) : (
        <ol>
          {visibles.map((ligne, index) => (
            <li key={ligne.id || ligne.nom} className={index === 0 ? 'is-top' : ''}>
              <span className="rank-pos">{index === 0 ? <FontAwesomeIcon icon={faTrophy} /> : index + 1}</span>
              <div className="rank-main">
                <div className="rank-line">
                  <strong title={ligne.nom}>{ligne.nom}</strong>
                  <b>{nombrePoint(ligne.enroles)} <small>{unite}</small></b>
                </div>
                <span className="rank-bar"><i style={{ width: `${((ligne.enroles || 0) / max) * 100}%` }} /></span>
                <span className="rank-meta">
                  {ligne.commune ? `${ligne.commune} · ` : ''}
                  {ligne.sam ? `${ligne.sam} · ${ligne.pam} · ` : ''}
                  {nombrePoint(ligne.crees)} créés · {nombrePoint(ligne.livres)} livrés
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
      {lignes.length > 5 && (
        <button type="button" className="rank-more" aria-pressed={ouvert} onClick={onToggle}>
          {ouvert ? 'Réduire' : `Voir les ${nombrePoint(lignes.length)}`}
          {data.total > lignes.length ? ` sur ${nombrePoint(data.total)}` : ''}
        </button>
      )}
    </section>
  );
}

const RYTHME_POINT = {
  avance: 'En avance',
  rythme: 'Dans le rythme',
  retard: 'En retard',
  atteint: 'Atteint',
  depasse: 'Dépassé',
};

function nombrePoint(value) {
  return new Intl.NumberFormat('fr-FR').format(value || 0);
}

const RETARDS_MATIN = [
  { id: 'sam', label: 'SAM', titre: 'Validation SAM' },
  { id: 'cam', label: 'CAM', titre: 'Validation CAM' },
  { id: 'pam', label: 'PAM', titre: 'Validation PAM' },
  { id: 'cps', label: 'CPS', titre: 'Échec Moov Money' },
  { id: 'livraison', label: 'Livraison', titre: 'QR non remis' },
];

function PointDuMatin({ onOpen, peutOuvrir, onDossier }) {
  const [point, setPoint] = useState(null);
  const [erreur, setErreur] = useState('');
  const [hierOuvert, setHierOuvert] = useState('');
  const [hierListe, setHierListe] = useState(null);
  const [hierChargement, setHierChargement] = useState(false);
  const [hierErreur, setHierErreur] = useState('');
  const [retardOuvert, setRetardOuvert] = useState('');
  const [retardListe, setRetardListe] = useState(null);
  const [retardChargement, setRetardChargement] = useState(false);
  const [retardErreur, setRetardErreur] = useState('');
  const demandeRetard = useRef(0);
  const [pamOuvert, setPamOuvert] = useState('');
  const [pamOrigine, setPamOrigine] = useState('');
  const [pamListe, setPamListe] = useState(null);
  const [pamChargement, setPamChargement] = useState(false);
  const [pamErreur, setPamErreur] = useState('');
  const demandePam = useRef(0);
  const [equipesOuvertes, setEquipesOuvertes] = useState(false);
  const [moughataasOuvertes, setMoughataasOuvertes] = useState(false);
  const [wilayasOuvertes, setWilayasOuvertes] = useState(false);
  const [pamsActifsOuverts, setPamsActifsOuverts] = useState(false);
  const [equipesActivesOuvertes, setEquipesActivesOuvertes] = useState(false);
  const [renvoisOuverts, setRenvoisOuverts] = useState(false);
  const [alertesOuvertes, setAlertesOuvertes] = useState(false);
  const [delaiOuvert, setDelaiOuvert] = useState(false);
  const [etapeDelai, setEtapeDelai] = useState('');
  const [etapeListe, setEtapeListe] = useState(null);
  const [etapeChargement, setEtapeChargement] = useState(false);
  const [etapeErreur, setEtapeErreur] = useState('');
  const demandeEtape = useRef(0);
  const [samOuvert, setSamOuvert] = useState(false);
  const [samListe, setSamListe] = useState(null);
  const [samChargement, setSamChargement] = useState(false);
  const [samErreur, setSamErreur] = useState('');
  const demandeSam = useRef(0);
  const [pamsRetardOuverts, setPamsRetardOuverts] = useState(false);
  const [pamsBaisseOuverts, setPamsBaisseOuverts] = useState(false);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) return;
        const res = await axios.get(`${API_BASE_URL}/api/direction/point`, {
          headers: { 'x-auth-token': token },
        });
        if (!ignore) setPoint(res.data);
      } catch (err) {
        if (!ignore) setErreur('Le point du matin n’a pas pu être chargé.');
      }
    };
    load();
    return () => { ignore = true; };
  }, []);

  const choisirHier = async (type) => {
    if (hierOuvert === type) {
      setHierOuvert('');
      setHierListe(null);
      setHierErreur('');
      setHierChargement(false);
      return;
    }
    setHierOuvert(type);
    setHierListe(null);
    setHierChargement(true);
    setHierErreur('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/direction/hier/${type}`, {
        headers: { 'x-auth-token': token },
      });
      setHierListe(res.data);
    } catch (err) {
      setHierErreur(err.response?.data?.msg || 'Les dossiers d’hier n’ont pas pu être chargés.');
    } finally {
      setHierChargement(false);
    }
  };

  const choisirRetard = async (etape) => {
    if (retardOuvert === etape) {
      demandeRetard.current += 1;
      setRetardOuvert('');
      setRetardListe(null);
      setRetardErreur('');
      setRetardChargement(false);
      return;
    }
    const ticket = demandeRetard.current + 1;
    demandeRetard.current = ticket;
    setRetardOuvert(etape);
    setRetardListe(null);
    setRetardChargement(true);
    setRetardErreur('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/direction/retard/${etape}`, {
        headers: { 'x-auth-token': token },
      });
      if (demandeRetard.current !== ticket) return;
      setRetardListe(res.data);
    } catch (err) {
      if (demandeRetard.current !== ticket) return;
      setRetardErreur(err.response?.data?.msg || 'Les dossiers en attente n’ont pas pu être chargés.');
    } finally {
      if (demandeRetard.current === ticket) setRetardChargement(false);
    }
  };

  const choisirPam = async (id, origine) => {
    if (pamOuvert === id) {
      demandePam.current += 1;
      setPamOuvert('');
      setPamOrigine('');
      setPamListe(null);
      setPamErreur('');
      setPamChargement(false);
      return;
    }
    const ticket = demandePam.current + 1;
    demandePam.current = ticket;
    setPamOuvert(id);
    setPamOrigine(origine);
    setPamListe(null);
    setPamChargement(true);
    setPamErreur('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/direction/pam/${id}`, {
        headers: { 'x-auth-token': token },
      });
      if (demandePam.current !== ticket) return;
      setPamListe(res.data);
    } catch (err) {
      if (demandePam.current !== ticket) return;
      setPamErreur(err.response?.data?.msg || 'Les dossiers de ce PAM n’ont pas pu être chargés.');
    } finally {
      if (demandePam.current === ticket) setPamChargement(false);
    }
  };

  const choisirEtapeDelai = async (id) => {
    if (etapeDelai === id) {
      demandeEtape.current += 1;
      setEtapeDelai('');
      setEtapeListe(null);
      setEtapeErreur('');
      setEtapeChargement(false);
      return;
    }
    const ticket = demandeEtape.current + 1;
    demandeEtape.current = ticket;
    setEtapeDelai(id);
    setEtapeListe(null);
    setEtapeChargement(true);
    setEtapeErreur('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/direction/etape/${id}`, {
        headers: { 'x-auth-token': token },
      });
      if (demandeEtape.current !== ticket) return;
      setEtapeListe(res.data);
    } catch (err) {
      if (demandeEtape.current !== ticket) return;
      setEtapeErreur(err.response?.data?.msg || 'Les dossiers de cette étape n’ont pas pu être chargés.');
    } finally {
      if (demandeEtape.current === ticket) setEtapeChargement(false);
    }
  };

  const choisirSam = async (id) => {
    if (samOuvert) {
      demandeSam.current += 1;
      setSamOuvert(false);
      setSamListe(null);
      setSamErreur('');
      setSamChargement(false);
      return;
    }
    const ticket = demandeSam.current + 1;
    demandeSam.current = ticket;
    setSamOuvert(true);
    setSamListe(null);
    setSamChargement(true);
    setSamErreur('');
    try {
      const token = localStorage.getItem('token');
      const res = await axios.get(`${API_BASE_URL}/api/direction/sam/${id}`, {
        headers: { 'x-auth-token': token },
      });
      if (demandeSam.current !== ticket) return;
      setSamListe(res.data);
    } catch (err) {
      if (demandeSam.current !== ticket) return;
      setSamErreur(err.response?.data?.msg || 'Les dossiers de ce SAM n’ont pas pu être chargés.');
    } finally {
      if (demandeSam.current === ticket) setSamChargement(false);
    }
  };

  const reseau = point?.reseau || {};
  const cible = Number.isInteger(reseau.objectif);
  const sam = point?.sam;
  const retards = point?.retards || {};
  const pamsRetard = Array.isArray(point?.pamsRetard) ? point.pamsRetard : null;
  const pamsBaisse = Array.isArray(point?.pamsBaisse) ? point.pamsBaisse : null;
  const fenetreEgale = reseau.dateEgale;
  const equipesVides = point?.equipesVides || { total: 0, lignes: [] };
  const moughataasVides = point?.moughataasVides || { total: 0, vides: 0, lignes: [] };
  const wilayas = point?.wilayas || { total: 0, premiere: null, lignes: [] };
  const pamsActifs = point?.pamsActifs || { total: 0, premiere: null, lignes: [] };
  const equipesActives = point?.equipesActives || { total: 0, premiere: null, lignes: [] };
  const production = point?.production || {};
  const renvois = point?.renvois || { renvoyes: 0, taux: null, total: 0, pams: [] };
  const alertesMatin = point?.alertes || { total: 0, comptes: 0, pams: [] };
  const delai = point?.delai || { creation: {}, etapes: [] };
  const entonnoir = point?.entonnoir;
  const hierCartes = [
    { id: 'enroles', label: 'Enrôlés', vide: 'Aucun enrôlement hier.' },
    { id: 'crees', label: 'Créés', vide: 'Aucune création hier.' },
    { id: 'livres', label: 'Livrés', vide: 'Aucune livraison hier.' },
  ];

  const critiques = point
    ? [point.blocages, pamsRetard ? pamsRetard.length : 0, alertesMatin.total].filter((n) => n > 0).length
    : 0;

  return (
    <section className="morning">
      <div className="morning-head">
        <div className="morning-head-title">
          <span className="morning-head-icon"><FontAwesomeIcon icon={faCalendarDay} /></span>
          <div>
            <h2>Point du matin</h2>
            <p>
              {reseau.label ? `${reseau.label} · ` : ''}
              {reseau.indicateur ? `objectifs en marchands ${reseau.indicateur.toLowerCase()}` : 'pilotage quotidien du réseau'}
            </p>
          </div>
        </div>
        <button type="button" className="morning-open" onClick={onOpen}>
          Ouvrir la direction <FontAwesomeIcon icon={faArrowRight} />
        </button>
      </div>
      {erreur && <p className="delay-empty">{erreur}</p>}
      {!point && !erreur && <div className="dash-skeleton is-short" />}

      {point && (
        <div className="morning-top">
          <section className="morning-section">
            <SectionHead icone={faChartColumn} titre="Production du mois" sous="Volumes cumulés depuis le 1er" />
            <div className="prod-grid">
              {[
                ['enroles', 'Enrôlés', '#0063A8'],
                ['validesTerrain', 'Validés terrain', '#F36B21'],
                ['crees', 'Créés', '#16A34A'],
                ['livres', 'Livrés', '#7C3AED'],
              ].map(([id, label, couleur]) => (
                <button key={id} type="button" className="prod-item" onClick={onOpen} style={{ '--accent': couleur }}>
                  <span>{label}</span>
                  <strong>{nombrePoint(production[id])}</strong>
                </button>
              ))}
            </div>
            {entonnoir && <Entonnoir entonnoir={entonnoir} />}
          </section>

          <section className="morning-section">
            <SectionHead icone={faBullseye} titre="Objectifs réseau" sous="Réalisé, cible et rythme" />
            <div className="goal-grid">
              <ObjectifCarte
                titre="Mois"
                periode={reseau.label}
                realise={reseau.realise}
                objectif={cible ? reseau.objectif : null}
                statut={reseau.statut}
                indicateur={reseau.indicateur}
                onOpen={onOpen}
              >
                <DateEgaleReseau dateEgale={reseau.dateEgale} />
              </ObjectifCarte>
              {reseau.semestre && (
                <ObjectifCarte
                  titre="6 mois"
                  periode={reseau.semestre.label}
                  realise={reseau.semestre.realise}
                  objectif={reseau.semestre.objectif}
                  statut={reseau.semestre.statut}
                  onOpen={onOpen}
                />
              )}
              {reseau.annee && (
                <ObjectifCarte
                  titre="Année"
                  periode={reseau.annee.label}
                  realise={reseau.annee.realise}
                  objectif={reseau.annee.objectif}
                  statut={reseau.annee.statut}
                  onOpen={onOpen}
                />
              )}
            </div>
          </section>
        </div>
      )}

      {point && (
        <section className={`morning-section is-alerts${critiques ? ' has-critical' : ''}`}>
          <SectionHead
            icone={faTriangleExclamation}
            titre="Anomalies et retards"
            sous="Situations qui demandent une intervention"
            badge={critiques ? `${critiques} critique${critiques > 1 ? 's' : ''}` : 'Aucune alerte critique'}
            badgeTon={critiques ? 'bad' : 'good'}
          />
          <div className="alert-grid">
            <AlerteTuile
              icone={faHourglassEnd}
              label="Dossiers + de 24 h"
              valeur={point.blocages}
              detail={RETARDS_MATIN.filter((e) => retards[e.id]).map((e) => `${e.label} ${nombrePoint(retards[e.id])}`).join(' · ') || 'Aucun blocage'}
              niveau="critical"
              onClick={onOpen}
            />
            <AlerteTuile
              icone={faArrowTrendDown}
              label="PAM en retard"
              valeur={pamsRetard ? pamsRetard.length : '—'}
              detail={pamsRetard ? 'sur l’objectif du mois' : 'Aucun objectif fixé'}
              niveau="critical"
              actif={pamsRetardOuverts}
              onClick={() => setPamsRetardOuverts((ouvert) => !ouvert)}
            />
            <AlerteTuile
              icone={faShieldHalved}
              label="Alertes anti-fraude"
              valeur={alertesMatin.total}
              detail="ouvertes"
              niveau="critical"
              actif={alertesOuvertes}
              onClick={() => setAlertesOuvertes((ouvert) => !ouvert)}
            />
            <AlerteTuile
              icone={faRotateLeft}
              label="Dossiers renvoyés"
              valeur={renvois.renvoyes}
              detail={renvois.taux === null || renvois.taux === undefined ? 'ce mois' : `${nombrePoint(renvois.taux)} % des enrôlés`}
              niveau={renvois.taux >= 20 ? 'critical' : 'warn'}
              actif={renvoisOuverts}
              onClick={() => setRenvoisOuverts((ouvert) => !ouvert)}
            />
            <AlerteTuile
              icone={faPeopleGroup}
              label="Équipes sans enrôlement"
              valeur={point.equipes}
              detail="ce mois"
              niveau="warn"
              actif={equipesOuvertes}
              onClick={() => setEquipesOuvertes((ouvert) => !ouvert)}
            />
            <AlerteTuile
              icone={faMapLocationDot}
              label="Moughataas sans enrôlement"
              valeur={point.moughataas}
              detail="ce mois"
              niveau="warn"
              actif={moughataasOuvertes}
              onClick={() => setMoughataasOuvertes((ouvert) => !ouvert)}
            />
            {pamsBaisse && (
              <AlerteTuile
                icone={faArrowTrendDown}
                label="PAM en baisse"
                valeur={pamsBaisse.length}
                detail={fenetreEgale ? `à date égale · ${fenetreEgale.actuel}` : 'à date égale'}
                niveau="warn"
                actif={pamsBaisseOuverts}
                onClick={() => setPamsBaisseOuverts((ouvert) => !ouvert)}
              />
            )}
          </div>

          <div className="morning-steps-wrap">
            <span className="morning-steps-label">Dossiers bloqués + de 24 h, par étape</span>
            <div className="morning-steps" role="group" aria-label="Dossiers en attente par étape">
              {RETARDS_MATIN.map((etape) => (
                <button
                  key={etape.id}
                  type="button"
                  className={`${retardOuvert === etape.id ? 'is-active' : ''}${retards[etape.id] ? ' is-late' : ''}`}
                  aria-pressed={retardOuvert === etape.id}
                  title={etape.titre}
                  onClick={() => choisirRetard(etape.id)}
                >
                  <span>{etape.label}</span>
                  <strong>{nombrePoint(retards[etape.id])}</strong>
                </button>
              ))}
            </div>
          </div>

          {retardOuvert && (
            <div className="morning-block">
              <h3 className="morning-hier">
                {(retardListe && retardListe.label) || RETARDS_MATIN.find((etape) => etape.id === retardOuvert)?.titre}
              </h3>
              {retardChargement && <p className="delay-empty">Chargement…</p>}
              {retardErreur && <p className="delay-empty">{retardErreur}</p>}
              {retardListe && retardListe.total === 0 && (
                <p className="delay-empty">Aucun dossier en attente depuis plus de 24 heures à cette étape.</p>
              )}
              {retardListe && retardListe.total > (retardListe.dossiers || []).length && (
                <p className="delay-empty">
                  {nombrePoint(retardListe.dossiers.length)} dossiers les plus en retard, sur {nombrePoint(retardListe.total)}.
                </p>
              )}
              {retardListe && (retardListe.dossiers || []).length > 0 && (
                <ul className="delay-list">
                  {retardListe.dossiers.map((dossier) => (
                    <li key={dossier.id}>
                      <button type="button" disabled={!peutOuvrir} onClick={() => peutOuvrir && onDossier(dossier.id)}>
                        <strong>{dossier.nom}</strong>
                        <span>
                          {dossier.lieu || 'Lieu non renseigné'}
                          {dossier.pam ? ` · ${dossier.pam}` : ''}
                        </span>
                        <em>depuis {nombrePoint(dossier.heures)} h</em>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {pamsRetard && pamsRetardOuverts && (
            <section className="morning-block">
              <h3 className="morning-hier">
                PAM en retard
                {reseau.label ? ` · ${reseau.label}` : ''}
                {reseau.indicateur ? ` · ${reseau.indicateur}` : ''}
              </h3>
              {pamsRetard.length === 0 ? (
                <p className="delay-empty">Aucun PAM en retard ce mois.</p>
              ) : (
                <ul className="morning-pam-list">
                  {pamsRetard.map((pam) => (
                    <li key={pam.id}>
                      <button
                        type="button"
                        className={pamOuvert === pam.id && pamOrigine === 'retard' ? 'is-active' : ''}
                        aria-pressed={pamOuvert === pam.id && pamOrigine === 'retard'}
                        onClick={() => choisirPam(pam.id, 'retard')}
                      >
                        <strong>{pam.nom}</strong>
                        <span>{nombrePoint(pam.realise)} / {nombrePoint(pam.objectif)}</span>
                        <span className="pam-progress">
                          <i style={{ width: `${pam.objectif ? Math.min(100, (pam.realise / pam.objectif) * 100) : 0}%` }} />
                        </span>
                        <em className="is-down">écart {nombrePoint(pam.reste)}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {pamOuvert && pamOrigine === 'retard' && (
                <DetailPam
                  chargement={pamChargement}
                  erreur={pamErreur}
                  liste={pamListe}
                  peutOuvrir={peutOuvrir}
                  onDossier={onDossier}
                />
              )}
            </section>
          )}

          {pamsBaisse && pamsBaisseOuverts && (
            <section className="morning-block">
              <h3 className="morning-hier">
                PAM en baisse à date égale
                {fenetreEgale ? ` · ${fenetreEgale.actuel} / ${fenetreEgale.precedent}` : ''}
              </h3>
              {pamsBaisse.length === 0 ? (
                <p className="delay-empty">Aucun PAM en baisse à date égale.</p>
              ) : (
                <ul className="morning-pam-list">
                  {pamsBaisse.map((pam) => (
                    <li key={pam.id}>
                      <button
                        type="button"
                        className={pamOuvert === pam.id && pamOrigine === 'baisse' ? 'is-active' : ''}
                        aria-pressed={pamOuvert === pam.id && pamOrigine === 'baisse'}
                        onClick={() => choisirPam(pam.id, 'baisse')}
                      >
                        <strong>{pam.nom}</strong>
                        <span>{nombrePoint(pam.realise)} au {fenetreEgale ? fenetreEgale.actuel : 'ce mois'}</span>
                        <span>{nombrePoint(pam.avant)} au {fenetreEgale ? fenetreEgale.precedent : 'mois d’avant'}</span>
                        <em className="is-down">−{nombrePoint(Math.abs(pam.ecart))}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {pamOuvert && pamOrigine === 'baisse' && (
                <DetailPam
                  chargement={pamChargement}
                  erreur={pamErreur}
                  liste={pamListe}
                  peutOuvrir={peutOuvrir}
                  onDossier={onDossier}
                />
              )}
            </section>
          )}

          {renvoisOuverts && (
            <section className="morning-block">
              <h3 className="morning-hier">Renvoyés</h3>
              {renvois.total === 0 ? (
                <p className="delay-empty">Aucun renvoi ce mois.</p>
              ) : (
                <>
                  {renvois.total > (renvois.pams || []).length && (
                    <p className="delay-empty">
                      {nombrePoint(renvois.pams.length)} PAM, sur {nombrePoint(renvois.total)}.
                    </p>
                  )}
                  <ul className="morning-pam-list">
                    {(renvois.pams || []).map((pam) => (
                      <li key={pam.id}>
                        <button
                          type="button"
                          className={pamOuvert === pam.id && pamOrigine === 'renvoi' ? 'is-active' : ''}
                          aria-pressed={pamOuvert === pam.id && pamOrigine === 'renvoi'}
                          onClick={() => choisirPam(pam.id, 'renvoi')}
                        >
                          <strong>{pam.nom}</strong>
                          <span>{nombrePoint(pam.renvoyes)} / {nombrePoint(pam.enroles)}</span>
                          <em className={pam.taux >= 20 ? 'is-down' : ''}>{pam.taux === null ? '—' : `${nombrePoint(pam.taux)} %`}</em>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {pamOuvert && pamOrigine === 'renvoi' && (
                <DetailPam
                  chargement={pamChargement}
                  erreur={pamErreur}
                  liste={pamListe}
                  peutOuvrir={peutOuvrir}
                  onDossier={onDossier}
                />
              )}
            </section>
          )}

          {alertesOuvertes && (
            <section className="morning-block">
              <h3 className="morning-hier">Anti-fraude</h3>
              {alertesMatin.total === 0 ? (
                <p className="delay-empty">Aucune alerte anti-fraude ouverte.</p>
              ) : (
                <>
                  {alertesMatin.comptes > (alertesMatin.pams || []).length && (
                    <p className="delay-empty">
                      {nombrePoint(alertesMatin.pams.length)} PAM, sur {nombrePoint(alertesMatin.comptes)}.
                    </p>
                  )}
                  <ul className="morning-quiet">
                    {(alertesMatin.pams || []).map((pam) => (
                      <li key={pam.id}>
                        <strong>{pam.nom}</strong>
                        <em>{nombrePoint(pam.alertes)} alerte{pam.alertes > 1 ? 's' : ''} ouverte{pam.alertes > 1 ? 's' : ''}</em>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {equipesOuvertes && (
            <section className="morning-block">
              <h3 className="morning-hier">Équipes sans enrôlement</h3>
              {equipesVides.total === 0 ? (
                <p className="delay-empty">Aucune équipe active sans enrôlement ce mois.</p>
              ) : (
                <>
                  {equipesVides.total > (equipesVides.lignes || []).length && (
                    <p className="delay-empty">
                      {nombrePoint(equipesVides.lignes.length)} équipes, sur {nombrePoint(equipesVides.total)}.
                    </p>
                  )}
                  <ul className="morning-quiet">
                    {(equipesVides.lignes || []).map((equipe) => (
                      <li key={equipe.id}>
                        <strong>{equipe.equipe}</strong>
                        <span>{equipe.commune || 'Commune non renseignée'}</span>
                        <em>{equipe.sam} · {equipe.pam}</em>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {moughataasOuvertes && (
            <section className="morning-block">
              <h3 className="morning-hier">Moughataas sans enrôlement</h3>
              {moughataasVides.total === 0 ? (
                <p className="delay-empty">Le référentiel géographique ne contient aucune moughataa.</p>
              ) : moughataasVides.vides === 0 ? (
                <p className="delay-empty">Chaque moughataa a au moins un enrôlement ce mois.</p>
              ) : (
                <>
                  {moughataasVides.vides > (moughataasVides.lignes || []).length && (
                    <p className="delay-empty">
                      {nombrePoint(moughataasVides.lignes.length)} moughataas, sur {nombrePoint(moughataasVides.vides)}.
                    </p>
                  )}
                  <ul className="morning-quiet">
                    {(moughataasVides.lignes || []).map((ligne) => (
                      <li key={`${ligne.wilaya}-${ligne.moughataa}`}>
                        <strong>{ligne.moughataa}</strong>
                        <span>{ligne.wilaya}</span>
                        <em>{ligne.pam || 'Aucun PAM'}</em>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </section>
      )}

      {point && (
        <section className="morning-section">
          <SectionHead icone={faTrophy} titre="Classements du mois" sous="Les plus actifs en tête, les délais à surveiller à droite" />
          <div className="rank-grid">
            <Classement
              titre="PAM"
              icone={faSitemap}
              data={pamsActifs}
              ouvert={pamsActifsOuverts}
              onToggle={() => setPamsActifsOuverts((ouvert) => !ouvert)}
            />
            <Classement
              titre="Équipes"
              icone={faPeopleGroup}
              data={equipesActives}
              ouvert={equipesActivesOuvertes}
              onToggle={() => setEquipesActivesOuvertes((ouvert) => !ouvert)}
            />
            <Classement
              titre="Wilayas"
              icone={faMapLocationDot}
              data={wilayas}
              ouvert={wilayasOuvertes}
              onToggle={() => setWilayasOuvertes((ouvert) => !ouvert)}
            />
            <section className="rank-card is-speed">
              <header>
                <span className="rank-icon"><FontAwesomeIcon icon={faStopwatch} /></span>
                <div>
                  <h4>Délais</h4>
                  <p>{delai.label || 'Ce mois'}</p>
                </div>
              </header>
              <button
                type="button"
                className={`speed-item${delaiOuvert ? ' is-active' : ''}`}
                aria-pressed={delaiOuvert}
                onClick={() => {
                  setDelaiOuvert((ouvert) => !ouvert);
                  demandeEtape.current += 1;
                  setEtapeDelai('');
                  setEtapeListe(null);
                  setEtapeErreur('');
                  setEtapeChargement(false);
                }}
              >
                <span>Délai moyen de création</span>
                <strong>{delai.creation && Number.isFinite(delai.creation.jours) ? `${nombrePoint(delai.creation.jours)} j` : '—'}</strong>
                <em>{nombrePoint(delai.creation && delai.creation.dossiers)} dossiers · détail par étape</em>
              </button>
              <button
                type="button"
                className={`speed-item is-warn${samOuvert ? ' is-active' : ''}`}
                aria-pressed={samOuvert}
                onClick={() => (sam && sam.id ? choisirSam(sam.id) : onOpen())}
              >
                <span>SAM le plus lent</span>
                <strong>{sam ? `${nombrePoint(sam.jours)} j` : '—'}</strong>
                <em>{sam ? `${sam.nom}${sam.pam ? ` · ${sam.pam}` : ''}` : 'Aucune validation ce mois'}</em>
              </button>
            </section>
          </div>

          {delaiOuvert && (
            <section className="morning-block">
              <h3 className="morning-hier">Délai par étape{delai.label ? ` · ${delai.label}` : ''}</h3>
              <div className="morning-steps">
                {(delai.etapes || []).map((etape) => (
                  <button
                    key={etape.id}
                    type="button"
                    className={etapeDelai === etape.id ? 'is-active' : ''}
                    aria-pressed={etapeDelai === etape.id}
                    onClick={() => choisirEtapeDelai(etape.id)}
                  >
                    <span>{etape.label}</span>
                    <strong>{Number.isFinite(etape.jours) ? `${nombrePoint(etape.jours)} j` : '—'}</strong>
                  </button>
                ))}
              </div>
              {etapeDelai && (
                <div className="morning-hier-list">
                  <h3 className="morning-hier">{(etapeListe && etapeListe.label) || (delai.etapes || []).find((etape) => etape.id === etapeDelai)?.label}</h3>
                  {etapeChargement && <p className="delay-empty">Chargement…</p>}
                  {etapeErreur && <p className="delay-empty">{etapeErreur}</p>}
                  {etapeListe && (
                    <DossiersJours
                      total={etapeListe.total || 0}
                      dossiers={etapeListe.dossiers || []}
                      vide="Aucun dossier créé ce mois n’a franchi cette étape."
                      peutOuvrir={peutOuvrir}
                      onDossier={onDossier}
                    />
                  )}
                </div>
              )}
            </section>
          )}

          {samOuvert && (
            <section className="morning-block">
              <h3 className="morning-hier">
                {samListe ? samListe.nom : (sam ? sam.nom : 'SAM')}
                {(samListe ? samListe.pam : sam?.pam) ? ` · ${samListe ? samListe.pam : sam.pam}` : ''}
              </h3>
              {samChargement && <p className="delay-empty">Chargement…</p>}
              {samErreur && <p className="delay-empty">{samErreur}</p>}
              {samListe && (
                <>
                  <h3 className="morning-hier">Validés{samListe.mois ? ` · ${samListe.mois}` : ''}</h3>
                  <DossiersJours
                    total={samListe.valides?.total || 0}
                    dossiers={samListe.valides?.dossiers || []}
                    vide="Aucune validation SAM sur un compte créé ce mois-ci."
                    peutOuvrir={peutOuvrir}
                    onDossier={onDossier}
                  />
                  <h3 className="morning-hier">En attente</h3>
                  <DossiersAttente
                    total={samListe.retards?.total || 0}
                    dossiers={samListe.retards?.dossiers || []}
                    vide="Aucun dossier en attente depuis plus de 24 heures."
                    peutOuvrir={peutOuvrir}
                    onDossier={onDossier}
                  />
                </>
              )}
            </section>
          )}
        </section>
      )}

      {point?.hier && (
        <section className="morning-section">
          <SectionHead icone={faCalendarDay} titre={`Hier · ${point.hier.label}`} sous="Comparé à l’avant-veille" />
          <div className="hier-grid">
            {hierCartes.map((carte) => (
              <button
                key={carte.id}
                type="button"
                className={`hier-item${hierOuvert === carte.id ? ' is-active' : ''}`}
                aria-pressed={hierOuvert === carte.id}
                onClick={() => choisirHier(carte.id)}
              >
                <span>{carte.label}</span>
                <strong>{nombrePoint(point.hier[carte.id])}</strong>
                <EcartHier hier={point.hier} cle={carte.id} />
              </button>
            ))}
          </div>
          {hierOuvert && (
            <div className="morning-block">
              {hierChargement && <p className="delay-empty">Chargement…</p>}
              {hierErreur && <p className="delay-empty">{hierErreur}</p>}
              {hierListe && hierListe.total === 0 && (
                <p className="delay-empty">{hierCartes.find((carte) => carte.id === hierOuvert)?.vide || 'Aucun dossier hier.'}</p>
              )}
              {hierListe && hierListe.total > (hierListe.dossiers || []).length && (
                <p className="delay-empty">
                  {nombrePoint(hierListe.dossiers.length)} dossiers, sur {nombrePoint(hierListe.total)}.
                </p>
              )}
              {hierListe && (hierListe.dossiers || []).length > 0 && (
                <ul className="delay-list">
                  {hierListe.dossiers.map((dossier) => (
                    <li key={dossier.id}>
                      <button type="button" disabled={!peutOuvrir} onClick={() => peutOuvrir && onDossier(dossier.id)}>
                        <strong>{dossier.nom}</strong>
                        <span>{dossier.lieu || 'Lieu non renseigné'}</span>
                        <em>{dossier.equipe || 'Aucune équipe'}</em>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>
      )}
    </section>
  );
}

const ETAPE_COURTE = {
  sam: 'SAM',
  cam: 'CAM',
  pam: 'PAM',
  cps: 'CPS',
  livraison: 'Livraison',
};

function DossiersAttente({ total, dossiers, vide, peutOuvrir, onDossier, avecEtape }) {
  const liste = dossiers || [];
  if (total === 0) return <p className="delay-empty">{vide}</p>;
  return (
    <>
      {total > liste.length && (
        <p className="delay-empty">
          {nombrePoint(liste.length)} dossiers les plus en retard, sur {nombrePoint(total)}.
        </p>
      )}
      <ul className="delay-list">
        {liste.map((dossier) => (
          <li key={dossier.id}>
            <button type="button" disabled={!peutOuvrir} onClick={() => peutOuvrir && onDossier(dossier.id)}>
              <strong>{dossier.nom}</strong>
              <span>
                {dossier.lieu || 'Lieu non renseigné'}
                {avecEtape && dossier.etape ? ` · ${ETAPE_COURTE[dossier.etape] || dossier.etape}` : ''}
              </span>
              <em>depuis {nombrePoint(dossier.heures)} h</em>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function DossiersJours({ total, dossiers, vide, peutOuvrir, onDossier }) {
  const liste = dossiers || [];
  if (total === 0) return <p className="delay-empty">{vide}</p>;
  return (
    <>
      {total > liste.length && (
        <p className="delay-empty">
          {nombrePoint(liste.length)} dossiers, sur {nombrePoint(total)}.
        </p>
      )}
      <ul className="delay-list">
        {liste.map((dossier) => (
          <li key={dossier.id}>
            <button type="button" disabled={!peutOuvrir} onClick={() => peutOuvrir && onDossier(dossier.id)}>
              <strong>{dossier.nom}</strong>
              <span>{dossier.lieu || 'Lieu non renseigné'}</span>
              <em>{nombrePoint(dossier.jours)} j</em>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function SectionHead({ icone, titre, sous, badge, badgeTon }) {
  return (
    <header className="section-head">
      <span className="section-head-icon"><FontAwesomeIcon icon={icone} /></span>
      <div>
        <h3>{titre}</h3>
        {sous && <p>{sous}</p>}
      </div>
      {badge && <span className={`section-badge is-${badgeTon || 'neutral'}`}>{badge}</span>}
    </header>
  );
}

function Entonnoir({ entonnoir }) {
  const base = Math.max(1, entonnoir.enroles || 0);
  const etapes = [{ label: 'Enrôlés', passes: entonnoir.enroles || 0, part: null }, ...(entonnoir.etapes || [])];
  return (
    <div className="funnel">
      <span className="funnel-title">Parcours des dossiers du mois</span>
      <ol>
        {etapes.map((etape) => (
          <li key={etape.label}>
            <span className="funnel-label">{etape.label}</span>
            <span className="funnel-bar"><i style={{ width: `${Math.min(100, (etape.passes / base) * 100)}%` }} /></span>
            <strong>{nombrePoint(etape.passes)}</strong>
            <em>{etape.part === null || etape.part === undefined ? '' : `${nombrePoint(etape.part)} % ${etape.detail || ''}`}</em>
          </li>
        ))}
      </ol>
      {entonnoir.ecart && <p className="funnel-note">{entonnoir.ecart}</p>}
    </div>
  );
}

function DetailPam({ chargement, erreur, liste, peutOuvrir, onDossier }) {
  return (
    <div className="morning-hier-list">
      {chargement && <p className="delay-empty">Chargement…</p>}
      {erreur && <p className="delay-empty">{erreur}</p>}
      {liste && (
        <>
          <h3 className="morning-hier">En attente</h3>
          <DossiersAttente
            total={liste.retards?.total || 0}
            dossiers={liste.retards?.dossiers || []}
            vide="Aucun dossier en attente depuis plus de 24 heures."
            peutOuvrir={peutOuvrir}
            onDossier={onDossier}
            avecEtape
          />
          <h3 className="morning-hier">Créations les plus lentes</h3>
          <DossiersJours
            total={liste.lentes?.total || 0}
            dossiers={liste.lentes?.dossiers || []}
            vide="Aucune création ce mois-ci."
            peutOuvrir={peutOuvrir}
            onDossier={onDossier}
          />
        </>
      )}
    </div>
  );
}

function DateEgaleReseau({ dateEgale }) {
  if (!dateEgale) return null;
  const ecart = dateEgale.ecart || 0;
  const classe = ecart > 0 ? 'is-up' : ecart < 0 ? 'is-down' : '';
  const signe = ecart > 0 ? '+' : ecart < 0 ? '−' : '';
  return (
    <em className="date-egale">
      {nombrePoint(dateEgale.realise)} au {dateEgale.actuel}
      {' · '}
      {nombrePoint(dateEgale.avant)} au {dateEgale.precedent}
      {' · '}
      <span className={classe}>{signe}{nombrePoint(Math.abs(ecart))}</span>
    </em>
  );
}

function EcartHier({ hier, cle }) {
  const avant = hier.avant ? hier.avant[cle] : null;
  const ecart = hier.ecart ? hier.ecart[cle] : null;
  if (avant === null || avant === undefined || ecart === null || ecart === undefined) return <em>hier</em>;
  const classe = ecart > 0 ? 'is-up' : ecart < 0 ? 'is-down' : '';
  const signe = ecart > 0 ? '+' : ecart < 0 ? '−' : '';
  return (
    <em>
      {nombrePoint(avant)} l’avant-veille
      {' · '}
      <span className={classe}>{signe}{nombrePoint(Math.abs(ecart))}</span>
    </em>
  );
}

function Who({ people }) {
  const list = Array.isArray(people) ? people.filter((person) => person && person.nom) : [];
  if (!list.length) return <span className="delay-who">Personne non renseignée</span>;
  return (
    <span className="delay-who">
      {list.map((person) => (
        <span key={`${person.nom}-${person.telephone}`}>
          {person.nom}
          {' · '}
          {person.telephone ? formatMsisdn(person.telephone) : 'numéro non renseigné'}
        </span>
      ))}
    </span>
  );
}

function duree(heures) {
  const h = Math.max(0, Number(heures) || 0);
  if (h < 48) return `${h} h`;
  const jours = Math.floor(h / 24);
  const reste = h % 24;
  return reste ? `${jours} j ${reste} h` : `${jours} j`;
}

function DelayAlerts({ alertes, onOpen, onFinale }) {
  const terrain = alertes.terrain || [];
  const finale = alertes.finale || [];
  const retardFinale = finale.filter((item) => item.retard);
  const seuil = alertes.seuilHeures || 24;

  return (
    <div className="delay-alerts">
      <section className="card delay-card">
        <div className="card-header">
          <h3>Alertes de délai</h3>
        </div>
        <div className="card-body">
          <p className="delay-intro">
            Un dossier qui reste plus de {seuil} h à la même étape est signalé ici, avec le nom et le téléphone de la personne qui doit valider.
          </p>
          {terrain.length === 0 ? (
            <p className="delay-empty">Aucun dossier terrain en retard.</p>
          ) : (
            <ul className="delay-list">
              {terrain.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => onOpen(item.id)}>
                    <strong>{item.nom}</strong>
                    <span>En attente du {item.niveauLabel}</span>
                    <Who people={item.intervenants} />
                    <em>depuis {duree(item.heures)}</em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className="card delay-card">
        <div className="card-header delay-card-head">
          <h3>Rappel : créer le marchand</h3>
          {finale.length > 0 && canSee('validation') && (
            <button type="button" className="btn btn-primary" onClick={onFinale}>
              Validation finale
            </button>
          )}
        </div>
        <div className="card-body">
          <p className="delay-intro">
            Ces dossiers sont validés par le terrain. La validation finale, ici, crée le marchand.
            {retardFinale.length > 0 ? ` ${retardFinale.length} attendent depuis plus de ${seuil} h.` : ''}
          </p>
          {finale.length === 0 ? (
            <p className="delay-empty">Aucun dossier en attente de création.</p>
          ) : (
            <ul className="delay-list">
              {finale.map((item) => (
                <li key={item.id} className={item.retard ? 'is-late' : ''}>
                  <button type="button" onClick={() => onOpen(item.id)}>
                    <strong>{item.nom}</strong>
                    <span>Validation finale</span>
                    <Who people={item.intervenants} />
                    <em>{item.retard ? `en retard, depuis ${duree(item.heures)}` : `depuis ${duree(item.heures)}`}</em>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
