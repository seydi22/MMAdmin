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
              finPeriode={endDate}
              peutOuvrir={peutOuvrir}
              onOuvrirDossier={(id) => navigate(`/merchants/${id}`)}
              onRegler={localStorage.getItem('userRole') === 'admin' ? () => navigate('/settings?section=objectifs') : null}
            />

            <EtapesSection data={data.etapes} />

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

function EtapesLecture({ data }) {
  return (
    <div className="direction-kpis etapes-kpis">
      {ETAPES_DELAI.map((item) => {
        const row = data && data[item.id];
        return (
          <article key={item.id} className="kpi">
            <span>{item.label}</span>
            <strong>{joursEtape(row)}</strong>
            <em>{compteEtape(row)}</em>
          </article>
        );
      })}
    </div>
  );
}

function EtapesSection({ data }) {
  const etapes = data || {};
  return (
    <section className="direction-section">
      <h2>Délai par étape{etapes.label ? ` · ${etapes.label}` : ''}</h2>
      <p>
        Médiane, en jours, pour les comptes créés ce mois. SAM part de l’enrôlement. CAM ne compte que les marchands Gros. PAM part de l’étape d’avant. La création part de la dernière validation terrain. Le QR part de la création, pour les dossiers déjà livrés. Une étape non franchie n’entre pas dans la médiane. Le jour même compte pour 0 j.
      </p>
      <EtapesLecture data={etapes} />
    </section>
  );
}

function Kpi({ label, value }) {
  return (
    <article className="kpi">
      <span>{label}</span>
      <strong>{nombre(value)}</strong>
    </article>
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
          ? `Même cible pour chaque PAM, en marchands ${String(objectifs.indicateurLabel || '').toLowerCase()}. Le dernier chiffre de la cible est l’estimation de fin de période. Mois d’avant reprend le même indicateur, et l’écart avec le mois en cours. Le taux de renvoi porte sur les dossiers enrôlés ce mois. En retard compte les dossiers qui attendent depuis plus de 24 heures. Le délai est la médiane, en jours, entre l’enrôlement et la création. Un clic sur le nom ouvre ces dossiers.`
          : `Aucune cible n’est fixée. Mois d’avant compare quand même les marchands ${String(objectifs?.indicateurLabel || 'créés').toLowerCase()} du mois en cours à ceux du mois précédent. Le taux de renvoi porte sur les dossiers enrôlés ce mois. Un clic sur le nom ouvre les dossiers en retard et les créations les plus lentes.`}
      </p>
      {onRegler && (
        <button type="button" className="direction-link" onClick={onRegler}>
          Régler les objectifs
        </button>
      )}
      {(objectifs.pams || []).length > 0 && (
        <div className="direction-table-wrap">
          <table className="direction-table">
            <thead>
              <tr>
                <th>PAM</th>
                <th>Mois{periodes.mois ? ` · ${periodes.mois}` : ''}</th>
                <th>Mois d’avant{periodes.precedent ? ` · ${periodes.precedent}` : ''}</th>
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
      )}
      {ouvert && (
        <DetailPam
          detail={detail}
          chargement={chargement}
          erreur={erreurDetail}
          peutOuvrir={peutOuvrir}
          onOuvrirDossier={onOuvrirDossier}
          onFermer={() => choisir({ id: ouvert })}
        />
      )}
    </section>
  );
}

function DetailPam({ detail, chargement, erreur, peutOuvrir, onOuvrirDossier, onFermer }) {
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
        <p className="pam-etapes-lead">Délai par étape, pour les comptes créés ce mois.</p>
        <EtapesLecture data={detail.etapes} />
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

function Comparaison({ actuel, precedent }) {
  const avant = precedent || 0;
  const delta = (actuel || 0) - avant;
  const classe = delta > 0 ? 'rythme-avance' : delta < 0 ? 'rythme-retard' : '';
  const signe = delta > 0 ? '+' : delta < 0 ? '−' : '';
  return (
    <span className="objectif-cell">
      <strong>{nombre(avant)}</strong>
      <span className={classe}>{signe}{nombre(Math.abs(delta))}</span>
    </span>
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
