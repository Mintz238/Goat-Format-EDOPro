import React from 'react';
import ReactDOM from 'react-dom/client';
import { installAndroidBridgeIfNeeded } from './utils/androidBridge';
import { App } from './App';
import './styles/theme.css';

installAndroidBridgeIfNeeded();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
