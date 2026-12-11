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
import { FaUser, FaBuilding, FaFileAlt, FaArrowLeft, FaMapMarkerAlt, FaTimes } from 'react-icons/fa';
import { BiSupport } from 'react-icons/bi';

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

  const matrixSlotLabel = (slot) => {
    if (!slot) return '—';
    const name = [slot.prenom, slot.nom].filter(Boolean).join(' ') || slot.role || 'Compte';
    const parts = [name];
    if (slot.nni) parts.push(`NNI ${slot.nni}`);
    parts.push(slot.msisdn || 'MSISDN manquant');
    return parts.join(' — ');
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
        <header className="details-header">
          <div>
            <h1 className="merchant-name">{merchant.nom}</h1>
            <div className="merchant-shortcode">
              ShortCode: <strong>{merchant.shortCode || '—'}</strong>
            </div>
            <div className="header-meta">
              <span className={`status-badge ${getStatusBadge(merchant.statut)}`}>
                {formatMerchantStatutLabel(merchant.statut)}
              </span>
              {merchant.statut === 'en attente' && (
                <span>
                  {merchant.validationEtape === 'cam'
                    ? 'Étape CAM'
                    : merchant.validationEtape === 'pam'
                      ? 'Étape PAM'
                      : 'Étape SAM'}
                </span>
              )}
              {merchant.statut === 'rejeté' && <span>À corriger par l&apos;AAM</span>}
              <span>Date d'enrôlement: {new Date(merchant.createdAt).toLocaleDateString()}</span>
            </div>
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
            <button className="btn-back" onClick={() => navigate(canSee('marchands') ? '/merchants' : '/merchants/pending-validation')}>
              <FaArrowLeft /> Retour à la liste
            </button>
          </div>
        </header>

        {isMerchantLockedDefinitive(merchant.statut) && (
          <div className="merchant-locked-banner" role="status">
            Cet enrôlement est rejeté définitivement et ne peut plus être modifié ni validé.
          </div>
        )}

        <div className="details-grid">
          {/* General Info Card */}
          <div className="card-details">
            <div className="card-header-details">
              <FaFileAlt className="card-icon" />
              <h3>Informations générales</h3>
            </div>
            <div className="card-body-details">
              <DetailItem
                label="Enrôlé par"
                value={enrolledByLabel === 'loading' ? 'Chargement…' : enrolledByLabel}
              />
              {merchant.rejectionReason && (
                <DetailItem label="Motif de rejet" value={merchant.rejectionReason} />
              )}
              <DetailItem label="Fin de validation terrain" value={merchant.validatedBySupervisorAt ? new Date(merchant.validatedBySupervisorAt).toLocaleDateString() : 'N/A'} />
              <DetailItem label="Date de validation finale" value={merchant.validatedAt ? new Date(merchant.validatedAt).toLocaleDateString() : 'N/A'} />
              <DetailItem label="Date de livraison" value={merchant.deliveredAt ? new Date(merchant.deliveredAt).toLocaleDateString() : 'en attente de livraison'} />
            </div>
          </div>

          {merchant.commissionMatrix?.capturedAt && (
            <div className="card-details full-width">
              <div className="card-header-details">
                <FaFileAlt className="card-icon" />
                <h3>Matrice MSISDN</h3>
              </div>
              <div className="card-body-details grid-col-2">
                <DetailItem label="Figée le" value={new Date(merchant.commissionMatrix.capturedAt).toLocaleString()} />
                <DetailItem label="Envoi CPS" value="Stockée, pas encore transmise" />
                <DetailItem label="Membre 1" value={matrixSlotLabel(merchant.commissionMatrix.aam1)} />
                <DetailItem label="Membre 2" value={matrixSlotLabel(merchant.commissionMatrix.aam2)} />
                <DetailItem label="SAM" value={matrixSlotLabel(merchant.commissionMatrix.sam)} />
                <DetailItem label="CAM" value={matrixSlotLabel(merchant.commissionMatrix.cam)} />
                <DetailItem label="PAM" value={matrixSlotLabel(merchant.commissionMatrix.pam)} />
              </div>
            </div>
          )}

          {/* Manager Info Card */}
          <div className="card-details">
            <div className="card-header-details">
              <FaUser className="card-icon" />
              <h3>Informations du gérant</h3>
            </div>
            <div className="card-body-details">
              <DetailItem label="Nom" value={merchant.nomGerant} />
              <DetailItem label="Prénom" value={merchant.prenomGerant} />
            </div>
          </div>

          {/* Company Info Card */}
          <div className="card-details full-width">
            <div className="card-header-details">
              <FaBuilding className="card-icon" />
              <h3>Informations de l'entreprise</h3>
            </div>
            <div className="card-body-details grid-col-2">
              <DetailItem label="Secteur" value={merchant.secteur} />
              <DetailItem label="Catégorie" value={merchant.categorie} />
              <DetailItem label="Nature" value={merchant.typeCommerce} />
              <DetailItem label="Taille" value={merchant.taille} />
              <DetailItem label="NIF" value={merchant.nif} />
              <DetailItem label="RC" value={merchant.rc} />
              <DetailItem label="Adresse" value={merchant.adresse} />
              <DetailItem label="Contact" value={merchant.contact} />
            </div>
          </div>
          
          {/* Location Info Card */}
          <div className="card-details full-width">
            <div className="card-header-details">
              <FaMapMarkerAlt className="card-icon" />
              <h3>Localisation</h3>
            </div>
            <div className="card-body-details grid-col-2">
                <DetailItem label="Région" value={merchant.region} />
                <DetailItem label="Moughataa" value={merchant.ville} />
                <DetailItem label="Commune" value={merchant.commune} />
                <DetailItem label="Localité" value={merchant.localite} />
                <DetailItem label="Coordonnées GPS" value={`${merchant.latitude}, ${merchant.longitude}`} />
            </div>
          </div>

          {/* Operators Info */}
          {merchant.statut === 'livré' && (
            <div className="card-details full-width">
              <div className="card-header-details">
                <FaFileAlt className="card-icon" />
                <h3>Informations de livraison</h3>
              </div>
              <div className="card-body-details grid-col-2">
                <DetailItem label="Date de livraison" value={new Date(merchant.deliveredAt).toLocaleDateString()} />
                <DetailItem label="Agent de livraison" value={merchant.deliveredBy} />
              </div>
              <div className="image-gallery-details">
                {merchant.qrCodePhotoUrl && (
                  <div
                    className="image-item-details"
                    onMouseDown={(e) => openImagePreview(e, merchant.qrCodePhotoUrl)}
                  >
                    <h6>Photo du QR code posé</h6>
                    <img src={resolveImageUrl(merchant.qrCodePhotoUrl)} alt="QR Code" />
                  </div>
                )}
                {merchant.paymentTestPhotoUrl && (
                  <div
                    className="image-item-details"
                    onMouseDown={(e) => openImagePreview(e, merchant.paymentTestPhotoUrl)}
                  >
                    <h6>Capture du test de paiement</h6>
                    <img src={resolveImageUrl(merchant.paymentTestPhotoUrl)} alt="Payment Test" />
                  </div>
                )}
              </div>
            </div>
          )}

          {merchant.operators && merchant.operators.length > 0 && (
            <div className="card-details full-width">
                <div className="card-header-details">
                    <BiSupport className="card-icon" />
                    <h3>Informations des opérateurs</h3>
                </div>
                <div className="card-body-details grid-col-2">
                    {merchant.operators.map((op, index) => (
                        <div key={index} className="operator-card">
                            <div className="card-header-details">
                                <h4>Opérateur {index + 1}</h4>
                            </div>
                            <div className="card-body-details">
                                <DetailItem label="Nom" value={`${op.prenom} ${op.nom}`} />
                                <DetailItem label="Téléphone" value={op.telephone} />
                                <DetailItem label="NNI" value={op.nni} />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
          )}

          {/* Attachments Card */}
          <div className="card-details full-width">
            <div className="card-header-details">
              <FaFileAlt className="card-icon" />
              <h3>Pièces jointes</h3>
            </div>
            <div className="card-body-details">
              <div className="image-gallery-details">
                <div
                  className="image-item-details"
                  onMouseDown={(e) => openImagePreview(e, merchant.photoEnseigneUrl)}
                >
                  <h6>Photo de l'enseigne</h6>
                  <img src={resolveImageUrl(merchant.photoEnseigneUrl)} alt="Enseigne" />
                </div>
                {merchant.pieceIdentite?.type === 'cni' && (
                  <>
                    <div
                      className="image-item-details"
                      onMouseDown={(e) => openImagePreview(e, merchant.pieceIdentite.cniRectoUrl)}
                    >
                      <h6>CNI Recto</h6>
                      <img src={resolveImageUrl(merchant.pieceIdentite.cniRectoUrl)} alt="CNI Recto" />
                    </div>
                    <div
                      className="image-item-details"
                      onMouseDown={(e) => openImagePreview(e, merchant.pieceIdentite.cniVersoUrl)}
                    >
                      <h6>CNI Verso</h6>
                      <img src={resolveImageUrl(merchant.pieceIdentite.cniVersoUrl)} alt="CNI Verso" />
                    </div>
                  </>
                )}
                {merchant.pieceIdentite?.type === 'passeport' && (
                  <div
                    className="image-item-details"
                    onMouseDown={(e) => openImagePreview(e, merchant.pieceIdentite.passeportUrl)}
                  >
                    <h6>Passeport</h6>
                    <img src={resolveImageUrl(merchant.pieceIdentite.passeportUrl)} alt="Passeport" />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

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

export default MerchantDetail;
