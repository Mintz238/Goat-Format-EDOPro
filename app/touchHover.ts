import type { AtRule, Plugin, Rule } from 'postcss';

// some Samsung phones claim to hover, but none claims a fine pointer
const POINTER = '(hover: hover) and (pointer: fine)';

/**
 * A finger never rests above a button, but a phone's browser keeps ":hover" on the last thing touched, so the button
 * stays in its hover colours. Every ":hover" rule goes behind "this device has a real pointer".
 */
export function touchHover(): Plugin {
  return {
    postcssPlugin: 'touch-hover',
    Once(root, { atRule }) {
      root.walkRules(/:hover/, (rule: Rule) => {
        if ((rule.parent as AtRule).params === POINTER) return;
        const hover = rule.selectors.filter((s) => s.includes(':hover'));
        const rest = rule.selectors.filter((s) => !s.includes(':hover'));
        rule.after(atRule({ name: 'media', params: POINTER, nodes: [rule.clone({ selectors: hover })] }));
        if (rest.length) rule.selectors = rest;
        else rule.remove();
      });
    },
  };
}
