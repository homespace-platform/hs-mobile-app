import { Linking, Pressable, Text } from 'react-native';

import { useDialog } from '@/components/AppDialog';
import Icon from '@/components/Icon';

const videoUrl = 'https://youtu.be/KJhQlcER8og';

export default function SmartCaVideoGuide() {
  const showDialog = useDialog();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Mở video trên YouTube"
      onPress={() =>
        Linking.openURL(videoUrl).catch(() =>
          showDialog('Không thể mở YouTube', `Bạn có thể xem video trong trình duyệt tại ${videoUrl}`)
        )
      }
      className="min-h-11 flex-row items-center gap-2 rounded-xl border border-primary-border bg-surface px-3 py-2 active:opacity-70">
      <Icon name="play-circle-outline" size={22} className="text-primary" />
      <Text className="flex-1 text-sm font-semibold text-primary">
        Video hướng dẫn ký số với VNPT SmartCA
      </Text>
      <Icon name="open-outline" size={16} className="text-primary" />
    </Pressable>
  );
}
