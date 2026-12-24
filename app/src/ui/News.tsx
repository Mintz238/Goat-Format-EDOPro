import React from 'react';

/** The notes of a release: every "- " line is a point, and the words before its first colon say what it is about. */
export const News: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  return (
    <ul className="u-news">
      {lines.map((l, i) => {
        const s = l.replace(/^[-*•]\s*/, '');
        const cut = s.indexOf(': ');
        const lead = cut > 0 && cut < 64 ? s.slice(0, cut) : '';
        return (
          <li key={i} className={/^[-*•]/.test(l) ? '' : 'plain'}>
            {lead && <b>{lead}. </b>}
            {lead ? s.charAt(cut + 2).toUpperCase() + s.slice(cut + 3) : s}
          </li>
        );
      })}
    </ul>
  );
};
