import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { WalkTracker } from '../../../modules/walk-tracker';
import { Evolutions } from '@/components/Evolutions';
import { ExpBar } from '@/components/ExpBar';
import { Halo } from '@/components/Halo';
import { Health } from '@/components/Health';
import { HereActions } from '@/components/HereActions';
import { LevelBadge } from '@/components/LevelBadge';
import { Sprite } from '@/components/Sprite';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { useHere } from '@/components/useHere';
import { useData } from '@/data/changes';
import { gameRepository } from '@/data/repositories/GameRepository';
import { TERRAINS } from '@/domain/city/terrain';
import { evolutionOptions } from '@/domain/game/evolution';
import { levelOf } from '@/domain/game/levels';
import type { Encounter } from '@/domain/models';
import { speciesName } from '@/domain/pokedex';
import { TabIcon } from '@/navigation/TabBar';
import { spriteName } from '@/services/sprites';
import { startWalking } from '@/services/walk/startWalking';
import { useWalk } from '@/services/walk/useWalk';
import { formatNumber } from '@/theme/kitConfig';
import { useTheme } from '@/theme/ThemeProvider';
import { dayOf, formatMoney, formatWhen } from '@/utils/format';

const RECENT = 12;

export function HomeScreen() {
  const { colors, spacing } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { walk, refresh } = useWalk();
  const state = walk?.state;
  const today = dayOf(Date.now());
  const here = useHere(state);
  const spotted = state?.items.filter((one) => !one.here) ?? [];
  const { partner, money, bag, recent, stored, waiting } = useData(
    () => ({ partner: gameRepository.partner(), money: gameRepository.profile().money, bag: gameRepository.bag(), recent: gameRepository.encounters(RECENT), stored: gameRepository.stepsOn(today), waiting: gameRepository.challenges().length }),
    [today],
  );
  const canEvolve = partner !== null && evolutionOptions(partner.species, levelOf(partner.species, partner.exp), bag).some(({ ready }) => ready);
  const paused = state !== undefined && !state.running;

  return (
    <Screen
      title="Stepdex"
      headerIcon={<TabIcon tab="Home" />}
      headerRight={<IconButton icon="settings-outline" accessibilityLabel={t('settings.title')} onPress={() => navigation.navigate('Settings')} />}
      footer={paused ? <Button label={t('walk.start')} variant="primary" size="large" onPress={() => void startWalking().then(refresh)} /> : undefined}
    >
      {WalkTracker ? null : (
        <Card>
          <AppText>{t('walk.needsApk')}</AppText>
        </Card>
      )}

      {here.item || here.centre || here.shop ? (
        <Card title={t(here.item ? 'home.item' : here.centre ? 'home.centre' : 'home.shop')} accent={here.item ? colors.primary : undefined}>
          <HereActions here={here} onDone={refresh} />
        </Card>
      ) : null}

      {partner ? (
        <Card>
          <Pressable
            onPress={() => navigation.navigate('Pokemon', { id: partner.id })}
            accessibilityRole="button"
            accessibilityLabel={speciesName(partner.species)}
            style={{ gap: spacing.md }}
          >
            <Halo species={partner.species} size={176} shiny={partner.shiny} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
                {speciesName(partner.species)}
              </AppText>
              <LevelBadge level={levelOf(partner.species, partner.exp)} />
            </View>
            <Health mine={partner} />
            <ExpBar species={partner.species} exp={partner.exp} />
          </Pressable>
          {canEvolve ? <Evolutions mine={partner} onlyReady /> : null}
        </Card>
      ) : null}

      <Card title={t('home.today')}>
        <AppText variant="numberLarge">{formatNumber(state?.stepsToday ?? stored, 0)}</AppText>
        {paused ? <ListRow label={t('home.status')} value={t('walk.paused')} /> : null}
        {state && !state.hasStepSensor ? <AppText>{t('walk.noSensor')}</AppText> : null}
        {state?.running ? (
            <ListRow
              label={t('home.where')}
              value={state.zone !== null && state.terrain !== null ? `${state.zone} · ${t(`terrain.${TERRAINS[state.terrain]}`)}` : t('home.outside')}
            />
        ) : null}
      </Card>

      {walk && state?.running && !walk.permissions.location ? (
        <Card title={t('home.noLocation')}>
          <AppText>{t('home.noLocationBody')}</AppText>
          <Button label={t('home.allow')} onPress={() => void startWalking().then(refresh)} />
        </Card>
      ) : null}

      <Card>
        <ListRow leading={<Sprite kind="item" name="soot-sack" size={36} />} label={t('tabs.bag')} value={formatMoney(money)} onPress={() => navigation.navigate('Bag')} />
        {spotted.map(({ id, q, r, zone }) => (
          <ListRow
            key={id}
            leading={<Sprite kind="item" name="poke-ball" size={36} />}
            label={t('home.itemFar', { zone })}
            onPress={() => navigation.navigate('Tabs', { screen: 'Map', params: { focus: { cell: { q, r } } } })}
          />
        ))}
      </Card>

      {waiting > 0 ? (
        <Card>
          <ListRow
            leading={<Sprite kind="item" name="macho-brace" size={36} />}
            label={t('home.trainers', { count: waiting })}
            onPress={() => navigation.navigate('Tabs', { screen: 'Battles' })}
          />
        </Card>
      ) : null}

      <Card title={t('home.recent')}>
        {recent.length === 0 ? <AppText>{t('home.noneYet')}</AppText> : recent.map((met) => <EncounterRow key={met.id} met={met} />)}
      </Card>
    </Screen>
  );
}

function EncounterRow({ met }: { met: Encounter }) {
  const { colors, spacing } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const item = met.item ? spriteName({ kind: 'item', key: met.item }, i18n.language === 'es' ? 'es' : 'en') : null;
  return (
    <Pressable
      onPress={() => navigation.navigate('Species', { id: met.species })}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 }}
    >
      <Sprite kind="pokemon" name={met.species} size={52} dimmed={!met.caught} shiny={met.shiny} />
      <View style={{ flex: 1 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {`${speciesName(met.species)} · ${t('pokemon.atLevel', { level: met.level })}`}
        </AppText>
        <AppText variant="caption" color={colors.textMuted}>
          {`${formatWhen(met.at, Date.now())} · ${met.place}`}
        </AppText>
      </View>
      {met.item && item ? <Sprite kind="item" name={met.item} size={32} accessibilityLabel={item} /> : null}
      <Chip label={t(met.shiny ? 'pokemon.shiny' : met.isNew ? 'home.new' : met.caught ? 'home.caught' : 'home.fled')} selected={met.isNew || met.shiny} />
    </Pressable>
  );
}
