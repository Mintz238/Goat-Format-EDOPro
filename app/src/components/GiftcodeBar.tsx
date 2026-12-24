import { numLang } from '../utils/num';
import { Ico } from '../ui/icons';
import React, { useState } from 'react';
import { CatalogData, ProfileData } from '../types';
import { getOwnedCountForArtId, invKey } from '../utils/deckRules';
import { audio } from '../utils/audio';

interface Props {
  profile: ProfileData;
  catalog: CatalogData;
  onUpdateProfile: (updater: (p: ProfileData) => ProfileData) => void;
}

export const GiftcodeBar: React.FC<Props> = ({ profile, catalog, onUpdateProfile }) => {
  const lang = profile.settings.language;
  const [input, setInput] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'info' | 'error'; text: string } | null>(null);

  const handleRedeem = () => {
    const code = input.trim().toLowerCase();
    if (!code) return;

    if (code === 'fullallcard') {
      const nextInv = { ...profile.inventory };
      let addedCopies = 0;
      let unlockedArtworks = 0;

      for (const card of catalog.cards) {
        const allArtIds = [card.id, ...(card.alt_ids || [])];
        for (const artId of allArtIds) {
          const cur = getOwnedCountForArtId(artId, nextInv);
          if (cur < 3) {
            const need = 3 - cur;
            const k = invKey(artId, 'normal');
            nextInv[k] = (nextInv[k] || 0) + need;
            addedCopies += need;
            if (cur === 0) unlockedArtworks++;
          }
        }
      }

      if (addedCopies === 0 && profile.redeemedCodes?.includes('fullallcard')) {
        audio.playSfx('click');
        setFeedback({
          kind: 'info',
          text:
            lang === 'vi'
              ? 'Mã FULLALLCARD đã được dùng — bạn đã sở hữu đủ 3 lá mọi thẻ bài!'
              : 'Code FULLALLCARD already redeemed — you already own 3 copies of every card!',
        });
        return;
      }

      onUpdateProfile((p) => ({
        ...p,
        inventory: nextInv,
        redeemedCodes: Array.from(new Set([...(p.redeemedCodes || []), 'fullallcard'])),
      }));
      audio.playSfx('ultra_pull');
      setInput('');
      setFeedback({
        kind: 'success',
        text:
          lang === 'vi'
            ? `Đã mở khoá toàn bộ bài (3 lá/loại) — mở mới ${unlockedArtworks.toLocaleString(numLang.id)} artwork (+${addedCopies.toLocaleString(numLang.id)} bản sao)!`
            : `Unlocked all cards (3x each) — ${unlockedArtworks.toLocaleString(numLang.id)} new artworks (+${addedCopies.toLocaleString(numLang.id)} copies)!`,
      });
      return;
    }

    audio.playSfx('click');
    setFeedback({
      kind: 'error',
      text: lang === 'vi' ? 'Mã giftcode không hợp lệ!' : 'Invalid giftcode!',
    });
  };

  return (
    <div
      className="stone-panel up-gift"
      style={{
        padding: '9px 11px',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div className="gold-title" style={{ fontSize: 13.5, whiteSpace: 'nowrap', flexShrink: 0 }}>
          <Ico e="🎁" />{' '}GIFTCODE
        </div>
        <input
          className="input-stone"
          style={{ flex: 1, minWidth: 160, fontSize: 13.5, padding: '5px 9px' }}
          value={input}
          maxLength={40}
          placeholder={lang === 'vi' ? 'Nhập mã giftcode...' : 'Enter giftcode...'}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleRedeem();
          }}
        />
        <button
          className="btn-gold"
          style={{ fontSize: 13, padding: '5px 14px', whiteSpace: 'nowrap', flexShrink: 0 }}
          disabled={!input.trim()}
          onClick={handleRedeem}
        >
          {lang === 'vi' ? 'Nhận' : 'Redeem'}
        </button>
      </div>

      {feedback && (
        <div
          style={{
            fontSize: 13,
            fontWeight: 700,
            color:
              feedback.kind === 'success'
                ? '#7ef2a6'
                : feedback.kind === 'info'
                ? 'var(--gold-bright)'
                : '#ff8e8e',
          }}
        >
          {feedback.kind === 'success' ? '✓ ' : feedback.kind === 'info' ? 'ℹ ' : '✕ '}
          {feedback.text}
        </div>
      )}
    </div>
  );
};
