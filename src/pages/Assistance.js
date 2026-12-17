import React, { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import './Assistance.css';

const token = () => localStorage.getItem('token');
const config = () => ({ headers: { 'x-auth-token': token() } });

function heure(valeur) {
  if (!valeur) return '';
  return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(valeur));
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

  const traiter = async () => {
    if (!active) return;
    try {
      const res = await axios.post(`${API_BASE_URL}/api/assistance/${active}/traiter`, {}, config());
      setFil((avant) => (avant ? { ...avant, statut: res.data.statut } : avant));
      await chargerListe();
    } catch (err) {
      setErreur(err.response?.data?.msg || 'Le statut n’a pas pu être modifié.');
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

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content assist">
        <header className="assist-head">
          <div>
            <h1>Assistance</h1>
            <p>Les signalements des équipes terrain. Répondez par texte, photo ou vocal.</p>
          </div>
        </header>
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
                    <span>{fil.matricule}</span>
                  </div>
                  <button type="button" onClick={traiter}>{fil.statut === 'traitee' ? 'Rouvrir' : 'Marquer traitée'}</button>
                </header>
                <div className="assist-messages" ref={bas}>
                  {(fil.messages || []).map((message) => (
                    <article key={message.id} className={message.auteur === 'backoffice' ? 'is-me' : 'is-them'}>
                      {message.texte && <p>{message.texte}</p>}
                      {message.imageUrl && <a href={message.imageUrl} target="_blank" rel="noreferrer"><img src={message.imageUrl} alt="Photo jointe" /></a>}
                      {message.vocalUrl && <audio controls src={message.vocalUrl} preload="none" />}
                      <time>{heure(message.creeLe)}{message.vocalSecondes ? ` · ${message.vocalSecondes} s` : ''}</time>
                    </article>
                  ))}
                </div>
                <form className="assist-compose" onSubmit={(event) => { event.preventDefault(); envoyer(); }}>
                  <input value={texte} onChange={(event) => setTexte(event.target.value)} placeholder="Votre réponse" maxLength={1000} />
                  <label className="assist-file">
                    Photo
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => setPhoto(event.target.files && event.target.files[0])} />
                  </label>
                  <button type="button" className={enregistrement ? 'is-recording' : ''} onClick={basculerVocal}>
                    {enregistrement ? 'Stop' : 'Vocal'}
                  </button>
                  <button type="submit" disabled={envoi}>Envoyer</button>
                  {(photo || vocal) && (
                    <span className="assist-joint">
                      {photo ? photo.name : ''}
                      {vocal ? ` Vocal ${vocal.secondes} s` : ''}
                      <button type="button" onClick={() => { setPhoto(null); setVocal(null); }}>Retirer</button>
                    </span>
                  )}
                </form>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

export default Assistance;
