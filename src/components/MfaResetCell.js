import React, { useState } from 'react';
import axios from 'axios';
import API_BASE_URL from '../config/apiConfig';

const MfaResetCell = ({ compte, onDone, onError }) => {
  const [busy, setBusy] = useState(false);

  const reset = async () => {
    const ok = window.confirm(`Réinitialiser la double authentification de ${compte.matricule} ? Ce compte sera déconnecté et devra associer un téléphone à sa prochaine connexion.`);
    if (!ok) return;
    setBusy(true);
    try {
      await axios.post(`${API_BASE_URL}/api/portal-users/${compte._id}/reset-mfa`, {}, {
        headers: { 'x-auth-token': localStorage.getItem('token') },
      });
      onDone(`Double authentification réinitialisée pour ${compte.matricule}.`);
    } catch (err) {
      onError(err.response?.data?.msg || 'Réinitialisation impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <td>
      {compte.mfaActive ? (
        <>
          Activée{' '}
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={reset}>Réinitialiser</button>
        </>
      ) : 'À configurer'}
    </td>
  );
};

export default MfaResetCell;
