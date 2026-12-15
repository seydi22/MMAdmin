import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { FaDownload, FaSearch } from 'react-icons/fa';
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
    format: 'XLSX',
    hint: 'Synthèse, jour, wilaya, détail',
    detail: 'Dossiers ouverts et répartition géographique.',
    note: 'La période porte sur la date d’enrôlement.',
  },
  {
    id: 'delais',
    label: 'Délais',
    format: 'XLSX',
    hint: 'Synthèse et une ligne par dossier',
    detail: 'Heures entre enrôlement, SAM, CAM, PAM et création.',
    note: 'La période porte sur la date d’enrôlement.',
  },
  {
    id: 'qualite',
    label: 'Qualité',
    format: 'XLSX',
    hint: 'Motifs, équipes, anti-fraude',
    detail: 'Rejets, taux par équipe et alertes encore ouvertes.',
    note: 'La période porte sur la date d’enrôlement.',
  },
  {
    id: 'livraison',
    label: 'À livrer',
    format: 'XLSX',
    hint: 'File triée par ancienneté',
    detail: 'Marchands créés dont le QR n’a pas été remis.',
    note: 'La période porte sur la date d’enrôlement.',
  },
  {
    id: 'terrain',
    label: 'Terrain',
    format: 'XLSX',
    hint: 'Une ligne par tournée',
    detail: 'Heures de tournée et enrôlements du même jour.',
    note: 'La période porte sur le début de tournée.',
  },
  {
    id: 'cps',
    label: 'Échecs CPS',
    format: 'XLSX',
    hint: 'Une ligne par échec',
    detail: 'Créations Moov Money qui n’ont pas abouti.',
    note: 'La période porte sur la date d’enrôlement.',
  },
];

const FICHIERS = [
  {
    id: 'merchants',
    label: 'Exporter les données',
    format: 'XLSX',
    hint: 'Marchands déjà créés dans Moov Money, après validation finale. Les fichiers marchands et opérateurs gardent le format d’import actuel.',
    note: 'La période porte sur la date de validation finale.',
    actions: [
      { id: 'merchants', label: 'Exporter les marchands', path: '/api/merchants/export', file: 'merchants' },
      { id: 'operators', label: 'Exporter les opérateurs', path: '/api/merchants/export-operators', file: 'operators' },
    ],
  },
  {
    id: 'suivi',
    label: 'Export Suivi Marchands',
    format: 'XLSX',
    hint: 'Suivi du circuit complet : enrôlement, étape SAM, CAM ou PAM, validation finale, création et livraison.',
    note: 'La période porte sur la date d’enrôlement. L’étape limite le statut du dossier.',
    etape: true,
    path: '/api/export/suivi',
    file: 'suivi',
  },
  {
    id: 'nearby',
    label: 'Export Nearby',
    format: 'ZIP / XLSX',
    hint: 'Fichier Nearby des marchands créés après la validation finale. Jusqu’à 100 marchands : un Excel. Au-delà : un ZIP.',
    note: 'La période porte sur la date de validation finale.',
    path: '/api/export/nearby',
    file: 'nearby',
    nearby: true,
  },
  {
    id: 'performance',
    label: 'Performances du terrain',
    format: 'XLSX',
    hint: 'Enrôlements des équipes regroupés par équipe et par SAM. Le fichier suit PAM, puis équipe.',
    note: 'La période porte sur la date d’enrôlement. PAM, SAM et équipe se combinent.',
    org: true,
    path: '/api/export/performance',
    file: 'performance',
  },
];

const TOUS = [...PILOTAGE, ...FICHIERS];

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
  const [preset, setPreset] = useState('30');
  const [startDate, setStartDate] = useState(initial.start);
  const [endDate, setEndDate] = useState(initial.end);
  const [selectedId, setSelectedId] = useState('activite');
  const [etape, setEtape] = useState('');
  const [org, setOrg] = useState({ pams: [], eams: [], users: [] });
  const [selectedPam, setSelectedPam] = useState('');
  const [selectedSam, setSelectedSam] = useState('');
  const [selectedEam, setSelectedEam] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [recents, setRecents] = useState([]);
  const [voirTout, setVoirTout] = useState(false);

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

  const needle = query.trim().toLowerCase();
  const pilotageVisible = useMemo(
    () => PILOTAGE.filter((item) => !needle || `${item.label} ${item.hint}`.toLowerCase().includes(needle)),
    [needle]
  );
  const fichiersVisible = useMemo(
    () => FICHIERS.filter((item) => !needle || `${item.label} ${item.hint}`.toLowerCase().includes(needle)),
    [needle]
  );
  const selected = TOUS.find((item) => item.id === selectedId) || PILOTAGE[0];

  const applyPreset = (id) => {
    const range = rangeFor(id);
    setPreset(id);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const telecharger = async (action) => {
    const cible = action || selected;
    setLoading(cible.id);
    setError('');
    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('Authentification requise.');
      const params = new URLSearchParams();
      const rapport = selected.id === 'performance' ? 'performance' : selected.id;
      if (rapport === 'performance') {
        if (startDate) params.append('startDate', jourLocal(startDate, false));
        if (endDate) params.append('endDate', jourLocal(endDate, true));
        if (selectedPam) params.append('pamId', selectedPam);
        if (selectedSam) params.append('teamId', selectedSam);
        if (selectedEam) params.append('eamId', selectedEam);
      } else if (selected.nearby) {
        if (startDate) params.append('startDate', jourCourt(startDate));
        if (endDate) params.append('endDate', jourCourt(endDate));
      } else {
        if (startDate) params.append('startDate', jourIso(startDate, false));
        if (endDate) params.append('endDate', jourIso(endDate, true));
        if (selected.etape && etape) params.append('statut', etape);
      }
      const path = cible.path || `/api/export/${selected.id}`;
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
      const fallback = `PNAM_${cible.file || selected.id}_${stamp}.xlsx`;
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
        { id: `${filename}-${Date.now()}`, name: filename, bytes: blob.size, at: new Date().toISOString() },
        ...liste,
      ].slice(0, 12));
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

  const recentsVisibles = voirTout ? recents : recents.slice(0, 4);

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content">
        <header className="main-header reports-top">
          <div>
            <p className="reports-crumb">Rapports</p>
            <h1>Rapports</h1>
            <p className="reports-lead">Choisissez un fichier, réglez la période, puis exportez.</p>
          </div>
          <label className="reports-search">
            <FaSearch aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Rechercher un rapport"
              aria-label="Rechercher un rapport"
            />
          </label>
        </header>

        <div className="reports-layout">
          <div className="reports-catalog">
            <section>
              <h2 className="reports-section-title">Pilotage</h2>
              {pilotageVisible.length === 0 ? (
                <p className="reports-empty">Aucun rapport de pilotage.</p>
              ) : (
                <div className="reports-pick-grid">
                  {pilotageVisible.map((report) => (
                    <button
                      key={report.id}
                      type="button"
                      className={selectedId === report.id ? 'report-pick is-selected' : 'report-pick'}
                      onClick={() => setSelectedId(report.id)}
                    >
                      <span className="report-pick-format">{report.format}</span>
                      <strong>{report.label}</strong>
                      <span>{report.hint}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="reports-section-line">
                <h2 className="reports-section-title">Fichiers d’exploitation</h2>
                <span>{fichiersVisible.length} disponible{fichiersVisible.length > 1 ? 's' : ''}</span>
              </div>
              {fichiersVisible.length === 0 ? (
                <p className="reports-empty">Aucun fichier.</p>
              ) : (
                <div className="reports-file-list">
                  {fichiersVisible.map((report) => (
                    <button
                      key={report.id}
                      type="button"
                      className={selectedId === report.id ? 'report-file is-selected' : 'report-file'}
                      onClick={() => setSelectedId(report.id)}
                    >
                      <span>
                        <strong>{report.label}</strong>
                        <em>{report.format}</em>
                        <small>{report.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <aside className="reports-panel">
            <section className="reports-panel-card">
              <div className="reports-panel-head">
                <h2>Paramètres de l’export</h2>
                <span>{selected.label}</span>
              </div>
              <p className="reports-panel-note">{selected.note}</p>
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
              <div className="reports-panel-dates">
                <label>
                  Date de début
                  <DatePicker
                    selected={startDate}
                    onChange={(date) => {
                      setPreset('custom');
                      setStartDate(date);
                    }}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Début"
                    className="form-control"
                    isClearable
                  />
                </label>
                <label>
                  Date de fin
                  <DatePicker
                    selected={endDate}
                    onChange={(date) => {
                      setPreset('custom');
                      setEndDate(date);
                    }}
                    dateFormat="dd/MM/yyyy"
                    placeholderText="Fin"
                    className="form-control"
                    isClearable
                  />
                </label>
              </div>

              {selected.etape && (
                <label className="reports-field">
                  Étape
                  <select value={etape} onChange={(event) => setEtape(event.target.value)} className="form-control">
                    {ETAPES.map((item) => (
                      <option key={item.value || 'tous'} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
              )}

              {selected.org && (
                <>
                  <label className="reports-field">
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
                  <label className="reports-field">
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
                  <label className="reports-field">
                    Équipe
                    <select value={selectedEam} onChange={(event) => setSelectedEam(event.target.value)} className="form-control">
                      <option value="">Toutes les équipes</option>
                      {visibleEams.map((eam) => (
                        <option key={eam._id} value={eam._id}>{eam.nom}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              {selected.actions ? (
                <div className="reports-actions">
                  {selected.actions.map((action, index) => (
                    <button
                      key={action.id}
                      type="button"
                      className={index === 0 ? 'btn btn-primary' : 'btn btn-secondary'}
                      disabled={Boolean(loading)}
                      onClick={() => telecharger(action)}
                    >
                      <FaDownload aria-hidden="true" />
                      {loading === action.id ? 'Préparation…' : action.label}
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary reports-export"
                  disabled={Boolean(loading)}
                  onClick={() => telecharger()}
                >
                  <FaDownload aria-hidden="true" />
                  {loading === selected.id ? 'Préparation…' : 'Exporter le fichier'}
                </button>
              )}
              {error && <div className="alert alert-danger">{error}</div>}
            </section>

            <section className="reports-panel-card">
              <div className="reports-panel-head">
                <h2>Téléchargements de cette session</h2>
                {recents.length > 4 && (
                  <button type="button" className="reports-link" onClick={() => setVoirTout((value) => !value)}>
                    {voirTout ? 'Réduire' : 'Voir tout'}
                  </button>
                )}
              </div>
              {recents.length === 0 ? (
                <p className="reports-empty">Les fichiers exportés pendant cette visite apparaîtront ici.</p>
              ) : (
                <ul className="reports-recent">
                  {recentsVisibles.map((item) => (
                    <li key={item.id}>
                      <span>
                        <strong>{item.name}</strong>
                        <small>{tailleFichier(item.bytes)} · Téléchargé · {ilYA(item.at)}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default Reports;
