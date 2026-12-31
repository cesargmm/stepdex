import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';

import { EmText } from '@/components/emerald/EmText';
import { EmButton, EmHeader, GenderMark, Lines, TypeTag } from '@/components/emerald/kit';
import { PokemonSheet } from '@/components/PokemonSheet';
import { Sprite } from '@/components/Sprite';
import { Button } from '@/components/ui/Button';
import { ScrollLockContext } from '@/components/ui/scrollLock';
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
import { WALLPAPER_SPRITES } from '@/services/sprites/registry.generated';
import { emerald } from '@/theme/emerald';
import { useTheme } from '@/theme/ThemeProvider';

import { BoxGrid } from './BoxGrid';

const MAX_NAME = 14;

/** The storage of the third generation: twenty boxes of thirty, each with its background. */
export function BoxesScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const [current, setCurrent] = useState(0);
  const [pickedId, setPicked] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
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
    <View style={{ flex: 1, backgroundColor: emerald.storage }}>
      <EmHeader
        title={t('tabs.boxes')}
        right={<EmText size={24} color={emerald.light} style={{ marginRight: 12 }}>{`${current + 1}/${BOX_COUNT}`}</EmText>}
      />
      <ScrollLockContext.Provider value={setLocked}>
        <ScrollView scrollEnabled={!locked} contentContainerStyle={{ paddingBottom: 16, gap: 10 }}>
          <Data mine={picked} count={picked ? (counts.get(picked.id) ?? 1) : 0} partner={picked?.id === partnerId} />
          <BoxGrid
            box={box}
            name={name(box)}
            owned={inBox}
            counts={counts}
            partnerId={partnerId}
            selectedId={pickedId}
            width={width}
            // The first tap points at it and the second one opens it.
            onPick={(one) => (one.id === pickedId ? show(one) : setPicked(one.id))}
            onMove={(id, slot) => {
              gameRepository.move(id, { box: current, slot });
              setPicked(id);
            }}
            onTurn={turn}
            all={heads}
          />
          <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 10 }}>
            <EmButton label={t('boxes.data')} disabled={!picked} onPress={() => picked && show(picked)} style={{ flex: 1 }} />
            <EmButton label={t('boxes.wallpaper')} color={emerald.storageDark} onPress={() => setEditing(true)} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </ScrollLockContext.Provider>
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
    </View>
  );
}

/** What the storage says of the one under the hand. */
function Data({ mine, count, partner }: { mine: OwnedPokemon | null; count: number; partner: boolean }) {
  const { t, i18n } = useTranslation();
  const items = useItemTexts();
  const language = i18n.language === 'es' ? 'es' : 'en';
  const character = mine && characterOf(mine.species, mine.personality);
  return (
    <View style={{ flexDirection: 'row', backgroundColor: emerald.storageDark, borderBottomWidth: 3, borderColor: emerald.windowDark, padding: 8, gap: 10, minHeight: 156 }}>
      <View style={{ width: 132, height: 132, borderRadius: 6, borderWidth: 3, borderColor: emerald.storageLight, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Lines name="lines-frame" />
        {mine ? <Sprite kind="pokemon" name={mine.species} size={122} shiny={mine.shiny} /> : null}
      </View>
      {mine && character ? (
        <View style={{ flex: 1, justifyContent: 'center', gap: 2 }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <EmText size={26} color={emerald.light} numberOfLines={1} style={{ flexShrink: 1 }}>
              {speciesName(mine.species)}
            </EmText>
            <GenderMark gender={character.gender} />
          </View>
          <EmText size={22} color={emerald.light}>{`${t('pokemon.atLevel', { level: levelOf(mine.species, mine.exp) })} · ${character.nature[language]}`}</EmText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
            {species(mine.species).types.map((type) => (
              <TypeTag key={type} type={type} />
            ))}
          </View>
          <EmText size={20} color={emerald.light} numberOfLines={1}>
            {`${t('pokemon.item')}: ${mine.item ? items.name(mine.item) : t('pokemon.noItem')}`}
          </EmText>
          <EmText size={18} color={emerald.gold} shadow={emerald.windowDark} numberOfLines={1}>
            {[partner ? t('pokemon.partner') : '', mine.shiny ? t('pokemon.shiny') : '', count > 1 ? t('boxes.many', { count }) : ''].filter(Boolean).join(' · ')}
          </EmText>
        </View>
      ) : (
        <EmText size={22} color={emerald.light} style={{ flex: 1, alignSelf: 'center' }}>
          {t('boxes.touch')}
        </EmText>
      )}
    </View>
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
