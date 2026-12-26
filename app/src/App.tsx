import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AppScreen,
  CharacterDef,
  ColorTier,
  DuelResult,
  InstalledVersionInfo,
  Language,
  ProfileData,
  ProfileSlot,
  PulledCard,
  SettingsData,
  StarterDef,
  StaticGameData,
  UiThemeId,
  DuelUi,
  UpdateCheckResult,
  UpdateProgressEvent,
} from './types';
import { UI_TEXT } from './i18n';
import { audio } from './utils/audio';
import { checkUpdatesUnified, formatBytes, getFallbackInstalledInfo, getInstalledVersionInfo } from './utils/updater';
import { computeDuelDpBreakdown, settledResult } from './utils/duelRewards';
import { applyGyroFoilSetting } from './utils/gyro';
import { useViewportScale } from './utils/viewportScale';
import { buildCatalogIndex, getOwnedCountForArtId, getOwnedCountForCard, invKey, validateDeck } from './utils/deckRules';
import { commitPrizeCardsToInventory, previewDuelRewardCards } from './utils/gacha';
import { computeAchievements, computeSignatureCard, createEmptyPlayerStats, recordDuelInStats } from './utils/playerStats';
import {
  checkCampaignCharacterUnlock,
  computeEloRpDelta,
  getCampaignCharacterTier,
  getMaxClearedTier,
  getProfileRp,
  grantRankMilestoneRewards,
  migrateProfileToV2,
  MilestoneRewardGrant,
  PROGRESSION_VERSION,
  resolveBotDuelConfig,
} from './utils/rankSystem';
import { ProfileSelect, STARTER_FACE } from './components/ProfileSelect';
import { LeftNavRail, TopStatusBar } from './components/MainHub';
import { PlayerInfoView } from './components/PlayerInfoView';
import { CampaignView } from './components/CampaignView';
import { FreeDuelView } from './components/FreeDuelView';
import { ShopView } from './components/ShopView';
import { CardTraderView } from './components/CardTraderView';
import { DeckBuilderView } from './components/DeckBuilderView';
import { AlbumView } from './components/AlbumView';
import { ReplayView } from './components/ReplayView';
import { SettingsView } from './components/SettingsView';
import { UpdateView } from './components/UpdateView';
import { DpBreakdownLine, PostDuelModal, PostDuelSummaryData } from './components/PostDuelModal';
import { JourneyView } from './components/JourneyView';
import { LandCard, VersusThemed, type LaunchLand } from './ui/DuelFlowThemed';
import { STARTER_ART } from './ui/LobbyThemed';
import { FxContext, GoContext, UiContext } from './ui/context';
import { applyUiTheme, LOBBY_UI } from './ui/themes';
import { ThemedShell } from './ui/ThemedShell';
import { HomeThemed } from './ui/HomeThemed';
import { CampaignThemed } from './ui/CampaignThemed';
import { getJourneyData } from './journey/data';
import { runData as journeyRunData } from './journey/tune';
import { emptyMeta, type JourneyMeta } from './journey/meta';
import { faceOpen, facesOf, raidDecks, raidHit, raidRecall, raidResume, raidRun, raidSend, raidState, type RaidGain } from './journey/raid';
import { landChoice, landDuelRules, landOf } from './journey/landDuel';
import { getCube } from './draft/data';
import { closeCup, deckOf, emptyStats, LEVELS, loadCup, myMatch, newCup, prizeOf, settleMatch, type CupLevel, type DraftCup } from './draft/cup';
import { newSeed } from './journey/rng';
import { FirstSteps, Guide } from './ui/Guide';
import { cueFor } from './music/cue';
import { music } from './music/player';
import { DraftTable } from './ui/DraftTable';
import { emptyOdd, oddDay, oddDuel, oddOpen, oddPlayed, type OddCtx, type OddGain } from './odd/odd';
import { OddDuelView } from './ui/OddDuelView';
import { dayKey } from './journey/daily';
import { answer as answerLetter, emptyMail, morning, SPARE, tell, toss, type DuelMode, type DuelNews, type MailCtx, type News } from './mail/mail';
import { News as Notes } from './ui/News';
import { setNumLang } from './utils/num';
import { AskHost, say } from './ui/Ask';
import { BootScreen } from './ui/Boot';
import { goBack, listenForBack } from './utils/goBack';
import { Mailbox, MailFlash } from './ui/Mailbox';
import { hubLink } from './ui/hubLink';
import { PUZZLES, puzzleDef, puzzlePayload, puzzleTried, type PuzzleGain } from './journey/puzzles';
import type { GameAction } from './journey/games';
import type { JourneyRun } from './journey/types';
import { RUN_VERSION as JOURNEY_RUN_VERSION } from './journey/types';
import {
  applyDuelResult as applyJourneyDuelResult,
  buildDuelPayload as buildJourneyDuelPayload,
  cancelDuelStart as cancelJourneyDuelStart,
  isCutOff,
  resolveAbandonedDuel as resolveAbandonedJourneyDuel,
  commitRun as commitJourneyRun,
  currentStage,
  emptyJourneyProfile,
  gameAct as journeyGameAct,
  isLaunchFailure,
  loadRun as loadJourneyRun,
  markDuelStarted as markJourneyDuelStarted,
  resolvePendingDuel as resolvePendingJourneyDuel,
  sanitizeRun as sanitizeJourneyRun,
} from './journey/run';
import { botDifficulty } from './utils/botMode';

const duelUiOf = (p: ProfileData): DuelUi => ({ theme: LOBBY_UI, fxLevel: p.settings.fxLevel ?? 2 });

export const App: React.FC = () => {
  const [staticData, setStaticData] = useState<StaticGameData | null>(null);
  const [profiles, setProfiles] = useState<(ProfileData | null)[]>([null, null, null]);
  const [activeProfile, setActiveProfile] = useState<ProfileData | null>(null);
  const [selectLang, setSelectLang] = useState<Language>('vi');
  const [screen, setScreen] = useState<AppScreen>('home');
  const [duelBusy, setDuelBusy] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [firstSteps, setFirstSteps] = useState(false);
  const [mailOpen, setMailOpen] = useState(false);
  /** letters finished by the last duel */
  const [mailFlash, setMailFlash] = useState<string[]>([]);
  // duelBusy only changes at the next render; this blocks a second tap in the same one
  const duelLock = useRef(false);
  const [launchingDuel, setLaunchingDuel] = useState<{
    character: CharacterDef;
    deckName: string;
    matchMode: boolean;
    land?: LaunchLand;
  } | null>(null);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  // "opening the replay" has come true once the replay covers the page: it must not flash up again afterwards
  useEffect(() => {
    const covered = () => document.visibilityState === 'hidden' && setLoadingMsg(null);
    document.addEventListener('visibilitychange', covered);
    return () => document.removeEventListener('visibilitychange', covered);
  }, []);
  const [postDuel, setPostDuel] = useState<PostDuelSummaryData | null>(null);
  const [versionInfo, setVersionInfo] = useState<InstalledVersionInfo>(() => getFallbackInstalledInfo());
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgressEvent | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);
  /** update waiting for the player to confirm that the Journey run in progress will be lost */
  const [runLossWarning, setRunLossWarning] = useState<UpdateCheckResult | null>(null);
  const [hasCheckedStartup, setHasCheckedStartup] = useState<boolean>(false);
  const vp = useViewportScale(activeProfile?.settings.aspectRatio, activeProfile?.settings.safeArea);
  const ui = LOBBY_UI;
  useLayoutEffect(() => applyUiTheme(ui), [ui]);

  // Back on Android, Esc on a keyboard. With nothing to go back from, a second press within two seconds leaves the game (the app does that).
  const speaks = activeProfile?.settings.language ?? selectLang;
  useEffect(() => {
    document.documentElement.lang = speaks;
    let asked = 0;
    window.goatBack = () => {
      if (goBack() === 'done') return 'done';
      if (Date.now() - asked < 2000) return 'exit';
      asked = Date.now();
      say(speaks === 'vi' ? 'Bấm lần nữa để thoát game' : 'Press again to leave the game', 'ok', 'exit');
      return 'done';
    };
    return listenForBack();
  }, [speaks]);
  // media queries cannot see the scaled canvas: the stylesheets use this instead
  const canvas = vp.virtualH >= 600 ? 'xtall' : vp.virtualH > 440 ? 'tall' : 'low';

  useEffect(() => {
    (async () => {
      const [sData, profs, vInfo] = await Promise.all([
        window.goatAPI.loadStaticData(),
        window.goatAPI.listProfiles(),
        getInstalledVersionInfo(),
      ]);
      setStaticData(sData);
      // the first screen speaks the language of whoever played last
      const last = profs.filter((p): p is ProfileData => Boolean(p)).sort((x, y) => (y.updatedAt ?? '').localeCompare(x.updatedAt ?? ''))[0];
      if (last?.settings.language) setSelectLang(last.settings.language);
      const migratedProfs = await Promise.all(
        profs.map(async (p, i) => {
          if (!p) return null;
          let m = migrateProfileToV2(p);
          // the file decides: a profile of a merged update branch may have come to another slot than it was written for
          if (m.slot !== i + 1) m = { ...m, slot: (i + 1) as ProfileSlot };
          // Auto-resolve Standby became ON by default: turn it on once for existing profiles
          if (!m.settings.autoStandbyDefaulted) {
            m = { ...m, settings: { ...m.settings, autoStandby: true, autoStandbyDefaulted: true } };
          }
          if (m !== p) {
            await window.goatAPI.saveProfile(m.slot, m);
          }
          return m;
        })
      );
      setProfiles(migratedProfs);
      setVersionInfo(vInfo);
      void audio.initCustomBgm();
    })();
  }, []);

  const idx = useMemo(
    () => (staticData ? buildCatalogIndex(staticData.catalog) : null),
    [staticData]
  );

  const journeyData = useMemo(
    () => (staticData ? getJourneyData(staticData.catalog.cards) : null),
    [staticData]
  );

  useEffect(() => {
    if (activeProfile) {
      audio.setVolumes(activeProfile.settings.sfxVolume, activeProfile.settings.bgmVolume);
      music.setUp(activeProfile.settings.gameMusic ?? true, activeProfile.settings.bgmVolume, activeProfile.settings.fxLevel === 0);
    }
  }, [activeProfile?.settings.sfxVolume, activeProfile?.settings.bgmVolume, activeProfile?.settings.gameMusic, activeProfile?.settings.fxLevel]);

  // once for every save: what this branch has (ui/Guide.tsx)
  useEffect(() => {
    if (!activeProfile || activeProfile.guide) return;
    setGuideOpen(true);
    updateActiveProfile((p) => ({ ...p, guide: [] }));
  }, [activeProfile?.slot, activeProfile?.guide]);

  // the tune of the page (music/cue.ts); it sleeps while a duel is open
  const cue = cueFor(screen, activeProfile?.journey?.run);
  useEffect(() => music.play(cue), [cue.id, cue.mood]);
  useEffect(() => music.sleep(duelBusy), [duelBusy]);

  useEffect(() => {
    applyGyroFoilSetting(Boolean(activeProfile?.settings.gyroFoil));
    return () => {
      applyGyroFoilSetting(false);
    };
  }, [activeProfile?.settings.gyroFoil]);

  const runUpdateCheck = async (showModalIfAvailable: boolean) => {
    setCheckingUpdate(true);
    try {
      const res = await checkUpdatesUnified();
      setUpdateCheck(res);
      if (res.installed) setVersionInfo(res.installed);
      if (showModalIfAvailable && res.ok && res.updateAvailable) {
        setShowUpdateModal(true);
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    if (!activeProfile || hasCheckedStartup) return;
    setHasCheckedStartup(true);
    if (activeProfile.settings.autoCheckUpdate ?? true) {
      void runUpdateCheck(true);
    }
  }, [activeProfile, hasCheckedStartup]);

  const triggerUpdateDownload = async (checkRes?: UpdateCheckResult | null, confirmed = false) => {
    const target = checkRes ?? updateCheck;
    if (!target || !target.updateAvailable || target.updateType === 'none') return;
    if (!window.goatAPI?.startUpdate) {
      if (window.goatAPI?.openExternalUrl) {
        void window.goatAPI.openExternalUrl(target.releaseUrl);
      } else {
        window.open(target.releaseUrl, '_blank');
      }
      return;
    }
    const newRunVersion = target.remote?.journeyRunVersion;
    if (!confirmed && activeProfile?.journey?.run && newRunVersion !== undefined && newRunVersion !== JOURNEY_RUN_VERSION) {
      setRunLossWarning(target);
      return;
    }
    setUpdateProgress({
      phase: 'downloading',
      percent: 0,
      downloaded: 0,
      total: target.fileSize || 0,
      message: '',
      needsReload: false,
    });
    const finalEv = await window.goatAPI.startUpdate(
      {
        updateType: target.updateType,
        downloadUrl: target.downloadUrl,
        fileName: target.fileName,
        sha256: target.sha256,
        targetContentVersion: target.targetContentVersion,
        targetVersionName: target.targetVersionName,
      },
      (ev) => setUpdateProgress(ev)
    );
    if (finalEv.phase === 'done' && finalEv.needsReload) {
      setTimeout(() => {
        if (window.goatAPI?.reloadLobby) window.goatAPI.reloadLobby();
        else window.location.reload();
      }, 900);
    }
  };

  /** Writes the profile file. When that fails (a full disk) the player hears it now, not when the progress is gone. */
  const storeProfile = async (p: ProfileData): Promise<boolean> => {
    let ok = false;
    try {
      ok = (await window.goatAPI.saveProfile(p.slot, p)) !== false;
    } catch {}
    if (!ok) {
      const vi = p.settings.language !== 'en';
      say(vi ? 'Không lưu được tiến trình! Hãy dọn bớt bộ nhớ máy.' : 'Your progress could not be saved! Please free some storage.', 'bad');
    }
    return ok;
  };

  const updateActiveProfile = (updater: (p: ProfileData) => ProfileData) => {
    setActiveProfile((prev) => {
      if (!prev) return prev;
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      void storeProfile(next);
      setProfiles((list) => list.map((it, i) => (i === next.slot - 1 ? next : it)));
      return next;
    });
  };

  /** Saves the profile and waits for the write (used around Journey duels). */
  const saveProfileNow = async (next: ProfileData): Promise<ProfileData> => {
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    await storeProfile(stamped);
    setActiveProfile(stamped);
    setProfiles((list) => list.map((it, i) => (i === stamped.slot - 1 ? stamped : it)));
    return stamped;
  };

  const commitJourney = (run: JourneyRun | null) => {
    updateActiveProfile((p) => ({ ...p, journey: commitJourneyRun(p.journey, run) }));
  };
  const commitJourneyMeta = (meta: JourneyMeta) => {
    updateActiveProfile((p) => ({ ...p, journey: { ...(p.journey ?? emptyJourneyProfile()), meta } }));
  };

  // ---- letters (mail/mail.ts)
  const mailCtx = useMemo<MailCtx | null>(() => {
    if (!activeProfile || !staticData || !idx) return null;
    const chars = staticData.campaign.characters;
    const met = (c: CharacterDef) => getMaxClearedTier(activeProfile, c.id) > 0;
    const solved = Object.values(activeProfile.journey?.meta?.puzzles ?? {}).filter((x) => x.won).length;
    return {
      rank: activeProfile.rank,
      ranks: Object.fromEntries(chars.map((c) => [c.id, c.rank])),
      open: (id) => chars.some((c) => c.id === id && (met(c) || checkCampaignCharacterUnlock(activeProfile, c, chars).unlocked)),
      free: chars.some(met),
      tribe: (race) => {
        let n = 0;
        for (const c of staticData.catalog.cards) if (c.type & 1 && c.race === race) n += Math.min(3, getOwnedCountForCard(c, activeProfile.inventory));
        return n;
      },
      puzzles: PUZZLES.length - solved,
      raid: raidState({ raid: activeProfile.journey?.meta?.raid }).left.reduce((a, n) => a + Math.max(0, n), 0),
    };
  }, [activeProfile, staticData, idx]);
  const mailSeed = activeProfile ? [...`${activeProfile.createdAt}${activeProfile.slot}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) : 0;
  // the postman comes with the first page of the day
  useEffect(() => {
    if (!activeProfile || !mailCtx || duelBusy) return;
    const today = dayKey();
    if (activeProfile.mail && morning(activeProfile.mail, mailCtx, today, mailSeed) === activeProfile.mail) return;
    updateActiveProfile((p) => ({ ...p, mail: morning(p.mail ?? { ...emptyMail(), packs: p.stats?.packsOpened ?? 0 }, mailCtx, today, mailSeed) }));
  }, [activeProfile?.slot, activeProfile?.mail?.day, screen, duelBusy, Boolean(mailCtx)]);
  const tellMail = (news: News, packs?: number) => {
    const at = activeProfile?.mail;
    if (!at) return;
    const { state, ready } = tell(at, news);
    if (state === at && packs === undefined) return;
    updateActiveProfile((p) => ({ ...p, mail: packs === undefined ? state : { ...state, packs } }));
    if (ready.length) setMailFlash(ready);
  };
  const tellDuel = (mode: DuelMode, r: DuelResult, more: Partial<DuelNews> = {}) =>
    tellMail({
      duel: {
        mode,
        won: r.winner === 'player',
        turns: r.turns,
        lp: r.player_lp,
        hit: r.max_single_hit,
        damage: r.damage_dealt,
        traps: r.traps_activated,
        spells: r.spells_activated,
        slain: r.monsters_destroyed,
        summoned: r.monsters_summoned,
        ...more,
      },
    });
  // packs are opened in the shop, which knows nothing of letters
  useEffect(() => {
    const now = activeProfile?.stats?.packsOpened ?? 0;
    const known = activeProfile?.mail?.packs;
    if (known !== undefined && now > known) tellMail({ packs: now - known }, now);
  }, [activeProfile?.stats?.packsOpened, activeProfile?.mail?.packs]);

  /**
   * Opening a profile: a Journey duel that never reported back was cut off (fought again once per run, then the run
   * is lost), unless it did finish and left its result while the lobby was not running.
   * A run saved by an older version of the mode cannot be continued and is dropped.
   */
  const openProfile = async (prof0: ProfileData) => {
    let prof = prof0;
    // the game was closed on the result of a won duel: the cards that lay there are the player's
    if (prof.prize) prof = { ...prof, inventory: commitPrizeCardsToInventory(prof.prize, prof.inventory), prize: undefined };
    if (prof.journey?.run && !loadJourneyRun(prof.journey.run)) prof = { ...prof, journey: { ...prof.journey, run: null } };
    // a balance update may have removed mods that the saved run still carries
    if (prof.journey?.run && journeyData) {
      const clean = sanitizeJourneyRun(prof.journey.run, journeyData);
      if (clean !== prof.journey.run) prof = { ...prof, journey: { ...prof.journey, run: clean } };
    }
    // the same for a duel against the Page Eater: its wounds count even if the lobby was closed under it
    const raidOut = prof.journey?.meta?.raid?.out;
    if (prof.journey && raidOut) {
      const hit = await window.goatAPI.journeyDuelResult?.(prof.slot, raidOut.duel);
      prof = { ...prof, journey: { ...prof.journey, meta: raidResume(prof.journey.meta!, hit ?? null, prof.slot) } };
      await saveProfileNow(prof);
    }
    const run = prof.journey?.run;
    if (run?.pendingDuel && journeyData) {
      const result = run.pendingDuelId
        ? await window.goatAPI.journeyDuelResult?.(prof.slot, run.pendingDuelId)
        : null;
      const resolved = resolvePendingJourneyDuel(run, journeyRunData(journeyData, run), result ?? null);
      const next = { ...prof, journey: commitJourneyRun(prof.journey, resolved) };
      await saveProfileNow(next);
      setScreen('journey');
      return;
    }
    setActiveProfile(prof);
    setScreen('home');
  };

  /** A duel that never opened, or (`cut`) whose window died on the way, changes nothing: the player hears why. */
  const noDuel = (result: DuelResult, cut = false): boolean => {
    const dead = cut && isCutOff(result);
    if (!isLaunchFailure(result) && !dead) return false;
    const vi = activeProfile?.settings.language !== 'en';
    if (dead) say(vi ? 'Trận đấu bị ngắt giữa chừng nên không tính. Hãy đấu lại!' : 'The duel was cut off, so it does not count. Play it again!', 'bad');
    else say(vi ? 'Không mở được trận đấu. Không tính là thua, hãy thử lại!' : 'The duel could not be opened. It does not count as a loss, try again!', 'bad');
    return true;
  };

  const handleJourneyDuel = async () => {
    const run = activeProfile?.journey?.run;
    if (!activeProfile || !staticData || !journeyData || duelBusy || !run || run.screen.type !== 'duel') return;
    if (duelLock.current) return;
    duelLock.current = true;
    try {
      const enemyId = run.screen.enemy.enemyId;
      const lang = activeProfile.settings.language;
      const data = journeyRunData(journeyData, run);
      const payload = buildJourneyDuelPayload(run, data, {
        slot: activeProfile.slot,
        language: lang,
        playerName: activeProfile.name,
        // a new interface brings its own background
        duelMat: LOBBY_UI === 'classic' ? activeProfile.settings.duelMat : '',
        botMode: activeProfile.settings.botMode,
      });
      const duelId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const started = markJourneyDuelStarted(run, duelId);
      // saved before the duel opens: if the app dies mid-duel, the next start knows (openProfile)
      let prof = await saveProfileNow({ ...activeProfile, journey: commitJourneyRun(activeProfile.journey, started) });
      const character = staticData.campaign.characters.find((c) => c.id === enemyId);
      setDuelBusy(true);
      if (character) setLaunchingDuel({ character, deckName: lang === 'vi' ? 'Hành Trình' : 'Journey', matchMode: false });
      audio.pauseBgm();
      const result = await window.goatAPI.launchDuel({
        ...payload,
        duelId,
        ui: duelUiOf(activeProfile),
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
      });
      const after = isLaunchFailure(result)
        ? cancelJourneyDuelStart(started)
        : isCutOff(result)
          ? resolveAbandonedJourneyDuel(started)
          : applyJourneyDuelResult(started, data, result);
      prof = await saveProfileNow({
        ...prof,
        journey: commitJourneyRun(prof.journey, after),
        // the boxes may have been toggled from the pause menu during the duel
        settings: {
          ...prof.settings,
          autoStandby: result.auto_standby ?? prof.settings.autoStandby,
          autoPlace: result.auto_place ?? prof.settings.autoPlace,
        },
      });
      if (!noDuel(result) && after.screen.type !== 'duel') {
        audio.playSfx(result.winner === 'player' ? 'victory' : 'defeat');
        tellDuel('journey', result, { foe: enemyId, land: currentStage(run)?.region, boss: run.screen.enemy.kind === 'boss' });
      }
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };

  /**
   * An endgame (journey/puzzles.ts): a duel of its own. Resolves with what it brought, null when it did not start.
   * `atTable`: it is the shadow game the run stands on. The try is spent (and saved) before the duel opens.
   */
  const handlePuzzle = async (id: string, atTable = false): Promise<{ won: boolean; gain: PuzzleGain } | null> => {
    const p = puzzleDef(id);
    if (!activeProfile || !staticData || !p || duelBusy || duelLock.current) return null;
    const run = atTable ? activeProfile.journey?.run : null;
    if (atTable && (!run || !journeyData)) return null;
    const table = (r: JourneyRun, action: GameAction) => journeyGameAct(r, journeyRunData(journeyData!, r), action);
    duelLock.current = true;
    try {
      const sat = run ? table(run, { sit: true }) : null;
      const prof = sat ? await saveProfileNow({ ...activeProfile, journey: commitJourneyRun(activeProfile.journey, sat) }) : activeProfile;
      const lang = activeProfile.settings.language;
      const enemy = journeyData?.enemies.enemies.find((e) => e.id === p.by);
      const character = staticData.campaign.characters.find((c) => c.id === p.by);
      setDuelBusy(true);
      if (character) setLaunchingDuel({ character, deckName: lang === 'vi' ? 'Cờ thế' : 'Endgame', matchMode: false });
      audio.pauseBgm();
      const result = await window.goatAPI.launchDuel({
        ...puzzlePayload(p, {
          slot: activeProfile.slot,
          language: lang,
          playerName: activeProfile.name,
          botName: (lang === 'vi' ? enemy?.name_vi : enemy?.name_en) ?? 'Duelist',
          duelMat: LOBBY_UI === 'classic' ? activeProfile.settings.duelMat : '',
        }),
        duelId: `puzzle-${Date.now().toString(36)}`,
        ui: duelUiOf(activeProfile),
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
      });
      if (noDuel(result)) {
        if (sat) await saveProfileNow({ ...prof, journey: commitJourneyRun(prof.journey, table(sat, { played: null })) });
        return null;
      }
      const won = result.winner === 'player';
      const journey = (sat ? commitJourneyRun(prof.journey, table(sat, { played: won })) : prof.journey) ?? emptyJourneyProfile();
      const { meta, gain } = puzzleTried({ ...emptyMeta(), ...(journey.meta ?? {}) }, id, won);
      await saveProfileNow({
        ...prof,
        journey: { ...journey, meta },
        settings: {
          ...prof.settings,
          autoStandby: result.auto_standby ?? prof.settings.autoStandby,
          autoPlace: result.auto_place ?? prof.settings.autoPlace,
        },
      });
      audio.playSfx(won ? 'victory' : 'defeat');
      tellDuel('puzzle', result);
      return { won, gain };
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };

  /** A deck of the hall (or a lent one) against a face of the boss of the week (journey/raid.ts); null: the duel did not start. */
  const handleRaid = async (face: number, deckId: string): Promise<RaidGain | null> => {
    if (!activeProfile || !staticData || !journeyData || duelBusy || duelLock.current) return null;
    const meta0 = { ...emptyMeta(), ...(activeProfile.journey?.meta ?? {}) };
    const state = raidState(meta0);
    const deck = raidDecks(journeyData, meta0, state).find((d) => d.entry.id === deckId);
    if (!deck || deck.tired || !faceOpen(state, face)) return null;
    duelLock.current = true;
    try {
      const lang = activeProfile.settings.language;
      const { run, data } = raidRun(journeyData, meta0, state, face, deck.entry);
      const payload = buildJourneyDuelPayload(run, data, {
        slot: activeProfile.slot,
        language: lang,
        playerName: activeProfile.name,
        duelMat: LOBBY_UI === 'classic' ? activeProfile.settings.duelMat : '',
      });
      // the deck is spent before the duel opens
      const journey0 = activeProfile.journey ?? emptyJourneyProfile();
      const duelId = `raid-${Date.now().toString(36)}`;
      const sent = raidSend(meta0, state, deckId, undefined, { face, duel: duelId });
      const prof = await saveProfileNow({ ...activeProfile, journey: { ...journey0, meta: sent } });
      const boss = facesOf(state.week)[face].boss;
      const character = staticData.campaign.characters.find((c) => c.id === boss) ?? staticData.campaign.characters.find((c) => c.id === 'phantom_duelist');
      setDuelBusy(true);
      if (character) setLaunchingDuel({ character, deckName: lang === 'vi' ? 'Kẻ Nuốt Trang' : 'The Page Eater', matchMode: false });
      audio.pauseBgm();
      const result = await window.goatAPI.launchDuel({
        ...payload,
        duelId,
        ui: duelUiOf(activeProfile),
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
      });
      if (noDuel(result)) {
        await saveProfileNow({ ...prof, journey: { ...journey0, meta: raidRecall(sent, deckId) } });
        return null;
      }
      const { meta, gain } = raidHit(sent, face, result, activeProfile.slot);
      await saveProfileNow({
        ...prof,
        journey: { ...journey0, meta },
        settings: {
          ...prof.settings,
          autoStandby: result.auto_standby ?? prof.settings.autoStandby,
          autoPlace: result.auto_place ?? prof.settings.autoPlace,
        },
      });
      audio.playSfx(gain.fell ? 'victory' : 'defeat');
      tellDuel('raid', result, { damage: gain.dealt });
      return gain;
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };

  // ---- the draft table (draft/cup.ts)
  const cube = useMemo(() => (staticData ? getCube(staticData.catalog.cards) : null), [staticData]);
  const draftCup = cube ? loadCup(activeProfile?.draft?.cup, cube) : null;
  const saveCup = (cup: DraftCup | null, fee = 0) =>
    updateActiveProfile((p) => ({ ...p, dp: p.dp - fee, draft: { stats: p.draft?.stats ?? emptyStats(), cup } }));
  const handleSit = (level: CupLevel) => {
    const { fee } = LEVELS[level];
    if (!cube || !staticData || !activeProfile || activeProfile.dp < fee || draftCup) return;
    const foes = staticData.campaign.characters.filter((c) => !c.is_mystery_boss).map((c) => ({ id: c.id, rank: c.rank }));
    saveCup(newCup(cube, { seed: newSeed(), level, now: new Date().toISOString(), foes }), fee);
  };
  const handleDraftDuel = async () => {
    const at = draftCup && myMatch(draftCup);
    if (!activeProfile || !staticData || !cube || !draftCup || !at || duelBusy || duelLock.current) return;
    const character = staticData.campaign.characters.find((c) => c.id === draftCup.seats[at.foe].id);
    if (!character) return;
    duelLock.current = true;
    setDuelBusy(true);
    const lang = activeProfile.settings.language;
    setLaunchingDuel({ character, deckName: lang === 'vi' ? 'Bộ bài draft' : 'Draft deck', matchMode: false });
    audio.pauseBgm();
    try {
      const arena = activeProfile.settings.duelArena ?? 'theme';
      const result = await window.goatAPI.launchDuel({
        slot: activeProfile.slot,
        language: lang,
        playerName: activeProfile.name,
        mainIds: deckOf(draftCup, cube, 0),
        extraIds: cube.extra,
        sideIds: [],
        botName: lang === 'vi' ? character.name_vi : character.name_en,
        botDeck: '',
        botDeckIds: { main: deckOf(draftCup, cube, at.foe), extra: cube.extra },
        botAi: 'Shadow', // the bot that plays any deck
        botDifficulty: LEVELS[draftCup.level].difficulty,
        matchMode: false,
        allowForbidden: false,
        duelMat: LOBBY_UI !== 'classic' ? (arena === 'theme' ? '' : arena) : activeProfile.settings.duelMat || 'classic_stone',
        ui: duelUiOf(activeProfile),
        autoSaveReplay: activeProfile.settings.autoSaveReplay ?? true,
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
      });
      // a duel that never started or was cut off and a draw are played again
      if (noDuel(result, true)) return;
      const won = result.winner === 'player';
      updateActiveProfile((p) => ({
        ...p,
        settings: { ...p.settings, autoStandby: result.auto_standby ?? p.settings.autoStandby, autoPlace: result.auto_place ?? p.settings.autoPlace },
        draft: { stats: p.draft?.stats ?? emptyStats(), cup: result.winner === 'draw' ? draftCup : settleMatch(draftCup, cube, won, result.turns ?? 0) },
      }));
      audio.playSfx(won ? 'victory' : 'defeat');
      tellDuel('draft', result, { foe: character.id });
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };
  const handleDraftPrize = (keep: number[]) => {
    if (!draftCup || draftCup.phase !== 'over') return;
    const { dp, keep: most } = prizeOf(draftCup);
    updateActiveProfile((p) => {
      const inventory = { ...p.inventory };
      for (const id of keep.slice(0, most)) inventory[invKey(id, 'normal')] = (inventory[invKey(id, 'normal')] || 0) + 1;
      return { ...p, dp: p.dp + dp, inventory, draft: closeCup({ stats: p.draft?.stats ?? emptyStats(), cup: draftCup }) };
    });
  };

  // ---- the odd duel of the day (odd/odd.ts)
  const oddCtx = useMemo<OddCtx | null>(() => {
    if (!staticData || !cube || !idx || !journeyData) return null;
    const people = staticData.campaign.characters.filter((c) => !c.is_mystery_boss);
    return {
      cards: idx.byId,
      cube,
      data: journeyData,
      foes: people.map((c) => ({ id: c.id, rank: c.rank })),
      deckOf: (id) => {
        const r = resolveBotDuelConfig(people.find((c) => c.id === id) ?? people[0], 3, false);
        return { main: r.mainIds ?? [], extra: r.extraIds ?? [] };
      },
    };
  }, [staticData, cube, idx, journeyData]);
  const handleOdd = async (id: string, pick?: string): Promise<OddGain | null> => {
    if (!activeProfile || !staticData || !oddCtx || !activeDeck || duelBusy || duelLock.current) return null;
    const state = activeProfile.odd ?? emptyOdd();
    const today = dayKey();
    if (!oddOpen(state, id, today)) return null;
    const day = oddDay(oddCtx, today, id);
    const character = staticData.campaign.characters.find((c) => c.id === day.foe);
    if (!character) return null;
    duelLock.current = true;
    setDuelBusy(true);
    try {
      const lang = activeProfile.settings.language;
      const duel = oddDuel(oddCtx, day, { pick, own: { main: activeDeck.main.map((c) => c.id), extra: activeDeck.extra.map((c) => c.id) }, lang, try: state.plays });
      const lines = [...duel.playerRules, ...duel.botRules].map((r) => ({ name: r.name, text: r.text.slice(1) }));
      setLaunchingDuel({ character, deckName: day.def.name[lang], matchMode: false, ...(lines.length ? { land: { hue: day.def.hue, lines } } : {}) });
      audio.pauseBgm();
      const arena = activeProfile.settings.duelArena ?? 'theme';
      const result = await window.goatAPI.launchDuel({
        slot: activeProfile.slot,
        language: lang,
        playerName: activeProfile.name,
        mainIds: duel.me.main,
        extraIds: duel.me.extra,
        sideIds: [],
        botName: lang === 'vi' ? character.name_vi : character.name_en,
        botDeck: '',
        botDeckIds: duel.foe,
        botAi: 'Shadow',
        botDifficulty: botDifficulty(activeProfile.settings.botMode, 9),
        playerLp: duel.lp,
        botLp: duel.lp,
        playerHandBonus: duel.hand,
        botHandBonus: duel.hand,
        noCheckDeck: true,
        matchMode: false,
        allowForbidden: activeProfile.settings.allowForbidden,
        duelMat: LOBBY_UI !== 'classic' ? (arena === 'theme' ? '' : arena) : activeProfile.settings.duelMat || 'classic_stone',
        ui: duelUiOf(activeProfile),
        autoSaveReplay: activeProfile.settings.autoSaveReplay ?? true,
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
        ...(lines.length ? { playerRules: duel.playerRules, botRules: duel.botRules, systemRules: duel.systemRules } : {}),
      });
      if (noDuel(result, true)) return null;
      const { state: next, gain } = oddPlayed(state, id, today, result.winner === 'player');
      updateActiveProfile((p) => ({
        ...p,
        dp: p.dp + gain.dp,
        odd: next,
        settings: { ...p.settings, autoStandby: result.auto_standby ?? p.settings.autoStandby, autoPlace: result.auto_place ?? p.settings.autoPlace },
      }));
      audio.playSfx(gain.stamp ? 'ultra_pull' : gain.won ? 'victory' : 'defeat');
      tellDuel('odd', result, { foe: character.id });
      return gain;
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };

  const handleCreateProfile = async (slot: ProfileSlot, name: string, starter: StarterDef) => {
    const inventory: Record<string, number> = {};
    for (const id of [...starter.main, ...starter.extra, ...starter.side]) {
      const k = invKey(id, 'normal');
      inventory[k] = Math.min(3, (inventory[k] || 0) + 1);
    }

    const starterDeckId = `deck_${starter.id}`;
    const now = new Date().toISOString();
    const prof: ProfileData = {
      slot,
      name,
      starterId: starter.id,
      dp: 500,
      rank: 1,
      rp: 0,
      progressionVersion: PROGRESSION_VERSION,
      claimedRankMilestones: [],
      characterCampaignTier: {},
      characterMaxClearedTier: {},
      rankWins: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0, 10: 0 },
      totalWins: 0,
      totalLosses: 0,
      characterWins: {},
      inventory,
      decks: [
        {
          id: starterDeckId,
          name: selectLang === 'vi' ? starter.name_vi : starter.name_en,
          main: starter.main.map((id) => ({ id, finish: 'normal' })),
          extra: starter.extra.map((id) => ({ id, finish: 'normal' })),
          side: starter.side.map((id) => ({ id, finish: 'normal' })),
        },
      ],
      activeDeckId: starterDeckId,
      settings: {
        language: selectLang,
        allowForbidden: false,
        sfxVolume: 0.75,
        bgmVolume: 0.45,
        duelMat: 'classic_stone',
        autoSaveReplay: true,
        autoStandby: true,
        autoStandbyDefaulted: true,
        autoCheckUpdate: true,
        gyroFoil: false,
        aspectRatio: 'auto',
        safeArea: true,
      },
      stats: createEmptyPlayerStats(),
      // a new player has nothing "new" to read about: three doors instead (FirstSteps)
      guide: [],
      createdAt: now,
      updatedAt: now,
    };

    await storeProfile(prof);
    setProfiles((prev) => prev.map((it, i) => (i === slot - 1 ? prof : it)));
    setActiveProfile(prof);
    setScreen('home');
    setFirstSteps(true);
  };

  const handleDeleteProfile = async (slot: ProfileSlot) => {
    await window.goatAPI.deleteProfile(slot);
    setProfiles((prev) => prev.map((it, i) => (i === slot - 1 ? null : it)));
  };

  const activeDeck = useMemo(() => {
    if (!activeProfile) return null;
    return activeProfile.decks.find((d) => d.id === activeProfile.activeDeckId) || activeProfile.decks[0] || null;
  }, [activeProfile]);

  const activeDeckValidation = useMemo(() => {
    if (!activeProfile || !activeDeck || !idx) {
      return { valid: false, errors: ['NO_DECK'], mainCount: 0, extraCount: 0, sideCount: 0, forbiddenViolations: 0 };
    }
    return validateDeck(activeDeck, activeProfile.inventory, activeProfile.settings.allowForbidden, idx);
  }, [activeProfile, activeDeck, idx]);

  const unclaimedAchCount = useMemo(() => {
    if (!activeProfile || !staticData) return 0;
    return computeAchievements(activeProfile, staticData.campaign, staticData.catalog).filter(
      (a) => a.unlocked && !a.claimed
    ).length;
  }, [activeProfile, staticData]);

  const handleChallenge = async (
    character: CharacterDef,
    matchMode: boolean,
    source: 'campaign' | 'free_duel' = 'campaign',
    colorTierOverride?: ColorTier,
    mysteryDeckId?: string | 'random'
  ) => {
    if (!activeProfile || !activeDeck || !staticData || !idx || duelBusy || duelLock.current) return;
    duelLock.current = true;
    setDuelBusy(true);
    setLaunchingDuel({ character, deckName: activeDeck.name, matchMode });
    audio.pauseBgm();

    const campaignMatForChar = (ch: CharacterDef): SettingsData['duelMat'] => {
      if (ch.is_mystery_boss || ch.is_bonus_master) return 'millennium_vault';
      if (ch.rank <= 2) return 'duelist_kingdom';
      if (ch.rank <= 4) return 'battle_city';
      if (ch.rank === 5) return 'ancient_tablet';
      if (ch.rank <= 7) return 'pharaoh_temple';
      return 'classic_stone';
    };

    try {
      const effectiveTier: ColorTier =
        source === 'campaign'
          ? (character.is_mystery_boss ? 5 : getCampaignCharacterTier(activeProfile, character.id))
          : (colorTierOverride || 1);

      const resolvedBot = resolveBotDuelConfig(
        character,
        effectiveTier,
        activeProfile.settings.allowForbidden,
        source === 'campaign' ? 'random' : mysteryDeckId
      );

      // a Free Duel may stand on the ground of a land, and its opponent may bring their power
      const choice = landChoice(source === 'free_duel' && journeyData ? activeProfile.settings : {});
      const land = landOf(choice);
      const rules = journeyData
        ? landDuelRules(journeyData, { land, power: choice.power, foe: character.id, colorTier: effectiveTier, lang: activeProfile.settings.language })
        : null;
      if (rules)
        setLaunchingDuel({
          character,
          deckName: activeDeck.name,
          matchMode,
          land: { hue: land?.hue, lines: rules.botRules.map((r) => ({ name: r.name, text: r.text.slice(1) })) },
        });

      const arena = activeProfile.settings.duelArena ?? 'theme';
      const resolvedMat = LOBBY_UI !== 'classic'
        ? (source === 'free_duel' && arena !== 'theme' ? arena : '') // '' = the interface's own background
        : source === 'free_duel'
          ? (activeProfile.settings.duelMat || 'classic_stone')
          : campaignMatForChar(character);

      const raw = await window.goatAPI.launchDuel({
        slot: activeProfile.slot,
        language: activeProfile.settings.language,
        playerName: activeProfile.name,
        mainIds: activeDeck.main.map((c) => c.id),
        extraIds: activeDeck.extra.map((c) => c.id),
        sideIds: activeDeck.side.map((c) => c.id),
        botName: activeProfile.settings.language === 'vi' ? character.name_vi : character.name_en,
        botDeck: resolvedBot.botDeck,
        botAi: resolvedBot.botAi,
        botDifficulty: botDifficulty(activeProfile.settings.botMode, resolvedBot.botDifficulty),
        matchMode,
        allowForbidden: activeProfile.settings.allowForbidden,
        duelMat: resolvedMat,
        ui: duelUiOf(activeProfile),
        autoSaveReplay: activeProfile.settings.autoSaveReplay ?? true,
        autoStandby: activeProfile.settings.autoStandby ?? true,
        autoPlace: activeProfile.settings.autoPlace ?? false,
        ...rules,
      });
      if (noDuel(raw, true)) return;
      const result = settledResult(raw, matchMode);

      const isWin = result.winner === 'player';
      const { dpEarned, dpBreakdown } = computeDuelDpBreakdown({
        result,
        character,
        matchMode,
        previousCharWins: activeProfile.characterWins[character.id] || 0,
        currentWinStreak: activeProfile.stats?.currentWinStreak || 0,
        deckMainCount: activeDeck.main.length,
        colorTier: effectiveTier,
        land: land?.name,
        power: choice.power,
      });

      const prevRp = getProfileRp(activeProfile);
      let rpDelta = 0;
      let nextRp = prevRp;
      let nextRank = activeProfile.rank;
      let rankedUpTo: number | null = null;
      let demotedTo: number | null = null;
      let unlockedPacks: string[] = [];
      let milestoneGrants: MilestoneRewardGrant[] = [];
      let milestoneBonusDp = 0;
      let nextClaimedMilestones = activeProfile.claimedRankMilestones || [];
      const evolvedToTier: ColorTier | null = isWin && source === 'campaign' && !character.is_mystery_boss && effectiveTier < 5 ? ((effectiveTier + 1) as ColorTier) : null;
      // a rematch starts in the same breath as the prize of the last duel is taken
      const nextInventory = commitPrizeCardsToInventory(activeProfile.prize ?? [], activeProfile.inventory);

      if (source === 'campaign') {
        const elo = computeEloRpDelta({
          playerRp: prevRp,
          character,
          colorTier: effectiveTier,
          winner: result.winner,
          matchMode,
          currentWinStreak: activeProfile.stats?.currentWinStreak || 0,
          ranks: staticData.campaign.ranks,
        });
        rpDelta = elo.rpDelta;
        nextRp = elo.nextRp;
        nextRank = elo.nextRank;
        if (elo.promoted) {
          rankedUpTo = elo.nextRank;
          for (let r = elo.prevRank + 1; r <= elo.nextRank; r++) {
            const rDef = staticData.campaign.ranks.find((x) => x.rank === r);
            if (rDef?.unlock_packs) unlockedPacks.push(...rDef.unlock_packs);
          }
          const mg = grantRankMilestoneRewards(
            elo.prevRank,
            elo.nextRank,
            nextClaimedMilestones,
            staticData.campaign,
            staticData.packs,
            staticData.catalog.cards,
            idx,
            nextInventory
          );
          milestoneGrants = mg.grants;
          nextClaimedMilestones = mg.nextClaimed;
          milestoneBonusDp = mg.totalDp;
        } else if (elo.demoted) {
          demotedTo = elo.nextRank;
        }
      }

      const unlockedPacksSet = new Set(
        staticData.packs.filter((pk) => pk.unlock_rank <= nextRank).map((pk) => pk.code)
      );
      const prizeCards = isWin
        ? previewDuelRewardCards(
            character,
            source,
            matchMode,
            activeProfile.settings.allowForbidden,
            unlockedPacksSet,
            staticData.catalog.cards,
            idx,
            nextInventory
          )
        : [];

      updateActiveProfile((p) => {
        const nextCampTier = { ...(p.characterCampaignTier || {}) };
        const nextMaxCleared = { ...(p.characterMaxClearedTier || {}) };
        if (isWin && source === 'campaign') {
          const prevCleared = getMaxClearedTier(p, character.id);
          nextMaxCleared[character.id] = Math.max(prevCleared, effectiveTier);
          if (evolvedToTier) nextCampTier[character.id] = Math.max(nextCampTier[character.id] || 1, evolvedToTier);
        }
        return {
          ...p,
          dp: p.dp + dpEarned + milestoneBonusDp,
          rank: nextRank,
          rp: nextRp,
          settings: {
            ...p.settings,
            autoStandby: result.auto_standby ?? p.settings.autoStandby,
            autoPlace: result.auto_place ?? p.settings.autoPlace,
          },
          progressionVersion: PROGRESSION_VERSION,
          claimedRankMilestones: nextClaimedMilestones,
          characterCampaignTier: nextCampTier,
          characterMaxClearedTier: nextMaxCleared,
          inventory: milestoneGrants.length > 0 ? nextInventory : p.inventory,
          // kept until the result is closed: openProfile gives it when the game was closed before that
          prize: prizeCards.length > 0 ? prizeCards : undefined,
          totalWins: p.totalWins + (isWin ? 1 : 0),
          totalLosses: p.totalLosses + (result.winner === 'bot' || result.winner === 'surrender' ? 1 : 0),
          characterWins: isWin
            ? { ...p.characterWins, [character.id]: (p.characterWins[character.id] || 0) + 1 }
            : p.characterWins,
          campaignCleared:
            isWin && source === 'campaign'
              ? { ...(p.campaignCleared || {}), [character.id]: true }
              : p.campaignCleared,
          stats: recordDuelInStats(p.stats, {
            deck: activeDeck,
            character,
            source,
            matchMode,
            result,
            dpEarned: dpEarned + milestoneBonusDp,
            idx,
            colorTier: effectiveTier,
          }),
        };
      });

      const tribe: Record<number, number> = {};
      for (const c of activeDeck.main) {
        const card = idx.byAnyId.get(c.id);
        if (card && card.type & 1) tribe[card.race] = (tribe[card.race] ?? 0) + 1;
      }
      tellDuel(source === 'free_duel' ? 'free' : 'campaign', result, { foe: character.id, land: land?.id, tribe });

      if (rankedUpTo) {
        audio.playSfx('rank_up');
      } else if (isWin) {
        audio.playSfx('victory');
      } else {
        audio.playSfx('defeat');
      }

      setPostDuel({
        character,
        source,
        matchMode,
        colorTier: effectiveTier,
        mysteryDeckUsed: resolvedBot.mysteryDeck,
        mysteryDeckChoice: source === 'free_duel' ? mysteryDeckId : 'random',
        result,
        dpEarned,
        dpBreakdown,
        prizeCards,
        canReroll: isWin && prizeCards.length > 0,
        rankedUpTo,
        demotedTo,
        rpDelta,
        prevRp,
        nextRp,
        unlockedPacks,
        milestoneGrants,
        evolvedToTier,
      });
    } finally {
      duelLock.current = false;
      setDuelBusy(false);
      setLaunchingDuel(null);
      audio.resumeBgm();
    }
  };

  const commitAndClosePostDuel = () => {
    if (postDuel && postDuel.prizeCards.length > 0) {
      const toCommit = postDuel.prizeCards;
      updateActiveProfile((p) => ({
        ...p,
        inventory: commitPrizeCardsToInventory(toCommit, p.inventory),
        prize: undefined,
      }));
    }
    setPostDuel(null);
  };

  const handleRerollPostDuel = () => {
    if (!postDuel || !postDuel.canReroll || !activeProfile || !staticData || !idx) return;
    const unlockedPacksSet = new Set(
      staticData.packs.filter((pk) => pk.unlock_rank <= activeProfile.rank).map((pk) => pk.code)
    );
    const nextCards = previewDuelRewardCards(
      postDuel.character,
      postDuel.source,
      postDuel.matchMode,
      activeProfile.settings.allowForbidden,
      unlockedPacksSet,
      staticData.catalog.cards,
      idx,
      activeProfile.inventory
    );
    updateActiveProfile((p) => ({ ...p, prize: nextCards }));
    setPostDuel({
      ...postDuel,
      prizeCards: nextCards,
      canReroll: false,
    });
  };

  const handleWatchPostDuelReplay = async () => {
    if (!postDuel?.result.replay_file || !activeProfile) return;
    setLoadingMsg(activeProfile.settings.language === 'vi' ? 'Đang mở Replay trong Đấu Trường...' : 'Launching Replay Viewer...');
    try {
      await window.goatAPI.playReplay({
        file: postDuel.result.replay_file,
        language: activeProfile.settings.language,
        ui: duelUiOf(activeProfile),
      });
    } finally {
      setLoadingMsg(null);
    }
  };

  const handleUpdateSettings = (patch: Partial<SettingsData>) => {
    updateActiveProfile((p) => ({
      ...p,
      settings: { ...p.settings, ...patch },
    }));
  };

  if (!staticData || !idx) {
    return <BootScreen />;
  }

  if (!activeProfile) {
    return (
      <div className="viewport-outer">
        <div
          className="viewport-stage"
          data-canvas={canvas}
          style={{
            width: vp.virtualW,
            height: vp.virtualH,
            transform: `scale(${vp.scale})`,
          }}
        >
          <UiContext.Provider value={ui}>
          <ProfileSelect
            profiles={profiles}
            starters={staticData.campaign.starters}
            language={selectLang}
            versionInfo={versionInfo}
            idx={idx}
            onChangeLanguage={setSelectLang}
            onSelectProfile={openProfile}
            onCreateProfile={handleCreateProfile}
            onDeleteProfile={handleDeleteProfile}
          />
          <AskHost lang={selectLang} />
          </UiContext.Provider>
        </div>
      </div>
    );
  }

  const lang = activeProfile.settings.language;
  setNumLang(lang); // before the pages are drawn, so that every number on them follows
  const t = UI_TEXT[lang];

  const hasUpdate = Boolean(updateCheck?.ok && updateCheck.updateAvailable);
  // the classic interface has no start page
  const page: AppScreen = ui === 'classic' && screen === 'home' ? 'campaign' : screen;
  const Campaign = ui === 'classic' ? CampaignView : CampaignThemed;
  const pages = (
    <>
        {page === 'info' && (
          <PlayerInfoView
            profile={activeProfile}
            catalog={staticData.catalog}
            campaign={staticData.campaign}
            idx={idx}
            journeyData={journeyData ?? undefined}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {page === 'home' && (
          <HomeThemed
            ui={ui}
            profile={activeProfile}
            catalog={staticData.catalog}
            campaign={staticData.campaign}
            journeyData={journeyData}
            deckValid={activeDeckValidation.valid}
            gifts={unclaimedAchCount}
            onNavigate={setScreen}
          />
        )}
        {page === 'campaign' && (
          <Campaign
            profile={activeProfile}
            campaign={staticData.campaign}
            idx={idx}
            deckValid={activeDeckValidation.valid}
            onSelectDeckId={(deckId) => updateActiveProfile((p) => ({ ...p, activeDeckId: deckId }))}
            onChallenge={(ch, mm) => void handleChallenge(ch, mm, 'campaign')}
          />
        )}
        {page === 'journey' && journeyData && (
          <JourneyView
            profile={activeProfile}
            data={journeyData}
            idx={idx}
            characters={staticData.campaign.characters}
            duelBusy={duelBusy}
            onCommit={commitJourney}
            onMeta={commitJourneyMeta}
            onStartDuel={() => void handleJourneyDuel()}
            onPuzzle={handlePuzzle}
            onRaid={handleRaid}
          />
        )}
        {page === 'free_duel' && (
          <FreeDuelView
            profile={activeProfile}
            campaign={staticData.campaign}
            idx={idx}
            deckValid={activeDeckValidation.valid}
            journeyData={journeyData ?? undefined}
            onSelectDeckId={(deckId) => updateActiveProfile((p) => ({ ...p, activeDeckId: deckId }))}
            onSelectArena={(patch) => handleUpdateSettings(patch)}
            onChallenge={(ch, mm, tier, mysteryId) => void handleChallenge(ch, mm, 'free_duel', tier, mysteryId)}
          />
        )}
        {page === 'draft' && cube && (
          <DraftTable
            cube={cube}
            idx={idx}
            characters={staticData.campaign.characters}
            cup={draftCup}
            stats={activeProfile.draft?.stats ?? emptyStats()}
            lang={activeProfile.settings.language}
            themed={LOBBY_UI !== 'classic'}
            busy={duelBusy}
            me={activeProfile.name}
            art={computeSignatureCard(activeProfile, idx)?.card.id ?? STARTER_ART(activeProfile.starterId)}
            dp={activeProfile.dp}
            owned={(id) => getOwnedCountForArtId(id, activeProfile.inventory)}
            onSit={handleSit}
            onCup={(cup) => saveCup(cup)}
            onDuel={() => void handleDraftDuel()}
            onPrize={handleDraftPrize}
          />
        )}
        {page === 'odd' && oddCtx && (
          <OddDuelView
            ctx={oddCtx}
            characters={staticData.campaign.characters}
            state={activeProfile.odd ?? emptyOdd()}
            lang={activeProfile.settings.language}
            themed={LOBBY_UI !== 'classic'}
            busy={duelBusy}
            deckName={activeDeck?.name ?? ''}
            deckValid={activeDeckValidation.valid}
            onPlay={handleOdd}
          />
        )}
        {page === 'shop' && (
          <ShopView
            profile={activeProfile}
            packs={staticData.packs}
            idx={idx}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {page === 'trader' && (
          <CardTraderView
            profile={activeProfile}
            packs={staticData.packs}
            idx={idx}
            cards={staticData.catalog.cards}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {page === 'deck_builder' && (
          <DeckBuilderView
            profile={activeProfile}
            idx={idx}
            cards={staticData.catalog.cards}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {page === 'album' && (
          <AlbumView
            profile={activeProfile}
            cards={staticData.catalog.cards}
            totalUnique={staticData.catalog.total_unique}
            totalArtworks={staticData.catalog.total_artworks}
          />
        )}
        {page === 'replays' && (
          <ReplayView
            characters={staticData.campaign.characters}
            duelUi={duelUiOf(activeProfile)}
            language={lang}
            autoSaveReplay={activeProfile.settings.autoSaveReplay ?? true}
            onToggleAutoSave={(nextVal) => handleUpdateSettings({ autoSaveReplay: nextVal })}
            onBusyChange={setLoadingMsg}
          />
        )}
        {page === 'settings' && (
          <SettingsView
            profile={activeProfile}
            catalog={staticData.catalog}
            onUpdateProfile={updateActiveProfile}
            onUpdateSettings={handleUpdateSettings}
            onGuide={() => setGuideOpen(true)}
          />
        )}
        {page === 'update' && (
          <UpdateView
            language={lang}
            versionInfo={versionInfo}
            checking={checkingUpdate}
            updateCheck={updateCheck}
            updateProgress={updateProgress}
            onCheck={() => void runUpdateCheck(false)}
            onStartUpdate={() => void triggerUpdateDownload()}
            onCancelUpdate={() => window.goatAPI?.cancelUpdate?.()}
            onReloadLobby={() => {
              if (window.goatAPI?.reloadLobby) window.goatAPI.reloadLobby();
              else window.location.reload();
            }}
            onOpenExternal={(url) => {
              if (window.goatAPI?.openExternalUrl) void window.goatAPI.openExternalUrl(url);
              else window.open(url, '_blank');
            }}
          />
        )}
    </>
  );

  return (
    <UiContext.Provider value={ui}>
    <GoContext.Provider value={setScreen}>
    <FxContext.Provider value={duelBusy ? 0 : (activeProfile.settings.fxLevel ?? 2)}>
    <div className="viewport-outer">
      <div
        className="viewport-stage"
        data-canvas={canvas}
        style={{
          width: vp.virtualW,
          height: vp.virtualH,
          transform: `scale(${vp.scale})`,
        }}
      >
        <div className="hub-shell">
      {ui === 'classic' ? (
        <>
          <TopStatusBar
            profile={activeProfile}
            catalog={staticData.catalog}
            screen={page}
            activeDeckValidation={activeDeckValidation}
            onNavigate={setScreen}
            onMail={() => setMailOpen(true)}
            onSwitchProfile={() => setActiveProfile(null)}
            onToggleLanguage={(nextLang) => handleUpdateSettings({ language: nextLang })}
          />
          <div className="hub-workspace">
            <LeftNavRail
              language={lang}
              screen={page}
              hasUpdate={hasUpdate}
              unclaimedAchievementsCount={unclaimedAchCount}
              onNavigate={setScreen}
              onSwitchProfile={() => setActiveProfile(null)}
            />
            <div className="hub-body">{pages}</div>
          </div>
        </>
      ) : (
        <ThemedShell
          profile={activeProfile}
          catalog={staticData.catalog}
          screen={page}
          deckValid={activeDeckValidation.valid}
          hasUpdate={hasUpdate}
          gifts={unclaimedAchCount}
          hud={page === 'journey' && Boolean(activeProfile.journey?.run)}
          onNavigate={setScreen}
          onMail={() => setMailOpen(true)}
          onSwitchProfile={() => setActiveProfile(null)}
          onLanguage={(language) => handleUpdateSettings({ language })}
        >
          {pages}
        </ThemedShell>
      )}

      {firstSteps && !duelBusy && (
        <FirstSteps
          lang={lang}
          art={(STARTER_FACE[activeProfile.starterId] ?? STARTER_FACE.starter_yugi).art}
          deck={(STARTER_FACE[activeProfile.starterId] ?? STARTER_FACE.starter_yugi).name}
          onGo={(to) => {
            setFirstSteps(false);
            setScreen(to);
          }}
          onClose={() => setFirstSteps(false)}
        />
      )}

      {guideOpen && !duelBusy && (
        <Guide
          lang={lang}
          seen={activeProfile.guide ?? []}
          running={Boolean(activeProfile.journey?.run)}
          onGo={(id, to) => {
            setGuideOpen(false);
            updateActiveProfile((p) => ({ ...p, guide: [...new Set([...(p.guide ?? []), id])] }));
            // letters are a window, not a page
            if (id === 'mail') setMailOpen(true);
            else setScreen(to);
          }}
          onClose={() => setGuideOpen(false)}
        />
      )}

      {mailOpen && !duelBusy && activeProfile.mail && (
        <Mailbox
          lang={lang}
          mail={activeProfile.mail}
          today={dayKey()}
          characters={staticData.campaign.characters}
          free={mailCtx?.free ?? false}
          onRead={() => updateActiveProfile((p) => ({ ...p, mail: { ...p.mail!, read: p.mail!.box.map((l) => l.id) } }))}
          onToss={(id) => mailCtx && updateActiveProfile((p) => ({ ...p, mail: toss(p.mail!, id, mailCtx, dayKey(), mailSeed) }))}
          onAnswer={(id) => {
            const { state, reply } = answerLetter(activeProfile.mail!, id);
            if (!reply) return null;
            const spare = reply.card !== undefined && getOwnedCountForArtId(reply.card, activeProfile.inventory) >= 3;
            updateActiveProfile((p) => {
              const inventory = { ...p.inventory };
              if (reply.card && !spare) inventory[invKey(reply.card, 'normal')] = (inventory[invKey(reply.card, 'normal')] || 0) + 1;
              return { ...p, mail: state, inventory, dp: p.dp + reply.dp + (spare ? SPARE : 0) };
            });
            return { ...reply, spare };
          }}
          onGo={(way) => {
            setMailOpen(false);
            hubLink.tab = way.tab;
            hubLink.shelf = undefined;
            if (way.land) handleUpdateSettings({ duelLand: way.land });
            setScreen(way.to);
          }}
          onClose={() => setMailOpen(false)}
        />
      )}
      {/* it waits while a run is on: there the buttons of the run's bar are under it */}
      {mailFlash.length > 0 && !mailOpen && !duelBusy && !postDuel && !(screen === 'journey' && activeProfile?.journey?.run) && (
        <MailFlash
          lang={lang}
          ids={mailFlash}
          names={(id) => {
            const c = staticData.campaign.characters.find((x) => x.id === id);
            return (lang === 'vi' ? c?.name_vi : c?.name_en) ?? id;
          }}
          onGone={() => setMailFlash([])}
        />
      )}

      <AskHost lang={lang} />
      {runLossWarning && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame u-modal u-ask" style={{ padding: '22px 26px', maxWidth: 480, width: '92%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="gold-title" style={{ fontSize: 18 }}>
              ⚠ {lang === 'vi' ? 'Run Hành Trình sẽ bị hủy' : 'Your Journey run will be lost'}
            </div>
            <div style={{ fontSize: 13.5, lineHeight: 1.5 }}>
              {lang === 'vi'
                ? 'Bản cập nhật này thay đổi dữ liệu Hành Trình nên run đang chơi dở không thể tiếp tục và sẽ bị hủy (tính là thua). Nếu muốn, hãy chọn "Để sau" rồi chơi xong run này trước khi cập nhật.'
                : 'This update changes Journey data, so the run in progress cannot continue and will be abandoned (counted as a loss). If you prefer, choose "Later" and finish this run before updating.'}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button
                className="btn-stone"
                data-back
                onClick={() => {
                  audio.playSfx('click');
                  setRunLossWarning(null);
                }}
              >
                {t.updateLaterBtn}
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  audio.playSfx('confirm');
                  const target = runLossWarning;
                  setRunLossWarning(null);
                  void triggerUpdateDownload(target, true);
                }}
              >
                {lang === 'vi' ? 'Vẫn cập nhật' : 'Update anyway'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showUpdateModal && updateCheck?.ok && updateCheck.updateAvailable && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame u-modal u-ask uu-pop">
            <h2>
              {t.updateAvailableTitle}: {updateCheck.targetVersionName || updateCheck.remote?.versionName || '?'}
              <small>{formatBytes(updateCheck.fileSize)}</small>
            </h2>
            <p>{updateCheck.updateType === 'patch' ? t.updateModalBodyPatch : t.updateModalBodyApk}</p>
            {(updateCheck.changelogVi || updateCheck.changelogEn) && (
              <div className="uu-news">
                <Notes text={(lang === 'vi' ? updateCheck.changelogVi || updateCheck.changelogEn : updateCheck.changelogEn || updateCheck.changelogVi) || ''} />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                className="btn-stone"
                data-back
                onClick={() => {
                  audio.playSfx('click');
                  setShowUpdateModal(false);
                }}
              >
                {t.updateLaterBtn}
              </button>
              <button
                className="btn-gold"
                onClick={() => {
                  audio.playSfx('confirm');
                  setShowUpdateModal(false);
                  setScreen('update');
                  if (versionInfo.platform === 'android' || versionInfo.platform === 'windows') {
                    void triggerUpdateDownload(updateCheck);
                  } else if (window.goatAPI?.openExternalUrl) {
                    void window.goatAPI.openExternalUrl(updateCheck.releaseUrl);
                  } else {
                    window.open(updateCheck.releaseUrl, '_blank');
                  }
                }}
              >
                {t.updateNowBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {(duelBusy || loadingMsg) && (
        <div className={`modal-backdrop ${ui !== 'classic' && launchingDuel && !loadingMsg ? 'uv-bg' : ''}`} style={ui === 'classic' ? { background: 'rgba(6, 4, 3, 0.90)' } : undefined}>
          {ui !== 'classic' && launchingDuel && !loadingMsg ? (
            <VersusThemed
              lang={lang}
              match={launchingDuel.matchMode}
              land={launchingDuel.land}
              me={{ name: activeProfile.name, deck: launchingDuel.deckName, art: computeSignatureCard(activeProfile, idx)?.card.id ?? STARTER_ART(activeProfile.starterId) }}
              foe={{
                id: launchingDuel.character.id,
                rank: launchingDuel.character.rank,
                name: lang === 'vi' ? launchingDuel.character.name_vi : launchingDuel.character.name_en,
                title: lang === 'vi' ? launchingDuel.character.title_vi : launchingDuel.character.title_en,
              }}
            />
          ) : launchingDuel && !loadingMsg ? (
            <div
              className="stone-panel gold-frame"
              style={{
                padding: '20px 26px',
                width: 'min(92%, 560px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                background: 'linear-gradient(165deg, rgba(32, 24, 16, 0.98), rgba(11, 8, 6, 0.99))',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="pill pill-gold" style={{ fontSize: 10.5 }}>
                  {launchingDuel.matchMode ? 'BO3 MATCH' : 'SINGLE DUEL'}
                </span>
                <span className="gold-title" style={{ fontSize: 15, letterSpacing: 1 }}>
                  {lang === 'vi' ? 'ĐANG CHUẨN BỊ ĐẤU TRƯỜNG' : 'PREPARING DUEL ARENA'}
                </span>
              </div>

              {/* VS Duelists Banner */}
              <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 12 }}>
                {/* Player */}
                <div
                  className="stone-panel"
                  style={{
                    padding: '12px 10px',
                    textAlign: 'center',
                    borderColor: '#4ea5ff',
                    background: 'linear-gradient(180deg, rgba(20, 44, 72, 0.55), rgba(10, 14, 22, 0.85))',
                  }}
                >
                  <div style={{ fontSize: 10, color: '#9ed6ff', fontWeight: 700, letterSpacing: 0.8 }}>
                    {lang === 'vi' ? 'BÀI THỦ' : 'PLAYER'}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 900, color: '#fff4d2', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {activeProfile.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#c4d8ec', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    🃏 {launchingDuel.deckName}
                  </div>
                </div>

                {/* VS Emblem */}
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'radial-gradient(circle, #ffe47a 0%, #c88d20 65%, #5e3d0a 100%)',
                    border: '2px solid #fff4b8',
                    boxShadow: '0 0 18px rgba(255, 210, 80, 0.72)',
                    color: '#1a1104',
                    fontFamily: 'var(--font-title)',
                    fontWeight: 900,
                    fontSize: 17,
                  }}
                >
                  VS
                </div>

                {/* Opponent */}
                <div
                  className="stone-panel"
                  style={{
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    borderColor: '#e86878',
                    background: 'linear-gradient(180deg, rgba(72, 20, 30, 0.55), rgba(20, 10, 12, 0.85))',
                    minWidth: 0,
                  }}
                >
                  <img
                    src={`goat://characters/${launchingDuel.character.id}.png`}
                    alt={launchingDuel.character.name_en}
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 6,
                      objectFit: 'cover',
                      border: '1.5px solid #ffd86b',
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ minWidth: 0, textAlign: 'left' }}>
                    <div style={{ fontSize: 9.5, color: '#ffa8b4', fontWeight: 700 }}>
                      RANK {launchingDuel.character.rank}
                    </div>
                    <div style={{ fontSize: 13.5, fontWeight: 900, color: '#ffe6b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {lang === 'vi' ? launchingDuel.character.name_vi : launchingDuel.character.name_en}
                    </div>
                    <div style={{ fontSize: 10, color: '#d8c2a8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {lang === 'vi' ? launchingDuel.character.title_vi : launchingDuel.character.title_en}
                    </div>
                  </div>
                </div>
              </div>

              {launchingDuel.land && <LandCard land={launchingDuel.land} />}

              {/* Animated Gold Progress Track */}
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ width: '100%', height: 8, borderRadius: 4, background: '#0c0907', border: '1px solid #8c6828', overflow: 'hidden', position: 'relative' }}>
                  <div className="duel-load-bar-fill" />
                </div>
                <div style={{ fontSize: 11.5, color: '#dfcfa8', textAlign: 'center' }}>
                  {lang === 'vi' ? 'Đang xào bộ bài & kết nối Đấu Trường Goat 2005...' : 'Shuffling decks & connecting to Goat 2005 Arena...'}
                </div>
              </div>
            </div>
          ) : (
            <div className="stone-panel gold-frame" style={{ padding: '26px 32px', textAlign: 'center', maxWidth: 440 }}>
              <div className="goat-spinner" />
              <div className="gold-title" style={{ fontSize: 18, marginBottom: 8 }}>⚔ Classic Goat Pro Arena</div>
              <div style={{ fontSize: 13.5, color: '#e5d8c0', lineHeight: 1.5 }}>
                {loadingMsg || t.duelLaunching}
              </div>
            </div>
          )}
        </div>
      )}

      {postDuel && (
        <PostDuelModal
          summary={postDuel}
          profile={activeProfile}
          ranks={staticData.campaign.ranks}
          idx={idx}
          onReroll={handleRerollPostDuel}
          onRematch={() => {
            const { character, matchMode, source, colorTier, mysteryDeckChoice } = postDuel;
            commitAndClosePostDuel();
            void handleChallenge(character, matchMode, source, colorTier, mysteryDeckChoice);
          }}
          onWatchReplay={() => {
            const replayFile = postDuel.result.replay_file;
            commitAndClosePostDuel();
            if (replayFile) {
              setLoadingMsg(activeProfile.settings.language === 'vi' ? 'Đang mở Replay trong Đấu Trường...' : 'Launching Replay Viewer...');
              void window.goatAPI.playReplay({
                file: replayFile,
                language: activeProfile.settings.language,
                ui: duelUiOf(activeProfile),
              }).finally(() => setLoadingMsg(null));
            }
          }}
          onClose={commitAndClosePostDuel}
        />
      )}
        </div>
      </div>
    </div>
    </FxContext.Provider>
    </GoContext.Provider>
    </UiContext.Provider>
  );
};
