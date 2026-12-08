import React, { useEffect, useMemo, useState } from 'react';
import {
  AppScreen,
  CharacterDef,
  DuelResult,
  InstalledVersionInfo,
  Language,
  ProfileData,
  PulledCard,
  SettingsData,
  StarterDef,
  StaticGameData,
  UpdateCheckResult,
  UpdateProgressEvent,
} from './types';
import { UI_TEXT } from './i18n';
import { audio } from './utils/audio';
import { checkUpdatesUnified, formatBytes, getFallbackInstalledInfo, getInstalledVersionInfo } from './utils/updater';
import { buildCatalogIndex, invKey, validateDeck } from './utils/deckRules';
import { commitPrizeCardsToInventory, previewDuelRewardCards } from './utils/gacha';
import { createEmptyPlayerStats, recordDuelInStats } from './utils/playerStats';
import { ProfileSelect } from './components/ProfileSelect';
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

export const App: React.FC = () => {
  const [staticData, setStaticData] = useState<StaticGameData | null>(null);
  const [profiles, setProfiles] = useState<(ProfileData | null)[]>([null, null, null]);
  const [activeProfile, setActiveProfile] = useState<ProfileData | null>(null);
  const [selectLang, setSelectLang] = useState<Language>('vi');
  const [screen, setScreen] = useState<AppScreen>('campaign');
  const [duelBusy, setDuelBusy] = useState<boolean>(false);
  const [loadingMsg, setLoadingMsg] = useState<string | null>(null);
  const [postDuel, setPostDuel] = useState<PostDuelSummaryData | null>(null);
  const [versionInfo, setVersionInfo] = useState<InstalledVersionInfo>(() => getFallbackInstalledInfo());
  const [checkingUpdate, setCheckingUpdate] = useState<boolean>(false);
  const [updateCheck, setUpdateCheck] = useState<UpdateCheckResult | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgressEvent | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState<boolean>(false);
  const [hasCheckedStartup, setHasCheckedStartup] = useState<boolean>(false);

  useEffect(() => {
    (async () => {
      const [sData, profs, vInfo] = await Promise.all([
        window.goatAPI.loadStaticData(),
        window.goatAPI.listProfiles(),
        getInstalledVersionInfo(),
      ]);
      setStaticData(sData);
      setProfiles(profs);
      setVersionInfo(vInfo);
      void audio.initCustomBgm();
    })();
  }, []);

  const idx = useMemo(
    () => (staticData ? buildCatalogIndex(staticData.catalog) : null),
    [staticData]
  );

  useEffect(() => {
    if (activeProfile) {
      audio.setVolumes(activeProfile.settings.sfxVolume, activeProfile.settings.bgmVolume);
    }
  }, [activeProfile?.settings.sfxVolume, activeProfile?.settings.bgmVolume]);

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

  const triggerUpdateDownload = async (checkRes?: UpdateCheckResult | null) => {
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

  const updateActiveProfile = (updater: (p: ProfileData) => ProfileData) => {
    setActiveProfile((prev) => {
      if (!prev) return prev;
      const next = { ...updater(prev), updatedAt: new Date().toISOString() };
      void window.goatAPI.saveProfile(next.slot, next);
      setProfiles((list) => list.map((it, i) => (i === next.slot - 1 ? next : it)));
      return next;
    });
  };

  const handleCreateProfile = async (slot: 1 | 2 | 3, name: string, starter: StarterDef) => {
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
      rankWins: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0 },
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
        autoCheckUpdate: true,
      },
      stats: createEmptyPlayerStats(),
      createdAt: now,
      updatedAt: now,
    };

    await window.goatAPI.saveProfile(slot, prof);
    setProfiles((prev) => prev.map((it, i) => (i === slot - 1 ? prof : it)));
    setActiveProfile(prof);
    setScreen('campaign');
  };

  const handleDeleteProfile = async (slot: 1 | 2 | 3) => {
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

  const handleChallenge = async (character: CharacterDef, matchMode: boolean, source: 'campaign' | 'free_duel' = 'campaign') => {
    if (!activeProfile || !activeDeck || !staticData || !idx || duelBusy) return;
    setDuelBusy(true);
    audio.pauseBgm();

    const campaignMatForChar = (ch: CharacterDef): SettingsData['duelMat'] => {
      if (ch.is_bonus_master) return 'millennium_vault';
      if (ch.rank <= 2) return 'duelist_kingdom';
      if (ch.rank <= 4) return 'battle_city';
      if (ch.rank === 5) return 'ancient_tablet';
      return 'pharaoh_temple';
    };

    try {
      const botDeck = activeProfile.settings.allowForbidden
        ? character.deck_traditional
        : character.deck_strict;
      const resolvedMat = source === 'free_duel'
        ? (activeProfile.settings.duelMat || 'classic_stone')
        : campaignMatForChar(character);

      const result = await window.goatAPI.launchDuel({
        slot: activeProfile.slot,
        language: activeProfile.settings.language,
        playerName: activeProfile.name,
        mainIds: activeDeck.main.map((c) => c.id),
        extraIds: activeDeck.extra.map((c) => c.id),
        sideIds: activeDeck.side.map((c) => c.id),
        botName: activeProfile.settings.language === 'vi' ? character.name_vi : character.name_en,
        botDeck,
        botAi: character.bot_ai,
        botDifficulty: character.difficulty,
        matchMode,
        allowForbidden: activeProfile.settings.allowForbidden,
        duelMat: resolvedMat,
        autoSaveReplay: activeProfile.settings.autoSaveReplay ?? true,
      });

      const isWin = result.winner === 'player';
      const isDraw = result.winner === 'draw';
      const dpBreakdown: DpBreakdownLine[] = [];
      let baseDp = 0;
      if (isWin) {
        baseDp = matchMode ? character.reward_dp_match : character.reward_dp_single;
        dpBreakdown.push({
          label_vi: matchMode ? 'Thắng Match (BO3)' : 'Chiến thắng cơ bản',
          label_en: matchMode ? 'Match Win (Bo3)' : 'Base Victory',
          amount: baseDp,
        });
        if ((activeProfile.characterWins[character.id] || 0) === 0) {
          baseDp += 120;
          dpBreakdown.push({ label_vi: 'Lần đầu đánh bại đối thủ', label_en: 'First Clear Bonus', amount: 120 });
        }
        if (result.damage_taken === 0 && result.player_lp >= 8000) {
          baseDp += 100;
          dpBreakdown.push({ label_vi: 'Không mất điểm gốc (Full LP)', label_en: 'No Damage Taken', amount: 100 });
        }
        if (result.turns > 0 && result.turns <= 5) {
          baseDp += 60;
          dpBreakdown.push({ label_vi: 'Thắng nhanh (≤ 5 lượt)', label_en: 'Blitz Win (≤ 5 Turns)', amount: 60 });
        }
        if (result.max_single_hit >= 3000) {
          baseDp += 40;
          dpBreakdown.push({ label_vi: 'Đòn đánh uy lực (≥ 3000)', label_en: 'Heavy Hit (≥ 3000 DMG)', amount: 40 });
        }
      } else if (isDraw) {
        baseDp = 75;
        dpBreakdown.push({ label_vi: 'Thưởng trận Hoà', label_en: 'Draw Reward', amount: 75 });
      } else if (result.winner === 'bot') {
        baseDp = 40;
        dpBreakdown.push({ label_vi: 'Khích lệ chiến đấu', label_en: 'Participation Bonus', amount: 40 });
      } else {
        dpBreakdown.push({ label_vi: 'Đầu hàng giữa trận', label_en: 'Surrendered Duel', amount: 0 });
      }

      const unlockedPacksSet = new Set(
        staticData.packs.filter((pk) => pk.unlock_rank <= activeProfile.rank).map((pk) => pk.code)
      );
      // Preview prize cards (without mutating inventory yet) so player can 1x Re-roll cleanly
      const prizeCards = isWin
        ? previewDuelRewardCards(
            character,
            source,
            matchMode,
            activeProfile.settings.allowForbidden,
            unlockedPacksSet,
            staticData.catalog.cards,
            idx,
            activeProfile.inventory
          )
        : [];
      const dpEarned = baseDp;

      let rankedUpTo: number | null = null;
      let unlockedPacks: string[] = [];

      updateActiveProfile((p) => {
        const nextRankWins = { ...p.rankWins };
        let nextRank = p.rank;
        if (isWin && character.rank === p.rank && p.rank < 7) {
          const credit = matchMode ? 2 : 1;
          nextRankWins[p.rank] = (nextRankWins[p.rank] || 0) + credit;
          const rDef = staticData.campaign.ranks.find((r) => r.rank === p.rank);
          if (rDef && nextRankWins[p.rank] >= rDef.wins_to_advance) {
            nextRank = Math.min(7, p.rank + 1);
            rankedUpTo = nextRank;
            const newRankDef = staticData.campaign.ranks.find((r) => r.rank === nextRank);
            unlockedPacks = newRankDef?.unlock_packs || [];
          }
        }
        return {
          ...p,
          dp: p.dp + dpEarned,
          rank: nextRank,
          rankWins: nextRankWins,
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
            dpEarned,
            idx,
          }),
        };
      });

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
        result,
        dpEarned,
        dpBreakdown,
        prizeCards,
        canReroll: isWin && prizeCards.length > 0,
        rankedUpTo,
        unlockedPacks,
      });
    } finally {
      setDuelBusy(false);
      audio.resumeBgm();
    }
  };

  const commitAndClosePostDuel = () => {
    if (postDuel && postDuel.prizeCards.length > 0) {
      const toCommit = postDuel.prizeCards;
      updateActiveProfile((p) => ({
        ...p,
        inventory: commitPrizeCardsToInventory(toCommit, p.inventory),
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
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--gold-bright)', fontSize: 16 }}>
        <div className="goat-spinner" />
        <div className="gold-title" style={{ fontSize: 15 }}>Đang tải dữ liệu Classic Goat Pro...</div>
      </div>
    );
  }

  if (!activeProfile) {
    return (
      <ProfileSelect
        profiles={profiles}
        starters={staticData.campaign.starters}
        language={selectLang}
        onChangeLanguage={setSelectLang}
        onSelectProfile={(prof) => {
          setActiveProfile(prof);
          setScreen('campaign');
        }}
        onCreateProfile={handleCreateProfile}
        onDeleteProfile={handleDeleteProfile}
      />
    );
  }

  const lang = activeProfile.settings.language;
  const t = UI_TEXT[lang];

  return (
    <div className="hub-shell">
      <TopStatusBar
        profile={activeProfile}
        catalog={staticData.catalog}
        screen={screen}
        activeDeckValidation={activeDeckValidation}
        onNavigate={setScreen}
        onSwitchProfile={() => setActiveProfile(null)}
        onToggleLanguage={(nextLang) => handleUpdateSettings({ language: nextLang })}
      />

      <div className="hub-workspace">
        <LeftNavRail
          language={lang}
          screen={screen}
          hasUpdate={Boolean(updateCheck?.ok && updateCheck.updateAvailable)}
          onNavigate={setScreen}
          onSwitchProfile={() => setActiveProfile(null)}
        />
        <div className="hub-body">
        {screen === 'info' && (
          <PlayerInfoView
            profile={activeProfile}
            catalog={staticData.catalog}
            campaign={staticData.campaign}
            idx={idx}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {screen === 'campaign' && (
          <CampaignView
            profile={activeProfile}
            campaign={staticData.campaign}
            idx={idx}
            deckValid={activeDeckValidation.valid}
            onSelectDeckId={(deckId) => updateActiveProfile((p) => ({ ...p, activeDeckId: deckId }))}
            onChallenge={(ch, mm) => void handleChallenge(ch, mm, 'campaign')}
          />
        )}
        {screen === 'free_duel' && (
          <FreeDuelView
            profile={activeProfile}
            campaign={staticData.campaign}
            idx={idx}
            deckValid={activeDeckValidation.valid}
            onSelectDeckId={(deckId) => updateActiveProfile((p) => ({ ...p, activeDeckId: deckId }))}
            onSelectMat={(mat) => handleUpdateSettings({ duelMat: mat })}
            onChallenge={(ch, mm) => void handleChallenge(ch, mm, 'free_duel')}
          />
        )}
        {screen === 'shop' && (
          <ShopView
            profile={activeProfile}
            packs={staticData.packs}
            idx={idx}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {screen === 'trader' && (
          <CardTraderView
            profile={activeProfile}
            packs={staticData.packs}
            idx={idx}
            cards={staticData.catalog.cards}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {screen === 'deck_builder' && (
          <DeckBuilderView
            profile={activeProfile}
            idx={idx}
            onUpdateProfile={updateActiveProfile}
          />
        )}
        {screen === 'album' && (
          <AlbumView
            profile={activeProfile}
            cards={staticData.catalog.cards}
            totalUnique={staticData.catalog.total_unique}
            totalArtworks={staticData.catalog.total_artworks}
          />
        )}
        {screen === 'replays' && (
          <ReplayView
            language={lang}
            autoSaveReplay={activeProfile.settings.autoSaveReplay ?? true}
            onToggleAutoSave={(nextVal) => handleUpdateSettings({ autoSaveReplay: nextVal })}
            onBusyChange={setLoadingMsg}
          />
        )}
        {screen === 'settings' && (
          <SettingsView
            profile={activeProfile}
            catalog={staticData.catalog}
            onUpdateProfile={updateActiveProfile}
            onUpdateSettings={handleUpdateSettings}
          />
        )}
        {screen === 'update' && (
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
        </div>
      </div>

      {showUpdateModal && updateCheck?.ok && updateCheck.updateAvailable && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame" style={{ padding: '22px 26px', maxWidth: 480, width: '92%', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div className="gold-title" style={{ fontSize: 18 }}>⟳ {t.updateAvailableTitle}</div>
              <span className="pill pill-gold">
                v{updateCheck.targetVersionName || updateCheck.remote?.versionName || '?'}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className={`pill ${updateCheck.updateType === 'patch' ? 'pill-green' : 'pill-blue'}`}>
                {updateCheck.updateType === 'patch' ? t.updateTypePatch : t.updateTypeApk}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {t.updateSizeLabel}: <strong style={{ color: 'var(--text-main)' }}>{formatBytes(updateCheck.fileSize)}</strong>
              </span>
            </div>
            <div style={{ fontSize: 13, color: '#e8dcc6', lineHeight: 1.5 }}>
              {updateCheck.updateType === 'patch' ? t.updateModalBodyPatch : t.updateModalBodyApk}
            </div>
            {(lang === 'vi' ? updateCheck.changelogVi || updateCheck.changelogEn : updateCheck.changelogEn || updateCheck.changelogVi) && (
              <div
                style={{
                  background: 'rgba(10, 8, 6, 0.72)',
                  border: '1px solid #3c2e1c',
                  borderRadius: 6,
                  padding: '8px 10px',
                  fontSize: 12,
                  color: '#d8cbb4',
                  maxHeight: 130,
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {lang === 'vi' ? updateCheck.changelogVi || updateCheck.changelogEn : updateCheck.changelogEn || updateCheck.changelogVi}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                className="btn-stone"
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
                  if (versionInfo.platform === 'android') {
                    void triggerUpdateDownload(updateCheck);
                  } else if (window.goatAPI?.openExternalUrl) {
                    void window.goatAPI.openExternalUrl(updateCheck.releaseUrl);
                  } else {
                    window.open(updateCheck.releaseUrl, '_blank');
                  }
                }}
              >
                ⬇ {t.updateNowBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {(duelBusy || loadingMsg) && (
        <div className="modal-backdrop">
          <div className="stone-panel gold-frame" style={{ padding: '26px 32px', textAlign: 'center', maxWidth: 440 }}>
            <div className="goat-spinner" />
            <div className="gold-title" style={{ fontSize: 18, marginBottom: 8 }}>⚔ Classic Goat Pro Arena</div>
            <div style={{ fontSize: 13.5, color: '#e5d8c0', lineHeight: 1.5 }}>
              {loadingMsg || t.duelLaunching}
            </div>
          </div>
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
            const { character, matchMode, source } = postDuel;
            commitAndClosePostDuel();
            void handleChallenge(character, matchMode, source);
          }}
          onWatchReplay={() => {
            const replayFile = postDuel.result.replay_file;
            commitAndClosePostDuel();
            if (replayFile) {
              setLoadingMsg(activeProfile.settings.language === 'vi' ? 'Đang mở Replay trong Đấu Trường...' : 'Launching Replay Viewer...');
              void window.goatAPI.playReplay({
                file: replayFile,
                language: activeProfile.settings.language,
              }).finally(() => setLoadingMsg(null));
            }
          }}
          onClose={commitAndClosePostDuel}
        />
      )}
    </div>
  );
};
