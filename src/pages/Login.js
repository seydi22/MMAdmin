import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaEye, FaEyeSlash, FaKey, FaLock, FaSitemap, FaCheck, FaChartLine, FaBox, FaShieldAlt, FaHeadset } from 'react-icons/fa';
import api from '../services/api';
import './Login.css';
import logo from '../image/logo.png';
import ThemeSwitch from '../components/ThemeSwitch';
import MfaStep from '../components/MfaStep';

const MATRICULE_KEY = 'pnam-login-matricule';

const POINTS = [
  { icon: FaSitemap, title: 'Organisation multi-niveaux', text: 'Gestion des PAM, SAM, CAM et agents terrain (EAM)' },
  { icon: FaCheck, title: 'Validation & KYC', text: 'Approbation finale et conformité des dossiers marchands' },
  { icon: FaChartLine, title: 'Pilotage en temps réel', text: 'Suivi d’activité, performances terrain et rapports' },
  { icon: FaBox, title: 'Gestion logistique', text: 'Suivi des stocks, terminaux et kits d’enrôlement' },
];

const Login = () => {
  const savedMatricule = localStorage.getItem(MATRICULE_KEY) || '';
  const [formData, setFormData] = useState({
    matricule: savedMatricule,
    motDePasse: '',
  });
  const [remember, setRemember] = useState(Boolean(savedMatricule));
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [challenge, setChallenge] = useState(null);
  const navigate = useNavigate();

  const openSession = (data) => {
    const role = data.agent.role;
    if (role !== 'admin' && role !== 'backoffice' && role !== 'logisticien') {
      setError('Ce portail est réservé à l’administrateur central, aux comptes back-office et au gestionnaire de stock. PAM, CAM, SAM et AAM se connectent sur l’application mobile.');
      return;
    }
    if (remember) localStorage.setItem(MATRICULE_KEY, formData.matricule);
    else localStorage.removeItem(MATRICULE_KEY);
    localStorage.setItem('token', data.token);
    localStorage.setItem('userRole', role);
    localStorage.setItem('habilitations', JSON.stringify(data.agent.habilitations || []));
    navigate(role === 'logisticien' ? '/stock' : '/');
  };

  const cancelChallenge = (message) => {
    setChallenge(null);
    setError(message);
  };

  const handleChange = (event) => {
    setFormData({ ...formData, [event.target.name]: event.target.value });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice('');
    setLoading(true);
    try {
      const res = await api.post('/api/agents/login', formData);
      openSession(res.data);
    } catch (err) {
      const data = (err.response && err.response.data) || {};
      if (data.challenge) {
        setFormData((current) => ({ ...current, motDePasse: '' }));
        setChallenge(data);
        return;
      }
      setError(data.msg || 'Connexion impossible. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-page">
        <section className="login-branding">
          <div className="login-brand-top">
            <img src={logo} alt="" className="login-logo" />
            <div>
              <strong>Moov Money</strong>
              <span>Portail administration</span>
            </div>
          </div>
          <h1>Back-office PNAM</h1>
          <p>Le portail d’administration du Programme National d’Activation Marchand.</p>
          <ul>
            {POINTS.map((point) => (
              <li key={point.title}>
                <point.icon aria-hidden="true" />
                <span>
                  <strong>{point.title}</strong>
                  {point.text}
                </span>
              </li>
            ))}
          </ul>
          <p className="login-secure">
            <FaShieldAlt aria-hidden="true" />
            Connexion sécurisée. Accès réservé aux personnels autorisés.
          </p>
        </section>

        <section className="login-form-container">
          <div className="login-top">
            <span className="login-badge">Portail</span>
            <div className="login-top-actions">
              <span className="login-lang">FR</span>
              <ThemeSwitch />
              <button type="button" className="login-help" onClick={() => setNotice('L’accès et le mot de passe se demandent à l’administrateur central.')}>
                <FaHeadset aria-hidden="true" />
                Besoin d’aide ?
              </button>
            </div>
          </div>

          {challenge ? (
            <MfaStep challenge={challenge} matricule={formData.matricule.trim()} onSuccess={openSession} onCancel={cancelChallenge} />
          ) : (
          <form className="login-form" onSubmit={handleSubmit}>
            <h2>Connexion</h2>
            <p className="login-intro">Administrateur central, comptes back-office et gestionnaire de stock.</p>
            {error && <div className="login-alert" role="alert">{error}</div>}
            {notice && <div className="login-notice" role="status">{notice}</div>}

            <div className="login-field">
              <label htmlFor="matricule">Matricule</label>
              <div className="login-input">
                <FaKey aria-hidden="true" />
                <input
                  id="matricule"
                  type="text"
                  name="matricule"
                  autoComplete="username"
                  placeholder="Votre matricule"
                  value={formData.matricule}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="motDePasse">Mot de passe</label>
              <div className="login-input login-password">
                <FaLock aria-hidden="true" />
                <input
                  id="motDePasse"
                  type={showPassword ? 'text' : 'password'}
                  name="motDePasse"
                  autoComplete="current-password"
                  value={formData.motDePasse}
                  onChange={handleChange}
                  required
                />
                <button
                  type="button"
                  className="login-reveal"
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  onClick={() => setShowPassword((current) => !current)}
                >
                  {showPassword ? <FaEyeSlash /> : <FaEye />}
                </button>
              </div>
            </div>

            <div className="login-row">
              <label className="login-remember">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                />
                Se souvenir de moi
              </label>
              <button
                type="button"
                className="login-forgot"
                onClick={() => setNotice('Le mot de passe se réinitialise auprès de l’administrateur central. Il n’est pas envoyé par e-mail.')}
              >
                Mot de passe oublié ?
              </button>
            </div>

            <button type="submit" className="login-submit" disabled={loading}>
              {loading ? 'Connexion...' : 'Se connecter'}
              <FaKey aria-hidden="true" />
            </button>
          </form>
          )}
          <p className="login-footer">© Moov Money {new Date().getFullYear()}</p>
        </section>
      </div>
    </div>
  );
};

export default Login;
