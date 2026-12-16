import React, { useEffect, useMemo, useState } from 'react';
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
  const [jour, setJour] = useState('');
  const [brouillon, setBrouillon] = useState('');
  const [recherche, setRecherche] = useState('');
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
        const data = res.data || {};
        const cible = (jours.data && jours.data.jour) || data.jour;
        const texte = cible == null ? '' : String(cible);
        setJour(texte);
        setBrouillon(texte);
        setEquipes((jours.data && jours.data.equipes) || []);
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

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    if (!q) return equipes;
    return equipes.filter((equipe) => (
      String(equipe.nom || '').toLowerCase().includes(q)
      || String(equipe.pam || '').toLowerCase().includes(q)
    ));
  }, [equipes, recherche]);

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

  const appliquer = () => {
    setJour(brouillon.trim());
    setJoursMessage('');
    setJoursError('');
  };

  const enregistrerJours = async (event) => {
    event.preventDefault();
    setJoursSaving(true);
    setJoursMessage('');
    setJoursError('');
    try {
      const valeur = brouillon.trim();
      const res = await api.put('/api/objectifs/equipes', {
        jour: valeur === '' ? null : valeur,
      });
      const data = res.data || {};
      const texte = data.jour == null ? '' : String(data.jour);
      setJour(texte);
      setBrouillon(texte);
      setEquipes(data.equipes || []);
      setJoursMessage(texte
        ? 'Objectif du jour enregistré. Il vaut pour toutes les équipes.'
        : 'Objectif du jour retiré pour toutes les équipes.');
    } catch (err) {
      setJoursError(err.response?.data?.msg || 'L’enregistrement a échoué.');
    } finally {
      setJoursSaving(false);
    }
  };

  if (loading) return <p className="settings-note">Chargement des objectifs…</p>;

  return (
    <div className="objectif-cartes">
      <form className="objectif-carte" onSubmit={enregistrer}>
        <h3>Objectifs globaux</h3>
        <p className="settings-note">La même cible pour chaque PAM. Une case vide retire cette période.</p>
        <div className="settings-field">
          <label htmlFor="objectif-indicateur">Ce que l’objectif compte</label>
          <select id="objectif-indicateur" className="form-control" value={form.indicateur} onChange={changer('indicateur')}>
            {indicateurs.map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="objectif-trois">
          <label className="settings-field" htmlFor="objectif-mois">
            Mensuel
            <span className="objectif-unite">
              <input id="objectif-mois" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.mois} onChange={changer('mois')} />
              <em>dossiers / mois</em>
            </span>
          </label>
          <label className="settings-field" htmlFor="objectif-semestre">
            Semestriel
            <span className="objectif-unite">
              <input id="objectif-semestre" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.semestre} onChange={changer('semestre')} />
              <em>dossiers / 6 mois</em>
            </span>
          </label>
          <label className="settings-field" htmlFor="objectif-annee">
            Annuel
            <span className="objectif-unite">
              <input id="objectif-annee" className="form-control" type="number" min="0" step="1" inputMode="numeric" value={form.annee} onChange={changer('annee')} />
              <em>dossiers / an</em>
            </span>
          </label>
        </div>
        {error && <p className="settings-alert settings-alert-error">{error}</p>}
        {message && <p className="settings-alert settings-alert-ok">{message}</p>}
        <div className="settings-actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Enregistrement…' : 'Enregistrer les objectifs'}
          </button>
        </div>
      </form>

      <form className="objectif-carte" onSubmit={enregistrerJours}>
        <h3>Objectif du jour</h3>
        <p className="settings-note">Un seul nombre d’enrôlements, commun à toutes les équipes. L’accueil de chaque équipe compare sa journée à ce chiffre.</p>
        <div className="objectif-outils">
          <input
            className="form-control"
            type="search"
            placeholder="Rechercher une équipe"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            aria-label="Rechercher une équipe"
          />
          <input
            className="form-control"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            placeholder="Cible"
            value={brouillon}
            onChange={(event) => setBrouillon(event.target.value)}
            aria-label="Cible du jour commune"
          />
          <button type="button" className="btn btn-outline" onClick={appliquer}>Appliquer à tous</button>
        </div>
        <div className="objectif-table-wrap">
          <table className="objectifs-table">
            <thead>
              <tr>
                <th>Équipe</th>
                <th>PAM rattaché</th>
                <th>Cible du jour</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 ? (
                <tr>
                  <td colSpan="4">Aucune équipe active.</td>
                </tr>
              ) : visibles.map((equipe) => (
                <tr key={equipe.id}>
                  <td>{equipe.nom}</td>
                  <td>{equipe.pam || '—'}</td>
                  <td>{jour === '' ? '—' : jour}</td>
                  <td>
                    <span className={jour === '' ? 'objectif-statut' : 'objectif-statut is-on'}>
                      {jour === '' ? 'Sans cible' : 'Commune'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {joursError && <p className="settings-alert settings-alert-error">{joursError}</p>}
        {joursMessage && <p className="settings-alert settings-alert-ok">{joursMessage}</p>}
        <div className="settings-actions">
          <button type="submit" className="btn btn-primary" disabled={joursSaving}>
            {joursSaving ? 'Enregistrement…' : 'Enregistrer l’objectif du jour'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ObjectifsSettings;
