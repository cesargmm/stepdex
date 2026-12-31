import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, useWindowDimensions, View } from 'react-native';

import { GenderMark, Portrait, TypeTag } from '@/components/emerald/kit';
import { PokemonSheet } from '@/components/PokemonSheet';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useItemTexts } from '@/components/useItemTexts';
import { useData } from '@/data/changes';
import { Box, gameRepository } from '@/data/repositories/GameRepository';
import { characterOf } from '@/domain/battle/fighter';
import { BOX_COUNT, Slot, WALLPAPERS } from '@/domain/boxes';
import { levelOf } from '@/domain/game/levels';
import type { OwnedPokemon } from '@/domain/models';
import { species, speciesName } from '@/domain/pokedex';
import { TabIcon } from '@/navigation/TabBar';
import { WALLPAPER_SPRITES } from '@/services/sprites/registry.generated';
import { useTheme } from '@/theme/ThemeProvider';

import { BoxGrid } from './BoxGrid';

const MAX_NAME = 14;
/** The box takes nearly the whole width: its pixels have to be as large as they can. */
const BLEED = 6;

/** The storage of the third generation: twenty boxes of thirty, each with its background. */
export function BoxesScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const [current, setCurrent] = useState(0);
  const [pickedId, setPicked] = useState<string | null>(null);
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

  const inBox = heads.filter((one) => one.box === current);
  const picked = inBox.find(({ id }) => id === pickedId) ?? null;
  const show = (one: OwnedPokemon) => ((counts.get(one.id) ?? 1) > 1 ? setChoosing(one) : open(one.id));

  return (
    <Screen
      title={t('tabs.boxes')}
      headerIcon={<TabIcon tab="Boxes" />}
      headerRight={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="number" color={colors.textMuted}>{`${current + 1}/${BOX_COUNT}`}</AppText>
          <IconButton icon="color-palette-outline" accessibilityLabel={t('boxes.wallpaper')} onPress={() => setEditing(true)} />
        </View>
      }
    >
      <Data mine={picked} count={picked ? (counts.get(picked.id) ?? 1) : 0} partner={picked?.id === partnerId} onOpen={() => picked && show(picked)} />
      <View style={{ marginHorizontal: BLEED - spacing.lg }}>
        <BoxGrid
          box={box}
          name={name(box)}
          owned={inBox}
          counts={counts}
          partnerId={partnerId}
          selectedId={pickedId}
          width={width - 2 * BLEED}
          // The first tap points at it and the second one opens it.
          onPick={(one) => (one.id === pickedId ? show(one) : setPicked(one.id))}
          onMove={(id, slot) => {
            gameRepository.move(id, { box: current, slot });
            setPicked(id);
          }}
          onTurn={turn}
          all={heads}
        />
      </View>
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

/** The one under the hand, or what to do when there is none. It is always as tall, so that the box stays still. */
function Data({ mine, count, partner, onOpen }: { mine: OwnedPokemon | null; count: number; partner: boolean; onOpen: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors, spacing } = useTheme();
  const items = useItemTexts();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const character = mine && characterOf(mine.species, mine.personality);
  const marks = mine ? [partner ? t('pokemon.partner') : '', mine.shiny ? t('pokemon.shiny') : '', count > 1 ? t('boxes.many', { count }) : ''].filter(Boolean).join(' · ') : '';
  return (
    <Card style={{ padding: spacing.md }}>
      <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center', minHeight: 148 }}>
        <Portrait size={124}>{mine ? <Sprite kind="pokemon" name={mine.species} size={118} shiny={mine.shiny} /> : null}</Portrait>
        {mine && character ? (
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {speciesName(mine.species)}
              </AppText>
              <GenderMark gender={character.gender} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {species(mine.species).types.map((type) => (
                <TypeTag key={type} type={type} />
              ))}
            </View>
            <AppText variant="caption" color={colors.textMuted} numberOfLines={1}>
              {[t('pokemon.atLevel', { level: levelOf(mine.species, mine.exp) }), character.nature[language], mine.item ? items.name(mine.item) : ''].filter(Boolean).join(' · ')}
            </AppText>
            {marks ? <AppText variant="caption" numberOfLines={1}>{marks}</AppText> : null}
            <Button label={t('boxes.data')} onPress={onOpen} />
          </View>
        ) : (
          <AppText color={colors.textMuted} style={{ flex: 1 }}>
            {t('boxes.touch')}
          </AppText>
        )}
      </View>
    </Card>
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
