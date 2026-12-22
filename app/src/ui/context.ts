import { createContext, useContext } from 'react';
import type { UiThemeId } from '../types';

export const UiContext = createContext<UiThemeId>('classic');
export const useUi = (): UiThemeId => useContext(UiContext);
