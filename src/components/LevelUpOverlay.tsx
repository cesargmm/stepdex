import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Modal, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { getSpriteSource } from '@/services/sprites';
import { playSfx, stopSfx } from '@/services/sound/sfx';
import { useSettingsStore } from '@/state/useSettingsStore';
import { kitLabels } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { useTint } from '@/theme/useTint';

/** What a Pokémon was or is: enough to tell a level-up from an evolution. */
export interface PartnerState {
  level: number;
  species: number;
  name: string;
  shiny?: boolean;
}

/** A level-up (same species) or an evolution (the species moved on along its line). */
export interface PartnerChange {
  kind: 'level' | 'evolve';
  from: PartnerState;
  to: PartnerState;
}

interface Props {
  change: PartnerChange | null;
  onClose: () => void;
}

const SPRITE = 168;
/** How long each shape shows while evolving: slow at first, then faster and faster. */
const EVOLVE_STEPS_MS = [520, 440, 380, 320, 270, 220, 180, 150, 120, 100, 80, 70, 60, 50, 50, 40, 40, 40];

/**
 * The Gen III moment after a session: the partner hops for a new level, or flickers
 * between its old and new shapes in white before a flash reveals what it evolved into.
 * With "reduce motion" on, the result is shown straight away (the jingle still plays).
 */
export function LevelUpOverlay({ change, onClose }: Props) {
  const labels = kitLabels();
  const { colors, spacing, radius } = useTheme();
  const tint = useTint();
  const mode = useSettingsStore((state) => state.settings.spriteMode);
  const [phase, setPhase] = useState<'evolving' | 'done'>('done');
  const [showNew, setShowNew] = useState(true);
  const hop = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!change) return undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let cancelled = false;

    const celebrate = () => {
      Animated.sequence([
        Animated.timing(hop, { toValue: -18, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 160, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: -10, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]).start();
    };

    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (change.kind === 'level' || reduce) {
        setPhase('done');
        setShowNew(true);
        void playSfx(change.kind === 'evolve' ? 'evolve' : 'levelUp');
        if (!reduce) celebrate();
        return;
      }
      setPhase('evolving');
      setShowNew(false);
      void playSfx('evolve');
      let at = 600;
      EVOLVE_STEPS_MS.forEach((step, i) => {
        at += step;
        timers.push(setTimeout(() => setShowNew(i % 2 === 0), at));
      });
      timers.push(
        setTimeout(() => {
          Animated.sequence([
            Animated.timing(flash, { toValue: 1, duration: 180, useNativeDriver: true }),
            Animated.timing(flash, { toValue: 0, duration: 520, useNativeDriver: true }),
          ]).start();
          setShowNew(true);
          setPhase('done');
          celebrate();
        }, at + 200),
      );
    });

    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
      stopSfx();
    };
  }, [change, flash, hop]);

  if (!change) return null;
  const shown = showNew ? change.to : change.from;
  const source = getSpriteSource('pokemon', shown.species, mode, { shiny: shown.shiny });
  const message =
    change.kind === 'level'
      ? labels.grew(change.to.name, change.to.level)
      : phase === 'evolving'
        ? labels.evolving(change.from.name)
        : labels.evolved(change.from.name, change.to.name);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.xl }}>
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.overlay, opacity: 0.88 }} />

        <View
          style={{ width: SPRITE + 48, height: SPRITE + 48, borderRadius: (SPRITE + 48) / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: tint(colors.exp, 2.2) }}
        >
          {source !== null ? (
            <Animated.View style={{ transform: [{ translateY: hop }] }}>
              <Image
                source={source}
                accessibilityLabel={shown.name}
                fadeDuration={0}
                resizeMode="contain"
                style={{ width: SPRITE, height: SPRITE, tintColor: phase === 'evolving' ? '#FFFFFF' : undefined }}
              />
            </Animated.View>
          ) : null}
        </View>

        {/* Evolving takes a tap here, so the level stays as it was. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: change.kind === 'level' ? 1 : 0 }}>
          <AppText variant="level" color={colors.onOverlay} style={{ opacity: 0.6 }}>
            Lv{change.from.level}
          </AppText>
          <AppText variant="level" color={colors.onOverlay}>
            →
          </AppText>
          <AppText variant="level" color={colors.onOverlay} style={{ fontSize: 14, lineHeight: 18 }}>
            Lv{change.to.level}
          </AppText>
        </View>

        <View accessibilityLiveRegion="polite" style={{ alignSelf: 'stretch', backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.lg }}>
          <AppText variant="bodyStrong" style={{ fontSize: 18, lineHeight: 26 }}>
            {message}
          </AppText>
          <Button label={labels.continue} variant="primary" size="large" disabled={phase === 'evolving'} onPress={onClose} />
        </View>

        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', opacity: flash }} />
      </View>
    </Modal>
  );
}
