// Draws a local PDF with pdf.js inside a WebView (same generated page as the chat document viewer).
// Unlike Android's PdfRenderer it also paints digital-signature appearances (signer name and time).
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { Buffer } from 'buffer';

const viewerAsset = require('../../../../assets/generated-chat-document-preview.html');
const CHUNK = 64 * 1024;
const TIMEOUT_MS = 35_000;

export default function PdfJsView({ uri, onError }: { uri: string; onError: () => void }) {
  const [page, setPage] = useState<string>();
  const [ready, setReady] = useState(false);
  const [rendered, setRendered] = useState(false);
  const native = useRef<WebView>(null);
  const bytes = useRef<Buffer>(undefined);
  const fail = useRef(onError);
  fail.current = onError;

  useEffect(() => {
    let active = true;
    Asset.fromModule(viewerAsset)
      .downloadAsync()
      .then((asset) => {
        if (!asset.localUri) throw new Error('Preview asset missing');
        if (active) setPage(asset.localUri);
      })
      .catch(() => active && fail.current());
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (rendered) return;
    const timer = setTimeout(() => fail.current(), TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [rendered]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 })
      .then((base64) => {
        if (!active) return;
        const file = Buffer.from(base64, 'base64');
        if (!file.length) throw new Error('Empty PDF');
        bytes.current = file;
        native.current?.postMessage(
          JSON.stringify({ type: 'begin', format: 'pdf', size: file.length })
        );
      })
      .catch(() => active && fail.current());
    return () => {
      active = false;
      bytes.current = undefined;
    };
  }, [ready, uri]);

  const onMessage = useCallback((message: string) => {
    if (message === 'ready') setReady(true);
    else if (message === 'rendered') {
      bytes.current = undefined;
      setRendered(true);
    } else if (message === 'failed') fail.current();
    else if (message.startsWith('read:')) {
      const offset = Number(message.slice(5));
      const file = bytes.current;
      if (!file || !Number.isSafeInteger(offset) || offset < 0 || offset >= file.length) return;
      native.current?.postMessage(
        JSON.stringify({
          type: 'chunk',
          offset,
          data: file.subarray(offset, offset + CHUNK).toString('base64'),
        })
      );
    }
  }, []);

  return page ? (
    <WebView
      ref={native}
      source={{ uri: page }}
      allowFileAccess
      allowingReadAccessToURL={page}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) =>
        url === page || url === 'about:blank' || url === 'about:srcdoc'
      }
      onMessage={({ nativeEvent }) => onMessage(nativeEvent.data)}
      onError={() => fail.current()}
      onContentProcessDidTerminate={() => fail.current()}
      incognito
      accessibilityLabel="Tài liệu PDF"
      style={{ flex: 1 }}
    />
  ) : (
    <View className="flex-1 items-center justify-center">
      <ActivityIndicator className="text-primary" />
    </View>
  );
}
