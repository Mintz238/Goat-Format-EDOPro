// A way into one tab of the journey's hub from outside (the what's-new window): asked before the page opens, read once by the hub.
export type HubTab = 'go' | 'souls' | 'tree' | 'book' | 'daily' | 'raid' | 'write' | 'puzzles';
export const hubLink: { tab?: HubTab; shelf?: 'music' | 'tales' | 'hand' } = {};
