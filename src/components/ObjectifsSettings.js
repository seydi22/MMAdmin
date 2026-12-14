import React, { useEffect, useState } from 'react';
import api from '../services/api';

const VIDES = { indicateur: 'crees', mois: '', semestre: '', annee: '' };

const ObjectifsSettings = () => {
  const [form, setForm] = useState(VIDES);
  const [indicateurs, setIndicateurs] = useState([
    { id: 'enroles', label: 'Enrôlés' },
    { id: 'crees', label: 'Créés' },
    { id: 'livres', label: 'Livrés' },
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.get('/api/objectifs');
        if (ignore) return;
        const data = res.data || {};
        if (data.indicateurs && data.indicateurs.length) setIndicateurs(data.indicateurs);
        setForm({
          indicateur: data.indicateur || 'crees',
          mois: data.mois === null || data.mois === undefined ? '' : data.mois,
          semestre: data.semestre === null || data.semestre === undefined ? '' : data.semestre,
          annee: data.annee === null || data.annee === undefined ? '' : data.annee,
        });
      } catch (err) {
        if (!ignore) setError(err.response?.data?.msg || 'Les objectifs n’ont pas pu être lus.');
      } finally {
        if (!ignore) setLoading(false);
      }
    };
    load();
    return () => { ignore = true; };
  }, []);

  const changer = (champ) => (event) => {
    setForm((current) => ({ ...current, [champ]: event.target.value }));
  };

  const enregistrer = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const res = await api.put('/api/objectifs', {
        indicateur: form.indicateur,
        mois: form.mois === '' ? null : form.mois,
        semestre: form.semestre === '' ? null : form.semestre,
        annee: form.annee === '' ? null : form.annee,
      });
      const data = res.data || {};
      setForm({
        indicateur: data.indicateur || form.indicateur,
        mois: data.mois === null || data.mois === undefined ? '' : data.mois,
        semestre: data.semestre === null || data.semestre === undefined ? '' : data.semestre,
        annee: data.annee === null || data.annee === undefined ? '' : data.annee,
      });
      setMessage('Objectifs enregistrés. Ils s’appliquent à chaque PAM.');
    } catch (err) {
      setError(err.response?.data?.msg || 'L’enregistrement a échoué.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="settings-note">Chargement des objectifs…</p>;

  return (
    <form className="settings-form" onSubmit={enregistrer}>
      <div className="settings-field">
        <label htmlFor="objectif-indicateur">Ce que l’objectif compte</label>
        <select id="objectif-indicateur" className="form-control" value={form.indicateur} onChange={changer('indicateur')}>
          {indicateurs.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </div>
      <div className="settings-field">
        <label htmlFor="objectif-mois">Chaque mois</label>
        <input id="objectif-mois" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.mois} onChange={changer('mois')} />
      </div>
      <div className="settings-field">
        <label htmlFor="objectif-semestre">Tous les 6 mois</label>
        <input id="objectif-semestre" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.semestre} onChange={changer('semestre')} />
      </div>
      <div className="settings-field">
        <label htmlFor="objectif-annee">Chaque année</label>
        <input id="objectif-annee" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.annee} onChange={changer('annee')} />
      </div>
      <p className="settings-note">Par exemple 50 par mois, 1 500 sur 6 mois et 15 000 sur l’année. Le même chiffre vaut pour tous les PAM. Une case vide retire cette cible.</p>
      {error && <p className="settings-alert settings-alert-error">{error}</p>}
      {message && <p className="settings-alert settings-alert-ok">{message}</p>}
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer les objectifs'}
        </button>
      </div>
    </form>
  );
};

export default ObjectifsSettings;
