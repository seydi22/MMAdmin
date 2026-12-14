import React, { useState } from 'react';
import axios from 'axios';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { FaDownload } from 'react-icons/fa';
import API_BASE_URL from '../config/apiConfig';

const REPORTS = [
  {
    id: 'activite',
    file: 'Activite',
    label: 'Activité',
    sheets: 'Synthèse, jour, wilaya, détail',
    hint: 'Combien de dossiers ont été ouverts, et où.',
  },
  {
    id: 'delais',
    file: 'Delais',
    label: 'Délais',
    sheets: 'Synthèse et une ligne par dossier',
    hint: 'Heures entre l’enrôlement, le SAM, le CAM, le PAM et la création.',
  },
  {
    id: 'qualite',
    file: 'Qualite',
    label: 'Qualité',
    sheets: 'Motifs, équipes, anti-fraude',
    hint: 'Rejets, taux par équipe et alertes encore ouvertes.',
  },
  {
    id: 'livraison',
    file: 'A_livrer',
    label: 'À livrer',
    sheets: 'File triée par ancienneté',
    hint: 'Marchands créés dont le QR n’a pas été remis.',
  },
  {
    id: 'terrain',
    file: 'Terrain',
    label: 'Terrain',
    sheets: 'Une ligne par tournée',
    hint: 'Heures de tournée et enrôlements du même jour.',
  },
  {
    id: 'cps',
    file: 'Echecs_CPS',
    label: 'Échecs CPS',
    sheets: 'Une ligne par échec',
    hint: 'Créations Moov Money qui n’ont pas abouti.',
  },
];

const PRESETS = [
  { id: '7', label: '7 jours' },
  { id: '30', label: '30 jours' },
  { id: 'month', label: 'Ce mois' },
  { id: 'all', label: 'Tout' },
];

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

const PilotageExports = () => {
  const initial = rangeFor('30');
  const [preset, setPreset] = useState('30');
  const [startDate, setStartDate] = useState(initial.start);
  const [endDate, setEndDate] = useState(initial.end);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const applyPreset = (id) => {
    const range = rangeFor(id);
    setPreset(id);
    setStartDate(range.start);
    setEndDate(range.end);
  };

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
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      link.href = url;
      link.setAttribute('download', `PNAM_${report.file}_${stamp}.xlsx`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setSuccess(`${report.label} est téléchargé.`);
    } catch (err) {
      setError('L’export n’a pas pu être préparé.');
    } finally {
      setLoading('');
    }
  };

  return (
    <div className="reports-pilotage">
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
        <div className="reports-dates">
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
        </div>
      </div>

      <div className="reports-grid">
        {REPORTS.map((report) => (
          <article key={report.id} className="report-card">
            <p className="report-card-kicker">{report.sheets}</p>
            <h3>{report.label}</h3>
            <p>{report.hint}</p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={Boolean(loading)}
              onClick={() => exportReport(report)}
            >
              <FaDownload aria-hidden="true" />
              {loading === report.id ? 'Préparation…' : 'Télécharger'}
            </button>
          </article>
        ))}
      </div>
      {success && <div className="alert alert-success">{success}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
    </div>
  );
};

export default PilotageExports;
