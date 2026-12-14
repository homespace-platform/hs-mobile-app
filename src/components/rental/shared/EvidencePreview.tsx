import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import Icon from '@/components/Icon';
import { PdfViewerContent } from '@/components/rental/pdf/PdfViewerModal';
import { discardRentalFile, fileSessionGuard } from '@/services/rental/cache';
import { blobToCacheFile } from '@/services/rental/files';
import storage from '@/services/rental/storage.service';

const extensions = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf'],
  ['video/mp4', 'mp4'],
]);

export function useEvidencePreview(scope = '') {
  const [selected, select] = useState<{ id: string; scope: string } | null>(null);
  if (selected && selected.scope !== scope) select(null);
  return {
    open: (id: string) => select({ id, scope }),
    preview: selected && selected.scope === scope && (
      <EvidencePreview key={selected.id} id={selected.id} close={() => select(null)} />
    ),
  };
}

function EvidencePreview({ id, close }: { id: string; close: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [file, setFile] = useState<{ uri: string; extension: string }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const checkSession = fileSessionGuard();
    let owned: string | undefined;
    async function load() {
      const blob = await storage.previewEvidence(id, controller.signal);
      if (controller.signal.aborted) return;
      checkSession();
      const extension = extensions.get(blob.type.split(';')[0]);
      if (!extension || !blob.size) throw new Error('Tệp bằng chứng không hợp lệ.');
      const uri = await blobToCacheFile(blob, 'bang-chung.' + extension);
      if (controller.signal.aborted) return discardRentalFile(uri);
      owned = uri;
      setFile({ uri, extension });
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (owned) void discardRentalFile(owned);
    };
  }, [id, attempt]);

  return (
    <Modal animationType="fade" onRequestClose={close}>
      {file?.extension === 'pdf' ? (
        <PdfViewerContent isOpen title="Bằng chứng" source={file.uri} onClose={close} />
      ) : (
        <SafeAreaView accessibilityViewIsModal className="flex-1 bg-background">
          <View className="flex-row items-center justify-between px-4 py-2">
            <Text accessibilityRole="header" className="text-base font-bold text-foreground">
              Xem bằng chứng
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              className="p-3"
              onPress={close}>
              <Icon name="close" size={24} className="text-foreground" />
            </Pressable>
          </View>
          {failed ? (
            <View className="flex-1 items-center justify-center p-6">
              <Text accessibilityRole="alert" className="text-center text-foreground">
                Không mở được bằng chứng. Vui lòng kiểm tra kết nối và quyền truy cập.
              </Text>
              <Pressable
                accessibilityRole="button"
                className="p-4"
                onPress={() => {
                  setFile(undefined);
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}>
                <Text className="font-bold text-primary">Thử lại</Text>
              </Pressable>
            </View>
          ) : !file ? (
            <ActivityIndicator accessibilityLabel="Đang tải bằng chứng" className="flex-1" />
          ) : file.extension === 'mp4' ? (
            <WebView
              javaScriptEnabled={false}
              allowFileAccess
              allowsInlineMediaPlayback
              originWhitelist={['file://*', 'about:blank']}
              source={
                Platform.OS === 'android'
                  ? {
                      baseUrl: file.uri.slice(0, file.uri.lastIndexOf('/') + 1),
                      html: '<meta name="viewport" content="width=device-width"><body style="margin:0;background:black"><video controls playsinline style="width:100%;height:100%" src="bang-chung.mp4"></video>',
                    }
                  : { uri: file.uri }
              }
              onError={() => setFailed(true)}
            />
          ) : (
            <Image
              accessibilityLabel="Ảnh bằng chứng"
              className="w-full flex-1"
              resizeMode="contain"
              source={{ uri: file.uri }}
              onError={() => setFailed(true)}
            />
          )}
        </SafeAreaView>
      )}
    </Modal>
  );
}
