import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faStore, faUsers, faHourglassHalf, faSitemap, faCheckCircle, faBan, faEdit, faClock, faCheck } from '@fortawesome/free-solid-svg-icons';
import Sidebar from '../components/Sidebar';
import StatsCards from '../components/StatsCards';
import RecentActivityLogs from '../components/RecentActivityLogs'; // Import the new component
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
  const navigate = useNavigate();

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
              <Kpi titre="Marchands enrôlés" valeur={stats.totalMerchants || 0} couleur="#0063A8" icone={faStore} onClick={canSee('marchands') ? () => navigate('/merchants') : undefined} />
              <Kpi titre="Créés" valeur={stats.crees || 0} couleur="#16A34A" icone={faCheck} />
              <Kpi titre="En validation terrain" valeur={stats.enValidation || 0} couleur="#F36B21" icone={faClock} />
              <Kpi titre="Rejetés" valeur={(stats.aCorriger || 0) + (stats.rejeteDefinitif || 0)} couleur="#DC2626" icone={faBan} detail={`${stats.aCorriger || 0} à corriger · ${stats.rejeteDefinitif || 0} définitifs`} />
            </div>
            <section className="dash-analyse">
              <Repartition stats={stats} />
              <div className="dash-suite">
                <h2>Autres statuts</h2>
                <div className="stats-grid">
                  <StatsCards title="Validé par superviseur" value={stats.validationFinale || 0} icon={<FontAwesomeIcon icon={faHourglassHalf} />} onClick={canSee('validation') ? () => navigate('/merchants/pending-validation') : undefined} className={canSee('validation') ? 'clickable' : ''} />
                  <StatsCards title="Livré" value={stats.livré || 0} icon={<FontAwesomeIcon icon={faCheckCircle} />} />
                  <StatsCards title="À corriger" value={stats.aCorriger || 0} icon={<FontAwesomeIcon icon={faEdit} />} />
                  <StatsCards title="Rejeté définitivement" value={stats.rejeteDefinitif || 0} icon={<FontAwesomeIcon icon={faBan} />} />
                </div>
              </div>
            </section>
          </>
        )}

        {voirDashboard('dashboard-organisation') && (
          <section className="dash-bloc">
            <h2>Réseau</h2>
            <div className="stats-grid">
              <StatsCards title="PAM" value={stats?.pams || 0} icon={<FontAwesomeIcon icon={faSitemap} />} onClick={canSee('organisation') ? () => navigate('/organisation') : undefined} className={canSee('organisation') ? 'clickable' : ''} />
              <StatsCards title="SAM" value={stats?.sams || 0} icon={<FontAwesomeIcon icon={faSitemap} />} onClick={canSee('organisation') ? () => navigate('/organisation') : undefined} className={canSee('organisation') ? 'clickable' : ''} />
              <StatsCards title="CAM" value={stats?.cams || 0} icon={<FontAwesomeIcon icon={faSitemap} />} onClick={canSee('organisation') ? () => navigate('/organisation') : undefined} className={canSee('organisation') ? 'clickable' : ''} />
              <StatsCards title="Équipes" value={stats?.equipes || 0} icon={<FontAwesomeIcon icon={faUsers} />} onClick={canSee('organisation') ? () => navigate('/organisation') : undefined} className={canSee('organisation') ? 'clickable' : ''} />
            </div>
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

function Kpi({ titre, valeur, couleur, icone, detail, onClick }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} className="dash-kpi" onClick={onClick}>
      <span className="dash-kpi-icon" style={{ background: `${couleur}18`, color: couleur }}>
        <FontAwesomeIcon icon={icone} />
      </span>
      <span className="dash-kpi-label">{titre}</span>
      <strong>{new Intl.NumberFormat('fr-FR').format(valeur || 0)}</strong>
      {detail && <em>{detail}</em>}
    </Tag>
  );
}

function Repartition({ stats }) {
  const parts = [
    { label: 'Créés', value: stats.crees || 0, color: '#0063A8' },
    { label: 'Livrés', value: stats.livré || 0, color: '#16A34A' },
    { label: 'En validation terrain', value: stats.enValidation || 0, color: '#F36B21' },
    { label: 'Validé par superviseur', value: stats.validationFinale || 0, color: '#7C3AED' },
    { label: 'À corriger', value: stats.aCorriger || 0, color: '#DC2626' },
    { label: 'Rejeté définitivement', value: stats.rejeteDefinitif || 0, color: '#7F1D1D' },
  ];
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const principal = parts.reduce((best, part) => (part.value > best.value ? part : best), parts[0]);
  let cursor = 0;
  const stops = parts.filter((part) => part.value > 0).map((part) => {
    const start = (cursor / total) * 100;
    cursor += part.value;
    return `${part.color} ${start}% ${(cursor / total) * 100}%`;
  });
  return (
    <section className="dash-card">
      <h2>Répartition par statut</h2>
      {total === 0 ? (
        <p className="delay-empty">Aucun marchand pour le moment.</p>
      ) : (
        <div className="dash-donut-row">
          <div className="dash-donut" style={{ background: `conic-gradient(${stops.join(', ')})` }}>
            <div>
              <strong>{((principal.value / total) * 100).toFixed(1)}%</strong>
              <span>{principal.label}</span>
            </div>
          </div>
          <ul>
            {parts.map((part) => (
              <li key={part.label}>
                <i style={{ background: part.color }} />
                <span>{part.label}</span>
                <strong>{new Intl.NumberFormat('fr-FR').format(part.value)}</strong>
                <em>{((part.value / total) * 100).toFixed(1)}%</em>
              </li>
            ))}
          </ul>
        </div>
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

  return (
    <section className="morning">
      <div className="morning-head">
        <div>
          <h2>Point du matin</h2>
          <p>L’état du réseau ce mois-ci. Une carte s’ouvre pour voir le détail.</p>
        </div>
        <button type="button" className="morning-open" onClick={onOpen}>Ouvrir la direction</button>
      </div>
      {erreur && <p className="delay-empty">{erreur}</p>}
      {!point && !erreur && <p className="delay-empty">Chargement…</p>}
      {point && (
        <section className="morning-group">
          <h3 className="morning-label">Production du mois</h3>
          <div className="morning-grid is-production">
            {[
              ['enroles', 'Enrôlés'],
              ['validesTerrain', 'Validés terrain'],
              ['crees', 'Créés'],
              ['livres', 'Livrés'],
            ].map(([id, label]) => (
              <button key={id} type="button" onClick={onOpen}>
                <span>{label}</span>
                <strong>{nombrePoint(production[id])}</strong>
                <em>ce mois</em>
              </button>
            ))}
          </div>
          {entonnoir && (
            <p className="delay-empty">
              {(entonnoir.etapes || []).map((etape) => (
                `${etape.label} ${nombrePoint(etape.passes)}${etape.part === null || etape.part === undefined ? '' : ` · ${nombrePoint(etape.part)} % ${etape.detail}`}`
              )).join(' · ')}
              {entonnoir.ecart ? ` ${entonnoir.ecart}` : ''}
            </p>
          )}
        </section>
      )}
      {point && (
        <div className="morning-groups">
        <section className="morning-group">
        <h3 className="morning-label">Objectifs</h3>
        <div className="morning-grid is-goal">
          <button type="button" onClick={onOpen}>
            <span>Réseau{reseau.label ? ` · ${reseau.label}` : ''}</span>
            <strong>{cible ? `${nombrePoint(reseau.realise)} / ${nombrePoint(reseau.objectif)}` : nombrePoint(reseau.realise)}</strong>
            <em>{cible ? (RYTHME_POINT[reseau.statut] || '') : (reseau.indicateur || '')}</em>
            <DateEgaleReseau dateEgale={reseau.dateEgale} />
          </button>
          <HorizonMatin titre="6 mois" horizon={reseau.semestre} onOpen={onOpen} />
          <HorizonMatin titre="Année" horizon={reseau.annee} onOpen={onOpen} />
        </div>
        </section>
        <section className="morning-group">
        <h3 className="morning-label">Points de vigilance</h3>
        <div className="morning-grid is-warn">
          <button type="button" onClick={onOpen}>
            <span>En attente + de 24 h</span>
            <strong>{nombrePoint(point.blocages)}</strong>
            <em>dossiers</em>
          </button>
          <button
            type="button"
            className={delaiOuvert ? 'is-active' : ''}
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
            <span>Délai de création{delai.label ? ` · ${delai.label}` : ''}</span>
            <strong>{delai.creation && Number.isFinite(delai.creation.jours) ? `${nombrePoint(delai.creation.jours)} j` : '—'}</strong>
            <em>{nombrePoint(delai.creation && delai.creation.dossiers)} dossiers</em>
          </button>
          <button
            type="button"
            className={equipesOuvertes ? 'is-active' : ''}
            aria-pressed={equipesOuvertes}
            onClick={() => setEquipesOuvertes((ouvert) => !ouvert)}
          >
            <span>Équipes sans enrôlement</span>
            <strong>{nombrePoint(point.equipes)}</strong>
            <em>ce mois</em>
          </button>
          <button
            type="button"
            className={moughataasOuvertes ? 'is-active' : ''}
            aria-pressed={moughataasOuvertes}
            onClick={() => setMoughataasOuvertes((ouvert) => !ouvert)}
          >
            <span>Moughataas sans enrôlement</span>
            <strong>{nombrePoint(point.moughataas)}</strong>
            <em>ce mois</em>
          </button>
        </div>
        </section>
        <section className="morning-group">
        <h3 className="morning-label">Classements du mois</h3>
        <div className="morning-grid is-rank">
          <button
            type="button"
            className={wilayasOuvertes ? 'is-active' : ''}
            aria-pressed={wilayasOuvertes}
            onClick={() => setWilayasOuvertes((ouvert) => !ouvert)}
          >
            <span>Wilaya la plus active</span>
            <strong>{wilayas.premiere ? wilayas.premiere.nom : '—'}</strong>
            <em>{wilayas.premiere ? `${nombrePoint(wilayas.premiere.enroles)} enrôlés` : 'Aucune wilaya ce mois'}</em>
          </button>
          <button
            type="button"
            className={pamsActifsOuverts ? 'is-active' : ''}
            aria-pressed={pamsActifsOuverts}
            onClick={() => setPamsActifsOuverts((ouvert) => !ouvert)}
          >
            <span>PAM le plus actif</span>
            <strong>{pamsActifs.premiere ? pamsActifs.premiere.nom : '—'}</strong>
            <em>{pamsActifs.premiere ? `${nombrePoint(pamsActifs.premiere.enroles)} enrôlés` : 'Aucun PAM ce mois'}</em>
          </button>
          <button
            type="button"
            className={equipesActivesOuvertes ? 'is-active' : ''}
            aria-pressed={equipesActivesOuvertes}
            onClick={() => setEquipesActivesOuvertes((ouvert) => !ouvert)}
          >
            <span>Équipe la plus active</span>
            <strong>{equipesActives.premiere ? equipesActives.premiere.nom : '—'}</strong>
            <em>{equipesActives.premiere ? `${nombrePoint(equipesActives.premiere.enroles)} enrôlés` : 'Aucune équipe ce mois'}</em>
          </button>
        </div>
        </section>
        <section className="morning-group">
        <h3 className="morning-label">Qualité et risques</h3>
        <div className="morning-grid is-risk">
          <button
            type="button"
            className={samOuvert ? 'is-active' : ''}
            aria-pressed={samOuvert}
            onClick={() => (sam && sam.id ? choisirSam(sam.id) : onOpen())}
          >
            <span>SAM le plus lent</span>
            <strong>{sam ? `${nombrePoint(sam.jours)} j` : '—'}</strong>
            <em>{sam ? sam.nom : 'Aucune validation ce mois'}</em>
          </button>
          <button
            type="button"
            className={renvoisOuverts ? 'is-active' : ''}
            aria-pressed={renvoisOuverts}
            onClick={() => setRenvoisOuverts((ouvert) => !ouvert)}
          >
            <span>Renvoyés</span>
            <strong>{nombrePoint(renvois.renvoyes)}</strong>
            <em>
              {renvois.taux === null || renvois.taux === undefined ? '—' : (
                <span className={renvois.taux >= 20 ? 'is-down' : ''}>{nombrePoint(renvois.taux)} %</span>
              )}
            </em>
          </button>
          <button
            type="button"
            className={alertesOuvertes ? 'is-active' : ''}
            aria-pressed={alertesOuvertes}
            onClick={() => setAlertesOuvertes((ouvert) => !ouvert)}
          >
            <span>Anti-fraude</span>
            <strong>{nombrePoint(alertesMatin.total)}</strong>
            <em>alertes ouvertes</em>
          </button>
        </div>
        </section>
        </div>
      )}
      {point && renvoisOuverts && (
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
      {point && alertesOuvertes && (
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
      {point && delaiOuvert && (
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
      {pamsRetard && (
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
                    <em>écart {nombrePoint(pam.reste)}</em>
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
      {pamsBaisse && (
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
      {point && (
        <div className="morning-steps" role="group" aria-label="Dossiers en attente par étape">
          {RETARDS_MATIN.map((etape) => (
            <button
              key={etape.id}
              type="button"
              className={retardOuvert === etape.id ? 'is-active' : ''}
              aria-pressed={retardOuvert === etape.id}
              title={etape.titre}
              onClick={() => choisirRetard(etape.id)}
            >
              <span>{etape.label}</span>
              <strong>{nombrePoint(retards[etape.id])}</strong>
            </button>
          ))}
        </div>
      )}
      {point && retardOuvert && (
        <div className="morning-hier-list">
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
      {point && moughataasOuvertes && (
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
      {point && wilayasOuvertes && (
        <section className="morning-block">
          <h3 className="morning-hier">Wilayas</h3>
          {wilayas.total === 0 ? (
            <p className="delay-empty">Aucune wilaya ce mois.</p>
          ) : (
            <>
              {wilayas.total > (wilayas.lignes || []).length && (
                <p className="delay-empty">
                  {nombrePoint(wilayas.lignes.length)} wilayas, sur {nombrePoint(wilayas.total)}.
                </p>
              )}
              <ul className="morning-quiet">
                {(wilayas.lignes || []).map((ligne) => (
                  <li key={ligne.nom}>
                    <strong>{ligne.nom}</strong>
                    <span>{nombrePoint(ligne.enroles)} enrôlés · {nombrePoint(ligne.crees)} créés · {nombrePoint(ligne.livres)} livrés</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {point && pamsActifsOuverts && (
        <section className="morning-block">
          <h3 className="morning-hier">PAM</h3>
          {pamsActifs.total === 0 ? (
            <p className="delay-empty">Aucun PAM ce mois.</p>
          ) : (
            <>
              {pamsActifs.total > (pamsActifs.lignes || []).length && (
                <p className="delay-empty">
                  {nombrePoint(pamsActifs.lignes.length)} PAM, sur {nombrePoint(pamsActifs.total)}.
                </p>
              )}
              <ul className="morning-quiet">
                {(pamsActifs.lignes || []).map((ligne) => (
                  <li key={ligne.nom}>
                    <strong>{ligne.nom}</strong>
                    <span>{nombrePoint(ligne.enroles)} enrôlés · {nombrePoint(ligne.crees)} créés · {nombrePoint(ligne.livres)} livrés</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {point && equipesActivesOuvertes && (
        <section className="morning-block">
          <h3 className="morning-hier">Équipes actives</h3>
          {equipesActives.total === 0 ? (
            <p className="delay-empty">Aucune équipe ce mois.</p>
          ) : (
            <>
              {equipesActives.total > (equipesActives.lignes || []).length && (
                <p className="delay-empty">
                  {nombrePoint(equipesActives.lignes.length)} équipes, sur {nombrePoint(equipesActives.total)}.
                </p>
              )}
              <ul className="morning-quiet">
                {(equipesActives.lignes || []).map((ligne) => (
                  <li key={ligne.id || ligne.nom}>
                    <strong>{ligne.nom}</strong>
                    <span>{ligne.commune || 'Commune non renseignée'}</span>
                    <em>{ligne.sam} · {ligne.pam}</em>
                    <span>{nombrePoint(ligne.enroles)} enrôlés · {nombrePoint(ligne.crees)} créés · {nombrePoint(ligne.livres)} livrés</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {point && equipesOuvertes && (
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
      {point && samOuvert && (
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
      {point?.hier && (
        <>
          <h3 className="morning-hier">Hier · {point.hier.label}</h3>
          <div className="morning-grid">
            {hierCartes.map((carte) => (
              <button
                key={carte.id}
                type="button"
                className={hierOuvert === carte.id ? 'is-active' : ''}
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
            <div className="morning-hier-list">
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
        </>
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

function HorizonMatin({ titre, horizon, onOpen }) {
  if (!horizon) return null;
  const avecCible = Number.isInteger(horizon.objectif);
  return (
    <button type="button" onClick={onOpen}>
      <span>{titre}{horizon.label ? ` · ${horizon.label}` : ''}</span>
      <strong>{avecCible ? `${nombrePoint(horizon.realise)} / ${nombrePoint(horizon.objectif)}` : nombrePoint(horizon.realise)}</strong>
      <em>{avecCible ? (RYTHME_POINT[horizon.statut] || '') : ''}</em>
    </button>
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