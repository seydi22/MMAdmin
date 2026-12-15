import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import Modal from '../components/Modal/Modal';
import API_BASE_URL from '../config/apiConfig';
import {
  STATUT_REJETE_DEFINITIF,
  formatMerchantStatutLabel,
  isMerchantLockedDefinitive,
  canAdminRejectDefinitive,
} from '../utils/merchantStatus';
import { formatRecruiterLabel, getAgentIdFromRecruiterRef } from '../utils/recruiterDisplay';
import { resolveImageUrl } from '../utils/imageUrl';
import { canSee } from '../utils/portalAccess';
import './MerchantDetail.css';
import { MapContainer, Marker, Popup } from 'react-leaflet';
import { MapBaseLayer } from '../components/MapBase';
import { formatMsisdn } from '../utils/saisie';
import { FaArrowLeft, FaTimes, FaDownload, FaEye } from 'react-icons/fa';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

function jour(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR');
}

function jourHeure(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR');
}

function piecesDu(merchant) {
  const items = [];
  if (merchant.photoEnseigneUrl) items.push({ label: 'Photo de l’enseigne', url: merchant.photoEnseigneUrl });
  const piece = merchant.pieceIdentite || {};
  if (piece.cniRectoUrl) items.push({ label: 'CNI recto', url: piece.cniRectoUrl });
  if (piece.cniVersoUrl) items.push({ label: 'CNI verso', url: piece.cniVersoUrl });
  if (piece.passeportUrl) items.push({ label: piece.type === 'passeport' ? 'Passeport' : 'Pièce d’identité', url: piece.passeportUrl });
  if (merchant.qrCodePhotoUrl) items.push({ label: 'QR code posé', url: merchant.qrCodePhotoUrl });
  if (merchant.paymentTestPhotoUrl) items.push({ label: 'Test de paiement', url: merchant.paymentTestPhotoUrl });
  return items;
}

function activiteDe(merchant) {
  const lignes = [];
  if (merchant.createdAt) lignes.push({ at: merchant.createdAt, label: 'Création du dossier', tone: 'info' });
  (merchant.validationHistorique || []).forEach((row) => {
    const etape = row.etape ? String(row.etape).toUpperCase() : '';
    if (row.action === 'rejete') lignes.push({ at: row.at, label: etape ? `Renvoyé (${etape})` : 'Renvoyé en correction', tone: 'warn' });
    else if (row.action === 'soumis') lignes.push({ at: row.at, label: 'Dossier soumis', tone: 'info' });
    else lignes.push({ at: row.at, label: etape ? `Validé ${etape}` : 'Validé', tone: 'ok' });
  });
  if (merchant.validatedBySupervisorAt) lignes.push({ at: merchant.validatedBySupervisorAt, label: 'Validation terrain terminée', tone: 'ok' });
  if (merchant.validatedAt) lignes.push({ at: merchant.validatedAt, label: 'Validation finale', tone: 'ok' });
  if (merchant.deliveredAt) lignes.push({ at: merchant.deliveredAt, label: 'Livraison', tone: 'ok' });
  if (merchant.statut === STATUT_REJETE_DEFINITIF) {
    lignes.push({ at: merchant.lastModifiedAt || merchant.validatedAt || merchant.createdAt, label: 'Rejet définitif', tone: 'bad' });
  }
  return lignes
    .filter((ligne) => ligne.at)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 8);
}

function envoiCps(merchant) {
  const status = merchant.cpsIntegration && merchant.cpsIntegration.status;
  if (status === 'success') return 'Transmise';
  if (status === 'failed') return 'Échec d’envoi';
  if (status === 'in_progress') return 'En cours d’envoi';
  return 'Stockée, pas encore transmise';
}

const MerchantDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [merchant, setMerchant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [modalImage, setModalImage] = useState(null);
  const previewArmed = useRef(false);
  const [showDefinitiveModal, setShowDefinitiveModal] = useState(false);
  const [definitiveReason, setDefinitiveReason] = useState('');
  const [definitiveSubmitting, setDefinitiveSubmitting] = useState(false);
  const [enrolledByLabel, setEnrolledByLabel] = useState('loading');
  const [onglet, setOnglet] = useState('apercu');

  const openImagePreview = (event, url) => {
    event.preventDefault();
    event.stopPropagation();
    if (!url) return;
    previewArmed.current = false;
    setModalImage(resolveImageUrl(url));
  };

  useEffect(() => {
    if (!modalImage) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    previewArmed.current = false;

    const onKeyDown = (event) => {
      if (event.key === 'Escape') setModalImage(null);
    };
    const onPointerDown = (event) => {
      if (!previewArmed.current) return;
      const dialog = document.getElementById('photo-preview-dialog');
      if (dialog && dialog.contains(event.target)) return;
      setModalImage(null);
    };

    window.addEventListener('keydown', onKeyDown);
    const armTimer = window.setTimeout(() => {
      previewArmed.current = true;
      document.addEventListener('pointerdown', onPointerDown);
    }, 0);

    return () => {
      window.clearTimeout(armTimer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [modalImage]);

  useEffect(() => {
    const fetchMerchant = async () => {
      setLoading(true);
      const token = localStorage.getItem('token');
      if (!token) {
        setError('Authentification requise.');
        setLoading(false);
        return;
      }
      try {
        const res = await axios.get(`${API_BASE_URL}/api/merchants/${id}`, {
          headers: { 'x-auth-token': token },
        });
        setMerchant(res.data);
      } catch (err) {
        setError('Erreur lors du chargement des détails du marchand.');
      } finally {
        setLoading(false);
      }
    };

    fetchMerchant();
  }, [id]);

  useEffect(() => {
    if (!merchant) return;
    setEnrolledByLabel('loading');
    const ref = merchant.agentRecruteurId;
    if (!ref) {
      setEnrolledByLabel('N/A');
      return;
    }
    if (typeof ref === 'object' && ref !== null) {
      const fromApi = formatRecruiterLabel(ref);
      if (fromApi) {
        setEnrolledByLabel(fromApi);
        return;
      }
    }
    const agentId = getAgentIdFromRecruiterRef(ref);
    if (!agentId) {
      setEnrolledByLabel('N/A');
      return;
    }
    const token = localStorage.getItem('token');
    if (!token) {
      setEnrolledByLabel('N/A');
      return;
    }
    let cancelled = false;
    axios
      .get(`${API_BASE_URL}/api/agents/${agentId}`, {
        headers: { 'x-auth-token': token },
      })
      .then((res) => {
        if (cancelled) return;
        setEnrolledByLabel(formatRecruiterLabel(res.data) || 'N/A');
      })
      .catch(() => {
        if (cancelled) return;
        setEnrolledByLabel('N/A');
      });
    return () => {
      cancelled = true;
    };
  }, [merchant]);

  const getStatusBadge = (status) => {
    if (!status) return 'status-badge-default';
    if (status === STATUT_REJETE_DEFINITIF) return 'status-badge-rejete-definitif';
    switch (status.toLowerCase()) {
      case 'validé':
      case 'validé_par_superviseur':
        return 'status-badge-validated';
      case 'cree':
        return 'status-badge-created';
      case 'en attente':
        return 'status-badge-pending';
      case 'rejeté':
        return 'status-badge-rejected';
      case 'livré':
        return 'status-badge-delivered';
      default:
        return 'status-badge-default';
    }
  };

  const refreshMerchant = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    const res = await axios.get(`${API_BASE_URL}/api/merchants/${id}`, {
      headers: { 'x-auth-token': token },
    });
    setMerchant(res.data);
  };

  const handleDefinitiveReject = async () => {
    const reason = definitiveReason.trim();
    if (!reason) {
      alert('La raison du rejet définitif est obligatoire.');
      return;
    }
    setDefinitiveSubmitting(true);
    try {
      const token = localStorage.getItem('token');
      await axios.post(
        `${API_BASE_URL}/api/merchants/admin-reject-definitive/${id}`,
        { rejectionReason: reason },
        { headers: { 'x-auth-token': token } }
      );
      setShowDefinitiveModal(false);
      setDefinitiveReason('');
      await refreshMerchant();
    } catch (err) {
      const msg = err.response?.data?.msg || err.message || 'Échec du rejet définitif.';
      alert(msg);
    } finally {
      setDefinitiveSubmitting(false);
    }
  };

  const DetailItem = ({ label, value }) => (
    <div className="detail-item">
      <span className="detail-label">{label}</span>
      <span className="detail-value">{value || 'N/A'}</span>
    </div>
  );

  if (loading) return <div className="loading-container">Chargement...</div>;
  if (error) return <div className="error-container">{error}</div>;
  if (!merchant) return <div className="error-container">Aucun marchand trouvé.</div>;

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content-details">
        <button
          type="button"
          className="fiche-crumb"
          onClick={() => navigate(canSee('marchands') ? '/merchants' : '/merchants/pending-validation')}
        >
          <FaArrowLeft /> Marchands / Détails
        </button>
        <header className="fiche-head">
          <button
            type="button"
            className="fiche-enseigne"
            onMouseDown={(event) => openImagePreview(event, merchant.photoEnseigneUrl)}
            aria-label="Agrandir la photo de l’enseigne"
          >
            <img src={resolveImageUrl(merchant.photoEnseigneUrl)} alt={`Enseigne de ${merchant.nom}`} />
          </button>
          <div className="fiche-identite">
            <div className="fiche-title-line">
              <h1 className="merchant-name">{merchant.nom}</h1>
              <span className={`status-badge ${getStatusBadge(merchant.statut)}`}>
                {formatMerchantStatutLabel(merchant.statut)}
              </span>
            </div>
            <p className="merchant-shortcode">ShortCode : <strong>{merchant.shortCode || '—'}</strong></p>
            <p className="fiche-created">Créé le {jour(merchant.createdAt) || '—'}</p>
          </div>
          <div className="details-header-actions">
            {canSee('validation') && canAdminRejectDefinitive(merchant.statut) && (
              <button
                type="button"
                className="btn-definitive-reject"
                onClick={() => setShowDefinitiveModal(true)}
              >
                Rejet définitif (admin)
              </button>
            )}
            <button type="button" className="btn-back" onClick={() => navigate(canSee('marchands') ? '/merchants' : '/merchants/pending-validation')}>
              <FaArrowLeft /> Retour à la liste
            </button>
          </div>
        </header>

        {isMerchantLockedDefinitive(merchant.statut) && (
          <div className="merchant-locked-banner" role="status">
            Cet enrôlement est rejeté définitivement et ne peut plus être modifié ni validé.
          </div>
        )}

        <div className="fiche-tabs" role="tablist">
          {[
            ['apercu', 'Vue d’ensemble'],
            ['entreprise', 'Entreprise'],
            ['lieu', 'Localisation'],
            ['operateurs', `Opérateurs (${(merchant.operators || []).length})`],
            ['pieces', `Documents (${piecesDu(merchant).length})`],
          ].map(([idOnglet, label]) => (
            <button
              key={idOnglet}
              type="button"
              role="tab"
              aria-selected={onglet === idOnglet}
              className={onglet === idOnglet ? 'is-active' : ''}
              onClick={() => setOnglet(idOnglet)}
            >
              {label}
            </button>
          ))}
        </div>

        {onglet === 'apercu' && (
          <div className="fiche-overview">
          <div className="fiche-grid">
            <section className="card-details">
              <div className="card-header-details"><h3>Informations générales</h3></div>
              <div className="card-body-details fiche-pairs">
                <DetailItem label="Enrôlé par" value={enrolledByLabel === 'loading' ? 'Chargement…' : enrolledByLabel} />
                <DetailItem label="Date d’enrôlement" value={jour(merchant.createdAt)} />
                <DetailItem label="Fin de validation terrain" value={jour(merchant.validatedBySupervisorAt)} />
                <DetailItem label="Date de validation finale" value={jour(merchant.validatedAt)} />
                <DetailItem label="Date de livraison" value={merchant.deliveredAt ? jour(merchant.deliveredAt) : 'En attente de livraison'} />
                <DetailItem label="Secteur d’activité" value={merchant.secteur} />
                <DetailItem label="Nature / catégorie" value={[merchant.typeCommerce, merchant.categorie, merchant.taille ? `Taille : ${merchant.taille}` : ''].filter(Boolean).join(' · ')} />
                <DetailItem label="NIF / RC" value={[merchant.nif, merchant.rc].filter(Boolean).join(' / ')} />
                {merchant.rejectionReason && <DetailItem label="Motif de rejet" value={merchant.rejectionReason} />}
              </div>
            </section>
            <MatriceCarte merchant={merchant} />
            <section className="card-details">
              <div className="card-header-details"><h3>Informations du gérant</h3></div>
              <div className="card-body-details fiche-pairs">
                <DetailItem label="Nom" value={merchant.nomGerant} />
                <DetailItem label="Prénom" value={merchant.prenomGerant} />
                <DetailItem label="Téléphone" value={merchant.contact ? formatMsisdn(merchant.contact) : ''} />
                <DetailItem label="Rôle" value="Gérant principal" />
              </div>
            </section>
            <section className="card-details">
              <div className="card-header-details"><h3>Localisation</h3></div>
              <div className="fiche-lieu">
                <div className="card-body-details fiche-pairs">
                  <DetailItem label="Région" value={merchant.region} />
                  <DetailItem label="Moughataa" value={merchant.ville} />
                  <DetailItem label="Commune" value={merchant.commune} />
                  <DetailItem label="Localité" value={merchant.localite} />
                  <DetailItem label="Coordonnées GPS" value={Number.isFinite(Number(merchant.latitude)) ? `${merchant.latitude}, ${merchant.longitude}` : ''} />
                </div>
                <FicheCarte latitude={merchant.latitude} longitude={merchant.longitude} nom={merchant.nom} />
              </div>
            </section>
          </div>
          <HistoriqueFiche merchant={merchant} />
          </div>
        )}

        {onglet === 'entreprise' && (
          <section className="card-details">
            <div className="card-header-details"><h3>Entreprise</h3></div>
            <div className="card-body-details fiche-pairs">
              <DetailItem label="Secteur" value={merchant.secteur} />
              <DetailItem label="Catégorie" value={merchant.categorie} />
              <DetailItem label="Nature" value={merchant.typeCommerce} />
              <DetailItem label="Taille" value={merchant.taille} />
              <DetailItem label="NIF" value={merchant.nif} />
              <DetailItem label="RC" value={merchant.rc} />
              <DetailItem label="Adresse" value={merchant.adresse} />
              <DetailItem label="Contact" value={merchant.contact ? formatMsisdn(merchant.contact) : ''} />
              <DetailItem label="Gérant" value={`${merchant.prenomGerant || ''} ${merchant.nomGerant || ''}`.trim()} />
            </div>
          </section>
        )}

        {onglet === 'lieu' && (
          <section className="card-details">
            <div className="card-header-details"><h3>Localisation</h3></div>
            <div className="fiche-lieu fiche-lieu-page">
              <div className="card-body-details fiche-pairs">
                <DetailItem label="Région" value={merchant.region} />
                <DetailItem label="Moughataa" value={merchant.ville} />
                <DetailItem label="Commune" value={merchant.commune} />
                <DetailItem label="Localité" value={merchant.localite} />
                <DetailItem label="Adresse" value={merchant.adresse} />
                <DetailItem label="Coordonnées GPS" value={Number.isFinite(Number(merchant.latitude)) ? `${merchant.latitude}, ${merchant.longitude}` : ''} />
              </div>
              <FicheCarte latitude={merchant.latitude} longitude={merchant.longitude} nom={merchant.nom} />
            </div>
          </section>
        )}

        {onglet === 'operateurs' && (
          <section className="card-details">
            <div className="card-header-details"><h3>Opérateurs</h3></div>
            <div className="card-body-details">
              {(merchant.operators || []).length === 0 ? (
                <p className="fiche-vide">Aucun opérateur sur ce dossier.</p>
              ) : (
                <div className="fiche-table-wrap">
                  <table className="fiche-table">
                    <thead>
                      <tr>
                        <th>Nom</th>
                        <th>Téléphone</th>
                        <th>NNI</th>
                        <th>ShortCode</th>
                      </tr>
                    </thead>
                    <tbody>
                      {merchant.operators.map((op, index) => (
                        <tr key={op._id || `${op.nni}-${index}`}>
                          <td>{`${op.prenom || ''} ${op.nom || ''}`.trim() || '—'}</td>
                          <td>{op.telephone ? formatMsisdn(op.telephone) : '—'}</td>
                          <td>{op.nni || '—'}</td>
                          <td>{op.shortCode || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {onglet === 'pieces' && (
          <div className="fiche-docs">
            <section className="card-details">
              <div className="card-header-details"><h3>Documents du marchand</h3></div>
              <div className="card-body-details">
                {piecesDu(merchant).length === 0 ? (
                  <p className="fiche-vide">Aucune pièce jointe.</p>
                ) : (
                  <div className="fiche-doc-grid">
                    {piecesDu(merchant).map((piece) => (
                      <article key={piece.label} className="fiche-doc">
                        <h6>{piece.label}</h6>
                        <img src={resolveImageUrl(piece.url)} alt={piece.label} />
                        <button type="button" onMouseDown={(event) => openImagePreview(event, piece.url)}>
                          <FaEye aria-hidden="true" /> Aperçu
                        </button>
                        <a href={resolveImageUrl(piece.url)} download target="_blank" rel="noopener noreferrer">
                          <FaDownload aria-hidden="true" /> Télécharger
                        </a>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </section>
            <HistoriqueFiche merchant={merchant} />
          </div>
        )}

        {modalImage && createPortal(
          <div
            id="photo-preview-overlay"
            className="modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Apercu photo"
          >
            <div
              id="photo-preview-dialog"
              className="modal-content-details"
              role="presentation"
            >
              <button
                type="button"
                className="modal-close-btn"
                onMouseDown={(event) => event.stopPropagation()}
                onClick={() => setModalImage(null)}
                aria-label="Fermer"
              >
                <FaTimes />
              </button>
              <img src={modalImage} alt="Apercu agrandi" />
            </div>
          </div>,
          document.body
        )}

        <Modal isOpen={showDefinitiveModal} onClose={() => !definitiveSubmitting && setShowDefinitiveModal(false)}>
          <h2 className="modal-definitive-title">Rejet définitif</h2>
          <p className="modal-definitive-hint">
            Cette action est irréversible. Indiquez la raison (obligatoire).
          </p>
          <textarea
            value={definitiveReason}
            onChange={(e) => setDefinitiveReason(e.target.value)}
            placeholder="Raison du rejet définitif…"
            rows={4}
            className="modal-definitive-textarea"
            disabled={definitiveSubmitting}
          />
          <div className="modal-definitive-actions">
            <button
              type="button"
              className="btn-back"
              disabled={definitiveSubmitting}
              onClick={() => setShowDefinitiveModal(false)}
            >
              Annuler
            </button>
            <button
              type="button"
              className="btn-definitive-reject"
              disabled={definitiveSubmitting || !definitiveReason.trim()}
              onClick={handleDefinitiveReject}
            >
              {definitiveSubmitting ? 'Envoi…' : 'Confirmer le rejet définitif'}
            </button>
          </div>
        </Modal>
      </main>
    </div>
  );
};

function HistoriqueFiche({ merchant }) {
  const lignes = activiteDe(merchant);
  return (
    <section className="card-details">
      <div className="card-header-details"><h3>Historique</h3></div>
      <div className="card-body-details">
        {lignes.length === 0 ? (
          <p className="fiche-vide">Aucun événement.</p>
        ) : (
          <ol className="fiche-timeline">
            {lignes.map((ligne) => (
              <li key={`${ligne.label}-${ligne.at}`} className={`is-${ligne.tone}`}>
                <time>{jourHeure(ligne.at)}</time>
                <strong>{ligne.label}</strong>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function nomSlot(slot) {
  if (!slot) return '—';
  return [slot.prenom, slot.nom].filter(Boolean).join(' ') || slot.role || '—';
}

function MatriceCarte({ merchant }) {
  const matrice = merchant.commissionMatrix;
  const lignes = [
    ['Membre 1', matrice && matrice.aam1],
    ['Membre 2', matrice && matrice.aam2],
    ['SAM', matrice && matrice.sam],
    ['PAM', matrice && matrice.pam],
    ['CAM', matrice && matrice.cam],
  ];
  return (
    <section className="card-details">
      <div className="card-header-details fiche-matrix-head">
        <h3>Matrice MSISDN</h3>
        {matrice?.capturedAt && <span>Figée le {jourHeure(matrice.capturedAt)}</span>}
      </div>
      <div className="card-body-details">
        {!matrice?.capturedAt ? (
          <p className="fiche-vide">Pas encore figée. Elle se fige à l’arrivée en validation finale.</p>
        ) : (
          <>
            <p className={`fiche-cps is-${(merchant.cpsIntegration && merchant.cpsIntegration.status) || 'idle'}`}>
              Envoi CPS : {envoiCps(merchant)}
            </p>
            <div className="fiche-matrix">
              {lignes.map(([label, slot]) => (
                <div key={label} className="fiche-matrix-row">
                  <span>{label}</span>
                  <strong>{nomSlot(slot)}</strong>
                  <span>{slot && slot.nni ? `NNI ${slot.nni}` : '—'}</span>
                  <span>{slot && slot.msisdn ? formatMsisdn(slot.msisdn) : '—'}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function FicheCarte({ latitude, longitude, nom }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return (
    <MapContainer center={[lat, lng]} zoom={15} scrollWheelZoom={false} className="fiche-map" attributionControl={false}>
      <MapBaseLayer />
      <Marker position={[lat, lng]}>
        <Popup>{nom}</Popup>
      </Marker>
    </MapContainer>
  );
}

export default MerchantDetail;
