'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Image as ImageIcon,
  Info,
  Loader2,
  LogOut,
  MessageSquarePlus,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  buildWsUrl,
  extractMessageFromWsPayload,
  extractWsError,
} from '@/lib/api';
import {
  formatDaySeparator,
  formatMemberCount,
  formatRoomTimestamp,
  getDayKey,
  getDirectPeer,
  getRoomTitle,
} from '@/lib/format';
import type { ConnectionState, MessageOut, RoomOut, UserOut } from '@/lib/types';
import { Avatar } from './Avatar';
import { ChatMessageItem } from './ChatMessageItem';
import { ImageLightbox } from './ImageLightbox';
import { InfoDrawer } from './InfoDrawer';
import { RoomModal, type RoomModalTab } from './RoomModal';
import { ThemeToggle } from './ThemeToggle';

interface ChatWorkspaceProps {
  token: string;
  currentUser: UserOut;
  onLogout: () => void;
}

type RoomFilter = 'all' | 'direct' | 'group';

const PAGE_SIZE = 50;

function sortMessagesChronologically(list: MessageOut[]): MessageOut[] {
  return [...list].sort((a, b) => {
    const tA = new Date(a.created_at).getTime();
    const tB = new Date(b.created_at).getTime();
    if (tA !== tB) return tA - tB;
    return a.id - b.id;
  });
}

function mergeServerMessages(
  existing: MessageOut[],
  incoming: MessageOut[]
): MessageOut[] {
  const byId = new Map<number, MessageOut>();
  const pendingOrFailed: MessageOut[] = [];

  for (const msg of existing) {
    if (msg._pending || msg._failed) {
      pendingOrFailed.push(msg);
    } else {
      byId.set(msg.id, msg);
    }
  }

  for (const msg of incoming) {
    byId.set(msg.id, msg);
  }

  const confirmed = Array.from(byId.values());

  // Drop optimistic messages that now match a confirmed server message
  const remainingOptimistic = pendingOrFailed.filter((opt) => {
    const optText = (opt.content || '').trim();
    return !confirmed.some(
      (srv) =>
        srv.room_id === opt.room_id &&
        srv.sender_id === opt.sender_id &&
        (srv.content || '').trim() === optText &&
        Math.abs(
          new Date(srv.created_at).getTime() - new Date(opt.created_at).getTime()
        ) < 60_000
    );
  });

  return sortMessagesChronologically([...confirmed, ...remainingOptimistic]);
}

export function ChatWorkspace({
  token,
  currentUser,
  onLogout,
}: ChatWorkspaceProps) {
  const [rooms, setRooms] = useState<RoomOut[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<RoomFilter>('all');
  const [roomSearch, setRoomSearch] = useState('');

  const [activeRoomId, setActiveRoomId] = useState<number | null>(null);
  const [messagesByRoom, setMessagesByRoom] = useState<Record<number, MessageOut[]>>({});
  const [hasMoreByRoom, setHasMoreByRoom] = useState<Record<number, boolean>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [draft, setDraft] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedFilePreview, setSelectedFilePreview] = useState<string | null>(null);
  const [sendingImage, setSendingImage] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [onlineUserIds, setOnlineUserIds] = useState<Set<number>>(new Set());
  const [typingByRoom, setTypingByRoom] = useState<Record<number, string>>({});

  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<RoomModalTab>('direct');
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const [lightbox, setLightbox] = useState<{
    src: string;
    caption?: string | null;
    senderName?: string | null;
  } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const mountedRef = useRef(true);
  const activeRoomIdRef = useRef<number | null>(null);
  const hasConnectedOnceRef = useRef(false);
  const typingTimerRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  const handleUnauthorized = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        onLogout();
        return true;
      }
      return false;
    },
    [onLogout]
  );

  const fetchRooms = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingRooms(true);
        setRoomsError(null);
      }
      try {
        const list = await api.listRooms(token);
        if (!mountedRef.current) return;
        setRooms(list);
      } catch (err) {
        if (!mountedRef.current) return;
        if (handleUnauthorized(err)) return;
        if (!silent) {
          setRoomsError(
            err instanceof ApiError ? err.message : 'دریافت فهرست گفتگوها ناموفق بود.'
          );
        }
      } finally {
        if (mountedRef.current && !silent) setLoadingRooms(false);
      }
    },
    [token, handleUnauthorized]
  );

  const fetchRoomMessages = useCallback(
    async (roomId: number, silent = false) => {
      if (!silent) {
        setLoadingMessages(true);
        setMessagesError(null);
      }
      try {
        const list = await api.getRoomMessages(token, roomId, 0, PAGE_SIZE);
        if (!mountedRef.current) return;
        setMessagesByRoom((prev) => ({
          ...prev,
          [roomId]: mergeServerMessages(prev[roomId] ?? [], list),
        }));
        setHasMoreByRoom((prev) => ({
          ...prev,
          [roomId]: list.length >= PAGE_SIZE,
        }));
      } catch (err) {
        if (!mountedRef.current) return;
        if (handleUnauthorized(err)) return;
        if (!silent) {
          setMessagesError(
            err instanceof ApiError ? err.message : 'دریافت پیام‌ها ناموفق بود.'
          );
        }
      } finally {
        if (mountedRef.current && !silent) setLoadingMessages(false);
      }
    },
    [token, handleUnauthorized]
  );

  const loadOlderMessages = useCallback(async () => {
    if (!activeRoomId || loadingOlder) return;
    const currentList = messagesByRoom[activeRoomId] ?? [];
    const confirmedCount = currentList.filter((m) => !m._pending && !m._failed).length;
    const container = scrollContainerRef.current;
    const prevScrollHeight = container?.scrollHeight ?? 0;

    setLoadingOlder(true);
    try {
      const older = await api.getRoomMessages(
        token,
        activeRoomId,
        confirmedCount,
        PAGE_SIZE
      );
      if (!mountedRef.current) return;
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: mergeServerMessages(prev[activeRoomId] ?? [], older),
      }));
      setHasMoreByRoom((prev) => ({
        ...prev,
        [activeRoomId]: older.length >= PAGE_SIZE,
      }));
      requestAnimationFrame(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      if (!mountedRef.current) return;
      if (handleUnauthorized(err)) return;
      setMessagesError(
        err instanceof ApiError ? err.message : 'بارگذاری پیام‌های قبلی ناموفق بود.'
      );
    } finally {
      if (mountedRef.current) setLoadingOlder(false);
    }
  }, [activeRoomId, loadingOlder, messagesByRoom, token, handleUnauthorized]);

  // Initial rooms fetch
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    queueMicrotask(() => {
      if (!cancelled) {
        void fetchRooms(false);
      }
    });

    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, [fetchRooms]);

  // Fetch messages when active room changes
  useEffect(() => {
    if (!activeRoomId) return;
    let cancelled = false;
    const roomId = activeRoomId;

    queueMicrotask(() => {
      if (cancelled) return;
      setComposerError(null);
      setMessagesError(null);
      const hasLoaded = Object.prototype.hasOwnProperty.call(messagesByRoom, roomId);
      void fetchRoomMessages(roomId, hasLoaded);
    });

    return () => {
      cancelled = true;
    };
    // Intentionally omit messagesByRoom to avoid re-fetching on every incoming message
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRoomId, fetchRoomMessages]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    requestAnimationFrame(() => {
      bottomAnchorRef.current?.scrollIntoView({ behavior, block: 'end' });
    });
  }, []);

  // Scroll to bottom when opening a room
  useEffect(() => {
    if (!activeRoomId || loadingMessages) return;
    scrollToBottom('auto');
  }, [activeRoomId, loadingMessages, scrollToBottom]);

  // Manage WebSocket connection with automatic exponential-backoff reconnect
  useEffect(() => {
    mountedRef.current = true;
    let intentionalClose = false;

    function clearReconnect() {
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    }

    function connect() {
      if (intentionalClose || !mountedRef.current) return;
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      setConnectionState(hasConnectedOnceRef.current ? 'reconnecting' : 'connecting');

      let socket: WebSocket;
      try {
        socket = new WebSocket(buildWsUrl(token));
      } catch {
        setConnectionState('disconnected');
        scheduleReconnect();
        return;
      }

      wsRef.current = socket;

      socket.onopen = () => {
        if (!mountedRef.current || intentionalClose) {
          socket.close();
          return;
        }
        const wasReconnect = hasConnectedOnceRef.current;
        hasConnectedOnceRef.current = true;
        reconnectAttemptRef.current = 0;
        setConnectionState('connected');

        if (wasReconnect) {
          // Reconcile state after reconnect
          fetchRooms(true);
          if (activeRoomIdRef.current) {
            fetchRoomMessages(activeRoomIdRef.current, true);
          }
        }
      };

      socket.onmessage = (event) => {
        if (!mountedRef.current) return;
        let payload: unknown;
        try {
          payload = JSON.parse(event.data);
        } catch {
          return;
        }

        const wsErr = extractWsError(payload);
        if (wsErr) {
          setComposerError(wsErr);
          return;
        }

        if (payload && typeof payload === 'object') {
          const obj = payload as Record<string, unknown>;
          const evtType = typeof obj.type === 'string' ? obj.type : '';

          // Handle real presence events if emitted by backend
          if (Array.isArray(obj.online_users)) {
            const ids = obj.online_users
              .map((v) => (typeof v === 'number' ? v : Number(v)))
              .filter((n) => Number.isFinite(n));
            setOnlineUserIds(new Set(ids));
            return;
          }
          if (evtType === 'user_online' && typeof obj.user_id === 'number') {
            setOnlineUserIds((prev) => new Set(prev).add(obj.user_id as number));
            return;
          }
          if (evtType === 'user_offline' && typeof obj.user_id === 'number') {
            setOnlineUserIds((prev) => {
              const next = new Set(prev);
              next.delete(obj.user_id as number);
              return next;
            });
            return;
          }

          // Handle real typing indicators if emitted by backend
          if (
            (evtType === 'typing' || evtType === 'user_typing') &&
            typeof obj.room_id === 'number' &&
            obj.user_id !== currentUser.id
          ) {
            const rid = obj.room_id;
            const name =
              typeof obj.display_name === 'string'
                ? obj.display_name
                : typeof obj.username === 'string'
                  ? obj.username
                  : 'یک کاربر';
            setTypingByRoom((prev) => ({ ...prev, [rid]: name }));
            if (typingTimerRef.current[rid]) clearTimeout(typingTimerRef.current[rid]);
            typingTimerRef.current[rid] = setTimeout(() => {
              setTypingByRoom((prev) => {
                const next = { ...prev };
                delete next[rid];
                return next;
              });
            }, 3000);
            return;
          }

          // Refresh room list on new room event
          if (evtType === 'room_created' || evtType === 'new_room') {
            fetchRooms(true);
            return;
          }
        }

        const msg = extractMessageFromWsPayload(payload);
        if (msg) {
          setMessagesByRoom((prev) => ({
            ...prev,
            [msg.room_id]: mergeServerMessages(prev[msg.room_id] ?? [], [msg]),
          }));
          // Refresh room list if this message arrived for an unknown room
          setRooms((prev) => {
            if (prev.some((r) => r.id === msg.room_id)) return prev;
            fetchRooms(true);
            return prev;
          });
          if (msg.room_id === activeRoomIdRef.current) {
            const container = scrollContainerRef.current;
            const nearBottom =
              !container ||
              container.scrollHeight - container.scrollTop - container.clientHeight < 180;
            if (nearBottom || msg.sender_id === currentUser.id) {
              scrollToBottom('smooth');
            }
          }
        }
      };

      socket.onerror = () => {
        // onclose will handle reconnection cleanly
      };

      socket.onclose = (event) => {
        wsRef.current = null;
        if (intentionalClose || !mountedRef.current) return;
        // Stop retrying if server explicitly rejected authentication
        if (event.code === 1008 || event.code === 4001 || event.code === 4003) {
          setConnectionState('disconnected');
          return;
        }
        setConnectionState('reconnecting');
        scheduleReconnect();
      };
    }

    function scheduleReconnect() {
      clearReconnect();
      if (intentionalClose || !mountedRef.current) return;
      const attempt = reconnectAttemptRef.current;
      const delay = Math.min(1500 * Math.pow(1.8, attempt), 15_000);
      reconnectAttemptRef.current = attempt + 1;
      reconnectTimerRef.current = setTimeout(connect, delay);
    }

    function handleOnline() {
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        reconnectAttemptRef.current = 0;
        connect();
      }
    }

    connect();
    window.addEventListener('online', handleOnline);

    return () => {
      intentionalClose = true;
      clearReconnect();
      window.removeEventListener('online', handleOnline);
      Object.values(typingTimerRef.current).forEach(clearTimeout);
      typingTimerRef.current = {};
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token, currentUser.id, fetchRooms, fetchRoomMessages, scrollToBottom]);

  // Clean up object URL for selected image preview
  useEffect(() => {
    return () => {
      if (selectedFilePreview) {
        URL.revokeObjectURL(selectedFilePreview);
      }
    };
  }, [selectedFilePreview]);

  function clearSelectedFile() {
    if (selectedFilePreview) URL.revokeObjectURL(selectedFilePreview);
    setSelectedFile(null);
    setSelectedFilePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function attachFile(file: File | null | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setComposerError('لطفاً فقط فایل تصویری انتخاب کنید.');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setComposerError('حجم تصویر نباید بیشتر از ۱۵ مگابایت باشد.');
      return;
    }
    setComposerError(null);
    if (selectedFilePreview) URL.revokeObjectURL(selectedFilePreview);
    setSelectedFile(file);
    setSelectedFilePreview(URL.createObjectURL(file));
    textareaRef.current?.focus();
  }

  function handleRoomSelected(room: RoomOut) {
    setRooms((prev) => {
      const exists = prev.some((r) => r.id === room.id);
      return exists ? prev.map((r) => (r.id === room.id ? room : r)) : [room, ...prev];
    });
    setActiveRoomId(room.id);
  }

  async function handleStartDirectFromDrawer(userId: number) {
    try {
      const room = await api.getOrCreateDirectRoom(token, userId);
      handleRoomSelected(room);
      setInfoDrawerOpen(false);
    } catch (err) {
      if (handleUnauthorized(err)) return;
      setComposerError(
        err instanceof ApiError ? err.message : 'ایجاد گفتگوی مستقیم ناموفق بود.'
      );
    }
  }

  function autoResizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeRoomId) return;
    setComposerError(null);

    const trimmed = draft.trim();

    // Case 1: Sending an image (with optional caption) via REST multipart endpoint
    if (selectedFile) {
      setSendingImage(true);
      try {
        const sentMsg = await api.sendImageMessage(
          token,
          activeRoomId,
          selectedFile,
          trimmed || undefined
        );
        setMessagesByRoom((prev) => ({
          ...prev,
          [activeRoomId]: mergeServerMessages(prev[activeRoomId] ?? [], [sentMsg]),
        }));
        clearSelectedFile();
        setDraft('');
        if (textareaRef.current) textareaRef.current.style.height = 'auto';
        scrollToBottom('smooth');
      } catch (err) {
        if (handleUnauthorized(err)) return;
        setComposerError(
          err instanceof ApiError ? err.message : 'ارسال تصویر ناموفق بود.'
        );
      } finally {
        setSendingImage(false);
      }
      return;
    }

    // Case 2: Sending text message via WebSocket
    if (!trimmed) return;

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setComposerError(
        'اتصال لحظه‌ای برقرار نیست. لطفاً چند لحظه صبر کنید تا دوباره متصل شود.'
      );
      return;
    }

    const clientId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimistic: MessageOut = {
      id: -Date.now(),
      room_id: activeRoomId,
      sender_id: currentUser.id,
      sender_username: currentUser.username,
      sender_display_name: currentUser.display_name,
      message_type: 'text',
      content: trimmed,
      image_url: null,
      created_at: new Date().toISOString(),
      _pending: true,
      _clientId: clientId,
    };

    setMessagesByRoom((prev) => ({
      ...prev,
      [activeRoomId]: [...(prev[activeRoomId] ?? []), optimistic],
    }));
    setDraft('');
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
    scrollToBottom('smooth');

    try {
      ws.send(
        JSON.stringify({
          type: 'message',
          room_id: activeRoomId,
          content: trimmed,
        })
      );
    } catch {
      setMessagesByRoom((prev) => ({
        ...prev,
        [activeRoomId]: (prev[activeRoomId] ?? []).map((m) =>
          m._clientId === clientId ? { ...m, _pending: false, _failed: true } : m
        ),
      }));
      setComposerError('ارسال پیام از طریق اتصال لحظه‌ای ناموفق بود.');
    }
  }

  function handleComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          e.preventDefault();
          attachFile(file);
          return;
        }
      }
    }
  }

  function handleMessagesScroll() {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 240);
  }

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? null,
    [rooms, activeRoomId]
  );

  const activeMessages = useMemo(
    () => (activeRoomId ? messagesByRoom[activeRoomId] ?? [] : []),
    [activeRoomId, messagesByRoom]
  );

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms
      .filter((room) => {
        if (roomFilter === 'direct' && !room.is_direct) return false;
        if (roomFilter === 'group' && room.is_direct) return false;
        if (!q) return true;
        const title = getRoomTitle(room, currentUser.id).toLowerCase();
        const peer = getDirectPeer(room, currentUser.id);
        return (
          title.includes(q) ||
          (peer?.username?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        const lastA = (messagesByRoom[a.id] ?? []).slice(-1)[0]?.created_at || a.created_at;
        const lastB = (messagesByRoom[b.id] ?? []).slice(-1)[0]?.created_at || b.created_at;
        return new Date(lastB).getTime() - new Date(lastA).getTime();
      });
  }, [rooms, roomFilter, roomSearch, currentUser.id, messagesByRoom]);

  const activeTitle = activeRoom ? getRoomTitle(activeRoom, currentUser.id) : '';
  const activePeer = activeRoom ? getDirectPeer(activeRoom, currentUser.id) : null;
  const activeTyping = activeRoomId ? typingByRoom[activeRoomId] : undefined;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--canvas)] text-[var(--ink)]">
      {/* Right Sidebar (RTL Start): Conversations List */}
      <aside
        className={`flex h-full w-full flex-col border-l border-[var(--border)] bg-[var(--surface)] lg:w-[340px] lg:shrink-0 ${
          activeRoom ? 'hidden lg:flex' : 'flex'
        }`}
        aria-label="فهرست گفتگوها"
      >
        {/* Top bar — single row, clean brand + actions */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] px-5">
          <span className="text-xl font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0">
            پیک
          </span>
          <div className="flex items-center gap-1 shrink-0">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                setRoomModalTab('direct');
                setRoomModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 text-xs font-semibold text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>گفتگوی جدید</span>
            </button>
          </div>
        </header>

        {/* Search + segmented filter */}
        <div className="space-y-3 border-b border-[var(--border)] px-4 py-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="text"
              value={roomSearch}
              onChange={(e) => setRoomSearch(e.target.value)}
              placeholder="جستجو در گفتگوها..."
              className="h-10 w-full rounded-xl bg-[var(--surface-subtle)] pl-3.5 pr-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)]/75 focus:bg-[var(--canvas)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30"
            />
          </div>

          <div
            className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--surface-subtle)] p-1"
            role="tablist"
            aria-label="فیلتر گفتگوها"
          >
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'direct', label: 'مستقیم' },
                { id: 'group', label: 'گروه‌ها' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={roomFilter === item.id}
                onClick={() => setRoomFilter(item.id)}
                className={`h-8 rounded-lg text-xs font-medium transition-all duration-150 whitespace-nowrap ${
                  roomFilter === item.id
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Rooms list */}
        <div className="quiet-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
          {loadingRooms ? (
            <div className="space-y-1 p-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3 rounded-xl px-2.5 py-3">
                  <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[var(--surface-subtle)]" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-[var(--surface-subtle)]" />
                      <div className="h-2.5 w-10 animate-pulse rounded bg-[var(--surface-subtle)]" />
                    </div>
                    <div className="h-2.5 w-40 animate-pulse rounded bg-[var(--surface-subtle)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : roomsError ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
              <p className="mt-3 text-sm font-medium text-[var(--ink)]">{roomsError}</p>
              <button
                type="button"
                onClick={() => fetchRooms(false)}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--border)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>تلاش مجدد</span>
              </button>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <p className="text-sm font-semibold text-[var(--ink)]">
                {rooms.length === 0 ? 'هنوز گفتگویی ندارید' : 'گفتگویی یافت نشد'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
                {rooms.length === 0
                  ? 'اولین گفتگوی مستقیم یا گروهی خود را شروع کنید.'
                  : 'فیلتر یا عبارت جستجو را تغییر دهید.'}
              </p>
              {rooms.length === 0 && (
                <div className="mt-5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRoomModalTab('direct');
                      setRoomModalOpen(true);
                    }}
                    className="h-9 rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap"
                  >
                    گفتگوی مستقیم
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRoomModalTab('group');
                      setRoomModalOpen(true);
                    }}
                    className="h-9 rounded-xl bg-[var(--surface-subtle)] px-4 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--border)] whitespace-nowrap"
                  >
                    ساخت گروه
                  </button>
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {filteredRooms.map((room) => {
                const isSelected = room.id === activeRoomId;
                const title = getRoomTitle(room, currentUser.id);
                const peer = getDirectPeer(room, currentUser.id);
                const roomMsgs = messagesByRoom[room.id] ?? [];
                const lastMsg = roomMsgs[roomMsgs.length - 1];
                const lastTime = lastMsg ? lastMsg.created_at : room.created_at;

                let subtitle = '';
                if (lastMsg) {
                  subtitle = lastMsg.image_url
                    ? lastMsg.content?.trim() || 'تصویر'
                    : lastMsg.content || '';
                } else if (room.is_direct && peer) {
                  subtitle = `@${peer.username}`;
                } else {
                  subtitle = formatMemberCount(room.members.length);
                }

                return (
                  <li key={room.id}>
                    <button
                      type="button"
                      onClick={() => setActiveRoomId(room.id)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-right transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                        isSelected
                          ? 'bg-[var(--surface-active)]'
                          : 'hover:bg-[var(--surface-subtle)]/80'
                      }`}
                    >
                      <Avatar
                        name={title}
                        seed={room.is_direct && peer ? peer.id : room.id}
                        isGroup={!room.is_direct}
                        isOnline={
                          room.is_direct && peer ? onlineUserIds.has(peer.id) : false
                        }
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className={`truncate text-sm ${
                              isSelected
                                ? 'font-bold text-[var(--ink)]'
                                : 'font-semibold text-[var(--ink)]'
                            }`}
                          >
                            {title}
                          </span>
                          <span className="shrink-0 text-[11px] text-[var(--ink-muted)] tabular-nums">
                            {formatRoomTimestamp(lastTime)}
                          </span>
                        </div>
                        <p
                          dir={!lastMsg && room.is_direct ? 'ltr' : 'auto'}
                          className={`mt-0.5 truncate text-xs text-[var(--ink-muted)] ${
                            !lastMsg && room.is_direct ? 'text-right font-mono' : ''
                          }`}
                        >
                          {subtitle}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Account footer */}
        <footer className="flex h-16 shrink-0 items-center justify-between gap-3 border-t border-[var(--border)] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar
              name={currentUser.display_name || currentUser.username}
              seed={currentUser.id}
              size="sm"
              isOnline={connectionState === 'connected'}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--ink)]">
                {currentUser.display_name}
              </p>
              <p
                dir="ltr"
                className="truncate text-right font-mono text-[11px] text-[var(--ink-muted)]"
              >
                @{currentUser.username}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            title="خروج از حساب"
            aria-label="خروج از حساب"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>
        </footer>
      </aside>

      {/* Main Chat Viewport */}
      <main
        className={`relative flex h-full min-w-0 flex-1 flex-col ${
          activeRoom ? 'flex' : 'hidden lg:flex'
        }`}
        onDragOver={(e) => {
          if (!activeRoom) return;
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDraggingFile(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFile(false);
          if (!activeRoom) return;
          const file = e.dataTransfer.files?.[0];
          if (file) attachFile(file);
        }}
      >
        {!activeRoom ? (
          <div className="chat-canvas-pattern flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="max-w-sm">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface)] text-[var(--accent)] border border-[var(--border)]">
                <MessageSquarePlus className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-bold text-[var(--ink)]">
                خوش آمدید، {currentUser.display_name}
              </h1>
              <p className="mt-2.5 text-sm leading-[1.8] text-[var(--ink-muted)]">
                یک گفتگو را از فهرست سمت راست انتخاب کنید یا یک گفتگوی مستقیم یا گروه جدید بسازید.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRoomModalTab('direct');
                    setRoomModalOpen(true);
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-[var(--accent-ink)] transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>گفتگوی مستقیم</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRoomModalTab('group');
                    setRoomModalOpen(true);
                  }}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 text-sm font-medium text-[var(--ink)] transition-colors hover:bg-[var(--surface-subtle)] whitespace-nowrap"
                >
                  <Users className="h-4 w-4" />
                  <span>ساخت گروه</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Room header */}
            <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border)] bg-[var(--surface)] px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoomId(null);
                    setInfoDrawerOpen(false);
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] lg:hidden"
                  aria-label="بازگشت به فهرست گفتگوها"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoDrawerOpen((prev) => !prev)}
                  className="flex min-w-0 items-center gap-3 text-right transition-opacity hover:opacity-85"
                >
                  <Avatar
                    name={activeTitle}
                    seed={activeRoom.is_direct && activePeer ? activePeer.id : activeRoom.id}
                    isGroup={!activeRoom.is_direct}
                    isOnline={
                      activeRoom.is_direct && activePeer
                        ? onlineUserIds.has(activePeer.id)
                        : false
                    }
                    size="md"
                  />
                  <div className="min-w-0">
                    <h2 className="truncate text-[15px] font-bold text-[var(--ink)]">
                      {activeTitle}
                    </h2>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {activeTyping ? (
                        <span className="text-[var(--accent)]">
                          {activeTyping} در حال نوشتن...
                        </span>
                      ) : activeRoom.is_direct && activePeer ? (
                        <span dir="ltr" className="font-mono">
                          @{activePeer.username}
                        </span>
                      ) : (
                        <span className="tabular-nums">
                          {formatMemberCount(activeRoom.members.length)}
                        </span>
                      )}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => fetchRoomMessages(activeRoom.id, false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                  title="به‌روزرسانی پیام‌ها"
                  aria-label="به‌روزرسانی پیام‌ها"
                >
                  <RefreshCw className={`h-[17px] w-[17px] ${loadingMessages ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoDrawerOpen((prev) => !prev)}
                  className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                    infoDrawerOpen
                      ? 'bg-[var(--surface-active)] text-[var(--accent)]'
                      : 'text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]'
                  }`}
                  title="اطلاعات گفتگو"
                  aria-label="اطلاعات گفتگو"
                >
                  <Info className="h-[18px] w-[18px]" />
                </button>
              </div>
            </header>

            {/* Reconnection banner — only rendered when connection is genuinely degraded */}
            {(connectionState === 'reconnecting' || connectionState === 'disconnected') && (
              <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {connectionState === 'reconnecting'
                    ? 'در حال برقراری مجدد اتصال لحظه‌ای...'
                    : 'اتصال لحظه‌ای قطع شد. پیام‌های تصویری همچنان قابل ارسال هستند.'}
                </span>
              </div>
            )}

            {/* Drag-and-drop overlay */}
            {isDraggingFile && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[var(--surface)]/85 backdrop-blur-xs">
                <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface-active)] px-10 py-8 text-[var(--accent)]">
                  <ImageIcon className="h-8 w-8" />
                  <p className="text-sm font-semibold">تصویر را برای ارسال اینجا رها کنید</p>
                </div>
              </div>
            )}

            {/* Messages scroll area */}
            <div
              ref={scrollContainerRef}
              onScroll={handleMessagesScroll}
              className="chat-canvas-pattern quiet-scroll relative min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8"
            >
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
                {hasMoreByRoom[activeRoom.id] && (
                  <div className="mb-3 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingOlder}
                      onClick={loadOlderMessages}
                      className="inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)] disabled:opacity-60"
                    >
                      {loadingOlder && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>بارگذاری پیام‌های قدیمی‌تر</span>
                    </button>
                  </div>
                )}

                {loadingMessages && activeMessages.length === 0 ? (
                  <div className="space-y-4 py-6">
                    <div className="flex justify-start">
                      <div className="h-12 w-52 animate-pulse rounded-2xl bg-[var(--surface)]" />
                    </div>
                    <div className="flex justify-end">
                      <div className="h-16 w-64 animate-pulse rounded-2xl bg-[var(--surface-subtle)]" />
                    </div>
                    <div className="flex justify-start">
                      <div className="h-10 w-40 animate-pulse rounded-2xl bg-[var(--surface)]" />
                    </div>
                  </div>
                ) : messagesError && activeMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-20 text-center">
                    <AlertCircle className="h-6 w-6 text-red-600 dark:text-red-400" />
                    <p className="mt-3 text-sm font-medium text-[var(--ink)]">
                      {messagesError}
                    </p>
                    <button
                      type="button"
                      onClick={() => fetchRoomMessages(activeRoom.id, false)}
                      className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-subtle)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>تلاش مجدد</span>
                    </button>
                  </div>
                ) : activeMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-24 text-center">
                    <p className="text-sm font-semibold text-[var(--ink)]">
                      هنوز پیامی در این گفتگو ثبت نشده است
                    </p>
                    <p className="mt-1.5 text-xs text-[var(--ink-muted)]">
                      اولین پیام متنی یا تصویر خود را ارسال کنید.
                    </p>
                  </div>
                ) : (
                  activeMessages.map((msg, idx) => {
                    const prev = idx > 0 ? activeMessages[idx - 1] : null;
                    const dayKey = getDayKey(msg.created_at);
                    const showDaySeparator = !prev || getDayKey(prev.created_at) !== dayKey;
                    const isOwn = msg.sender_id === currentUser.id;
                    const showSenderHeader =
                      !isOwn &&
                      (!prev ||
                        showDaySeparator ||
                        prev.sender_id !== msg.sender_id);

                    return (
                      <div key={msg._clientId || msg.id} className="space-y-2">
                        {showDaySeparator && (
                          <div className="my-4 flex items-center justify-center gap-3">
                            <span className="h-px flex-1 bg-[var(--border)]" />
                            <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                              {formatDaySeparator(msg.created_at)}
                            </span>
                            <span className="h-px flex-1 bg-[var(--border)]" />
                          </div>
                        )}
                        <ChatMessageItem
                          message={msg}
                          isOwn={isOwn}
                          isGroup={!activeRoom.is_direct}
                          showSenderHeader={showSenderHeader}
                          onPreviewImage={(src, caption, senderName) =>
                            setLightbox({ src, caption, senderName })
                          }
                        />
                      </div>
                    );
                  })
                )}
                <div ref={bottomAnchorRef} />
              </div>

              {showScrollBottom && (
                <button
                  type="button"
                  onClick={() => scrollToBottom('smooth')}
                  className="fixed bottom-24 left-6 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] shadow-md transition-colors hover:bg-[var(--surface-subtle)] lg:left-8"
                  aria-label="رفتن به آخرین پیام"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Composer */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3 sm:px-6">
              <div className="mx-auto w-full max-w-3xl">
                {composerError && (
                  <div
                    role="alert"
                    className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{composerError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setComposerError(null)}
                      className="shrink-0 p-1 hover:opacity-75"
                      aria-label="بستن خطا"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {selectedFile && selectedFilePreview && (
                  <div className="mb-2.5 flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--canvas)] p-2">
                    <img
                      src={selectedFilePreview}
                      alt="پیش‌نمایش تصویر انتخاب‌شده"
                      className="h-14 w-14 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--ink)]">
                        {selectedFile.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--ink-muted)] tabular-nums">
                        {(selectedFile.size / 1024).toFixed(0)} کیلوبایت · می‌توانید توضیح اضافه کنید
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={clearSelectedFile}
                      disabled={sendingImage}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]"
                      aria-label="حذف تصویر"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSend} className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => attachFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={sendingImage}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)] disabled:opacity-50"
                    title="پیوست تصویر"
                    aria-label="پیوست تصویر"
                  >
                    <Paperclip className="h-5 w-5" />
                  </button>

                  <div className="min-w-0 flex-1 rounded-2xl border border-[var(--border)] bg-[var(--canvas)] transition-colors focus-within:border-[var(--accent)] focus-within:bg-[var(--surface)] focus-within:ring-2 focus-within:ring-[var(--accent)]/15">
                    <textarea
                      ref={textareaRef}
                      rows={1}
                      dir="auto"
                      value={draft}
                      onChange={(e) => {
                        setDraft(e.target.value);
                        autoResizeTextarea();
                      }}
                      onKeyDown={handleComposerKeyDown}
                      onPaste={handlePaste}
                      placeholder={
                        selectedFile
                          ? 'توضیح تصویر (اختیاری)...'
                          : 'پیام خود را بنویسید...'
                      }
                      disabled={sendingImage}
                      className="quiet-scroll block max-h-[136px] w-full resize-none bg-transparent px-4 py-2.5 text-[14.5px] leading-relaxed text-[var(--ink)] placeholder:text-right placeholder:text-[var(--ink-muted)]/75 focus:outline-none disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sendingImage || (!draft.trim() && !selectedFile)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] transition-colors duration-150 hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                    title="ارسال"
                    aria-label="ارسال پیام"
                  >
                    {sendingImage ? (
                      <Loader2 className="h-[18px] w-[18px] animate-spin" />
                    ) : (
                      <Send className="h-[18px] w-[18px] -scale-x-100" />
                    )}
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Collapsible room info drawer */}
      <InfoDrawer
        open={infoDrawerOpen}
        room={activeRoom}
        messages={activeMessages}
        currentUser={currentUser}
        onlineUserIds={onlineUserIds}
        onClose={() => setInfoDrawerOpen(false)}
        onStartDirect={handleStartDirectFromDrawer}
        onPreviewImage={(src, caption, senderName) =>
          setLightbox({ src, caption, senderName })
        }
      />

      {/* New direct chat / group room modal */}
      <RoomModal
        open={roomModalOpen}
        initialTab={roomModalTab}
        token={token}
        currentUser={currentUser}
        onlineUserIds={onlineUserIds}
        onClose={() => setRoomModalOpen(false)}
        onRoomSelected={handleRoomSelected}
      />

      {/* Full-screen image preview */}
      <ImageLightbox
        src={lightbox?.src ?? null}
        caption={lightbox?.caption}
        senderName={lightbox?.senderName}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
}
