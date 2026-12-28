import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Keyboard, KeyboardEvent, ScrollView, ScrollViewInstance, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { InputFocusContext, InputFocusHandlers } from '@/components/ui/keyboardAvoid';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ScrollLockContext } from '@/components/ui/scrollLock';
import { useTheme } from '@/theme/ThemeProvider';

/** Space left between the focused field and the top of the keyboard. */
const KEYBOARD_GAP = 24;
/** Lets the content grow by the keyboard's padding before the field is measured. */
const REVEAL_DELAY_MS = 60;

/**
 * Keeps the focused field of a scrolling screen above the keyboard. The app is drawn
 * edge-to-edge, so Android does not shrink the window for the keyboard: the content gets
 * the keyboard's height as extra bottom space and is scrolled until the field clears it.
 * Only the screen that holds the focused field reacts (its inputs report focus through
 * InputFocusContext); screens kept mounted underneath stay where they are.
 */
function useKeyboardAvoiding() {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const offset = useRef(0);
  const focusedHere = useRef(false);
  const keyboardTop = useRef<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const reveal = useCallback(() => {
    setTimeout(() => {
      const top = keyboardTop.current;
      const input = TextInput.State.currentlyFocusedInput();
      if (!focusedHere.current || top === null || !input || !scrollRef.current) return;
      input.measureInWindow((_x, y, _width, height) => {
        const overlap = y + height + KEYBOARD_GAP - top;
        if (overlap > 0) scrollRef.current?.scrollTo({ y: offset.current + overlap, animated: true });
      });
    }, REVEAL_DELAY_MS);
  }, []);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event: KeyboardEvent) => {
      const { height, screenY } = event.endCoordinates;
      keyboardTop.current = Math.min(screenY, Dimensions.get('window').height - height);
      if (!focusedHere.current) return;
      setKeyboardHeight(height);
      reveal();
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardTop.current = null;
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [reveal]);

  const handlers = useMemo<InputFocusHandlers>(
    () => ({
      onInputFocus: () => {
        focusedHere.current = true;
        // Moving between fields with the keyboard already up: no new keyboard event.
        if (keyboardTop.current !== null) {
          setKeyboardHeight(Dimensions.get('window').height - keyboardTop.current);
          reveal();
        }
      },
      onInputBlur: () => {
        focusedHere.current = false;
      },
    }),
    [reveal],
  );

  return { scrollRef, offset, keyboardHeight, handlers };
}

interface Props {
  title: string;
  onBack?: () => void;
  /** Shown before the title (see ScreenHeader). */
  headerIcon?: React.ReactNode;
  headerRight?: React.ReactNode;
  /** Under the header's title row (see ScreenHeader). */
  headerBelow?: React.ReactNode;
  /** False for screens that bring their own list; children then fill the space under the header. */
  scroll?: boolean;
  /** Pinned under the content, above the safe area: where the main action goes. */
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Header plus a scrolling column of cards; every screen starts from this. */
export function Screen({ title, onBack, headerIcon, headerRight, headerBelow, scroll = true, footer, children }: Props) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollRef, offset, keyboardHeight, handlers } = useKeyboardAvoiding();
  const typing = keyboardHeight > 0;
  const [scrollLocked, setScrollLocked] = useState(false);
  return (
    <ScrollLockContext.Provider value={setScrollLocked}>
    <InputFocusContext.Provider value={handlers}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <ScreenHeader title={title} onBack={onBack} icon={headerIcon} right={headerRight} below={headerBelow} />
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            scrollEnabled={!scrollLocked}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={(event) => {
              offset.current = event.nativeEvent.contentOffset.y;
            }}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.xl + (footer ? 0 : insets.bottom) + keyboardHeight,
              gap: spacing.lg,
            }}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={{ flex: 1 }}>{children}</View>
        )}
        {/* While typing, the keyboard covers the footer anyway: its space goes to the content. */}
        {footer && !typing ? (
          <View
            style={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
              paddingBottom: spacing.md + insets.bottom,
              backgroundColor: colors.background,
              gap: spacing.sm,
            }}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </InputFocusContext.Provider>
    </ScrollLockContext.Provider>
  );
}
