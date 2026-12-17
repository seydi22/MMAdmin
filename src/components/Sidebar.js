// src/components/Sidebar.js

import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faFileLines, faGaugeHigh, faChartPie, faRightFromBracket, faStore, faListCheck, faGear, faMapLocationDot,
  faSitemap, faIdCard, faEarthAfrica, faUserClock, faPeopleGroup, faBarcode, faShieldHalved, faBars, faXmark,
  faWarehouse, faHeadset,
} from '@fortawesome/free-solid-svg-icons';
import './Sidebar.css';
import logo from '../image/logo.png';
import { canSee } from '../utils/portalAccess';
import API_BASE_URL from '../config/apiConfig';
import ThemeSwitch from './ThemeSwitch';

const GROUPES = [
  {
    titre: 'Pilotage',
    liens: [
      { key: 'dashboard', to: '/', icon: faGaugeHigh, label: 'Dashboard' },
      { key: 'direction', to: '/direction', icon: faChartPie, label: 'Direction' },
      { key: 'rapports', to: '/reports', icon: faFileLines, label: 'Rapports' },
      { key: 'assistance', to: '/assistance', icon: faHeadset, label: 'Assistance' },
    ],
  },
  {
    titre: 'Marchands',
    liens: [
      { key: 'marchands', to: '/merchants', icon: faStore, label: 'Marchands' },
      { key: 'validation', to: '/merchants/pending-validation', icon: faListCheck, label: 'Validation Marchands' },
      { key: 'anti-fraude', to: '/anti-fraude', icon: faShieldHalved, label: 'Anti-fraude' },
      { key: 'carte-marchand', to: '/carte', icon: faMapLocationDot, label: 'Carte marchand' },
    ],
  },
  {
    titre: 'Réseau terrain',
    liens: [
      { key: 'organisation', to: '/organisation', icon: faSitemap, label: 'Organisation' },
      { key: 'carte-equipe', to: '/carte-equipe', icon: faPeopleGroup, label: 'Carte équipe' },
      { key: 'pointage', to: '/pointage', icon: faUserClock, label: 'Pointage' },
      { key: 'materiel', to: '/materiel', icon: faBarcode, label: 'Matériel' },
    ],
  },
  {
    titre: 'Configuration',
    liens: [
      { key: 'parametres', to: '/settings', icon: faGear, label: 'Paramètres' },
      { key: 'referentiel-kyc', to: '/referentiel-kyc', icon: faIdCard, label: 'Référentiel KYC' },
      { key: 'referentiel-geo', to: '/referentiel-geo', icon: faEarthAfrica, label: 'Référentiel géographique' },
    ],
  },
];

const visible = (item) => (item.key === 'direction' ? (canSee('direction') || canSee('dashboard')) : canSee(item.key));

const Sidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [fraudesOuvertes, setFraudesOuvertes] = useState(0);
  const [assistanceNonLue, setAssistanceNonLue] = useState(0);
  const userRole = localStorage.getItem('userRole');

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!canSee('anti-fraude')) return undefined;
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    let ignore = false;
    axios.get(`${API_BASE_URL}/api/alertes-fraude`, {
      headers: { 'x-auth-token': token },
      params: { statut: 'ouverte' },
    }).then((res) => {
      if (!ignore) setFraudesOuvertes((res.data.alertes || []).length);
    }).catch(() => {
      if (!ignore) setFraudesOuvertes(0);
    });
    return () => { ignore = true; };
  }, [location.pathname]);

  useEffect(() => {
    if (!canSee('assistance')) return undefined;
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    let ignore = false;
    axios.get(`${API_BASE_URL}/api/assistance/compteur`, {
      headers: { 'x-auth-token': token },
    }).then((res) => {
      if (!ignore) setAssistanceNonLue(res.data.nonLus || 0);
    }).catch(() => {
      if (!ignore) setAssistanceNonLue(0);
    });
    return () => { ignore = true; };
  }, [location.pathname]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('userRole');
    localStorage.removeItem('habilitations');
    navigate('/login');
  };

  const close = () => setOpen(false);

  return (
    <>
    <button
      type="button"
      className="sidebar-burger"
      aria-expanded={open}
      aria-controls="portal-nav"
      onClick={() => setOpen((value) => !value)}
    >
      <FontAwesomeIcon icon={open ? faXmark : faBars} />
      <span className="sr-only">{open ? 'Fermer le menu' : 'Ouvrir le menu'}</span>
    </button>
    {open && <button type="button" className="sidebar-backdrop" aria-label="Fermer le menu" onClick={close} />}
    <aside id="portal-nav" className={open ? 'sidebar is-open' : 'sidebar'} aria-label="Navigation du portail">
      <div className="sidebar-header">
        <img src={logo} alt="" className="sidebar-logo" />
        <div>
          <p className="sidebar-title">Moov Money</p>
          <p className="sidebar-subtitle">Portail PNAM</p>
        </div>
      </div>
      <nav className="sidebar-nav">
        {userRole === 'logisticien' ? (
          <NavLink to="/stock" className="nav-link" onClick={close}>
            <FontAwesomeIcon icon={faBarcode} />
            <span>Parc matériel</span>
          </NavLink>
        ) : (
          <>
            {GROUPES.map((groupe) => {
              const liens = groupe.liens.filter(visible);
              if (!liens.length) return null;
              return (
                <div key={groupe.titre} className="nav-group">
                  <p className="nav-group-title">{groupe.titre}</p>
                  {liens.map((item) => (
                    <NavLink key={item.key} to={item.to} end={item.to === '/'} className="nav-link" onClick={close}>
                      <FontAwesomeIcon icon={item.icon} />
                      <span>{item.label}</span>
                      {item.key === 'anti-fraude' && fraudesOuvertes > 0 && (
                        <span className="nav-badge">{fraudesOuvertes}</span>
                      )}
                      {item.key === 'assistance' && assistanceNonLue > 0 && (
                        <span className="nav-badge">{assistanceNonLue}</span>
                      )}
                    </NavLink>
                  ))}
                  {groupe.titre === 'Réseau terrain' && (userRole === 'admin' || canSee('materiel')) && (
                    <NavLink to="/stock" className="nav-link" onClick={close}>
                      <FontAwesomeIcon icon={faWarehouse} />
                      <span>Portail logistique</span>
                    </NavLink>
                  )}
                </div>
              );
            })}
          </>
        )}
      </nav>
      <div className="sidebar-footer">
        <ThemeSwitch />
        <button onClick={handleLogout} className="btn btn-outline-light w-100">
          <FontAwesomeIcon icon={faRightFromBracket} />
          <span>Déconnexion</span>
        </button>
      </div>
    </aside>
    </>
  );
};

export default Sidebar;