const { app, BrowserWindow, ipcMain, protocol, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const netMod = require('net');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const APP_DIR = path.resolve(__dirname, '..');
const ROOT_DIR = path.resolve(APP_DIR, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const ASSETS_DIR = path.join(ROOT_DIR, 'assets');
const RUNTIME_DIR = path.join(ROOT_DIR, 'engine', 'runtime');
const SAVES_DIR = path.join(ROOT_DIR, 'saves');
const DECKS_DIR = path.join(SAVES_DIR, 'decks');
const REPLAYS_DIR = path.join(SAVES_DIR, 'replays');

for (const dir of [SAVES_DIR, DECKS_DIR, REPLAYS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'goat',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function resolveSafePath(baseDir, relPath) {
  const cleanRel = decodeURIComponent(relPath).replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleanRel);
  if (!resolved.startsWith(path.resolve(baseDir))) {
    throw new Error('Path traversal denied');
  }
  return resolved;
}

function findFreePort(preferred = 7911) {
  return new Promise((resolve) => {
    const srv = netMod.createServer();
    srv.unref();
    srv.on('error', () => {
      const srv2 = netMod.createServer();
      srv2.unref();
      srv2.listen(0, '127.0.0.1', () => {
        const port = srv2.address().port;
        srv2.close(() => resolve(port));
      });
    });
    srv.listen(preferred, '127.0.0.1', () => {
      srv.close(() => resolve(preferred));
    });
  });
}

function writeYdkFile(filePath, mainIds, extraIds, sideIds) {
  const lines = ['#created by Goat Pro', '#main', ...mainIds.map(String), '#extra', ...extraIds.map(String), '!side', ...sideIds.map(String), ''];
  fs.writeFileSync(filePath, lines.join('\r\n'), 'utf8');
}

function resolveBotDeckPath(relOrAbs) {
  if (path.isAbsolute(relOrAbs) && fs.existsSync(relOrAbs)) return relOrAbs;
  const inData = path.join(DATA_DIR, relOrAbs);
  if (fs.existsSync(inData)) return inData;
  const inRoot = path.join(ROOT_DIR, relOrAbs);
  if (fs.existsSync(inRoot)) return inRoot;
  const inBotDecks = path.join(DATA_DIR, 'bot_decks', path.basename(relOrAbs));
  if (fs.existsSync(inBotDecks)) return inBotDecks;
  return inData;
}

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 820,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#0c0a08',
    autoHideMenuBar: true,
    title: 'Project Ignis: Classic Goat Pro',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(APP_DIR, 'dist', 'index.html'));
  }
}

app.whenReady().then(() => {
  protocol.handle('goat', (request) => {
    try {
      const u = new URL(request.url);
      const host = u.hostname;
      let target = null;
      if (host === 'pics') {
        target = resolveSafePath(path.join(RUNTIME_DIR, 'pics'), u.pathname);
      } else if (host === 'characters') {
        target = resolveSafePath(path.join(ASSETS_DIR, 'characters'), u.pathname);
      } else if (host === 'mats') {
        target = resolveSafePath(path.join(ASSETS_DIR, 'mats'), u.pathname);
      } else if (host === 'packs') {
        target = resolveSafePath(path.join(ASSETS_DIR, 'packs'), u.pathname);
      } else if (host === 'audio') {
        target = resolveSafePath(path.join(ASSETS_DIR, 'audio'), u.pathname);
      } else {
        return new Response('Not found', { status: 404 });
      }
      if (!fs.existsSync(target)) {
        return new Response('Not found', { status: 404 });
      }
      return net.fetch(pathToFileURL(target).toString());
    } catch (err) {
      return new Response(String(err), { status: 400 });
    }
  });

  ipcMain.handle('load-static-data', async () => {
    const catalog = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'catalog.json'), 'utf8'));
    const packs = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'packs.json'), 'utf8'));
    const campaign = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'campaign.json'), 'utf8'));
    return { catalog, packs, campaign };
  });

  ipcMain.handle('list-profiles', async () => {
    const slots = [];
    for (let s = 1; s <= 3; s++) {
      const p = path.join(SAVES_DIR, `profile_${s}.json`);
      if (fs.existsSync(p)) {
        try {
          slots.push(JSON.parse(fs.readFileSync(p, 'utf8')));
        } catch {
          slots.push(null);
        }
      } else {
        slots.push(null);
      }
    }
    return slots;
  });

  ipcMain.handle('save-profile', async (_ev, slot, profileData) => {
    const s = Number(slot);
    if (s < 1 || s > 3) throw new Error('Invalid profile slot');
    const target = path.join(SAVES_DIR, `profile_${s}.json`);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(profileData, null, 2), 'utf8');
    fs.renameSync(tmp, target);
    return true;
  });

  ipcMain.handle('delete-profile', async (_ev, slot) => {
    const s = Number(slot);
    if (s < 1 || s > 3) throw new Error('Invalid profile slot');
    const target = path.join(SAVES_DIR, `profile_${s}.json`);
    if (fs.existsSync(target)) fs.unlinkSync(target);
    return true;
  });

  ipcMain.handle('list-custom-bgm', async () => {
    const bgmDir = path.join(ASSETS_DIR, 'audio', 'bgm');
    if (!fs.existsSync(bgmDir)) return [];
    const exts = new Set(['.mp3', '.ogg', '.wav', '.flac', '.m4a']);
    return fs
      .readdirSync(bgmDir)
      .filter((f) => exts.has(path.extname(f).toLowerCase()))
      .map((f) => `goat://audio/bgm/${encodeURIComponent(f)}`);
  });

  ipcMain.handle('launch-duel', async (_ev, payload) => {
    const exePath = path.join(RUNTIME_DIR, 'edopro_goat.exe');
    if (!fs.existsSync(exePath)) {
      throw new Error(`Missing game engine at ${exePath}`);
    }

    const playerYdk = path.join(DECKS_DIR, `slot${payload.slot || 1}_active.ydk`);
    writeYdkFile(playerYdk, payload.mainIds || [], payload.extraIds || [], payload.sideIds || []);

    const resultOut = path.join(SAVES_DIR, 'duel_result.json');
    if (fs.existsSync(resultOut)) {
      try { fs.unlinkSync(resultOut); } catch {}
    }

    const port = await findFreePort(7911);
    const matPath = path.join(ASSETS_DIR, 'mats', `${payload.duelMat || 'classic_stone'}.png`);
    const launchConfig = {
      language: payload.language === 'en' ? 'en' : 'vi',
      player_name: String(payload.playerName || 'Duelist'),
      player_deck: playerYdk,
      bot_name: String(payload.botName || 'Opponent'),
      bot_deck: resolveBotDeckPath(String(payload.botDeck || '')),
      bot_ai: String(payload.botAi || 'GoatControl'),
      bot_difficulty: Number(payload.botDifficulty || 1),
      match_mode: Boolean(payload.matchMode),
      allow_forbidden: Boolean(payload.allowForbidden),
      duel_mat: fs.existsSync(matPath) ? matPath : '',
      replay_dir: REPLAYS_DIR,
      result_out: resultOut,
      port,
    };

    const launchJsonPath = path.join(SAVES_DIR, 'duel_launch.json');
    fs.writeFileSync(launchJsonPath, JSON.stringify(launchConfig, null, 2), 'utf8');

    await new Promise((resolve) => {
      const child = spawn(exePath, ['--campaign-launch', launchJsonPath], {
        cwd: RUNTIME_DIR,
        windowsHide: false,
      });
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });

    if (fs.existsSync(resultOut)) {
      try {
        return JSON.parse(fs.readFileSync(resultOut, 'utf8'));
      } catch {}
    }
    return {
      winner: 'surrender',
      reason: 'closed',
      player_wins: 0,
      bot_wins: 0,
      player_lp: 0,
      bot_lp: 0,
      turns: 0,
      damage_dealt: 0,
      damage_taken: 0,
      max_single_hit: 0,
      replay_file: '',
    };
  });

  ipcMain.handle('list-replays', async () => {
    if (!fs.existsSync(REPLAYS_DIR)) return [];
    const files = fs
      .readdirSync(REPLAYS_DIR)
      .filter((f) => /\.yrpx?$/i.test(f))
      .map((f) => {
        const full = path.join(REPLAYS_DIR, f);
        const st = fs.statSync(full);
        return {
          name: f,
          path: full,
          size: st.size,
          mtimeMs: st.mtimeMs,
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return files;
  });

  ipcMain.handle('play-replay', async (_ev, payload) => {
    const exePath = path.join(RUNTIME_DIR, 'edopro_goat.exe');
    const fullPath = resolveSafePath(REPLAYS_DIR, path.basename(payload.file || ''));
    if (!fs.existsSync(exePath) || !fs.existsSync(fullPath)) return false;
    const lang = payload.language === 'en' ? 'en' : 'vi';
    await new Promise((resolve) => {
      const child = spawn(exePath, ['--replay', fullPath, '--lang', lang], {
        cwd: RUNTIME_DIR,
        windowsHide: false,
      });
      child.on('close', () => resolve());
      child.on('error', () => resolve());
    });
    return true;
  });

  ipcMain.handle('open-folder', async (_ev, kind) => {
    const target = kind === 'bgm' ? path.join(ASSETS_DIR, 'audio', 'bgm') : REPLAYS_DIR;
    fs.mkdirSync(target, { recursive: true });
    await shell.openPath(target);
    return true;
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
