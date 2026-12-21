import React from 'react';
import ReactDOM from 'react-dom/client';
import { installAndroidBridgeIfNeeded } from './utils/androidBridge';
import { installDesktopBridgeIfNeeded } from './utils/desktopBridge';
import { App } from './App';
import './styles/theme.css';
import './styles/foil.css';

installAndroidBridgeIfNeeded();
installDesktopBridgeIfNeeded();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
