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
  const [equipes, setEquipes] = useState([]);
  const [joursMessage, setJoursMessage] = useState('');
  const [joursError, setJoursError] = useState('');
  const [joursSaving, setJoursSaving] = useState(false);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [res, jours] = await Promise.all([
          api.get('/api/objectifs'),
          api.get('/api/objectifs/equipes'),
        ]);
        if (ignore) return;
        const liste = (jours.data && jours.data.equipes) || [];
        setEquipes(liste.map((equipe) => ({
          ...equipe,
          saisie: equipe.objectifJour == null ? '' : String(equipe.objectifJour),
        })));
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

  const enregistrerJours = async (event) => {
    event.preventDefault();
    setJoursSaving(true);
    setJoursMessage('');
    setJoursError('');
    try {
      const res = await api.put('/api/objectifs/equipes', {
        equipes: equipes.map((equipe) => ({
          id: equipe.id,
          objectifJour: equipe.saisie === '' ? null : equipe.saisie,
        })),
      });
      const liste = (res.data && res.data.equipes) || [];
      setEquipes(liste.map((equipe) => ({
        ...equipe,
        saisie: equipe.objectifJour == null ? '' : String(equipe.objectifJour),
      })));
      setJoursMessage('Objectifs du jour enregistrés.');
    } catch (err) {
      setJoursError(err.response?.data?.msg || 'L’enregistrement a échoué.');
    } finally {
      setJoursSaving(false);
    }
  };

  if (loading) return <p className="settings-note">Chargement des objectifs…</p>;

  return (
    <>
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
    <form className="settings-form objectif-jours" onSubmit={enregistrerJours}>
      <h3>Objectif du jour</h3>
      <p className="settings-note">Nombre d’enrôlements attendus aujourd’hui pour cette équipe. Une case vide retire la cible. L’accueil de l’équipe compare ses enrôlements du jour à ce chiffre.</p>
      {equipes.length === 0 ? (
        <p className="settings-note">Aucune équipe active.</p>
      ) : (
        <div className="objectif-equipes">
          {equipes.map((equipe) => (
            <label className="objectif-equipe" key={equipe.id}>
              <span>
                <strong>{equipe.nom}</strong>
                {equipe.pam ? <em>{equipe.pam}</em> : null}
              </span>
              <input
                className="form-control"
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                aria-label={`Objectif du jour de ${equipe.nom}`}
                value={equipe.saisie}
                onChange={(event) => {
                  const saisie = event.target.value;
                  setEquipes((current) => current.map((item) => (
                    item.id === equipe.id ? { ...item, saisie } : item
                  )));
                }}
              />
            </label>
          ))}
        </div>
      )}
      {joursError && <p className="settings-alert settings-alert-error">{joursError}</p>}
      {joursMessage && <p className="settings-alert settings-alert-ok">{joursMessage}</p>}
      <div className="settings-actions">
        <button type="submit" className="btn btn-primary" disabled={joursSaving || equipes.length === 0}>
          {joursSaving ? 'Enregistrement…' : 'Enregistrer les objectifs du jour'}
        </button>
      </div>
    </form>
    </>
  );
};

export default ObjectifsSettings;
