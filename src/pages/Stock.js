import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import Sidebar from '../components/Sidebar';
import API_BASE_URL from '../config/apiConfig';
import './Dashboard.css';
import './Materiel.css';
import './Stock.css';

function authHeaders() {
  return { 'x-auth-token': localStorage.getItem('token') };
}

const ONGLES = [
  { id: 'magasin', label: 'Magasin central' },
  { id: 'kits', label: 'Kits' },
  { id: 'comptoir', label: 'Comptoir' },
  { id: 'sav', label: 'SAV' },
];

function messageErreur(err, fallback) {
  return err.response?.data?.msg || fallback;
}

function ScanCamera({ onCode, disabled }) {
  const videoRef = useRef(null);
  const [ouvert, setOuvert] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!ouvert) return undefined;
    let stream;
    let timer;
    let stop = false;
    const fermer = () => {
      stop = true;
      if (timer) cancelAnimationFrame(timer);
      if (stream) stream.getTracks().forEach((track) => track.stop());
    };
    const lancer = async () => {
      if (!window.BarcodeDetector || !navigator.mediaDevices) {
        setMessage('La webcam n’est pas disponible. Utilisez la douchette, puis Entrée.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8', 'data_matrix'],
        });
        const lire = async () => {
          if (stop || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const valeur = codes[0] && codes[0].rawValue;
            if (valeur) {
              onCode(String(valeur).trim());
              setOuvert(false);
              return;
            }
          } catch (err) {
            setMessage('Lecture impossible.');
          }
          timer = requestAnimationFrame(lire);
        };
        lire();
      } catch (err) {
        setMessage('Autorisez la caméra, ou utilisez la douchette.');
      }
    };
    lancer();
    return fermer;
  }, [ouvert, onCode]);

  return (
    <div className="materiel-scan">
      <button className="btn btn-secondary" type="button" disabled={disabled} onClick={() => { setMessage(''); setOuvert((value) => !value); }}>
        {ouvert ? 'Fermer la caméra' : 'Scanner'}
      </button>
      {ouvert && <video ref={videoRef} className="materiel-video" muted playsInline />}
      {message && <p className="materiel-scan-note">{message}</p>}
    </div>
  );
}

function Douchette({ label, placeholder, onScan, disabled }) {
  const [valeur, setValeur] = useState('');
  const champ = useRef(null);

  const envoyerCode = (code) => {
    const propre = String(code || '').trim();
    if (!propre || disabled) return;
    onScan(propre);
    setValeur('');
    if (champ.current) champ.current.focus();
  };

  const envoyer = (event) => {
    event.preventDefault();
    envoyerCode(valeur);
  };

  useEffect(() => {
    if (champ.current && !disabled) champ.current.focus();
  }, [disabled]);

  return (
    <div className="stock-scan-row">
      <form className="materiel-form" onSubmit={envoyer}>
        <label>
          {label}
          <input
            ref={champ}
            className="form-control"
            value={valeur}
            placeholder={placeholder}
            autoFocus
            disabled={disabled}
            onChange={(event) => setValeur(event.target.value)}
          />
        </label>
        <button className="btn btn-primary" type="submit" disabled={disabled}>Ajouter</button>
      </form>
      <ScanCamera onCode={envoyerCode} disabled={disabled} />
    </div>
  );
}

const Stock = () => {
  const [onglet, setOnglet] = useState('magasin');
  const [lignes, setLignes] = useState([]);
  const [equipes, setEquipes] = useState([]);
  const [kits, setKits] = useState([]);
  const [consommables, setConsommables] = useState([]);
  const [catalogue, setCatalogue] = useState([]);
  const [sav, setSav] = useState({ lignes: [], comptes: {} });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const chargerParc = useCallback(async () => {
    const res = await axios.get(`${API_BASE_URL}/api/materiels`, { headers: authHeaders() });
    setLignes(res.data.lignes || []);
    setEquipes(res.data.equipes || []);
  }, []);

  const chargerKits = useCallback(async () => {
    const res = await axios.get(`${API_BASE_URL}/api/materiels/kits`, { headers: authHeaders() });
    setKits(res.data || []);
  }, []);

  const chargerConsommables = useCallback(async () => {
    const res = await axios.get(`${API_BASE_URL}/api/materiels/consommables`, { headers: authHeaders() });
    setConsommables(res.data || []);
  }, []);

  const chargerCatalogue = useCallback(async () => {
    const res = await axios.get(`${API_BASE_URL}/api/materiels/catalogue`, { headers: authHeaders() });
    setCatalogue(res.data || []);
  }, []);

  const chargerSav = useCallback(async () => {
    const res = await axios.get(`${API_BASE_URL}/api/materiels/sav`, { headers: authHeaders() });
    setSav(res.data || { lignes: [], comptes: {} });
  }, []);

  useEffect(() => {
    let ignore = false;
    const lancer = async () => {
      setError('');
      try {
        if (onglet === 'sav') {
          await Promise.all([chargerSav(), chargerConsommables()]);
        } else if (onglet === 'kits' || onglet === 'comptoir') {
          await Promise.all([chargerParc(), chargerKits(), chargerConsommables()]);
        } else {
          await Promise.all([chargerParc(), chargerConsommables(), chargerCatalogue()]);
        }
      } catch (err) {
        if (!ignore) setError(messageErreur(err, 'Impossible de charger le parc.'));
      }
    };
    lancer();
    return () => { ignore = true; };
  }, [onglet, chargerParc, chargerKits, chargerConsommables, chargerCatalogue, chargerSav]);

  const stock = useMemo(() => lignes.filter((item) => item.etat === 'en_stock'), [lignes]);

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="main-content materiel-page stock-page">
        <header className="main-header"><h1>Portail logistique</h1></header>
        <p className="materiel-intro">
          Réception des tablettes, imprimantes et papier, préparation des kits et remise au comptoir. La douchette USB écrit dans le champ actif, puis envoie Entrée.
        </p>
        <div className="stock-tabs" role="tablist">
          {ONGLES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={onglet === item.id ? 'is-active' : ''}
              onClick={() => { setOnglet(item.id); setError(''); setNotice(''); }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {error && <div className="materiel-alert">{error}</div>}
        {notice && <div className="materiel-alert materiel-alert-ok">{notice}</div>}
        {onglet === 'magasin' && (
          <Magasin
            stock={stock}
            catalogue={catalogue}
            consommables={consommables}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            setNotice={setNotice}
            onDone={async () => { await Promise.all([chargerParc(), chargerConsommables(), chargerCatalogue()]); }}
          />
        )}
        {onglet === 'kits' && (
          <Kits
            stock={stock}
            kits={kits}
            consommables={consommables}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            setNotice={setNotice}
            onDone={async () => { await Promise.all([chargerParc(), chargerKits(), chargerConsommables()]); }}
          />
        )}
        {onglet === 'comptoir' && (
          <Comptoir
            kits={kits}
            equipes={equipes}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            setNotice={setNotice}
            onDone={async () => { await Promise.all([chargerParc(), chargerKits()]); }}
          />
        )}
        {onglet === 'sav' && (
          <Sav
            sav={sav}
            consommables={consommables}
            busy={busy}
            setBusy={setBusy}
            setError={setError}
            setNotice={setNotice}
            onDone={async () => { await Promise.all([chargerSav(), chargerConsommables()]); }}
          />
        )}
      </main>
    </div>
  );
};

function Magasin({ stock, catalogue, consommables, busy, setBusy, setError, setNotice, onDone }) {
  const [mode, setMode] = useState('serialise');
  const [vue, setVue] = useState('equipements');
  const [catalogueId, setCatalogueId] = useState('');
  const [codes, setCodes] = useState([]);
  const [reference, setReference] = useState('');
  const [quantite, setQuantite] = useState('');
  const [nouveauType, setNouveauType] = useState('tablette');
  const [nouvelleMarque, setNouvelleMarque] = useState('');
  const [nouveauModele, setNouveauModele] = useState('');
  const [nouvelleReference, setNouvelleReference] = useState('');
  const [nouveauNom, setNouveauNom] = useState('');
  const [nouvelleUnite, setNouvelleUnite] = useState('rouleau');
  const [nouveauSeuil, setNouveauSeuil] = useState('20');
  const choisi = catalogue.find((item) => String(item._id) === String(catalogueId));

  const importer = async (event) => {
    const fichier = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!fichier) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('fichier', fichier);
      const res = await axios.post(`${API_BASE_URL}/api/materiels/import`, form, { headers: authHeaders() });
      const ignores = (res.data.ignores || []).length;
      setNotice(`${res.data.crees || 0} équipement(s) entré(s) en stock.${ignores ? ` ${ignores} ligne(s) ignorée(s).` : ''}`);
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Import impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const modeleFichier = () => {
    const contenu = '\uFEFFMarque;Modèle;IMEI;Type\nSamsung;Galaxy Tab;123456789012345;tablette\nZebra;ZQ220;SN-ACC-001;imprimante\n';
    const url = window.URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'modele-materiel.csv';
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const ajouterCode = (code) => {
    if (!choisi) {
      setError('Choisissez d’abord la tablette ou l’imprimante du catalogue.');
      return;
    }
    const propre = code.replace(/\s+/g, '').toUpperCase();
    if (!propre) return;
    if (codes.includes(propre)) {
      setError(`${propre} est déjà dans ce lot.`);
      return;
    }
    setCodes((prev) => [...prev, propre]);
    setError('');
  };

  const validerLot = async () => {
    if (!choisi) {
      setError('Choisissez d’abord la tablette ou l’imprimante du catalogue.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/entree-lot`, {
        type: choisi.type,
        marque: choisi.marque,
        modele: choisi.modele,
        codes,
      }, { headers: authHeaders() });
      setNotice(`${res.data.crees || 0} équipement(s) entré(s) en stock.`);
      setCodes([]);
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Entrée en stock impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const ajouterCatalogue = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/catalogue`, {
        type: nouveauType,
        marque: nouvelleMarque,
        modele: nouveauModele,
      }, { headers: authHeaders() });
      setNotice(`${res.data.libelle} ajouté au catalogue.`);
      setNouvelleMarque('');
      setNouveauModele('');
      setCatalogueId(res.data._id);
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Ajout au catalogue impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const ajouterConsommable = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/consommables`, {
        reference: nouvelleReference,
        nom: nouveauNom,
        unite: nouvelleUnite,
        seuilAlerte: Number(nouveauSeuil),
      }, { headers: authHeaders() });
      setNotice(`${res.data.nom} ajouté au catalogue.`);
      setNouvelleReference('');
      setNouveauNom('');
      setReference(res.data.reference);
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Création du consommable impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const ajouterPapier = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/consommables/entree`, {
        reference,
        quantite: Number(quantite),
      }, { headers: authHeaders() });
      setNotice(`${res.data.nom} : ${res.data.quantite} ${res.data.unite} en stock.`);
      setQuantite('');
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Entrée de papier impossible.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="materiel-section">
      <h2>Entrée en stock</h2>
      <div className="stock-tabs" role="tablist">
        <button type="button" className={mode === 'serialise' ? 'is-active' : ''} onClick={() => setMode('serialise')}>
          Matériel sérialisé
        </button>
        <button type="button" className={mode === 'consommable' ? 'is-active' : ''} onClick={() => setMode('consommable')}>
          Consommables
        </button>
      </div>

      {mode === 'serialise' && (
        <>
          <h2>Ajouter une tablette ou une imprimante au catalogue</h2>
          <form className="materiel-form" onSubmit={ajouterCatalogue}>
            <label>
              Type
              <select className="form-control" value={nouveauType} onChange={(event) => setNouveauType(event.target.value)}>
                <option value="tablette">Tablette</option>
                <option value="imprimante">Imprimante</option>
              </select>
            </label>
            <label>
              Marque
              <input className="form-control" value={nouvelleMarque} onChange={(event) => setNouvelleMarque(event.target.value)} required />
            </label>
            <label>
              Modèle
              <input className="form-control" value={nouveauModele} onChange={(event) => setNouveauModele(event.target.value)} required />
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy}>Ajouter au catalogue</button>
          </form>

          <h2>Scanner les IMEI</h2>
          <p className="materiel-intro">
            Choisissez un modèle déjà créé, puis scannez. Le bouton Scanner ouvre la caméra. La douchette écrit dans le champ, puis envoie Entrée.
          </p>
          <div className="materiel-form">
            <label>
              Modèle du lot
              <select className="form-control" value={catalogueId} onChange={(event) => setCatalogueId(event.target.value)}>
                <option value="">Choisir une tablette ou une imprimante</option>
                {catalogue.map((item) => (
                  <option key={item._id} value={item._id}>{item.libelle}</option>
                ))}
              </select>
            </label>
          </div>
          <Douchette
            label="Scanner IMEI / N° de série"
            placeholder="Scannez puis Entrée"
            onScan={ajouterCode}
            disabled={busy}
          />
          <p className="stock-compteur">{codes.length} appareil{codes.length > 1 ? 's' : ''} scanné{codes.length > 1 ? 's' : ''}</p>
          {codes.length > 0 && (
            <div className="stock-codes">
              {codes.map((code) => (
                <button key={code} type="button" onClick={() => setCodes((prev) => prev.filter((item) => item !== code))}>
                  {code} ×
                </button>
              ))}
            </div>
          )}
          <button className="btn btn-primary" type="button" disabled={busy || codes.length === 0} onClick={validerLot}>
            Valider l’entrée en stock
          </button>
          <details className="stock-import">
            <summary>Import Excel ou CSV pour un gros lot fournisseur</summary>
            <div className="materiel-toolbar">
              <label>
                Fichier Excel ou CSV
                <input className="form-control" type="file" accept=".xlsx,.xls,.csv" onChange={importer} disabled={busy} />
              </label>
              <button className="btn btn-outline-primary" type="button" onClick={modeleFichier}>Télécharger le modèle</button>
            </div>
          </details>
        </>
      )}

      {mode === 'consommable' && (
        <>
          <h2>Ajouter un consommable au catalogue</h2>
          <form className="materiel-form" onSubmit={ajouterConsommable}>
            <label>
              Référence
              <input className="form-control" value={nouvelleReference} onChange={(event) => setNouvelleReference(event.target.value)} placeholder="PAPIER_58" required />
            </label>
            <label>
              Nom
              <input className="form-control" value={nouveauNom} onChange={(event) => setNouveauNom(event.target.value)} placeholder="Rouleau papier thermique 58 mm" required />
            </label>
            <label>
              Unité
              <input className="form-control" value={nouvelleUnite} onChange={(event) => setNouvelleUnite(event.target.value)} />
            </label>
            <label>
              Seuil d’alerte
              <input className="form-control" type="number" min="0" step="1" value={nouveauSeuil} onChange={(event) => setNouveauSeuil(event.target.value)} />
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy}>Créer le consommable</button>
          </form>

          <h2>Entrée de quantité</h2>
          <p className="materiel-intro">
            Choisissez un consommable que vous avez créé, puis indiquez la quantité reçue. Aucun IMEI n’est demandé.
          </p>
          <form className="materiel-form" onSubmit={ajouterPapier}>
            <label>
              Consommable
              <select className="form-control" value={reference} onChange={(event) => setReference(event.target.value)} required>
                <option value="">Choisir</option>
                {consommables.map((item) => (
                  <option key={item.reference} value={item.reference}>{item.nom}</option>
                ))}
              </select>
            </label>
            <label>
              Quantité à ajouter
              <input className="form-control" type="number" min="1" step="1" value={quantite} onChange={(event) => setQuantite(event.target.value)} required />
            </label>
            <button className="btn btn-primary" type="submit" disabled={busy || !reference}>Ajouter au stock</button>
          </form>
        </>
      )}

      <div className="stock-tabs" role="tablist">
        <button type="button" className={vue === 'equipements' ? 'is-active' : ''} onClick={() => setVue('equipements')}>
          Équipements ({stock.length})
        </button>
        <button type="button" className={vue === 'consommables' ? 'is-active' : ''} onClick={() => setVue('consommables')}>
          Consommables
        </button>
      </div>

      {vue === 'equipements' && (
        <table className="stock-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Marque</th>
              <th>Modèle</th>
              <th>Type</th>
            </tr>
          </thead>
          <tbody>
            {stock.length === 0 ? (
              <tr><td colSpan="4">Aucun équipement en stock.</td></tr>
            ) : stock.map((item) => (
              <tr key={item._id}>
                <td>{item.code}</td>
                <td>{item.marque}</td>
                <td>{item.modele}</td>
                <td>{item.typeLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {vue === 'consommables' && (
        <table className="stock-table">
          <thead>
            <tr>
              <th>Référence</th>
              <th>Désignation</th>
              <th>Quantité</th>
              <th>Seuil d’alerte</th>
            </tr>
          </thead>
          <tbody>
            {consommables.length === 0 ? (
              <tr><td colSpan="4">Aucun consommable.</td></tr>
            ) : consommables.map((item) => (
              <tr key={item.reference} className={item.alerte ? 'stock-alerte' : ''}>
                <td>{item.reference}</td>
                <td>{item.nom}</td>
                <td>{item.quantite} {item.unite}{item.alerte ? ' · stock bas' : ''}</td>
                <td>{item.seuilAlerte}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Kits({ stock, kits, consommables, busy, setBusy, setError, setNotice, onDone }) {
  const [nom, setNom] = useState('');
  const [codes, setCodes] = useState([]);
  const [papierQuantite, setPapierQuantite] = useState('0');
  const [reference, setReference] = useState('');
  const connus = useMemo(() => new Map(stock.map((item) => [String(item.code).toUpperCase(), item])), [stock]);
  const papier = consommables.find((item) => item.reference === reference);

  const ajouter = (code) => {
    const propre = code.replace(/\s+/g, '').toUpperCase();
    if (!propre) return;
    setCodes((prev) => (prev.includes(propre) ? prev : [...prev, propre]));
    setError('');
  };

  const creer = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/kits`, {
        nom,
        codes,
        papierQuantite: Number(papierQuantite),
        reference,
      }, { headers: authHeaders() });
      setNotice(`Kit ${res.data.nom} prêt au comptoir.`);
      setNom('');
      setCodes([]);
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Création du kit impossible.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="materiel-section">
      <h2>Préparer un kit</h2>
      <p className="materiel-intro">
        Scannez une tablette et une imprimante, choisissez le consommable si besoin, puis donnez un identifiant comme KIT_NOUAKCHOTT_12.
        {papier ? ` Stock : ${papier.quantite} ${papier.unite}.` : ''}
      </p>
      <form className="materiel-form" onSubmit={creer}>
        <label>
          Identifiant du kit
          <input className="form-control" value={nom} onChange={(event) => setNom(event.target.value)} placeholder="KIT_NOUAKCHOTT_12" required />
        </label>
        <label>
          Consommable
          <select className="form-control" value={reference} onChange={(event) => setReference(event.target.value)}>
            <option value="">Aucun</option>
            {consommables.map((item) => (
              <option key={item.reference} value={item.reference}>{item.nom}</option>
            ))}
          </select>
        </label>
        <label>
          Quantité
          <input className="form-control" type="number" min="0" step="1" value={papierQuantite} onChange={(event) => setPapierQuantite(event.target.value)} required />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || codes.length < 2}>Créer le kit</button>
      </form>
      <Douchette label="Équipement" placeholder="Scannez l’IMEI ou le numéro de série" onScan={ajouter} disabled={busy} />
      {codes.length > 0 && (
        <div className="stock-codes">
          {codes.map((code) => {
            const item = connus.get(code);
            return (
              <button key={code} type="button" onClick={() => setCodes((prev) => prev.filter((itemCode) => itemCode !== code))}>
                {code}{item ? ` · ${item.typeLabel} ${item.marque} ${item.modele}` : ''} ×
              </button>
            );
          })}
        </div>
      )}
      <h2>Kits</h2>
      <table className="stock-table">
        <thead>
          <tr>
            <th>Identifiant</th>
            <th>État</th>
            <th>Équipe</th>
            <th>Contenu</th>
          </tr>
        </thead>
        <tbody>
          {kits.length === 0 ? (
            <tr><td colSpan="4">Aucun kit.</td></tr>
          ) : kits.map((kit) => (
            <tr key={kit._id}>
              <td>{kit.nom}</td>
              <td>{kit.etatLabel}</td>
              <td>{kit.equipe || '—'}</td>
              <td>
                {(kit.lignes || []).map((item) => item.code).filter(Boolean).join(', ')}
                {kit.papierQuantite ? ` · ${kit.papierQuantite} rouleau${kit.papierQuantite > 1 ? 'x' : ''}` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Comptoir({ kits, equipes, busy, setBusy, setError, setNotice, onDone }) {
  const [nom, setNom] = useState('');
  const [eamId, setEamId] = useState('');
  const pret = useMemo(() => kits.filter((kit) => kit.etat === 'pret'), [kits]);
  const choisi = pret.find((kit) => kit.nom === nom.replace(/\s+/g, '').toUpperCase().replace(/[^A-Z0-9_]/g, ''));

  const scanner = (code) => {
    const propre = code.replace(/\s+/g, '').toUpperCase().replace(/[^A-Z0-9_]/g, '');
    const kit = pret.find((item) => item.nom === propre);
    setNom(propre);
    setError(kit ? '' : 'Aucun kit prêt au comptoir ne correspond à ce code.');
    setNotice('');
  };

  const remettre = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/dispatch`, { nom, eamId }, { headers: authHeaders() });
      setNotice(`Kit ${res.data.kit} remis à ${res.data.equipe}. L’équipe confirme la réception sur le téléphone.`);
      setNom('');
      setEamId('');
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Remise impossible.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="materiel-section">
      <h2>Remise à l’équipe</h2>
      <p className="materiel-intro">
        Scannez le kit, choisissez l’équipe qui l’emporte, puis validez. Le matériel passe en transit et l’équipe reçoit l’avis sur son téléphone.
      </p>
      <Douchette label="Kit" placeholder="Scannez l’identifiant du kit" onScan={scanner} disabled={busy} />
      <form className="materiel-form" onSubmit={remettre}>
        <label>
          Kit sélectionné
          <input className="form-control" value={nom} onChange={(event) => setNom(event.target.value)} required />
        </label>
        <label>
          Équipe
          <select className="form-control" value={eamId} onChange={(event) => setEamId(event.target.value)} required>
            <option value="">Choisir</option>
            {equipes.map((equipe) => (
              <option key={equipe._id} value={equipe._id}>{equipe.nom}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy}>Remettre le kit</button>
      </form>
      {choisi && (
        <p className="materiel-intro">
          Contenu : {(choisi.lignes || []).map((item) => `${item.code} (${item.designation || item.modele || item.typeLabel})`).join(', ')}
          {choisi.papierQuantite ? ` · ${choisi.papierQuantite} rouleau${choisi.papierQuantite > 1 ? 'x' : ''}` : ''}
        </p>
      )}
      <h2>Prêts au comptoir ({pret.length})</h2>
      <table className="stock-table">
        <thead>
          <tr>
            <th>Identifiant</th>
            <th>Contenu</th>
          </tr>
        </thead>
        <tbody>
          {pret.length === 0 ? (
            <tr><td colSpan="2">Aucun kit en attente de remise.</td></tr>
          ) : pret.map((kit) => (
            <tr key={kit._id}>
              <td>{kit.nom}</td>
              <td>
                {(kit.lignes || []).map((item) => item.code).filter(Boolean).join(', ')}
                {kit.papierQuantite ? ` · ${kit.papierQuantite} rouleau${kit.papierQuantite > 1 ? 'x' : ''}` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Sav({ sav, consommables, busy, setBusy, setError, setNotice, onDone }) {
  const comptes = sav.comptes || {};
  const [code, setCode] = useState('');
  const [reference, setReference] = useState('');
  const [ajustement, setAjustement] = useState('');

  const agir = async (cible, etat, libelle) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await axios.post(`${API_BASE_URL}/api/materiels/restituer`, { code: cible, etat }, { headers: authHeaders() });
      setNotice(`${cible} : ${libelle}.`);
      setCode('');
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Mise à jour impossible.'));
    } finally {
      setBusy(false);
    }
  };

  const scannerRetour = (valeur) => {
    setCode(valeur.replace(/\s+/g, '').toUpperCase());
    setError('');
  };

  const ajusterPapier = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await axios.post(`${API_BASE_URL}/api/materiels/consommables/ajustement`, {
        reference,
        quantite: Number(ajustement),
      }, { headers: authHeaders() });
      setNotice(`${res.data.nom} : ${res.data.quantite} ${res.data.unite} en stock.`);
      setAjustement('');
      await onDone();
    } catch (err) {
      setError(messageErreur(err, 'Ajustement impossible.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="materiel-section">
      <h2>Retour d’un équipement</h2>
      <p className="materiel-intro">
        Seuls les tablettes et imprimantes se scannent au retour. Le papier se corrige par un ajustement de quantité.
      </p>
      <Douchette label="IMEI ou numéro de série" placeholder="Scannez l’équipement rendu" onScan={scannerRetour} disabled={busy} />
      {code && (
        <div className="stock-actions">
          <button className="btn btn-outline-primary" type="button" disabled={busy} onClick={() => agir(code, 'en_stock', 'retourné en stock')}>En stock</button>
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => agir(code, 'en_reparation', 'envoyé en réparation')}>En réparation</button>
          <button className="btn btn-outline-primary" type="button" disabled={busy} onClick={() => agir(code, 'rebut', 'passé au rebut')}>Rebut</button>
        </div>
      )}

      <h2>Ajustement du papier</h2>
      <form className="materiel-form" onSubmit={ajusterPapier}>
        <label>
          Référence
          <select className="form-control" value={reference} onChange={(event) => setReference(event.target.value)} required>
            <option value="">Choisir un consommable</option>
            {consommables.map((item) => (
              <option key={item.reference} value={item.reference}>{item.nom}</option>
            ))}
          </select>
        </label>
        <label>
          Quantité à ajouter ou retirer
          <input className="form-control" type="number" step="1" value={ajustement} onChange={(event) => setAjustement(event.target.value)} placeholder="+3 ou -1" required />
        </label>
        <button className="btn btn-primary" type="submit" disabled={busy || !reference}>Ajuster le stock</button>
      </form>

      <h2>Retours</h2>
      <div className="stock-kpis">
        <article className="stock-kpi"><span>En panne</span><strong>{comptes.panne || 0}</strong></article>
        <article className="stock-kpi"><span>Chez le fournisseur</span><strong>{comptes.fournisseur || 0}</strong></article>
        <article className="stock-kpi"><span>Perdus</span><strong>{comptes.perdus || 0}</strong></article>
        <article className="stock-kpi"><span>Volés</span><strong>{comptes.voles || 0}</strong></article>
      </div>
      <table className="stock-table">
        <thead>
          <tr>
            <th>Code</th>
            <th>Équipement</th>
            <th>État</th>
            <th>Équipe</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {(sav.lignes || []).length === 0 ? (
            <tr><td colSpan="5">Aucun appareil en SAV.</td></tr>
          ) : sav.lignes.map((item) => (
            <tr key={item._id}>
              <td>{item.code}</td>
              <td>{`${item.marque} ${item.modele}`.trim() || item.designation}</td>
              <td>{[item.etatLabel, item.incidentLabel].filter(Boolean).join(' · ')}</td>
              <td>{item.equipe || '—'}</td>
              <td>
                <div className="stock-actions">
                  <button className="btn btn-secondary" type="button" disabled={busy || item.etat === 'en_reparation'} onClick={() => agir(item.code, 'en_reparation', 'envoyé chez le fournisseur')}>Chez le fournisseur</button>
                  <button className="btn btn-outline-primary" type="button" disabled={busy} onClick={() => agir(item.code, 'en_stock', 'retourné en stock')}>Retour en stock</button>
                  <button className="btn btn-outline-primary" type="button" disabled={busy || item.etat === 'rebut'} onClick={() => agir(item.code, 'rebut', 'passé au rebut')}>Rebut</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default Stock;
