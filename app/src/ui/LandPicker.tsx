// Free Duel: the land the duel is fought in (its law) and the power of the opponent (journey/landDuel.ts).
import { Ico } from './icons';
import React from 'react';
import type { JourneyData } from '../journey/types';
import { instText, landLaw, LAND_BONUS, POWER_BONUS, powerOf, RANDOM_LAND, type LandChoice } from '../journey/landDuel';
import { regionDef, REGIONS } from '../journey/world';
import { audio } from '../utils/audio';
import { Art } from './JourneyRooms';
import { hueVars, say, tr, type Lang } from './JourneyLands';

/** The button text of a choice. */
export function landLabel(c: LandChoice, lang: Lang): string {
  const L = say(lang);
  const land = !c.land ? '' : c.land === RANDOM_LAND ? L('🎲 Vùng đất bất kỳ', '🎲 Any land') : `${regionDef(c.land).icon} ${tr(regionDef(c.land).name, lang)}`;
  return [land || (c.power ? '' : L('Không luật', 'No law')), c.power ? '⚡' : ''].filter(Boolean).join(' ') + (c.power && !land ? L(' Quyền năng', ' Power') : '');
}

export const LandPicker: React.FC<{
  data: JourneyData;
  lang: Lang;
  choice: LandChoice;
  /** the opponent on the screen, when there is one */
  foe?: { id: string; name: string };
  colorTier: number;
  onPick: (c: LandChoice) => void;
  onClose: () => void;
}> = ({ data, lang, choice, foe, colorTier, onPick, onClose }) => {
  const L = say(lang);
  const pick = (c: Partial<LandChoice>) => {
    audio.playSfx('click');
    onPick({ ...choice, ...c });
  };
  const land = choice.land && choice.land !== RANDOM_LAND ? regionDef(choice.land) : null;
  const law = land && instText(data, landLaw(land, colorTier), 'enemy', lang);
  const power = foe ? powerOf(data, foe.id, colorTier) : null;
  const pt = power && instText(data, power, 'enemy', lang);
  const tile = (id: string, icon: string, name: string, art?: number, hue?: [string, string]) => (
    <button key={id} className={choice.land === id ? 'on' : ''} aria-pressed={choice.land === id} data-land={id || 'none'} style={hue ? hueVars(hue) : undefined} onClick={() => pick({ land: id })}>
      {art !== undefined && <Art id={art} />}
      <Ico e={icon} />
      <b>{name}</b>
    </button>
  );
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="stone-panel gold-frame u-modal land-win" role="dialog" aria-label={L('Vùng đất', 'Land')} onClick={(e) => e.stopPropagation()}>
        <div className="u-modal-head lp-head">
          <span className="gold-title">{L('Đấu ở đâu?', 'Where do you duel?')}</span>
          <small>{L('Luật của vùng đất áp lên cả hai. Trận có luật không lưu replay.', 'The law of a land binds both sides. Duels with a law keep no replay.')}</small>
          <button className="btn-stone lp-x" aria-label={L('Đóng', 'Close')} onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="lp-grid">
          {tile('', '⚔', L('Không luật', 'No law'))}
          {tile(RANDOM_LAND, '🎲', L('Bất kỳ', 'Any land'))}
          {REGIONS.map((r) => tile(r.id, r.icon, tr(r.name, lang), r.art, r.hue))}
        </div>
        <div className="lp-foot">
          <div className="lp-law" style={land ? hueVars(land.hue) : undefined}>
            <b>{law ? law.name : choice.land ? L('Bất kỳ', 'Any land') : L('Không luật', 'No law')}</b>
            <p>
              {law
                ? law.text
                : choice.land
                  ? L('Vào trận mới biết đang đứng ở đâu.', 'You find out where you stand when the duel begins.')
                  : L('Trận đấu bình thường, trên mặt đá.', 'An ordinary duel, on plain stone.')}
            </p>
            {choice.land && <em>+{Math.round(LAND_BONUS * 100)}% DP</em>}
          </div>
          <button className={`lp-power ${choice.power ? 'on' : ''}`} role="switch" aria-checked={choice.power} data-land="power" onClick={() => pick({ power: !choice.power })}>
            <i />
            <span>
              <b>{pt ? `${foe!.name}: ${pt.name}` : L('Quyền năng của đối thủ', "The opponent's power")}</b>
              <p>{pt ? pt.text : L('Mỗi đối thủ mang theo quyền năng của riêng họ.', 'Every opponent brings a power of their own.')}</p>
              <em>+{Math.round(POWER_BONUS * 100)}% DP</em>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
