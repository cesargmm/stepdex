import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';

import { PokemonSheet } from '@/components/PokemonSheet';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useData } from '@/data/changes';
import { Box, gameRepository } from '@/data/repositories/GameRepository';
import { BOX_COUNT, Slot, WALLPAPERS } from '@/domain/boxes';
import type { OwnedPokemon } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { TabIcon } from '@/navigation/TabBar';
import { WALLPAPER_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

import { BoxGrid } from './BoxGrid';

const MAX_NAME = 14;

/** The storage of the third generation: twenty boxes of thirty, each with its background. */
export function BoxesScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const [current, setCurrent] = useState(0);
  const [editing, setEditing] = useState(false);
  /** The place of the equal ones the user has to choose from. */
  const [choosing, setChoosing] = useState<Slot | null>(null);
  const { boxes, owned, partnerId } = useData(
    () => ({ boxes: gameRepository.boxes(), owned: gameRepository.owned(), partnerId: gameRepository.profile().partnerId }),
    [],
  );
  const box = boxes[current];
  const at = ({ box: b, slot }: Slot) => owned.filter((one) => one.box === b && one.slot === slot);
  // Of the equal ones only the first is drawn: the partner, or the strongest.
  const stacks = new Map<string, OwnedPokemon[]>();
  for (const one of owned) {
    const key = `${one.box}:${one.slot}`;
    const before = stacks.get(key) ?? [];
    stacks.set(key, one.id === partnerId ? [one, ...before] : [...before, one]);
  }
  const heads = [...stacks.values()].map(([head]) => head);
  const counts = new Map([...stacks.values()].map((all) => [all[0].id, all.length]));
  const open = (id: string) => navigation.navigate('Pokemon', { id });
  const chosen = choosing ? at(choosing) : [];
  const name = (one: Box) => one.name ?? t('boxes.box', { number: one.box + 1 });
  const turn = (by: number) => setCurrent((at) => (at + by + BOX_COUNT) % BOX_COUNT);

  return (
    <Screen
      title={t('tabs.boxes')}
      headerIcon={<TabIcon tab="Boxes" />}
      headerRight={<IconButton icon="color-palette-outline" accessibilityLabel={t('boxes.edit')} onPress={() => setEditing(true)} />}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <IconButton icon="chevron-back" accessibilityLabel={t('boxes.previous')} onPress={() => turn(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <AppText variant="number" color={colors.textMuted}>{`${current + 1}/${BOX_COUNT}`}</AppText>
        </View>
        <IconButton icon="chevron-forward" accessibilityLabel={t('boxes.next')} onPress={() => turn(1)} />
      </View>
      <BoxGrid
        box={box}
        name={name(box)}
        owned={heads.filter((one) => one.box === current)}
        counts={counts}
        partnerId={partnerId}
        width={width - 2 * spacing.lg}
        onOpen={(one) => ((counts.get(one.id) ?? 1) > 1 ? setChoosing(one) : open(one.id))}
        onMove={(id, slot) => gameRepository.move(id, { box: current, slot })}
        onTurn={turn}
        all={heads}
      />
      <PokemonSheet
        visible={chosen.length > 0}
        title={t('boxes.which', { name: chosen.length > 0 ? speciesName(chosen[0].species) : '' })}
        list={chosen}
        partnerId={partnerId}
        onPick={(one) => {
          setChoosing(null);
          open(one.id);
        }}
        onClose={() => setChoosing(null)}
      />
      <EditSheet key={`${current}:${editing}`} box={box} shownName={name(box)} visible={editing} onClose={() => setEditing(false)} />
    </Screen>
  );
}

interface EditProps {
  box: Box;
  shownName: string;
  visible: boolean;
  onClose: () => void;
}

function EditSheet({ box, shownName, visible, onClose }: EditProps) {
  const { colors, radius, spacing } = useTheme();
  const { t } = useTranslation();
  const [name, setName] = useState(box.name ?? '');
  const save = () => {
    gameRepository.updateBox(box.box, { name: name.trim() || null });
    onClose();
  };
  return (
    <Sheet visible={visible} title={shownName} onClose={onClose}>
      <TextField label={t('boxes.name')} value={name} onChangeText={setName} maxLength={MAX_NAME} placeholder={t('boxes.box', { number: box.box + 1 })} onSubmitEditing={save} />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('boxes.wallpaper')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {WALLPAPERS.map((wallpaper) => {
          const selected = wallpaper === box.wallpaper;
          return (
            <Pressable
              key={wallpaper}
              onPress={() => gameRepository.updateBox(box.box, { wallpaper })}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`wallpaper.${wallpaper}`)}
              style={{ width: '22.5%', borderWidth: 3, borderColor: selected ? colors.primary : colors.surface, borderRadius: radius.sm, overflow: 'hidden' }}
            >
              <Image source={WALLPAPER_SPRITES[wallpaper]} fadeDuration={0} style={{ width: '100%', height: undefined, aspectRatio: 160 / 144 }} />
            </Pressable>
          );
        })}
      </View>
      <Button label={t('common.save')} variant="primary" size="large" onPress={save} />
    </Sheet>
  );
}
