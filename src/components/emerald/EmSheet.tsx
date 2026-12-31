import React from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { emerald } from '@/theme/emerald';
import { kitLabels } from '@/theme/kitConfig';

import { EmText } from './EmText';
import { EmButton, EmWindow } from './kit';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** False when the content brings its own list. */
  scroll?: boolean;
  children: React.ReactNode;
}

/** A window of the game over the screen, where the thumb is. */
export function EmSheet({ visible, title, onClose, scroll = true, children }: Props) {
  const insets = useSafeAreaInsets();
  // Whatever is inside, the title and the button stay on screen.
  const most = useWindowDimensions().height * 0.6;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 8, paddingBottom: insets.bottom + 8 }}>
        <Pressable
          onPress={onClose} accessibilityRole="button" accessibilityLabel={kitLabels().back}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000', opacity: 0.45 }}
        />
        <EmWindow style={{ gap: 8 }}>
          <EmText size={26} accessibilityRole="header" color={emerald.blue}>
            {title}
          </EmText>
          <View style={{ maxHeight: most }}>{scroll ? <ScrollView contentContainerStyle={{ gap: 8 }}>{children}</ScrollView> : children}</View>
          <EmButton label={kitLabels().back} onPress={onClose} />
        </EmWindow>
      </View>
    </Modal>
  );
}
