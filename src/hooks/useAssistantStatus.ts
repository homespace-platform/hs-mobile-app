import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getAssistantStatus } from '@/services/aiApi';

const checking = 'Đang kiểm tra trạng thái trợ lý AI…';
const paused = 'Quản trị viên đã tạm dừng trợ lý AI. Bạn vẫn có thể tìm nhà bằng bộ lọc.';
const unavailable = 'Chưa kiểm tra được trạng thái trợ lý AI. Hệ thống sẽ tự kiểm tra lại.';

export function useAssistantStatus() {
  const [notice, setNotice] = useState<string | null>(checking);
  const version = useRef(0);
  useEffect(() => {
    let active = true;
    async function refresh() {
      if (AppState.currentState !== 'active') return;
      const request = ++version.current;
      try {
        const enabled = await getAssistantStatus();
        if (active && request === version.current)
          setNotice(enabled === true ? null : enabled === false ? paused : unavailable);
      } catch {
        if (active && request === version.current) setNotice(unavailable);
      }
    }
    void refresh();
    const listener = AppState.addEventListener('change', refresh);
    const timer = setInterval(refresh, 30000);
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  function pause() {
    version.current++;
    setNotice(paused);
  }
  return { notice, pause, loading: notice === checking };
}
