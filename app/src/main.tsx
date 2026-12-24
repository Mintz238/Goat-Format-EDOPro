import React from 'react';
import ReactDOM from 'react-dom/client';
import { installAndroidBridgeIfNeeded } from './utils/androidBridge';
import { installDesktopBridgeIfNeeded } from './utils/desktopBridge';
import { App } from './App';
import { CrashGuard } from './ui/Boot';
import './styles/theme.css';
import './styles/foil.css';
import './styles/themes.css';
import './styles/themes-rooms.css';
import './styles/themes-screens.css';
import './styles/themes-pages.css';
import './styles/themes-duel.css';
import './styles/journey-lands.css';
import './styles/land-picker.css';
import './styles/journey-raid.css';
import './styles/deck-ties.css';
import './styles/draft-table.css';
import './styles/odd-duel.css';
import './styles/mailbox.css';
import './styles/tiers.css';
import './styles/battle.css';
import './styles/card-panel.css';
import './styles/ask.css';
import './styles/polish.css';

installAndroidBridgeIfNeeded();
installDesktopBridgeIfNeeded();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <CrashGuard>
      <App />
    </CrashGuard>
  </React.StrictMode>
);
