// Mobile "Trợ lý AI" channel of the Messages tab. Ports the AI parts of hs-web-app/app/chat/page.tsx
// (session handlers), components/chat/ChatSidebar.tsx (list, pin, delete, "Gợi ý") and
// components/chat/AiChatWindow.tsx (conversation). On a phone the list and the conversation are two
// views, like the web page below the md breakpoint.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { isAxiosError } from 'axios';

import { useDialog } from '@/components/AppDialog';
import BottomTabBar, { type MainTab } from '@/components/BottomTabBar';
import Icon from '@/components/Icon';
import ProfileCompletionBanner from '@/components/ProfileCompletionBanner';
import TabHeader from '@/components/TabHeader';
import AiAppointmentCards from '@/components/chat/AiAppointmentCards';
import AiContractCards from '@/components/chat/AiContractCards';
import AiListingCards, { AiListingLinks } from '@/components/chat/AiListingCards';
import AiMarkdownMessage from '@/components/chat/AiMarkdownMessage';
import AiRagTopicModal from '@/components/chat/AiRagTopicModal';
import {
  NEW_AI_SESSION_TITLE,
  aiTime,
  groupAiSessions,
  toAiSession,
  type AiChatMessage,
  type AiChatSession,
} from '@/lib/ai-conversation';
import { aiSourceNote, aiStatusNote, safeContractCards } from '@/lib/ai-contract-cards';
import { safeAppointmentCards } from '@/lib/ai-appointment-cards';
import { splitCardsAndLinks } from '@/lib/ai-listing-cards';
import { AI_QUICK_TOPICS, AI_RAG_TOPICS, type AiRagTopic } from '@/lib/ai-rag-topics';
import { useAssistantStatus } from '@/hooks/useAssistantStatus';
import { suggestedQuestions } from '@/lib/ai-suggested-questions';
import {
  askAi,
  createAiConversation,
  deleteAiConversation,
  deleteAllAiConversations,
  getAiConversation,
  listAiConversations,
  setAiConversationPinned,
} from '@/services/aiApi';
import type { UserProfileResponse } from '@/types/api';

const AI_LOGO = require('../../../assets/homespace-ai-logo.png');

/** Web getApiErrorMessage: the server's message, else the action's own wording. */
function errorText(error: unknown, fallback: string) {
  return (isAxiosError<{ message?: string }>(error) && error.response?.data?.message) || fallback;
}

/** A failed answer is shown as an assistant bubble, as on web; `failed` adds the reload button. */
type Message = AiChatMessage & { failed?: boolean };
type Session = Omit<AiChatSession, 'messages'> & { messages: Message[] };
/** null = the list; `{ id: null }` = a window with no conversation yet (the first send creates one). */
type View_ = { id: string | null } | null;

function AiAvatar({ size = 32 }: { size?: number }) {
  return (
    <View
      style={{ width: size, height: size }}
      className="items-center justify-center rounded-full border border-primary-border bg-surface p-1">
      <Image source={AI_LOGO} resizeMode="contain" className="h-full w-full" />
    </View>
  );
}

export default function AiAssistant({
  profile,
  switcher,
  onSelectTab,
  activeId,
  onActiveChange,
  question,
  onQuestionConsumed,
  onOpenListing,
  onOpenPath,
}: {
  profile: UserProfileResponse | null;
  /** The "Trò chuyện | Trợ lý AI" switch, drawn under the tab title. */
  switcher: ReactNode;
  onSelectTab: (tab: MainTab) => void;
  /** Open conversation kept by the app, so coming back from a listing reopens it. */
  activeId: string | null;
  onActiveChange: (id: string | null) => void;
  /** A question sent from Home's "Tìm kiếm nhanh AI": asked once in a new conversation. */
  question?: string | null;
  onQuestionConsumed?: () => void;
  onOpenListing: (id: string) => void;
  onOpenPath: (path: string) => void;
}) {
  const showDialog = useDialog();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [view, setViewState] = useState<View_>(activeId ? { id: activeId } : null);
  const { notice, pause, loading: checkingAssistant } = useAssistantStatus();
  const [initializing, setInitializing] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [updatingHistory, setUpdatingHistory] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [ragTopic, setRagTopic] = useState<AiRagTopic | null>(null);
  const [draft, setDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const historyAction = useRef<string | null>(null);
  const sendInFlight = useRef(false);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const streamRef = useRef<ScrollView>(null);

  const setView = useCallback(
    (next: View_) => {
      setViewState(next);
      onActiveChange(next?.id ?? null);
    },
    [onActiveChange]
  );
  const patch = (id: string, update: (session: Session) => Session) =>
    setSessions((current) => current.map((item) => (item.id === id ? update(item) : item)));

  const loadSession = useCallback(async (id: string) => {
    setLoadingId(id);
    setLoadError(null);
    try {
      const detail = toAiSession(await getAiConversation(id));
      if (!mounted.current) return;
      setSessions((current) =>
        current.some((item) => item.id === id)
          ? current.map((item) => (item.id === id ? detail : item))
          : [detail, ...current]
      );
    } catch (error) {
      if (mounted.current) setLoadError(errorText(error, 'Không tải được cuộc trò chuyện.'));
    } finally {
      if (mounted.current) setLoadingId(null);
    }
  }, []);

  const init = useCallback(async () => {
    setInitializing(true);
    setInitError(null);
    try {
      const list = (await listAiConversations()).map(toAiSession);
      if (!mounted.current) return;
      setSessions(list);
      if (activeId) void loadSession(activeId);
    } catch (error) {
      if (mounted.current)
        setInitError(errorText(error, 'Không tải được lịch sử trò chuyện. Vui lòng thử lại.'));
    } finally {
      if (mounted.current) setInitializing(false);
    }
    // Only the first open restores `activeId`; later changes come from this component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSession]);

  useEffect(() => {
    void init();
  }, [init]);

  const activeSession =
    view?.id != null ? (sessions.find((item) => item.id === view.id) ?? null) : null;

  async function newSession(): Promise<string | null> {
    if (initializing || historyAction.current) return null;
    setDraft('');
    if (
      activeSession &&
      activeSession.messages.length === 0 &&
      activeSession.title === NEW_AI_SESSION_TITLE
    ) {
      setView({ id: activeSession.id });
      return activeSession.id;
    }
    historyAction.current = 'create';
    setUpdatingHistory(true);
    try {
      const fresh = toAiSession(await createAiConversation());
      if (!mounted.current) return null;
      setSessions((current) => [fresh, ...current]);
      setView({ id: fresh.id });
      return fresh.id;
    } catch (error) {
      if (mounted.current)
        showDialog(
          'Không tạo được',
          errorText(error, 'Không tạo được cuộc trò chuyện mới.'),
          undefined,
          'warning'
        );
      return null;
    } finally {
      historyAction.current = null;
      if (mounted.current) setUpdatingHistory(false);
    }
  }

  async function send(sessionId: string | null, text: string) {
    if (notice || sendInFlight.current || historyAction.current || initializing) return;
    sendInFlight.current = true;
    let targetId = sessionId;
    if (!targetId || !sessionsRef.current.some((item) => item.id === targetId)) {
      targetId = await newSession();
      if (!targetId) {
        sendInFlight.current = false;
        return;
      }
    }
    const id = targetId;
    setDraft('');
    setPendingId(id);
    const userMessage: Message = {
      id: `msg-user-${Date.now()}`,
      sender: 'me',
      content: text,
      timestamp: aiTime(),
    };
    patch(id, (session) => ({
      ...session,
      title: session.title === NEW_AI_SESSION_TITLE ? text.slice(0, 60) : session.title,
      messages: [...session.messages, userMessage],
    }));
    try {
      const reply = await askAi(text, id);
      if (!mounted.current) return;
      const answer: Message = {
        id: `msg-ai-${Date.now()}`,
        sender: 'them',
        content: reply.answer,
        timestamp: aiTime(),
        aiStatus: reply.status,
        listingIds: reply.listingIds,
        listingPositions: reply.listingPositions,
        contractCards: reply.contractCards,
        appointmentCards: reply.appointmentCards,
        dataSources: reply.dataSources,
        suggestedQuestions: reply.suggestedQuestions,
      };
      patch(id, (session) => ({ ...session, messages: [...session.messages, answer] }));
    } catch (error) {
      if (!mounted.current) return;
      if (isAxiosError(error) && error.response?.data?.code === 'AI_DISABLED') {
        pause();
        patch(id, (session) => ({
          ...session,
          messages: session.messages.filter((item) => item.id !== userMessage.id),
        }));
        return;
      }
      const message =
        isAxiosError(error) && [502, 503, 504].includes(error.response?.status ?? 0)
          ? 'Trợ lý AI đang khởi động hoặc tạm gián đoạn. Vui lòng thử lại sau ít phút.'
          : errorText(error, 'Không thể kết nối trợ lý AI. Vui lòng thử lại sau.');
      patch(id, (session) => ({
        ...session,
        messages: [
          ...session.messages,
          {
            id: `msg-ai-error-${Date.now()}`,
            sender: 'them',
            content: `${message} Nếu câu hỏi chưa xuất hiện sau khi tải lại hội thoại, hãy gửi lại nhé.`,
            timestamp: aiTime(),
            failed: true,
          },
        ],
      }));
    } finally {
      if (mounted.current) setPendingId(null);
      sendInFlight.current = false;
    }
  }

  // Home's "Tìm kiếm nhanh AI": a new conversation, opened here, with the question already asked.
  const questionHandled = useRef<string | null>(null);
  useEffect(() => {
    const text = question?.trim();
    if (
      !text ||
      checkingAssistant ||
      initializing ||
      initError ||
      questionHandled.current === question
    )
      return;
    questionHandled.current = question!;
    onQuestionConsumed?.();
    if (notice) return;
    void (async () => {
      historyAction.current = 'create';
      setUpdatingHistory(true);
      try {
        const fresh = toAiSession(await createAiConversation());
        if (!mounted.current) return;
        setSessions((current) => [fresh, ...current]);
        sessionsRef.current = [fresh, ...sessionsRef.current];
        setView({ id: fresh.id });
        historyAction.current = null;
        await send(fresh.id, text.slice(0, 500));
      } catch (error) {
        if (mounted.current) {
          setView({ id: null });
          setDraft(text);
          showDialog(
            'Chưa gửi được câu hỏi',
            errorText(
              error,
              'Chưa tạo được hội thoại, nên câu hỏi chưa được gửi. Bạn thử gửi lại sau một chút nhé.'
            ),
            undefined,
            'warning'
          );
        }
      } finally {
        historyAction.current = null;
        if (mounted.current) setUpdatingHistory(false);
      }
    })();
    // send/newSession read refs; rerunning them on every render is not wanted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, initializing, initError, checkingAssistant, notice]);

  function selectSession(id: string) {
    if (historyAction.current === 'clear') return;
    setDraft('');
    setLoadError(null);
    setView({ id });
    if (!sessions.find((item) => item.id === id)?.messagesLoaded) void loadSession(id);
  }

  function deleteSession(id: string) {
    if (historyAction.current || sendInFlight.current || initializing) return;
    showDialog('Xóa đoạn chat', 'Xóa vĩnh viễn cuộc trò chuyện này?', [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          if (historyAction.current || sendInFlight.current) return;
          historyAction.current = 'delete';
          setUpdatingHistory(true);
          try {
            await deleteAiConversation(id);
            if (!mounted.current) return;
            setSessions((current) => current.filter((item) => item.id !== id));
            if (view?.id === id) setView(null);
            showDialog('Đã xóa', 'Đã xóa cuộc trò chuyện.', undefined, 'success');
          } catch (error) {
            if (mounted.current)
              showDialog(
                'Không thể xóa',
                errorText(error, 'Không xóa được cuộc trò chuyện.'),
                undefined,
                'warning'
              );
          } finally {
            historyAction.current = null;
            if (mounted.current) setUpdatingHistory(false);
          }
        },
      },
    ]);
  }

  function deleteAll() {
    if (historyAction.current || sendInFlight.current || initializing || loadingId) return;
    showDialog(
      'Xoá tất cả hội thoại',
      'Xoá vĩnh viễn toàn bộ hội thoại AI, kể cả các hội thoại đã ghim? Thao tác này không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xoá tất cả',
          style: 'destructive',
          onPress: async () => {
            if (historyAction.current || sendInFlight.current) return;
            historyAction.current = 'clear';
            setUpdatingHistory(true);
            setClearing(true);
            try {
              await deleteAllAiConversations();
              if (!mounted.current) return;
              setSessions([]);
              setView(null);
              setDraft('');
              showDialog('Đã xoá', 'Đã xoá toàn bộ hội thoại AI.', undefined, 'success');
            } catch (error) {
              if (mounted.current)
                showDialog(
                  'Không thể xoá',
                  errorText(error, 'Không xoá được hội thoại. Vui lòng thử lại.'),
                  undefined,
                  'warning'
                );
            } finally {
              historyAction.current = null;
              if (mounted.current) {
                setUpdatingHistory(false);
                setClearing(false);
              }
            }
          },
        },
      ]
    );
  }

  async function togglePin(id: string) {
    if (historyAction.current || sendInFlight.current || initializing) return;
    const session = sessions.find((item) => item.id === id);
    if (!session) return;
    historyAction.current = 'pin';
    setUpdatingHistory(true);
    try {
      const updated = await setAiConversationPinned(id, !session.isPinned);
      if (mounted.current) patch(id, (item) => ({ ...item, isPinned: updated.isPinned }));
    } catch (error) {
      if (mounted.current)
        showDialog(
          'Không cập nhật được',
          errorText(error, 'Không cập nhật được cuộc trò chuyện.'),
          undefined,
          'warning'
        );
    } finally {
      historyAction.current = null;
      if (mounted.current) setUpdatingHistory(false);
    }
  }

  /** Web: a topic question only fills the composer of the open chat; it never sends. */
  function selectTopic(prompt: string) {
    if (initializing || historyAction.current) return;
    setView({ id: view?.id ?? null });
    setDraft(prompt.slice(0, 500));
  }

  async function copy(content: string, id: string) {
    try {
      await Clipboard.setStringAsync(content);
      setCopiedId(id);
      setTimeout(() => {
        if (mounted.current) setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      showDialog('Không thể sao chép', 'Không thể sao chép nội dung.', undefined, 'warning');
    }
  }

  const messages = useMemo(() => activeSession?.messages ?? [], [activeSession?.messages]);
  const listingSplit = useMemo(() => splitCardsAndLinks(messages), [messages]);
  const questions = useMemo(() => suggestedQuestions(messages), [messages]);
  const busy = updatingHistory || initializing || loadingId !== null || pendingId !== null;
  const isSending =
    updatingHistory || initializing || (pendingId !== null && pendingId === view?.id);
  const isLoadingHistory = initializing || (loadingId !== null && loadingId === view?.id);
  const customerName =
    [profile?.lastName, profile?.firstName].filter(Boolean).join(' ') || profile?.username || null;

  const statusNotice = notice && (
    <Text
      accessibilityLiveRegion="polite"
      className="bg-muted px-4 py-3 text-sm leading-5 text-foreground">
      {notice}
    </Text>
  );
  if (view) {
    const canSend = !notice && Boolean(draft.trim()) && !isSending && !isLoadingHistory;
    const submit = () => {
      const text = draft.trim();
      if (canSend) void send(view.id, text);
    };
    return (
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          className="flex-1"
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
          <View className="min-h-16 flex-row items-center gap-2 border-b border-border bg-surface px-3 py-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại danh sách"
              onPress={() => setView(null)}
              className="h-11 w-11 items-center justify-center">
              <Icon name="chevron-back" size={26} className="text-foreground" />
            </Pressable>
            <View>
              <AiAvatar size={40} />
              {!notice && (
                <View className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-success" />
              )}
            </View>
            <View className="min-w-0 flex-1">
              <Text numberOfLines={1} className="text-sm font-bold text-foreground">
                HomeSpace Assistant AI
              </Text>
              {!notice && (
                <View className="flex-row items-center gap-1">
                  <View className="h-1.5 w-1.5 rounded-full bg-success" />
                  <Text numberOfLines={1} className="text-[11px] font-medium text-success">
                    Trợ lý Homespace AI
                  </Text>
                </View>
              )}
            </View>
          </View>

          <ScrollView
            ref={streamRef}
            accessibilityLabel="Hội thoại với HomeSpace AI"
            className="flex-1"
            contentContainerClassName="gap-4 px-4 py-5"
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() =>
              messages.length && streamRef.current?.scrollToEnd({ animated: true })
            }>
            {isLoadingHistory ? (
              <View className="items-center py-12">
                <ActivityIndicator className="text-primary" />
                <Text className="mt-3 text-sm text-muted-foreground">
                  Đang tải cuộc trò chuyện...
                </Text>
              </View>
            ) : loadError && view.id && !activeSession?.messagesLoaded ? (
              <View className="items-center py-12">
                <Icon name="cloud-offline-outline" size={36} className="text-subtle" />
                <Text className="mt-3 text-center text-sm text-muted-foreground">{loadError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void loadSession(view.id!)}
                  className="mt-4 rounded-xl bg-brand px-4 py-2.5">
                  <Text className="font-semibold text-on-brand">Thử lại</Text>
                </Pressable>
              </View>
            ) : (
              <>
                {/* Local greeting: not persisted or sent to the model as evidence. */}
                {!notice && (
                  <View className="flex-row gap-3">
                    <AiAvatar />
                    <View className="max-w-[85%] rounded-2xl rounded-tl-sm border border-primary-border bg-surface px-4 py-3">
                      <Text className="text-sm font-semibold text-foreground">
                        {customerName?.trim() ? `Xin chào, ${customerName.trim()}!` : 'Chào bạn!'}{' '}
                        Rất vui được đồng hành cùng bạn tại HomeSpace.
                      </Text>
                      <Text className="mt-2 text-sm text-foreground">
                        Mình có thể giúp bạn tìm nơi ở phù hợp hoặc giải đáp về HomeSpace. Bạn cứ
                        chia sẻ khu vực, ngân sách và những tiện ích bạn mong muốn nhé!
                      </Text>
                    </View>
                  </View>
                )}
                {!notice && messages.length === 0 ? (
                  <View className="gap-2.5 pl-11">
                    {AI_QUICK_TOPICS.map((topic) => (
                      <Pressable
                        key={topic.id}
                        accessibilityRole="button"
                        disabled={isSending}
                        onPress={() => setDraft(topic.prompt.slice(0, 500))}
                        className="rounded-2xl border border-border bg-surface p-3.5 active:bg-primary-soft disabled:opacity-50">
                        <Text className="mb-1 text-xs font-bold text-foreground">
                          {topic.title}
                        </Text>
                        <Text numberOfLines={2} className="text-[11px] text-muted-foreground">
                          {topic.desc}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {messages.map((message) => {
                  const mine = message.sender === 'me';
                  const contractCards = mine ? [] : safeContractCards(message.contractCards);
                  const appointmentCards = mine
                    ? []
                    : safeAppointmentCards(message.appointmentCards);
                  const split = mine ? undefined : listingSplit.get(message.id);
                  const statusNote = mine
                    ? null
                    : aiStatusNote(message.aiStatus, message.dataSources);
                  const sourceNote = mine
                    ? null
                    : aiSourceNote(message.dataSources, message.aiStatus);
                  const wide =
                    !mine &&
                    (Boolean(message.listingIds?.length) ||
                      contractCards.length > 0 ||
                      appointmentCards.length > 0 ||
                      /^\|[^\n]+\|\s*$/m.test(message.content));
                  return (
                    <View
                      key={message.id}
                      className={`flex-row gap-3 ${mine ? 'justify-end' : 'justify-start'}`}>
                      {mine ? null : <AiAvatar />}
                      <View
                        className={
                          mine
                            ? 'max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-4 py-2.5'
                            : `${wide ? 'flex-1' : 'max-w-[85%]'} rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3`
                        }>
                        {mine ? (
                          <Text selectable className="text-sm leading-5 text-on-brand">
                            {message.content}
                          </Text>
                        ) : (
                          <AiMarkdownMessage
                            content={message.content}
                            onOpenListing={onOpenListing}
                          />
                        )}
                        {split?.cards.length ? (
                          <AiListingCards
                            listingIds={split.cards}
                            positions={message.listingPositions}
                            onOpenListing={onOpenListing}
                          />
                        ) : null}
                        {split?.links.length ? (
                          <AiListingLinks
                            listingIds={split.links}
                            positions={message.listingPositions}
                            onOpenListing={onOpenListing}
                          />
                        ) : null}
                        {contractCards.length ? (
                          <AiContractCards cards={contractCards} onOpenPath={onOpenPath} />
                        ) : null}
                        {appointmentCards.length ? (
                          <AiAppointmentCards cards={appointmentCards} onOpenPath={onOpenPath} />
                        ) : null}
                        {statusNote || sourceNote ? (
                          <View className="mt-2 gap-0.5">
                            {statusNote ? (
                              <Text className="text-[11px] text-muted-foreground">
                                {statusNote}
                              </Text>
                            ) : null}
                            {sourceNote ? (
                              <Text className="text-[11px] text-muted-foreground">
                                {sourceNote}
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                        {message.failed && view.id ? (
                          <Pressable
                            accessibilityRole="button"
                            disabled={busy}
                            onPress={() => void loadSession(view.id!)}
                            className="mt-2 min-h-9 flex-row items-center gap-1 self-start rounded-lg border border-primary px-2.5 disabled:opacity-50">
                            <Icon name="refresh-outline" size={14} className="text-primary" />
                            <Text className="text-xs font-medium text-primary">
                              Tải lại hội thoại
                            </Text>
                          </Pressable>
                        ) : null}
                        <View
                          className={`mt-2 flex-row items-center gap-2 pt-1.5 ${mine ? 'justify-end' : 'justify-between border-t border-border'}`}>
                          {mine ? null : (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="Sao chép câu trả lời"
                              onPress={() => void copy(message.content, message.id)}
                              className="min-h-8 flex-row items-center gap-1 rounded px-1.5">
                              <Icon
                                name={copiedId === message.id ? 'checkmark' : 'copy-outline'}
                                size={12}
                                className={
                                  copiedId === message.id ? 'text-success' : 'text-muted-foreground'
                                }
                              />
                              <Text
                                className={`text-[10px] ${copiedId === message.id ? 'text-success' : 'text-muted-foreground'}`}>
                                {copiedId === message.id ? 'Đã chép' : 'Sao chép'}
                              </Text>
                            </Pressable>
                          )}
                          <Text
                            className={`text-[10px] ${mine ? 'text-on-brand-muted' : 'text-muted-foreground'}`}>
                            {message.timestamp}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
                {isSending ? (
                  <View
                    accessibilityLiveRegion="polite"
                    accessibilityLabel="HomeSpace AI đang trả lời"
                    className="flex-row items-center gap-3">
                    <AiAvatar />
                    <View className="flex-row items-center gap-2.5 rounded-2xl rounded-tl-sm border border-border bg-surface px-4 py-3">
                      <Icon name="sparkles" size={14} className="text-primary" />
                      <ActivityIndicator size="small" className="text-primary" />
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </ScrollView>

          {!notice && questions.length > 0 && !isLoadingHistory ? (
            <View
              accessibilityLabel="Câu hỏi gợi ý tiếp theo"
              className="flex-row flex-wrap items-center gap-1.5 border-t border-border bg-muted px-3 py-2">
              <Text className="pl-1 text-[11px] font-medium text-muted-foreground">
                Bạn có thể hỏi tiếp:
              </Text>
              {questions.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  accessibilityLabel={item}
                  disabled={isSending || isLoadingHistory}
                  onPress={() => setDraft(item.slice(0, 500))}
                  className="max-w-full rounded-full border border-border bg-surface px-2.5 py-1.5 active:bg-primary-soft disabled:opacity-50">
                  <Text numberOfLines={1} className="text-xs font-medium text-foreground">
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {statusNotice || (
            <View className="flex-row items-end gap-2 border-t border-border bg-surface px-4 py-3">
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={submit}
                placeholder="Tìm phòng theo tiêu chí hoặc hỏi về HomeSpace..."
                accessibilityLabel="Câu hỏi cho HomeSpace AI"
                multiline
                maxLength={500}
                editable={!isLoadingHistory}
                className="max-h-28 flex-1 rounded-2xl bg-muted px-4 py-3 text-sm text-foreground placeholder:text-subtle"
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gửi câu hỏi"
                onPress={submit}
                disabled={!canSend}
                className={`h-12 w-12 items-center justify-center rounded-full ${canSend ? 'bg-brand' : 'bg-disabled'}`}>
                <Icon
                  name="send"
                  size={19}
                  className={canSend ? 'text-on-brand' : 'text-on-disabled'}
                />
              </Pressable>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  const { pinned, recent } = groupAiSessions(sessions);
  const row = (session: Session) => (
    <Pressable
      key={session.id}
      accessibilityRole="button"
      onPress={() => selectSession(session.id)}
      className="min-h-12 flex-row items-center rounded-xl px-3 py-2 active:bg-muted">
      <Text numberOfLines={1} className="flex-1 pr-2 text-sm font-medium text-foreground">
        {session.title}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={session.isPinned ? 'Bỏ ghim' : 'Ghim đoạn chat'}
        disabled={busy}
        onPress={() => void togglePin(session.id)}
        className="h-10 w-10 items-center justify-center disabled:opacity-40">
        <Icon
          name={session.isPinned ? 'pin' : 'pin-outline'}
          size={16}
          className={session.isPinned ? 'text-primary' : 'text-muted-foreground'}
        />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xóa đoạn chat"
        disabled={busy}
        onPress={() => deleteSession(session.id)}
        className="h-10 w-10 items-center justify-center disabled:opacity-40">
        <Icon name="trash-outline" size={16} className="text-muted-foreground" />
      </Pressable>
    </Pressable>
  );
  const sectionTitle = (title: string) => (
    <Text className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      {title}
    </Text>
  );

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top', 'bottom']}>
      <TabHeader title="Tin nhắn" profile={profile}>
        {switcher}
      </TabHeader>
      <ProfileCompletionBanner />
      {statusNotice}
      <ScrollView className="flex-1" contentContainerClassName="gap-4 px-3 py-3">
        <View>
          <Pressable
            accessibilityRole="button"
            disabled={!!notice || initializing || updatingHistory}
            onPress={() => void newSession()}
            className="min-h-12 flex-row items-center gap-2 rounded-xl border border-border bg-surface px-3 active:bg-primary-soft disabled:opacity-50">
            <Icon name="add" size={18} className="text-primary" />
            <Text className="text-sm font-semibold text-foreground">Đoạn chat mới</Text>
          </Pressable>
          {sessions.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              disabled={busy || clearing}
              onPress={deleteAll}
              className="mt-2 min-h-11 flex-row items-center justify-center gap-1.5 rounded-lg px-2 disabled:opacity-50">
              <Icon name="trash-outline" size={14} className="text-muted-foreground" />
              <Text className="text-xs font-medium text-muted-foreground">
                {clearing ? 'Đang xoá hội thoại…' : 'Xoá tất cả hội thoại'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {initializing ? (
          <View className="items-center py-10">
            <ActivityIndicator className="text-primary" />
            <Text className="mt-3 text-sm text-muted-foreground">Đang tải cuộc trò chuyện...</Text>
          </View>
        ) : initError ? (
          <View className="items-center rounded-3xl border border-border bg-surface px-6 py-10">
            <Icon name="cloud-offline-outline" size={36} className="text-subtle" />
            <Text className="mt-3 text-center text-sm text-muted-foreground">{initError}</Text>
            <Pressable onPress={() => void init()} className="mt-4 rounded-xl bg-brand px-5 py-3">
              <Text className="font-semibold text-on-brand">Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {pinned.length ? (
              <View>
                {sectionTitle('Đã ghim')}
                {pinned.map(row)}
              </View>
            ) : null}
            <View>
              {sectionTitle('Gần đây')}
              {sessions.length === 0 ? (
                <Text className="p-4 text-center text-xs text-muted-foreground">
                  Chưa có lịch sử đoạn chat nào
                </Text>
              ) : (
                recent.map(row)
              )}
            </View>
          </>
        )}

        {!notice && (
          <View className="rounded-2xl border border-border bg-muted p-2">
            <Text className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Gợi ý
            </Text>
            <View className="gap-1">
              {AI_RAG_TOPICS.map((topic) => (
                <Pressable
                  key={topic.id}
                  accessibilityRole="button"
                  accessibilityHint={topic.desc}
                  disabled={busy}
                  onPress={() => setRagTopic(topic)}
                  className="min-h-11 justify-center rounded-lg border border-border bg-surface px-3 py-2 active:bg-primary-soft disabled:opacity-50">
                  <Text numberOfLines={1} className="text-sm font-medium text-foreground">
                    {topic.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </ScrollView>
      <AiRagTopicModal
        topic={notice ? null : ragTopic}
        disabled={busy}
        onPick={selectTopic}
        onClose={() => setRagTopic(null)}
      />
      <BottomTabBar active="messages" onSelect={onSelectTab} />
    </SafeAreaView>
  );
}
