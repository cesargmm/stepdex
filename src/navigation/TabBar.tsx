import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/theme/ThemeProvider';

import { TabParamList } from './types';

/** Each tab's bag item. */
export const TAB_STYLE: Record<keyof TabParamList, { item: string; labelKey: string }> = {
  Home: { item: 'vs-seeker', labelKey: 'tabs.home' },
  Map: { item: 'town-map', labelKey: 'tabs.map' },
  Battles: { item: 'macho-brace', labelKey: 'tabs.battles' },
  Boxes: { item: 'poke-ball', labelKey: 'tabs.boxes' },
  Pokedex: { item: 'scanner', labelKey: 'tabs.pokedex' },
};

/** A tab's bag item, shown before the title of its screen. */
export function TabIcon({ tab }: { tab: keyof TabParamList }) {
  return <Sprite kind="item" name={TAB_STYLE[tab].item} size={34} />;
}

/**
 * A floating pill with the bag items: the active tab grows into a filled pill with its name,
 * the others are just their item. It sits in the layout (not over it), so no screen is covered.
 */
export function TabBar({ state, navigation }: BottomTabBarProps) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={{ backgroundColor: colors.background, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: insets.bottom + spacing.sm }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 68,
          paddingHorizontal: spacing.sm + 2,
          borderRadius: radius.pill,
          backgroundColor: colors.surface,
          shadowColor: '#000000',
          shadowOpacity: 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 3,
        }}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const style = TAB_STYLE[route.name as keyof TabParamList];
          const label = t(style.labelKey);

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              style={{
                height: 48,
                minWidth: 48,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                paddingLeft: focused ? 4 : 0,
                paddingRight: focused ? spacing.md : 0,
                borderRadius: radius.pill,
                backgroundColor: focused ? colors.primary : 'transparent',
              }}
            >
              <Sprite kind="item" name={style.item} size={34} />
              {focused ? (
                <AppText variant="label" numberOfLines={1} color={colors.onPrimary} style={{ fontSize: 13 }}>
                  {label}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
