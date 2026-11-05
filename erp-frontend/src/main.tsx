import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './pages/App';
import { AuthProvider } from './services/AuthContext';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><AuthProvider><App /></AuthProvider></React.StrictMode>);


