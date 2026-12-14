import React, { useState } from 'react';
import axios from 'axios';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import API_BASE_URL from '../config/apiConfig';
import './MerchantsExport.css';

const REPORTS = [
  { id: 'activite', label: 'Activité', hint: 'Enrôlements par jour, wilaya, moughataa et taille.' },
  { id: 'delais', label: 'Délais', hint: 'Heures entre l’enrôlement, le SAM, le CAM, le PAM et la création.' },
  { id: 'qualite', label: 'Qualité', hint: 'Motifs de rejet, taux par équipe, alertes anti-fraude ouvertes.' },
  { id: 'livraison', label: 'À livrer', hint: 'Marchands créés dont le QR n’a pas encore été remis.' },
  { id: 'terrain', label: 'Terrain', hint: 'Heures de tournée et enrôlements du jour.' },
  { id: 'cps', label: 'Échecs CPS', hint: 'Créations Moov Money qui n’ont pas abouti.' },
];

const PilotageExports = () => {
  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const exportReport = async (report) => {
    setLoading(report.id);
    setError('');
    setSuccess('');
    try {
      const token = localStorage.getItem('token');
      if (!token) throw new Error('Authentification requise.');
      const params = new URLSearchParams();
      if (startDate) {
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        params.append('startDate', start.toISOString());
      }
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        params.append('endDate', end.toISOString());
      }
      const response = await axios.get(`${API_BASE_URL}/api/export/${report.id}?${params.toString()}`, {
        headers: { 'x-auth-token': token },
        responseType: 'blob',
      });
      const blob = new Blob([response.data], { type: response.headers['content-type'] });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      const now = new Date();
      link.href = url;
      link.setAttribute('download', `export_${report.id}_${now.toISOString().slice(0, 10).replace(/-/g, '')}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setSuccess(`${report.label} exporté.`);
    } catch (err) {
      setError('Une erreur est survenue lors de l’exportation.');
    } finally {
      setLoading('');
    }
  };

  return (
    <div className="export-container">
      <h3 className="export-title">Pilotage</h3>
      <p className="export-description">
        Six lectures à partir des dossiers, des tournées et des alertes déjà enregistrés. Les dates filtrent la période d’enrôlement, ou le début de tournée pour le terrain.
      </p>
      <div className="filter-container">
        <div className="form-group">
          <label htmlFor="pilotage-start">Début</label>
          <DatePicker id="pilotage-start" selected={startDate} onChange={setStartDate} dateFormat="yyyy-MM-dd" className="form-control" />
        </div>
        <div className="form-group">
          <label htmlFor="pilotage-end">Fin</label>
          <DatePicker id="pilotage-end" selected={endDate} onChange={setEndDate} dateFormat="yyyy-MM-dd" className="form-control" />
        </div>
      </div>
      <div className="export-buttons">
        {REPORTS.map((report) => (
          <button
            key={report.id}
            type="button"
            className="btn btn-primary"
            title={report.hint}
            disabled={Boolean(loading)}
            onClick={() => exportReport(report)}
          >
            {loading === report.id ? 'Exportation...' : report.label}
          </button>
        ))}
      </div>
      <ul className="export-description">
        {REPORTS.map((report) => <li key={report.id}>{report.label} : {report.hint}</li>)}
      </ul>
      {success && <div className="alert alert-success mt-3">{success}</div>}
      {error && <div className="alert alert-danger mt-3">{error}</div>}
    </div>
  );
};

export default PilotageExports;
