import { createContext, useContext } from 'react';

/**
 * Text inputs tell the screen they sit in when they gain and lose focus, so that screen,
 * and only that one, scrolls the field above the keyboard (see Screen).
 */
export interface InputFocusHandlers {
  onInputFocus: () => void;
  onInputBlur: () => void;
}

const noop = () => {};

export const InputFocusContext = createContext<InputFocusHandlers>({ onInputFocus: noop, onInputBlur: noop });

export function useInputFocus(): InputFocusHandlers {
  return useContext(InputFocusContext);
}
