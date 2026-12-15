import React, { useEffect, useRef, useState } from 'react';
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

const ETAPE_LABEL = Object.fromEntries(BLOCAGES.map((item) => [item.id, item.label]));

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
  const [productionOuverte, setProductionOuverte] = useState('');
  const [productionListe, setProductionListe] = useState(null);
  const [productionChargement, setProductionChargement] = useState(false);
  const [productionErreur, setProductionErreur] = useState('');
  const demandeProduction = useRef(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [exportOk, setExportOk] = useState('');
  const peutOuvrir = canSee('marchands') || canSee('validation');

  const exporter = async () => {
    setExporting(true);
    setExportError('');
    setExportOk('');
    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('Authentification requise.');
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      const params = new URLSearchParams({
        startDate: start.toISOString(),
        endDate: end.toISOString(),
      });
      const response = await axios.get(`${API_BASE_URL}/api/direction/export?${params.toString()}`, {
        headers: { 'x-auth-token': token },
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: response.headers['content-type'] });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      link.href = url;
      link.setAttribute('download', `PNAM_Direction_${stamp}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setExportOk('Le tableau est téléchargé.');
    } catch (err) {
      setExportError('L’export n’a pas pu être préparé.');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      setLoading(true);
      setError('');
      demandeProduction.current += 1;
      setProductionOuverte('');
      setProductionListe(null);
      setProductionErreur('');
      setProductionChargement(false);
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

  const choisirProduction = async (type) => {
    if (productionOuverte === type) {
      demandeProduction.current += 1;
      setProductionOuverte('');
      setProductionListe(null);
      setProductionErreur('');
      setProductionChargement(false);
      return;
    }
    const ticket = demandeProduction.current + 1;
    demandeProduction.current = ticket;
    setProductionOuverte(type);
    setProductionListe(null);
    setProductionChargement(true);
    setProductionErreur('');
    try {
      const token = localStorage.getItem('token');
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      const res = await axios.get(`${API_BASE_URL}/api/direction/production/${type}`, {
        headers: { 'x-auth-token': token },
        params: { startDate: start.toISOString(), endDate: end.toISOString() },
      });
      if (demandeProduction.current !== ticket) return;
      setProductionListe(res.data);
    } catch (err) {
      if (demandeProduction.current !== ticket) return;
      setProductionErreur(err.response?.data?.msg || 'Les dossiers de la période n’ont pas pu être chargés.');
    } finally {
      if (demandeProduction.current === ticket) setProductionChargement(false);
    }
  };

  const production = data?.production || {};
  const productionCartes = [
    { id: 'enroles', label: 'Enrôlés', vide: 'Aucun enrôlement sur cette période.' },
    { id: 'crees', label: 'Créés', vide: 'Aucune création sur cette période.' },
    { id: 'livres', label: 'Livrés', vide: 'Aucune livraison sur cette période.' },
  ];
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
          <div className="direction-export">
            <button type="button" className="btn btn-primary" disabled={loading || exporting} onClick={exporter}>
              {exporting ? 'Préparation…' : 'Exporter Excel'}
            </button>
            {exportOk && <span>{exportOk}</span>}
            {exportError && <span className="is-error">{exportError}</span>}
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
              <p>Ce qui s’est passé sur la période, y compris des dossiers enrôlés avant. Un clic sur Enrôlés, Créés ou Livrés ouvre ces dossiers.</p>
              <div className="direction-kpis">
                {productionCartes.map((carte) => (
                  <Kpi
                    key={carte.id}
                    label={carte.label}
                    value={production[carte.id]}
                    actif={productionOuverte === carte.id}
                    onClick={() => choisirProduction(carte.id)}
                  />
                ))}
                <Kpi label="Validés terrain" value={production.validesTerrain} />
                <Kpi label="Renvoyés en correction" value={production.rejetes} />
              </div>
              {productionOuverte && (
                <div className="pam-detail">
                  {productionChargement && <p className="direction-status">Chargement…</p>}
                  {productionErreur && <div className="alert alert-danger">{productionErreur}</div>}
                  {productionListe && productionListe.total === 0 && (
                    <p className="direction-status">{productionCartes.find((carte) => carte.id === productionOuverte)?.vide}</p>
                  )}
                  {productionListe && productionListe.total > (productionListe.dossiers || []).length && (
                    <p className="direction-status">
                      {nombre(productionListe.dossiers.length)} dossiers, sur {nombre(productionListe.total)}.
                    </p>
                  )}
                  {productionListe && (productionListe.dossiers || []).length > 0 && (
                    <ul className="blocage-list">
                      {productionListe.dossiers.map((dossier) => (
                        <li key={dossier.id}>
                          <button
                            type="button"
                            disabled={!peutOuvrir}
                            onClick={() => peutOuvrir && navigate(`/merchants/${dossier.id}`)}
                          >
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
              finPeriode={endDate}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={(id) => navigate(`/merchants/${id}`)}
              onRegler={localStorage.getItem('userRole') === 'admin' ? () => navigate('/settings?section=objectifs') : null}
            />

            <EtapesSection
              data={data.etapes}
              finPeriode={endDate}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={(id) => navigate(`/merchants/${id}`)}
            />

            <Sams
              data={data.sams}
              finPeriode={endDate}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={(id) => navigate(`/merchants/${id}`)}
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

            <Couverture data={data.couverture} />
            <Equipes
              data={data.equipes}
              finPeriode={endDate}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={(id) => navigate(`/merchants/${id}`)}
            />
          </>
        )}
      </main>
    </div>
  );
};

const ETAPES_DELAI = [
  { id: 'sam', label: 'SAM' },
  { id: 'cam', label: 'CAM' },
  { id: 'pam', label: 'PAM' },
  { id: 'creation', label: 'Création' },
  { id: 'qr', label: 'QR' },
];

function joursEtape(row) {
  if (!row || row.jours === null || row.jours === undefined || Number.isNaN(Number(row.jours))) return '—';
  return `${nombre(row.jours)} j`;
}

function compteEtape(row) {
  const total = row && row.dossiers ? row.dossiers : 0;
  if (!total) return 'Aucun dossier';
  return `${nombre(total)} dossier${total > 1 ? 's' : ''}`;
}

function EtapesLecture({ data, finPeriode, pamId, peutOuvrir, onOuvrirDossier }) {
  const [ouverte, setOuverte] = useState('');
  const [liste, setListe] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const demande = useRef(0);

  useEffect(() => {
    demande.current += 1;
    setOuverte('');
    setListe(null);
    setErreur('');
    setChargement(false);
  }, [finPeriode, pamId]);

  const choisir = async (id) => {
    if (ouverte === id) {
      demande.current += 1;
      setOuverte('');
      setListe(null);
      setErreur('');
      setChargement(false);
      return;
    }
    const ticket = demande.current + 1;
    demande.current = ticket;
    setOuverte(id);
    setListe(null);
    setChargement(true);
    setErreur('');
    try {
      const token = localStorage.getItem('token');
      const fin = new Date(finPeriode);
      fin.setHours(23, 59, 59, 999);
      const params = new URLSearchParams({ endDate: fin.toISOString() });
      if (pamId) params.set('pamId', pamId);
      const res = await axios.get(`${API_BASE_URL}/api/direction/etape/${id}?${params.toString()}`, {
        headers: { 'x-auth-token': token },
      });
      if (demande.current !== ticket) return;
      setListe(res.data);
    } catch (err) {
      if (demande.current !== ticket) return;
      setErreur(err.response?.data?.msg || 'Les dossiers de cette étape n’ont pas pu être chargés.');
    } finally {
      if (demande.current === ticket) setChargement(false);
    }
  };

  return (
    <>
      <div className="direction-kpis etapes-kpis">
        {ETAPES_DELAI.map((item) => {
          const row = data && data[item.id];
          return (
            <button
              key={item.id}
              type="button"
              className={ouverte === item.id ? 'kpi-button is-active' : 'kpi-button'}
              aria-pressed={ouverte === item.id}
              onClick={() => choisir(item.id)}
            >
              <span>{item.label}</span>
              <strong>{joursEtape(row)}</strong>
              <em>{compteEtape(row)}</em>
            </button>
          );
        })}
      </div>
      {ouverte && (
        <div className="etape-detail">
          {chargement && <p className="direction-status">Chargement…</p>}
          {erreur && <div className="alert alert-danger">{erreur}</div>}
          {liste && (
            <ListeDossiers
              titre={`${liste.label || 'Étape'}${liste.mois ? ` · ${liste.mois}` : ''}`}
              texte={liste.pam
                ? `Dossiers de ${liste.pam} les plus lents à cette étape, parmi les comptes créés ce mois.`
                : 'Dossiers les plus lents à cette étape, parmi les comptes créés ce mois.'}
              vide="Aucun dossier n’a franchi cette étape ce mois-ci."
              total={liste.total || 0}
              dossiers={liste.dossiers || []}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={onOuvrirDossier}
              mesure={(dossier) => `${nombre(dossier.jours)} j`}
              precision={() => ''}
            />
          )}
        </div>
      )}
    </>
  );
}

function EtapesSection({ data, finPeriode, peutOuvrir, onOuvrirDossier }) {
  const etapes = data || {};
  return (
    <section className="direction-section">
      <h2>Délai par étape{etapes.label ? ` · ${etapes.label}` : ''}</h2>
      <p>
        Médiane, en jours, pour les comptes créés ce mois. SAM part de l’enrôlement. CAM ne compte que les marchands Gros. PAM part de l’étape d’avant. La création part de la dernière validation terrain. Le QR part de la création, pour les dossiers déjà livrés. Une étape non franchie n’entre pas dans la médiane. Le jour même compte pour 0 j. Un clic ouvre les dossiers les plus lents.
      </p>
      <EtapesLecture
        data={etapes}
        finPeriode={finPeriode}
        peutOuvrir={peutOuvrir}
        onOuvrirDossier={onOuvrirDossier}
      />
    </section>
  );
}

function Sams({ data, finPeriode, peutOuvrir, onOuvrirDossier }) {
  const sams = data || { lignes: [], label: '' };
  const lignes = sams.lignes || [];
  const [ouvert, setOuvert] = useState('');
  const [detail, setDetail] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const demande = useRef(0);

  useEffect(() => {
    demande.current += 1;
    setOuvert('');
    setDetail(null);
    setErreur('');
    setChargement(false);
  }, [finPeriode, data]);

  const choisir = async (sam) => {
    if (!sam.id || ouvert === sam.id) {
      demande.current += 1;
      setOuvert('');
      setDetail(null);
      setErreur('');
      setChargement(false);
      return;
    }
    const ticket = demande.current + 1;
    demande.current = ticket;
    setOuvert(sam.id);
    setDetail(null);
    setChargement(true);
    setErreur('');
    try {
      const token = localStorage.getItem('token');
      const fin = new Date(finPeriode);
      fin.setHours(23, 59, 59, 999);
      const params = new URLSearchParams({ endDate: fin.toISOString() });
      const res = await axios.get(`${API_BASE_URL}/api/direction/sam/${sam.id}?${params.toString()}`, {
        headers: { 'x-auth-token': token },
      });
      if (demande.current !== ticket) return;
      setDetail(res.data);
    } catch (err) {
      if (demande.current !== ticket) return;
      setErreur(err.response?.data?.msg || 'Le détail de ce SAM n’a pas pu être chargé.');
    } finally {
      if (demande.current === ticket) setChargement(false);
    }
  };

  return (
    <section className="direction-section">
      <h2>SAM{sams.label ? ` · ${sams.label}` : ''}</h2>
      <p>
        Médiane, en jours, entre l’enrôlement et la validation SAM, pour les comptes créés ce mois. En retard compte les dossiers qui attendent cette validation depuis plus de 24 heures. Un clic sur le nom ouvre ces dossiers. Les plus lents sont en haut.
      </p>
      {lignes.length === 0 ? (
        <p className="direction-status">Aucun SAM n’a de validation ce mois-ci, ni de dossier en attente depuis plus de 24 heures.</p>
      ) : (
        <div className="direction-table-wrap sam-table">
          <table className="direction-table">
            <thead>
              <tr>
                <th>SAM</th>
                <th>PAM</th>
                <th>Dossiers</th>
                <th>En retard</th>
                <th>Délai</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne) => (
                <tr key={ligne.id || ligne.nom} className={ouvert === ligne.id ? 'is-open' : ''}>
                  <th scope="row">
                    <button
                      type="button"
                      className="pam-open"
                      aria-expanded={ouvert === ligne.id}
                      onClick={() => choisir(ligne)}
                    >
                      {ligne.nom}
                    </button>
                  </th>
                  <td>{ligne.pam || 'Aucun PAM'}</td>
                  <td>{nombre(ligne.dossiers)}</td>
                  <td><Retards total={ligne.retards || 0} /></td>
                  <td>{joursEtape(ligne)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ouvert && (
        <div className="pam-detail">
          <div className="pam-detail-head">
            <h3>{detail ? `${detail.nom}${detail.pam ? ` · ${detail.pam}` : ''}` : 'SAM'}</h3>
            <button type="button" className="direction-link" onClick={() => choisir({ id: ouvert })}>Fermer</button>
          </div>
          {chargement && <p className="direction-status">Chargement…</p>}
          {erreur && <div className="alert alert-danger">{erreur}</div>}
          {detail && (
            <div className="pam-detail-grid">
              <ListeDossiers
                titre={`Validés${detail.mois ? ` · ${detail.mois}` : ''}`}
                texte="Comptes créés ce mois qu’il a validés, du plus long délai au plus court."
                vide="Aucune validation SAM sur un compte créé ce mois-ci."
                total={detail.valides?.total || 0}
                dossiers={detail.valides?.dossiers || []}
                peutOuvrir={peutOuvrir}
                onOuvrirDossier={onOuvrirDossier}
                mesure={(dossier) => `${nombre(dossier.jours)} j`}
                precision={() => ''}
              />
              <ListeDossiers
                titre="En attente"
                texte="Dossiers de ses équipes qui attendent la validation SAM depuis plus de 24 heures."
                vide="Aucun dossier en attente depuis plus de 24 heures."
                total={detail.retards?.total || 0}
                dossiers={detail.retards?.dossiers || []}
                peutOuvrir={peutOuvrir}
                onOuvrirDossier={onOuvrirDossier}
                mesure={(dossier) => `depuis ${nombre(dossier.heures)} h`}
                precision={() => ''}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function Kpi({ label, value, actif, onClick }) {
  if (!onClick) {
    return (
      <article className="kpi">
        <span>{label}</span>
        <strong>{nombre(value)}</strong>
      </article>
    );
  }
  return (
    <button
      type="button"
      className={actif ? 'kpi-button is-active' : 'kpi-button'}
      aria-pressed={!!actif}
      onClick={onClick}
    >
      <span>{label}</span>
      <strong>{nombre(value)}</strong>
    </button>
  );
}

function ObjectifsBloc({ objectifs, finPeriode, peutOuvrir, onOuvrirDossier, onRegler }) {
  const cibles = objectifs?.cibles || {};
  const fixe = [cibles.mois, cibles.semestre, cibles.annee].some((valeur) => Number.isInteger(valeur));
  const periodes = objectifs?.periodes || {};
  const [ouvert, setOuvert] = useState('');
  const [detail, setDetail] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [erreurDetail, setErreurDetail] = useState('');
  const demande = useRef(0);

  useEffect(() => {
    demande.current += 1;
    setOuvert('');
    setDetail(null);
    setErreurDetail('');
    setChargement(false);
  }, [finPeriode, objectifs]);

  const choisir = async (pam) => {
    if (!pam.id || ouvert === pam.id) {
      demande.current += 1;
      setOuvert('');
      setDetail(null);
      setErreurDetail('');
      setChargement(false);
      return;
    }
    const ticket = demande.current + 1;
    demande.current = ticket;
    setOuvert(pam.id);
    setDetail(null);
    setChargement(true);
    setErreurDetail('');
    try {
      const token = localStorage.getItem('token');
      const fin = new Date(finPeriode);
      fin.setHours(23, 59, 59, 999);
      const res = await axios.get(`${API_BASE_URL}/api/direction/pam/${pam.id}`, {
        headers: { 'x-auth-token': token },
        params: { endDate: fin.toISOString() },
      });
      if (demande.current !== ticket) return;
      setDetail(res.data);
    } catch (err) {
      if (demande.current !== ticket) return;
      setErreurDetail(err.response?.data?.msg || 'Le détail de ce PAM n’a pas pu être chargé.');
    } finally {
      if (demande.current === ticket) setChargement(false);
    }
  };

  return (
    <section className="direction-section">
      <h2>Objectifs</h2>
      <p>
        {fixe
          ? `Même cible pour chaque PAM, en marchands ${String(objectifs.indicateurLabel || '').toLowerCase()}. Le dernier chiffre de la cible est l’estimation de fin de période. Mois d’avant reprend le mois précédent complet. À date égale compare les mêmes jours, ${phraseDateEgale(periodes)}. Le taux de renvoi porte sur les dossiers enrôlés ce mois. En retard compte les dossiers qui attendent depuis plus de 24 heures. Le délai est la médiane, en jours, entre l’enrôlement et la création. Un clic sur le nom ouvre ces dossiers.`
          : `Aucune cible n’est fixée. Mois d’avant compare le mois en cours au mois précédent complet. À date égale compare les mêmes jours, ${phraseDateEgale(periodes)}. Le taux de renvoi porte sur les dossiers enrôlés ce mois. Un clic sur le nom ouvre les dossiers en retard et les créations les plus lentes.`}
      </p>
      {onRegler && (
        <button type="button" className="direction-link" onClick={onRegler}>
          Régler les objectifs
        </button>
      )}
      {(objectifs.pams || []).length > 0 && (
        <>
        <Reseau reseau={objectifs.reseau} periodes={periodes} />
        <div className="direction-table-wrap">
          <table className="direction-table">
            <thead>
              <tr>
                <th>PAM</th>
                <th>Mois{periodes.mois ? ` · ${periodes.mois}` : ''}</th>
                <th>Mois d’avant{periodes.precedent ? ` · ${periodes.precedent}` : ''}</th>
                <th>À date égale{periodes.dateEgale?.actuel ? ` · ${periodes.dateEgale.actuel}` : ''}</th>
                <th>6 mois{periodes.semestre ? ` · ${periodes.semestre}` : ''}</th>
                <th>Année{periodes.annee ? ` · ${periodes.annee}` : ''}</th>
                <th>Renvoyés{periodes.mois ? ` · ${periodes.mois}` : ''}</th>
                <th>Anti-fraude</th>
                <th>En retard</th>
                <th>Délai{periodes.mois ? ` · ${periodes.mois}` : ''}</th>
              </tr>
            </thead>
            <tbody>
              {(objectifs.pams || []).map((pam) => (
                <tr key={pam.id || pam.nom} className={ouvert === pam.id ? 'is-open' : ''}>
                  <th scope="row">
                    <button
                      type="button"
                      className="pam-open"
                      aria-expanded={ouvert === pam.id}
                      onClick={() => choisir(pam)}
                    >
                      {pam.nom}
                    </button>
                  </th>
                  <td><Cellule mesure={pam.mois} /></td>
                  <td><Comparaison actuel={pam.mois ? pam.mois.realise : 0} precedent={pam.precedent} /></td>
                  <td><DateEgale valeur={pam.dateEgale} avant={periodes.dateEgale?.avant} /></td>
                  <td><Cellule mesure={pam.semestre} /></td>
                  <td><Cellule mesure={pam.annee} /></td>
                  <td><Renvois qualite={pam.qualite} /></td>
                  <td><Alertes nombreAlertes={pam.qualite ? pam.qualite.alertes : 0} /></td>
                  <td><Retards total={pam.retards || 0} /></td>
                  <td><Delai jours={pam.delai} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
      {ouvert && (
        <DetailPam
          detail={detail}
          chargement={chargement}
          erreur={erreurDetail}
          finPeriode={finPeriode}
          peutOuvrir={peutOuvrir}
          onOuvrirDossier={onOuvrirDossier}
          onFermer={() => choisir({ id: ouvert })}
        />
      )}
    </section>
  );
}

function DetailPam({ detail, chargement, erreur, finPeriode, peutOuvrir, onOuvrirDossier, onFermer }) {
  return (
    <div className="pam-detail">
      <div className="pam-detail-head">
        <h3>{detail?.nom || 'PAM'}</h3>
        <button type="button" className="direction-link" onClick={onFermer}>Fermer</button>
      </div>
      {chargement && <p className="direction-status">Chargement…</p>}
      {erreur && <div className="alert alert-danger">{erreur}</div>}
      {detail && (
        <>
        <p className="pam-etapes-lead">Délai par étape, pour les comptes créés ce mois. Un clic ne montre que les dossiers de ce PAM.</p>
        <EtapesLecture
          data={detail.etapes}
          finPeriode={finPeriode}
          pamId={detail.id}
          peutOuvrir={peutOuvrir}
          onOuvrirDossier={onOuvrirDossier}
        />
        <div className="pam-detail-grid">
          <ListeDossiers
            titre="En retard"
            texte="Dossiers qui attendent depuis plus de 24 heures."
            vide="Aucun dossier en attente depuis plus de 24 heures pour ce PAM."
            total={detail.retards?.total || 0}
            dossiers={detail.retards?.dossiers || []}
            peutOuvrir={peutOuvrir}
            onOuvrirDossier={onOuvrirDossier}
            mesure={(dossier) => `depuis ${nombre(dossier.heures)} h`}
            precision={(dossier) => ETAPE_LABEL[dossier.etape] || ''}
          />
          <ListeDossiers
            titre={`Créations les plus lentes${detail.mois ? ` · ${detail.mois}` : ''}`}
            texte="Comptes Moov Money créés ce mois, du plus long délai au plus court."
            vide="Aucune création ce mois-ci pour ce PAM."
            total={detail.lentes?.total || 0}
            dossiers={detail.lentes?.dossiers || []}
            peutOuvrir={peutOuvrir}
            onOuvrirDossier={onOuvrirDossier}
            mesure={(dossier) => `${nombre(dossier.jours)} j`}
            precision={() => ''}
          />
        </div>
        </>
      )}
    </div>
  );
}

function ListeDossiers({ titre, texte, vide, total, dossiers, peutOuvrir, onOuvrirDossier, mesure, precision }) {
  return (
    <div>
      <h4>{titre}</h4>
      <p>{texte}</p>
      {total === 0 ? (
        <p className="direction-status">{vide}</p>
      ) : (
        <>
          {total > dossiers.length && (
            <p className="direction-status">
              {nombre(dossiers.length)} dossiers, sur {nombre(total)}.
            </p>
          )}
          <ul className="blocage-list">
            {dossiers.map((dossier) => (
              <li key={dossier.id}>
                <button
                  type="button"
                  disabled={!peutOuvrir}
                  onClick={() => peutOuvrir && onOuvrirDossier(dossier.id)}
                >
                  <strong>{dossier.nom}</strong>
                  <span>{[dossier.lieu, precision(dossier)].filter(Boolean).join(' · ') || 'Lieu non renseigné'}</span>
                  <em>{mesure(dossier)}</em>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const RYTHME = {
  avance: 'En avance',
  rythme: 'Dans le rythme',
  retard: 'En retard',
  atteint: 'Atteint',
  depasse: 'Dépassé',
};

function Renvois({ qualite }) {
  if (!qualite || !qualite.enroles || qualite.taux === null || qualite.taux === undefined) return '—';
  return (
    <span className="objectif-cell">
      <strong className={qualite.taux >= 20 ? 'rythme-retard' : ''}>{nombre(qualite.taux)} %</strong>
      <span>{nombre(qualite.renvoyes)} sur {nombre(qualite.enroles)}</span>
    </span>
  );
}

function Delai({ jours }) {
  if (jours === null || jours === undefined || Number.isNaN(Number(jours))) return '—';
  return <span>{nombre(jours)} j</span>;
}

function Retards({ total }) {
  const valeur = total || 0;
  return <span className={valeur > 0 ? 'rythme-retard' : ''}>{nombre(valeur)}</span>;
}

function Alertes({ nombreAlertes }) {
  const total = nombreAlertes || 0;
  return (
    <span className={total > 0 ? 'rythme-retard' : ''}>
      {nombre(total)}
    </span>
  );
}

function phraseDateEgale(periodes) {
  const fenetre = periodes?.dateEgale;
  if (!fenetre?.actuel || !fenetre?.avant) return 'le jour atteint ce mois et le même jour du mois d’avant';
  return `le ${fenetre.actuel} et le ${fenetre.avant}`;
}

function signeEcart(delta) {
  if (delta > 0) return { classe: 'rythme-avance', signe: '+' };
  if (delta < 0) return { classe: 'rythme-retard', signe: '−' };
  return { classe: '', signe: '' };
}

function Comparaison({ actuel, precedent }) {
  const avant = precedent || 0;
  const delta = (actuel || 0) - avant;
  const { classe, signe } = signeEcart(delta);
  return (
    <span className="objectif-cell">
      <strong>{nombre(avant)}</strong>
      <span className={classe}>{signe}{nombre(Math.abs(delta))}</span>
    </span>
  );
}

function DateEgale({ valeur, avant }) {
  const ligne = valeur || {};
  const actuel = ligne.realise || 0;
  const precedent = ligne.avant || 0;
  const delta = Number.isFinite(ligne.ecart) ? ligne.ecart : actuel - precedent;
  const { classe, signe } = signeEcart(delta);
  return (
    <span className="objectif-cell">
      <strong>{nombre(actuel)}</strong>
      <span>{nombre(precedent)}{avant ? ` au ${avant}` : ''}</span>
      <span className={classe}>{signe}{nombre(Math.abs(delta))}</span>
    </span>
  );
}

function Reseau({ reseau, periodes }) {
  if (!reseau || !reseau.pam) return null;
  const cartes = [
    { id: 'mois', titre: 'Mois', periode: periodes.mois },
    { id: 'semestre', titre: '6 mois', periode: periodes.semestre },
    { id: 'annee', titre: 'Année', periode: periodes.annee },
  ];
  return (
    <div className="reseau">
      <p>Total des {nombre(reseau.pam)} PAM actifs. La cible du réseau est la cible d’un PAM, multipliée par leur nombre.</p>
      <div className="direction-kpis">
        {cartes.map((carte) => (
          <ReseauCarte
            key={carte.id}
            titre={carte.titre}
            periode={carte.periode}
            mesure={reseau[carte.id]}
            pam={reseau.pam}
            dateEgale={carte.id === 'mois' ? reseau.dateEgale : null}
            fenetre={carte.id === 'mois' ? periodes.dateEgale : null}
          />
        ))}
      </div>
    </div>
  );
}

function ReseauCarte({ titre, periode, mesure, pam, dateEgale, fenetre }) {
  const valeur = mesure || {};
  const cible = Number.isInteger(valeur.objectif);
  const unitaire = cible && pam ? valeur.objectif / pam : null;
  const comparaison = dateEgale || null;
  const delta = comparaison ? (Number.isFinite(comparaison.ecart) ? comparaison.ecart : 0) : 0;
  const { classe, signe } = signeEcart(delta);
  return (
    <article className="kpi">
      <span>{titre}{periode ? ` · ${periode}` : ''}</span>
      <strong>{cible ? `${nombre(valeur.realise)} / ${nombre(valeur.objectif)}` : nombre(valeur.realise)}</strong>
      {cible && unitaire !== null && <em>{nombre(pam)} PAM × {nombre(unitaire)}</em>}
      {cible && valeur.reste > 0 && <em>Écart {nombre(valeur.reste)}</em>}
      {cible && !valeur.clos && Number.isInteger(valeur.projection) && <em>Fin ~ {nombre(valeur.projection)}</em>}
      {cible && valeur.statut && <em className={`rythme rythme-${valeur.statut}`}>{RYTHME[valeur.statut] || ''}</em>}
      {comparaison && fenetre && (
        <em>
          {nombre(comparaison.realise)} au {fenetre.actuel}
          {' · '}
          {nombre(comparaison.avant)} au {fenetre.avant}
          {' · '}
          <span className={classe}>{signe}{nombre(Math.abs(delta))}</span>
        </em>
      )}
    </article>
  );
}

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

function Couverture({ data }) {
  const couverture = data || { total: 0, vides: 0, lignes: [], label: '' };
  const complet = couverture.total > 0 && couverture.vides === 0;
  return (
    <section className="direction-section">
      <h2>Couverture{couverture.label ? ` · ${couverture.label}` : ''}</h2>
      <p>
        {couverture.total === 0
          ? 'Le référentiel géographique ne contient aucune moughataa.'
          : complet
            ? 'Chaque moughataa du référentiel a au moins un enrôlement ce mois-ci.'
            : `${nombre(couverture.vides)} moughataa${couverture.vides > 1 ? 's' : ''} sur ${nombre(couverture.total)} n’ont aucun enrôlement ce mois-ci. Le PAM est celui dont la zone couvre la wilaya, ou qui est rattaché à la moughataa.`}
      </p>
      {couverture.lignes.length > 0 && (
        <div className="direction-table-wrap couverture-table">
          <table className="direction-table">
            <thead>
              <tr>
                <th>Wilaya</th>
                <th>Moughataa</th>
                <th>PAM</th>
                <th>Enrôlements</th>
              </tr>
            </thead>
            <tbody>
              {couverture.lignes.map((ligne) => (
                <tr key={`${ligne.wilaya}-${ligne.moughataa}`}>
                  <th scope="row">{ligne.wilaya}</th>
                  <td>{ligne.moughataa}</td>
                  <td>{ligne.pam || 'Aucun PAM'}</td>
                  <td>0</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Equipes({ data, finPeriode, peutOuvrir, onOuvrirDossier }) {
  const equipes = data || { total: 0, vides: 0, lignes: [], label: '' };
  const lignes = equipes.lignes || [];
  const complet = equipes.total > 0 && equipes.vides === 0;
  const [ouvert, setOuvert] = useState('');
  const [detail, setDetail] = useState(null);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const demande = useRef(0);

  useEffect(() => {
    demande.current += 1;
    setOuvert('');
    setDetail(null);
    setErreur('');
    setChargement(false);
  }, [finPeriode, data]);

  const choisir = async (equipe) => {
    if (!equipe.id || ouvert === equipe.id) {
      demande.current += 1;
      setOuvert('');
      setDetail(null);
      setErreur('');
      setChargement(false);
      return;
    }
    const ticket = demande.current + 1;
    demande.current = ticket;
    setOuvert(equipe.id);
    setDetail(null);
    setChargement(true);
    setErreur('');
    try {
      const token = localStorage.getItem('token');
      const fin = new Date(finPeriode);
      fin.setHours(23, 59, 59, 999);
      const params = new URLSearchParams({ endDate: fin.toISOString() });
      const res = await axios.get(`${API_BASE_URL}/api/direction/equipe/${equipe.id}?${params.toString()}`, {
        headers: { 'x-auth-token': token },
      });
      if (demande.current !== ticket) return;
      setDetail(res.data);
    } catch (err) {
      if (demande.current !== ticket) return;
      setErreur(err.response?.data?.msg || 'Le détail de cette équipe n’a pas pu être chargé.');
    } finally {
      if (demande.current === ticket) setChargement(false);
    }
  };

  return (
    <section className="direction-section">
      <h2>Équipes{equipes.label ? ` · ${equipes.label}` : ''}</h2>
      <p>
        {equipes.total === 0
          ? 'Aucune équipe active.'
          : complet
            ? 'Chaque équipe active a au moins un enrôlement ce mois-ci. En retard compte les dossiers en attente depuis plus de 24 heures. Un clic sur le nom ouvre les dossiers.'
            : `${nombre(equipes.vides)} équipe${equipes.vides > 1 ? 's' : ''} active${equipes.vides > 1 ? 's' : ''} sur ${nombre(equipes.total)} n’ont aucun enrôlement ce mois-ci. En retard compte les dossiers en attente depuis plus de 24 heures. Un clic sur le nom ouvre les dossiers.`}
      </p>
      {lignes.length > 0 && (
        <div className="direction-table-wrap couverture-table equipe-table">
          <table className="direction-table">
            <thead>
              <tr>
                <th>Équipe</th>
                <th>Commune</th>
                <th>SAM</th>
                <th>PAM</th>
                <th>Enrôlés</th>
                <th>Créés</th>
                <th>Livrés</th>
                <th>En retard</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((ligne) => (
                <tr key={ligne.id || ligne.equipe} className={ouvert === ligne.id ? 'is-open' : ''}>
                  <th scope="row">
                    <button
                      type="button"
                      className="pam-open"
                      aria-expanded={ouvert === ligne.id}
                      onClick={() => choisir(ligne)}
                    >
                      {ligne.equipe}
                    </button>
                  </th>
                  <td>{ligne.commune || '—'}</td>
                  <td>{ligne.sam || 'Aucun SAM'}</td>
                  <td>{ligne.pam || 'Aucun PAM'}</td>
                  <td>{nombre(ligne.enroles)}</td>
                  <td>{nombre(ligne.crees)}</td>
                  <td>{nombre(ligne.livres)}</td>
                  <td><Retards total={ligne.retards || 0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ouvert && (
        <div className="pam-detail">
          <div className="pam-detail-head">
            <h3>{detail ? detail.equipe : 'Équipe'}</h3>
            <button type="button" className="direction-link" onClick={() => choisir({ id: ouvert })}>Fermer</button>
          </div>
          {chargement && <p className="direction-status">Chargement…</p>}
          {erreur && <div className="alert alert-danger">{erreur}</div>}
          {detail && (
            <div className="pam-detail-grid">
              <ListeDossiers
                titre={`Enrôlés${detail.mois ? ` · ${detail.mois}` : ''}`}
                texte="Marchands enrôlés ce mois-ci par cette équipe."
                vide="Aucun enrôlement ce mois-ci."
                total={detail.enroles?.total || 0}
                dossiers={detail.enroles?.dossiers || []}
                peutOuvrir={peutOuvrir}
                onOuvrirDossier={onOuvrirDossier}
                mesure={(dossier) => dossier.statut || ''}
                precision={() => ''}
              />
              <ListeDossiers
                titre="En attente"
                texte="Dossiers de cette équipe en attente depuis plus de 24 heures."
                vide="Aucun dossier en attente depuis plus de 24 heures."
                total={detail.retards?.total || 0}
                dossiers={detail.retards?.dossiers || []}
                peutOuvrir={peutOuvrir}
                onOuvrirDossier={onOuvrirDossier}
                mesure={(dossier) => `depuis ${nombre(dossier.heures)} h`}
                precision={(dossier) => ETAPE_LABEL[dossier.etape] || ''}
              />
            </div>
          )}
        </div>
      )}
    </section>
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
