import React, { useState } from 'react';
import { Language } from '../types';
import { UI_TEXT } from '../i18n';
import { countSelectedEffects, EDOPRO_EFFECT_FILTERS } from '../utils/effectFilters';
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
  const n = countSelectedEffects(draftMask);

  const toggleBit = (bit: number) => {
    audio.playSfx('click');
    setDraftMask((prev) => ((prev & bit) !== 0 ? prev & ~bit : prev | bit));
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="stone-panel gold-frame u-modal ui-fx" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{t.effectFilterTitle}</h2>
          <button className="btn-danger" aria-label={language === 'vi' ? 'Đóng' : 'Close'} onClick={onClose}>
            ✕
          </button>
        </header>

        <div className="ui-fx-list scroll-pane">
          {EDOPRO_EFFECT_FILTERS.map((eff) => {
            const checked = (draftMask & eff.bit) !== 0;
            return (
              <button key={eff.bit} type="button" className={checked ? 'on' : ''} aria-pressed={checked} onClick={() => toggleBit(eff.bit)}>
                {language === 'vi' ? eff.label_vi : eff.label_en}
              </button>
            );
          })}
        </div>

        <footer>
          <p>
            {n > 1
              ? language === 'vi'
                ? `Chỉ hiện lá có đủ cả ${n} hiệu ứng.`
                : `Only cards with all ${n} effects are shown.`
              : language === 'vi'
                ? 'Chọn một hoặc nhiều hiệu ứng.'
                : 'Pick one or more effects.'}
          </p>
          <button
            className="btn-stone"
            disabled={n === 0}
            onClick={() => {
              audio.playSfx('click');
              setDraftMask(0);
            }}
          >
            {t.effectFilterClear}
          </button>
          <button
            className="btn-gold"
            onClick={() => {
              audio.playSfx('confirm');
              onApply(draftMask);
              onClose();
            }}
          >
            {t.effectFilterApply}
          </button>
        </footer>
      </div>
    </div>
  );
};
