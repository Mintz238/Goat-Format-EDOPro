import React, { useState } from 'react';
import { Language } from '../types';
import { UI_TEXT } from '../i18n';
import { EDOPRO_EFFECT_FILTERS } from '../utils/effectFilters';
import { audio } from '../utils/audio';

interface Props {
  language: Language;
  valueMask: number;
  onApply: (nextMask: number) => void;
  onClose: () => void;
}

export const EffectFilterModal: React.FC<Props> = ({ language, valueMask, onApply, onClose }) => {
  const t = UI_TEXT[language];
  const [draftMask, setDraftMask] = useState<number>(valueMask);

  const toggleBit = (bit: number) => {
    audio.playSfx('click');
    setDraftMask((prev) => ((prev & bit) !== 0 ? (prev & ~bit) : (prev | bit)));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="stone-panel gold-frame u-modal ui-fx"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(760px, 94%)',
          maxHeight: '88%',
          padding: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
          <div className="gold-title" style={{ fontSize: 14 }}>
            {t.effectFilterTitle}
          </div>
          <button className="btn-danger" style={{ fontSize: 11, padding: '4px 9px' }} onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="scroll-pane">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
            {EDOPRO_EFFECT_FILTERS.map((eff) => {
              const checked = (draftMask & eff.bit) !== 0;
              return (
                <button
                  key={eff.bit}
                  type="button"
                  onClick={() => toggleBit(eff.bit)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 8px',
                    borderRadius: 5,
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontSize: 11,
                    fontWeight: checked ? 800 : 600,
                    background: checked
                      ? 'linear-gradient(135deg, rgba(212, 165, 58, 0.28), rgba(112, 76, 20, 0.35))'
                      : 'rgba(18, 14, 10, 0.85)',
                    border: checked ? '1.5px solid #ffd859' : '1px solid #3f311c',
                    color: checked ? '#ffe999' : '#d5c8b0',
                  }}
                >
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: 3,
                      border: checked ? '1.5px solid #ffd859' : '1.5px solid #6b5838',
                      background: checked ? '#d4a336' : 'transparent',
                      color: '#110d07',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      fontWeight: 900,
                      flexShrink: 0,
                    }}
                  >
                    {checked ? '✓' : ''}
                  </span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {language === 'vi' ? eff.label_vi : eff.label_en}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {language === 'vi'
              ? 'Khớp tất cả hiệu ứng đang chọn (AND)'
              : 'Matches all selected categories (AND)'}
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="btn-stone"
              style={{ fontSize: 11.5, padding: '6px 12px' }}
              onClick={() => {
                audio.playSfx('click');
                setDraftMask(0);
              }}
            >
              {t.effectFilterClear}
            </button>
            <button
              className="btn-gold"
              style={{ fontSize: 11.5, padding: '6px 16px' }}
              onClick={() => {
                audio.playSfx('confirm');
                onApply(draftMask);
                onClose();
              }}
            >
              {t.effectFilterApply}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
