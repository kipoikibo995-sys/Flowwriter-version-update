import React from 'react';
import ReactDOM from 'react-dom/client';
import '@phosphor-icons/web/bold';
import '@phosphor-icons/web/fill';
import '@phosphor-icons/web/duotone';
import './index.css';
import App from './App';

const rootElement = document.getElementById('writeflow-portal-container');
if (!rootElement) throw new Error('Failed to find the root element');

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
