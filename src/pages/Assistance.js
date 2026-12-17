import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPaperclip, faMicrophone, faStop, faPaperPlane } from '@fortawesome/free-solid-svg-icons';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import './Assistance.css';

const token = () => localStorage.getItem('token');
const config = () => ({ headers: { 'x-auth-token': token() } });

function heure(valeur) {
  if (!valeur) return '';
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(valeur));
}

function jour(valeur) {
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return '';
  const aujourd = new Date();
  const meme = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (meme(date, aujourd)) return "Aujourd'hui";
  const hier = new Date(aujourd);
  hier.setDate(aujourd.getDate() - 1);
  if (meme(date, hier)) return 'Hier';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(date);
}

function duree(secondes) {
  const s = Math.max(0, Number(secondes) || 0);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function delaiReponse(messages) {
  const agent = (messages || []).find((message) => message.auteur === 'agent');
  const reponse = (messages || []).find((message) => message.auteur === 'backoffice');
  if (!agent || !reponse) return 'Pas encore de réponse';
  const minutes = Math.max(0, Math.round((new Date(reponse.creeLe) - new Date(agent.creeLe)) / 60000));
  if (minutes < 1) return 'Moins d’une minute';
  if (minutes < 60) return `${minutes} min`;
  const heures = Math.floor(minutes / 60);
  return `${heures} h ${minutes % 60} min`;
}

function Assistance() {
  const [liste, setListe] = useState([]);
  const [active, setActive] = useState('');
  const [fil, setFil] = useState(null);
  const [texte, setTexte] = useState('');
  const [photo, setPhoto] = useState(null);
  const [vocal, setVocal] = useState(null);
  const [enregistrement, setEnregistrement] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const bas = useRef(null);
  const media = useRef(null);
  const morceaux = useRef([]);
  const debut = useRef(0);

  const chargerListe = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE_URL}/api/assistance`, config());
      setListe(res.data.conversations || []);
    } catch (err) {
      setErreur(err.response?.data?.msg || 'Les conversations n’ont pas pu être chargées.');
    }
  }, []);

  const chargerFil = useCallback(async (id) => {
    if (!id) return;
    try {
      const res = await axios.get(`${API_BASE_URL}/api/assistance/${id}`, config());
      setFil(res.data);
      setErreur('');
    } catch (err) {
      setErreur(err.response?.data?.msg || 'La conversation n’a pas pu être ouverte.');
    }
  }, []);

  useEffect(() => { chargerListe(); }, [chargerListe]);
  useEffect(() => {
    const timer = setInterval(chargerListe, 15000);
    return () => clearInterval(timer);
  }, [chargerListe]);
  useEffect(() => {
    if (!active) return undefined;
    chargerFil(active);
    const timer = setInterval(() => chargerFil(active), 8000);
    return () => clearInterval(timer);
  }, [active, chargerFil]);
  useEffect(() => {
    if (bas.current) bas.current.scrollTop = bas.current.scrollHeight;
  }, [fil]);

  const envoyer = async () => {
    if (!active || envoi) return;
    const form = new FormData();
    if (texte.trim()) form.append('texte', texte.trim());
    if (photo) form.append('image', photo);
    if (vocal) {
      form.append('vocal', vocal.blob, vocal.nom);
      form.append('vocalSecondes', String(vocal.secondes));
    }
    if (!texte.trim() && !photo && !vocal) return;
    setEnvoi(true);
    setErreur('');
    try {
      await axios.post(`${API_BASE_URL}/api/assistance/${active}`, form, config());
      setTexte('');
      setPhoto(null);
      setVocal(null);
      await chargerFil(active);
      await chargerListe();
    } catch (err) {
      setErreur(err.response?.data?.msg || 'Le message n’a pas pu être envoyé.');
    } finally {
      setEnvoi(false);
    }
  };

  const cloturer = async () => {
    if (!active) return;
    if (!window.confirm('Clôturer ce support ? La conversation, les photos et les vocaux seront supprimés.')) return;
    try {
      await axios.post(`${API_BASE_URL}/api/assistance/${active}/cloturer`, {}, config());
      setActive('');
      setFil(null);
      await chargerListe();
    } catch (err) {
      setErreur(err.response?.data?.msg || 'La clôture n’a pas pu être faite.');
    }
  };

  const basculerVocal = async () => {
    if (enregistrement) {
      enregistrement.stop();
      return;
    }
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(flux);
      morceaux.current = [];
      rec.ondataavailable = (event) => { if (event.data.size) morceaux.current.push(event.data); };
      rec.onstop = () => {
        const secondes = Math.min(60, Math.max(1, Math.round((Date.now() - debut.current) / 1000)));
        const type = rec.mimeType || 'audio/webm';
        flux.getTracks().forEach((piste) => piste.stop());
        setVocal({ blob: new Blob(morceaux.current, { type }), nom: 'vocal.webm', secondes });
        setEnregistrement(null);
        media.current = null;
      };
      debut.current = Date.now();
      rec.start();
      media.current = rec;
      setEnregistrement(rec);
      setTimeout(() => { if (media.current === rec && rec.state === 'recording') rec.stop(); }, 60000);
    } catch (err) {
      setErreur('Le micro du navigateur n’est pas disponible.');
    }
  };

  const fiche = liste.find((ligne) => ligne.id === active);
  const messages = fil?.messages || [];
  const pieces = messages.filter((message) => message.imageUrl || message.vocalUrl);
  let dernierJour = '';

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content assist">
        {erreur && <p className="assist-error">{erreur}</p>}
        <div className="assist-layout">
          <aside className="assist-list">
            {liste.length === 0 && <p className="assist-empty">Aucun signalement pour le moment.</p>}
            {liste.map((ligne) => (
              <button
                key={ligne.id}
                type="button"
                className={active === ligne.id ? 'is-active' : ''}
                onClick={() => setActive(ligne.id)}
              >
                <span className="assist-who">
                  <strong>{ligne.nom || ligne.matricule}</strong>
                  {ligne.nonLu > 0 && <b>{ligne.nonLu}</b>}
                </span>
                <span className="assist-meta">
                  {ligne.matricule}
                  {ligne.equipe ? ` · ${ligne.equipe}` : ''}
                  {ligne.pam ? ` · ${ligne.pam}` : ''}
                </span>
                <span className="assist-extrait">{ligne.extrait}</span>
                <span className="assist-time">
                  {heure(ligne.dernierMessageAt)}
                  {ligne.statut === 'traitee' ? ' · Traitée' : ''}
                </span>
              </button>
            ))}
          </aside>
          <section className="assist-thread">
            {!fil && <p className="assist-empty">Choisissez une conversation.</p>}
            {fil && (
              <>
                <header className="assist-thread-head">
                  <div>
                    <strong>{fil.nom || fil.matricule}</strong>
                    <span><i /> Support en ligne · {fil.matricule}</span>
                  </div>
                  <b>En cours</b>
                </header>
                <div className="assist-messages" ref={bas}>
                  {messages.map((message) => {
                    const etiquette = jour(message.creeLe);
                    const separateur = etiquette !== dernierJour;
                    dernierJour = etiquette;
                    const moi = message.auteur === 'backoffice';
                    return (
                      <React.Fragment key={message.id}>
                        {separateur && etiquette && <span className="assist-day">{etiquette}</span>}
                        <article className={moi ? 'is-me' : 'is-them'}>
                          {!moi && <span className="assist-avatar" aria-hidden="true" />}
                          <div>
                            {message.texte && <p>{message.texte}</p>}
                            {message.imageUrl && <a href={message.imageUrl} target="_blank" rel="noreferrer"><img src={message.imageUrl} alt="Photo jointe" /></a>}
                            {message.vocalUrl && (
                              <span className="assist-voice">
                                <audio controls src={message.vocalUrl} preload="none" />
                                <em>Vocal · {duree(message.vocalSecondes)}</em>
                              </span>
                            )}
                            <time>{heure(message.creeLe)}</time>
                          </div>
                        </article>
                      </React.Fragment>
                    );
                  })}
                </div>
                <form className="assist-compose" onSubmit={(event) => { event.preventDefault(); envoyer(); }}>
                  <label className="assist-file" title="Joindre une photo">
                    <FontAwesomeIcon icon={faPaperclip} />
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files && event.target.files[0])} />
                  </label>
                  <button type="button" className={`assist-mic${enregistrement ? ' is-recording' : ''}`} onClick={basculerVocal} title={enregistrement ? 'Arrêter' : 'Vocal'}>
                    <FontAwesomeIcon icon={enregistrement ? faStop : faMicrophone} />
                  </button>
                  <input value={texte} onChange={(event) => setTexte(event.target.value)} placeholder="Écrivez votre message..." maxLength={1000} />
                  <button type="submit" className="assist-send" disabled={envoi} aria-label="Envoyer">
                    <FontAwesomeIcon icon={faPaperPlane} />
                  </button>
                  {(photo || vocal) && (
                    <span className="assist-joint">
                      {photo ? photo.name : ''}
                      {vocal ? ` Vocal ${duree(vocal.secondes)}` : ''}
                      <button type="button" onClick={() => { setPhoto(null); setVocal(null); }}>Retirer</button>
                    </span>
                  )}
                </form>
              </>
            )}
          </section>
          <aside className="assist-side">
            {!fil && <p className="assist-empty">Le détail s’affiche avec la conversation.</p>}
            {fil && (
              <>
                <section>
                  <h2>Détails de la demande</h2>
                  <dl>
                    <div><dt>Statut</dt><dd><b>En cours</b></dd></div>
                    <div><dt>Agent</dt><dd>{fil.nom || 'Non renseigné'}</dd></div>
                    <div><dt>Matricule</dt><dd>{fil.matricule}</dd></div>
                    <div><dt>Équipe</dt><dd>{fiche?.equipe || 'Non renseignée'}</dd></div>
                    <div><dt>PAM</dt><dd>{fiche?.pam || 'Non renseigné'}</dd></div>
                    <div><dt>Première réponse</dt><dd>{delaiReponse(messages)}</dd></div>
                    <div><dt>Créé le</dt><dd>{messages[0] ? `${jour(messages[0].creeLe)} à ${heure(messages[0].creeLe)}` : '—'}</dd></div>
                  </dl>
                </section>
                <section>
                  <h2>Pièces jointes ({pieces.length})</h2>
                  {pieces.length === 0 && <p className="assist-empty">Aucune photo ni vocal.</p>}
                  <ul>
                    {pieces.map((message) => (
                      <li key={message.id}>
                        <span>{message.imageUrl ? 'Photo' : `Vocal · ${duree(message.vocalSecondes)}`}</span>
                        <a href={message.imageUrl || message.vocalUrl} target="_blank" rel="noreferrer">Ouvrir</a>
                      </li>
                    ))}
                  </ul>
                </section>
                <button type="button" className="assist-resolve" onClick={cloturer}>Clôturer et supprimer</button>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}

export default Assistance;
