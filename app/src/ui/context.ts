import { createContext, useContext } from 'react';
import type { UiThemeId } from '../types';

export const UiContext = createContext<UiThemeId>('classic');
/** settings.fxLevel: 2 full, 1 light, 0 off */
export const FxContext = createContext<0 | 1 | 2>(2);
export const useUi = (): UiThemeId => useContext(UiContext);
