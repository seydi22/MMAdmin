import React, { useEffect, useState } from 'react';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import {
  FaChartBar,
  FaClock,
  FaShieldAlt,
  FaCube,
  FaUsers,
  FaExclamationCircle,
  FaFileAlt,
  FaClipboardList,
  FaMapMarkerAlt,
  FaChartLine,
  FaHistory,
  FaSyncAlt,
  FaDownload,
} from 'react-icons/fa';
import './Dashboard.css';
import './Reports.css';

const PRESETS = [
  { id: '7', label: '7 jours' },
  { id: '30', label: '30 jours' },
  { id: 'month', label: 'Ce mois' },
  { id: 'all', label: 'Tout' },
];

const ETAPES = [
  { value: '', label: 'Tout le circuit' },
  { value: 'en attente', label: 'En validation terrain' },
  { value: 'rejeté', label: 'À corriger' },
  { value: 'validé_par_superviseur', label: 'Validé par superviseur' },
  { value: 'cree', label: 'Créé' },
  { value: 'livré', label: 'Livré' },
  { value: 'rejeté_définitivement', label: 'Rejeté définitivement' },
];

const PILOTAGE = [
  {
    id: 'activite',
    label: 'Activité',
    kicker: 'Synthèse, jour, wilaya, détail',
    detail: 'Synthèse des volumes et répartition géographique. Nombre de dossiers ouverts par région et wilaya.',
    tone: 'teal',
    icon: FaChartBar,
  },
  {
    id: 'delais',
    label: 'Délais',
    kicker: 'Synthèse et une ligne par dossier',
    detail: 'Temps de traitement entre enrôlement, SAM, CAM, PAM et la création.',
    tone: 'amber',
    icon: FaClock,
  },
  {
    id: 'qualite',
    label: 'Qualité',
    kicker: 'Motifs, équipes, anti-fraude',
    detail: 'Rejets, taux de conformité par équipe et alertes anti-fraude encore ouvertes.',
    tone: 'violet',
    icon: FaShieldAlt,
  },
  {
    id: 'livraison',
    label: 'À livrer',
    kicker: 'File triée par ancienneté',
    detail: 'Marchands créés dont le QR code n’a pas encore été remis, triés par ancienneté.',
    tone: 'pink',
    icon: FaCube,
  },
  {
    id: 'terrain',
    label: 'Terrain',
    kicker: 'Une ligne par tournée',
    detail: 'Heures de tournée et emplacements visités le même jour par les agents sur le terrain.',
    tone: 'green',
    icon: FaUsers,
  },
  {
    id: 'cps',
    label: 'Échecs CPS',
    kicker: 'Une ligne par échec',
    detail: 'Créations Moov Money qui n’ont pas abouti, avec le motif d’échec.',
    tone: 'red',
    icon: FaExclamationCircle,
  },
];

const FICHIERS = [
  {
    id: 'merchants',
    label: 'Exporter les données',
    kicker: 'Format d’import Moov',
    detail: 'Marchands déjà créés dans Moov Money, après la validation finale. Le fichier opérateurs est à part.',
    tone: 'teal',
    icon: FaFileAlt,
    format: 'XLSX',
    actions: [
      { id: 'merchants', label: 'Télécharger', path: '/api/merchants/export', file: 'merchants' },
      { id: 'operators', label: 'Opérateurs', path: '/api/merchants/export-operators', file: 'operators' },
    ],
  },
  {
    id: 'suivi',
    label: 'Suivi marchands',
    kicker: 'Une ligne par dossier',
    detail: 'Enrôlement, étape SAM, CAM ou PAM, validation finale, création et livraison.',
    tone: 'amber',
    icon: FaClipboardList,
    etape: true,
    path: '/api/export/suivi',
    file: 'suivi',
  },
  {
    id: 'nearby',
    label: 'Nearby',
    kicker: 'Excel ou ZIP',
    detail: 'Marchands créés après la validation finale. Jusqu’à 100 marchands : un Excel. Au-delà : un ZIP.',
    tone: 'green',
    icon: FaMapMarkerAlt,
    format: 'ZIP / XLSX',
    path: '/api/export/nearby',
    file: 'nearby',
    nearby: true,
  },
];

const PERFORMANCE = {
  id: 'performance',
  label: 'Performances du terrain',
  kicker: 'PAM, SAM, équipe',
  detail: 'Enrôlements des équipes regroupés par équipe et par SAM.',
  tone: 'violet',
  icon: FaChartLine,
  org: true,
  path: '/api/export/performance',
  file: 'performance',
};

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function rangeFor(preset) {
  if (preset === 'all') return { start: null, end: null };
  const end = startOfDay(new Date());
  const start = startOfDay(new Date());
  if (preset === '7') start.setDate(start.getDate() - 6);
  if (preset === '30') start.setDate(start.getDate() - 29);
  if (preset === 'month') start.setDate(1);
  return { start, end };
}

function jourIso(value, end) {
  if (!value) return '';
  const date = new Date(value);
  if (end) date.setHours(23, 59, 59, 999);
  else date.setHours(0, 0, 0, 0);
  return date.toISOString();
}

function jourLocal(value, end) {
  if (!value) return '';
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const number = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${number}${end ? 'T23:59:59' : 'T00:00:00'}`;
}

function jourCourt(value) {
  if (!value) return '';
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const number = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${number}`;
}

function periodeVisible(start, end) {
  if (!start || !end) return 'Toute la période';
  const texte = (value) => value.toLocaleDateString('fr-FR');
  return `${texte(start)} — ${texte(end)}`;
}

function nomDepuisEntete(headers, fallback) {
  const header = headers['content-disposition'] || '';
  const match = header.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/i);
  if (match && match[1]) return match[1].replace(/['"]/g, '').trim();
  return fallback;
}

function tailleFichier(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function ilYA(at) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000));
  if (minutes < 1) return 'à l’instant';
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  return `il y a ${Math.round(heures / 24)} j`;
}

const Reports = () => {
  const initial = rangeFor('30');
  const [onglet, setOnglet] = useState('pilotage');
  const [preset, setPreset] = useState('30');
  const [startDate, setStartDate] = useState(initial.start);
  const [endDate, setEndDate] = useState(initial.end);
  const [etape, setEtape] = useState('');
  const [org, setOrg] = useState({ pams: [], eams: [], users: [] });
  const [selectedPam, setSelectedPam] = useState('');
  const [selectedSam, setSelectedSam] = useState('');
  const [selectedEam, setSelectedEam] = useState('');
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [recents, setRecents] = useState([]);

  const idOf = (value) => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return String(value._id || value);
  };

  const personLabel = (user) => {
    if (!user) return '';
    const name = [user.prenom, user.nom].filter(Boolean).join(' ').trim();
    return name ? `${name} (${user.matricule})` : user.matricule;
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    axios.get(`${API_BASE_URL}/api/organization`, { headers: { 'x-auth-token': token } })
      .then((res) => {
        setOrg({
          pams: res.data?.pams || [],
          eams: res.data?.eams || [],
          users: res.data?.users || [],
        });
      })
      .catch(() => {});
  }, []);

  const visibleSams = org.users.filter((user) => {
    if (user.role !== 'sam') return false;
    if (!selectedPam) return true;
    return idOf(user.pamId) === selectedPam;
  });
  const visibleEams = org.eams.filter((eam) => {
    if (selectedSam) return idOf(eam.samId) === selectedSam;
    if (selectedPam) return idOf(eam.pamId) === selectedPam;
    return true;
  });

  const applyPreset = (id) => {
    const range = rangeFor(id);
    setPreset(id);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const telecharger = async (report, action) => {
    const cible = action || report;
    setLoading(cible.id);
    setError('');
    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('Authentification requise.');
      const params = new URLSearchParams();
      if (report.org) {
        if (startDate) params.append('startDate', jourLocal(startDate, false));
        if (endDate) params.append('endDate', jourLocal(endDate, true));
        if (selectedPam) params.append('pamId', selectedPam);
        if (selectedSam) params.append('teamId', selectedSam);
        if (selectedEam) params.append('eamId', selectedEam);
      } else if (report.nearby) {
        if (startDate) params.append('startDate', jourCourt(startDate));
        if (endDate) params.append('endDate', jourCourt(endDate));
      } else {
        if (startDate) params.append('startDate', jourIso(startDate, false));
        if (endDate) params.append('endDate', jourIso(endDate, true));
        if (report.etape && etape) params.append('statut', etape);
      }
      const path = cible.path || report.path || `/api/export/${report.id}`;
      const response = await axios.get(`${API_BASE_URL}${path}?${params.toString()}`, {
        headers: { 'x-auth-token': token },
        responseType: 'blob',
      });
      const type = response.headers['content-type'] || '';
      if (type.includes('application/json')) {
        const text = await response.data.text();
        const data = JSON.parse(text);
        throw new Error(data.msg || 'Export impossible.');
      }
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const fallback = `PNAM_${cible.file || report.id}_${stamp}.xlsx`;
      const filename = nomDepuisEntete(response.headers, fallback);
      const blob = new Blob([response.data], { type: type || 'application/octet-stream' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setRecents((liste) => [
        { id: `${filename}-${Date.now()}`, name: filename, bytes: blob.size, at: new Date().toISOString(), label: report.label },
        ...liste,
      ].slice(0, 20));
    } catch (err) {
      let message = 'L’export n’a pas pu être préparé.';
      const data = err.response && err.response.data;
      if (data instanceof Blob) {
        try {
          const parsed = JSON.parse(await data.text());
          if (parsed.msg) message = parsed.msg;
        } catch (parseError) {
          message = err.message || message;
        }
      } else if (err.response && err.response.status === 404) {
        message = 'Aucune donnée pour cette période.';
      } else if (err.message) {
        message = err.message;
      }
      setError(message);
    } finally {
      setLoading('');
    }
  };

  const onglets = [
    { id: 'pilotage', label: 'Pilotage', icon: FaChartBar, count: PILOTAGE.length },
    { id: 'fichiers', label: 'Fichiers d’exploitation', icon: FaFileAlt, count: FICHIERS.length },
    { id: 'performance', label: 'Performances terrain', icon: FaChartLine },
    { id: 'historique', label: 'Historique', icon: FaHistory, count: recents.length || null },
  ];

  const cartes = onglet === 'pilotage' ? PILOTAGE : (onglet === 'fichiers' ? FICHIERS : []);

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content">
        <header className="reports-head">
          <div>
            <h1>Rapports</h1>
            <p className="reports-lead">Une période, puis un fichier Excel avec une synthèse, des filtres et des détails.</p>
          </div>
          <div className="reports-toolbar">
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
            <div className="reports-range">
              <span>{periodeVisible(startDate, endDate)}</span>
              <button type="button" onClick={() => applyPreset('30')} aria-label="Revenir à 30 jours">
                <FaSyncAlt />
              </button>
            </div>
          </div>
        </header>

        <div className="reports-tabs" role="tablist">
          {onglets.map((item) => {
            const Icone = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={onglet === item.id}
                className={onglet === item.id ? 'is-active' : ''}
                onClick={() => { setOnglet(item.id); setError(''); }}
              >
                <Icone aria-hidden="true" />
                {item.label}
                {item.count ? <em>{item.count}</em> : null}
              </button>
            );
          })}
        </div>

        {error && <div className="alert alert-danger reports-alert">{error}</div>}

        {cartes.length > 0 && (
          <div className="reports-grid">
            {cartes.map((report) => {
              const Icone = report.icon;
              return (
                <article key={report.id} className="report-tile">
                  <div className="report-tile-top">
                    <span className={`report-icon is-${report.tone}`}><Icone aria-hidden="true" /></span>
                    <span className="report-xlsx">{report.format || 'XLSX'}</span>
                  </div>
                  <p className="report-kicker">{report.kicker}</p>
                  <h3>{report.label}</h3>
                  <p>{report.detail}</p>
                  {report.etape && (
                    <label className="report-field">
                      Étape
                      <select value={etape} onChange={(event) => setEtape(event.target.value)} className="form-control">
                        {ETAPES.map((item) => (
                          <option key={item.value || 'tous'} value={item.value}>{item.label}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {report.actions ? (
                    <div className="report-tile-actions">
                      {report.actions.map((action, index) => (
                        <button
                          key={action.id}
                          type="button"
                          className={index === 0 ? 'btn btn-primary' : 'btn btn-outline-primary'}
                          disabled={Boolean(loading)}
                          onClick={() => telecharger(report, action)}
                        >
                          <FaDownload aria-hidden="true" />
                          {loading === action.id ? 'Préparation…' : action.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={Boolean(loading)}
                      onClick={() => telecharger(report)}
                    >
                      <FaDownload aria-hidden="true" />
                      {loading === report.id ? 'Préparation…' : 'Télécharger'}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {onglet === 'performance' && (
          <div className="reports-grid reports-grid-single">
            <article className="report-tile">
              <div className="report-tile-top">
                <span className={`report-icon is-${PERFORMANCE.tone}`}><FaChartLine aria-hidden="true" /></span>
                <span className="report-xlsx">XLSX</span>
              </div>
              <p className="report-kicker">{PERFORMANCE.kicker}</p>
              <h3>{PERFORMANCE.label}</h3>
              <p>{PERFORMANCE.detail}</p>
              <div className="report-org">
                <label className="report-field">
                  PAM
                  <select
                    value={selectedPam}
                    onChange={(event) => {
                      setSelectedPam(event.target.value);
                      setSelectedSam('');
                      setSelectedEam('');
                    }}
                    className="form-control"
                  >
                    <option value="">Tous les PAM</option>
                    {org.pams.map((pam) => (
                      <option key={pam._id} value={pam._id}>{pam.nom}</option>
                    ))}
                  </select>
                </label>
                <label className="report-field">
                  SAM
                  <select
                    value={selectedSam}
                    onChange={(event) => {
                      setSelectedSam(event.target.value);
                      setSelectedEam('');
                    }}
                    className="form-control"
                  >
                    <option value="">Tous les SAM</option>
                    {visibleSams.map((sam) => (
                      <option key={sam._id} value={sam._id}>{personLabel(sam)}</option>
                    ))}
                  </select>
                </label>
                <label className="report-field">
                  Équipe
                  <select value={selectedEam} onChange={(event) => setSelectedEam(event.target.value)} className="form-control">
                    <option value="">Toutes les équipes</option>
                    {visibleEams.map((eam) => (
                      <option key={eam._id} value={eam._id}>{eam.nom}</option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                disabled={Boolean(loading)}
                onClick={() => telecharger(PERFORMANCE)}
              >
                <FaDownload aria-hidden="true" />
                {loading === 'performance' ? 'Préparation…' : 'Télécharger'}
              </button>
            </article>
          </div>
        )}

        {onglet === 'historique' && (
          <section className="reports-history">
            {recents.length === 0 ? (
              <p>Aucun fichier téléchargé pendant cette visite.</p>
            ) : (
              <ul>
                {recents.map((item) => (
                  <li key={item.id}>
                    <span className="report-icon is-teal"><FaFileAlt aria-hidden="true" /></span>
                    <span>
                      <strong>{item.name}</strong>
                      <small>{item.label} · {tailleFichier(item.bytes)} · {ilYA(item.at)}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default Reports;
