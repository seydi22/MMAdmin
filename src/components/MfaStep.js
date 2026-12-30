import React, { useState } from 'react';
import { FaShieldAlt } from 'react-icons/fa';
import api from '../services/api';

const MfaStep = ({ challenge, matricule, onSuccess, onCancel }) => {
  const setup = challenge.code === 'mfa_setup';
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(null);
  const [copied, setCopied] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/api/agents/login/mfa', { challenge: challenge.challenge, code });
      if (data.recoveryCodes) setSession(data);
      else onSuccess(data);
    } catch (err) {
      const data = (err.response && err.response.data) || {};
      const message = data.msg || 'Vérification impossible. Réessayez.';
      if (data.code === 'mfa_expired' || err.response?.status === 429) {
        onCancel(message);
        return;
      }
      setCode('');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(session.recoveryCodes.join('\n'));
      setCopied(true);
    } catch (err) {
      setError('Copie impossible. Notez les codes manuellement.');
    }
  };

  const download = () => {
    const text = `Codes de secours PNAM - ${matricule}\nChaque code ne sert qu'une fois.\n\n${session.recoveryCodes.join('\n')}\n`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    link.download = `pnam-codes-secours-${matricule}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  if (session) {
    return (
      <div className="login-form">
        <h2>Codes de secours</h2>
        <p className="login-intro">
          La double authentification est activée. Conservez ces codes en lieu sûr : ils vous permettent de vous connecter si vous perdez votre téléphone. Chacun ne sert qu’une fois et ils ne seront plus affichés.
        </p>
        {error && <div className="login-alert" role="alert">{error}</div>}
        <ul className="mfa-codes">
          {session.recoveryCodes.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <div className="login-row mfa-actions">
          <button type="button" className="login-forgot" onClick={copy}>{copied ? 'Codes copiés' : 'Copier'}</button>
          <button type="button" className="login-forgot" onClick={download}>Télécharger</button>
        </div>
        <button type="button" className="login-submit" onClick={() => onSuccess(session)}>
          J’ai conservé mes codes, continuer
        </button>
      </div>
    );
  }

  return (
    <form className="login-form" onSubmit={submit}>
      <h2>{setup ? 'Sécurisez votre compte' : 'Vérification'}</h2>
      {setup ? (
        <>
          <p className="login-intro">
            Scannez ce QR code avec Google Authenticator ou Microsoft Authenticator, puis saisissez le code à 6 chiffres affiché.
          </p>
          <img className="mfa-qr" src={challenge.qr} alt="QR code à scanner avec votre application d’authentification" width="200" height="200" />
          <p className="mfa-secret">
            Saisie manuelle : <code>{challenge.secret.match(/.{4}/g).join(' ')}</code>
          </p>
        </>
      ) : (
        <p className="login-intro">
          {recovery
            ? 'Saisissez l’un de vos codes de secours.'
            : 'Saisissez le code à 6 chiffres affiché dans votre application d’authentification.'}
        </p>
      )}
      {error && <div className="login-alert" role="alert">{error}</div>}

      <div className="login-field">
        <label htmlFor="mfa-code">{recovery ? 'Code de secours' : 'Code de vérification'}</label>
        <div className="login-input">
          <FaShieldAlt aria-hidden="true" />
          <input
            id="mfa-code"
            className="mfa-input"
            type="text"
            inputMode={recovery ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            placeholder={recovery ? 'XXXX-XXXX-XXXX' : '000000'}
            maxLength={recovery ? 20 : 7}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoFocus
            required
          />
        </div>
      </div>

      <button type="submit" className="login-submit" disabled={loading}>
        {loading ? 'Vérification...' : setup ? 'Activer et se connecter' : 'Valider'}
      </button>

      <div className="login-row mfa-actions">
        <button type="button" className="login-forgot" onClick={() => onCancel(null)}>Retour</button>
        {!setup && (
          <button
            type="button"
            className="login-forgot"
            onClick={() => { setRecovery(!recovery); setCode(''); setError(''); }}
          >
            {recovery ? 'Utiliser l’application' : 'Utiliser un code de secours'}
          </button>
        )}
      </div>
    </form>
  );
};

export default MfaStep;
