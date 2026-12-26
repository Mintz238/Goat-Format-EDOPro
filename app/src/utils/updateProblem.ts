import type { Language } from '../types';

/** A wrong clock makes every certificate look too old or too new. */
export const CLOCK_WRONG = /cert|chain|trust anchor|12175/i;

/** Why an update stopped, in the player's language. The hosts (GoatUpdater.java, GoatPro.cpp) say it in technical English. */
export function updateProblem(message: string, language: Language): string {
  const causes: [RegExp, string, string][] = [
    [/permission/i, 'Bạn chưa cho phép game cài bản mới. Hãy bấm cập nhật lần nữa rồi bật quyền đó.', 'The game may not install the new version yet. Press update again and allow it.'],
    [/cannot be written to|program files/i, 'Không ghi được vào thư mục game. Hãy chuyển game ra khỏi Program Files, hoặc tự tải bản mới về.', "The game's folder cannot be written to. Move it out of Program Files, or download the new version by hand."],
    [/ENOSPC|no space|disk full|could not be saved/i, 'Máy không còn đủ chỗ trống để tải bản mới.', 'There is not enough free space for the new version.'],
    [CLOCK_WRONG, 'Kết nối không an toàn. Hãy xem lại ngày giờ của máy có đúng không.', 'The connection is not safe. Check the date and time of this device.'],
    [/SHA-256|extract|zip/i, 'Tệp tải về bị hỏng. Hãy tải lại.', 'The downloaded file is damaged. Please download it again.'],
    [/connect|network|resolve|host|time(d )?out|reset|socket|ssl|stream|HTTP/i, 'Mất kết nối khi đang tải. Hãy xem lại mạng rồi thử lần nữa.', 'The connection was lost. Check your network and try again.'],
  ];
  const cause = causes.find(([sign]) => sign.test(message));
  if (cause) return language === 'vi' ? cause[1] : cause[2];
  return (language === 'vi' ? 'Không cập nhật được.' : 'The update failed.') + (message ? ` (${message})` : '');
}
