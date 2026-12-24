import { createContext, useContext } from 'react';
import type { AppScreen, UiThemeId } from '../types';

export const UiContext = createContext<UiThemeId>('classic');
/** settings.fxLevel: 2 full, 1 light, 0 off */
export const FxContext = createContext<0 | 1 | 2>(2);
export const useUi = (): UiThemeId => useContext(UiContext);

/** Go to another page of the lobby from anywhere inside one: a locked thing then shows the way to its key. */
export const GoContext = createContext<(screen: AppScreen) => void>(() => undefined);
export const useGo = () => useContext(GoContext);
