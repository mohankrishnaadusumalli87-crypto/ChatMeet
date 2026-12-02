import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  AppRoute,
  ChatMessage,
  Gender,
  GuestProfile,
  Language,
  MatchInfo,
  QueueStatus,
  ThemeMode,
} from '../types/chat';

interface AppContextValue {
  route: AppRoute;
  navigate: (path: AppRoute) => void;
  lang: Language;
  setLang: (lang: Language) => void;
  theme: ThemeMode;
  toggleTheme: () => void;
  guest: GuestProfile | null;
  loadingGuest: boolean;
  refreshGuest: () => Promise<GuestProfile | null>;
  saveProfile: (input: {
    gender: Gender;
    ageConfirmed: boolean;
    nickname: string;
    interests: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteMyData: () => Promise<void>;
  socket: Socket | null;
  socketConnected: boolean;
  queueStatus: QueueStatus | null;
  inQueue: boolean;
  activeMatch: MatchInfo | null;
  messages: ChatMessage[];
  partnerTyping: boolean;
  chatEndedReason: string | null;
  chatWarning: string | null;
  bannedReason: string | null;
  clearChatWarning: () => void;
  joinQueue: () => void;
  leaveQueue: () => void;
  retryQueue: () => void;
  sendMessage: (text: string) => void;
  sendTyping: (isTyping: boolean) => void;
  endChat: () => void;
  resetMatchState: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const VALID_ROUTES: AppRoute[] = [
  '/',
  '/setup',
  '/queue',
  '/chat',
  '/safety',
  '/privacy',
  '/terms',
  '/contact',
  '/admin/login',
  '/admin',
];

function parseRoute(pathname: string): AppRoute {
  if (VALID_ROUTES.includes(pathname as AppRoute)) {
    return pathname as AppRoute;
  }
  return '/';
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('cm_lang');
    return saved === 'te' ? 'te' : 'en';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('cm_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [guest, setGuest] = useState<GuestProfile | null>(null);
  const [loadingGuest, setLoadingGuest] = useState(true);
  const guestTokenRef = useRef<string | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [inQueue, setInQueue] = useState(false);
  const [queueStatus, setQueueStatus] = useState<QueueStatus | null>(null);
  const [activeMatch, setActiveMatch] = useState<MatchInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [chatEndedReason, setChatEndedReason] = useState<string | null>(null);
  const [chatWarning, setChatWarning] = useState<string | null>(null);
  const [bannedReason, setBannedReason] = useState<string | null>(null);
  const partnerTypingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingEmitRef = useRef<number>(0);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('cm_theme', theme);
  }, [theme]);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    localStorage.setItem('cm_lang', nextLang);
    document.documentElement.lang = nextLang;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const navigate = useCallback((path: AppRoute) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const connectSocket = useCallback((token: string | null) => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    const socket = io({
      path: '/socket.io/',
      withCredentials: true,
      auth: token ? { guestToken: token } : undefined,
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
      setPartnerTyping(false);
    });

    socket.on('queue:joined', (data: QueueStatus) => {
      setInQueue(true);
      setQueueStatus(data);
      setChatEndedReason(null);
      setChatWarning(null);
    });

    socket.on('queue:status', (data: QueueStatus) => {
      setQueueStatus(data);
    });

    socket.on('queue:left', () => {
      setInQueue(false);
      setQueueStatus(null);
    });

    socket.on('queue:error', (payload: { message: string }) => {
      setInQueue(false);
      setChatWarning(payload.message);
    });

    socket.on('match:found', (match: MatchInfo) => {
      setInQueue(false);
      setQueueStatus(null);
      setActiveMatch(match);
      setMessages([]);
      setPartnerTyping(false);
      setChatEndedReason(null);
      setChatWarning(null);
      navigate('/chat');
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      if (!msg.fromSelf) {
        setPartnerTyping(false);
        if (partnerTypingTimeoutRef.current) {
          clearTimeout(partnerTypingTimeoutRef.current);
          partnerTypingTimeoutRef.current = null;
        }
      }
      setMessages((prev) => {
        // Idempotent guard against duplicate delivery
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    });

    socket.on('chat:partner_typing', (payload: { isTyping: boolean }) => {
      const active = Boolean(payload?.isTyping);
      setPartnerTyping(active);
      if (partnerTypingTimeoutRef.current) {
        clearTimeout(partnerTypingTimeoutRef.current);
        partnerTypingTimeoutRef.current = null;
      }
      if (active) {
        partnerTypingTimeoutRef.current = setTimeout(() => {
          setPartnerTyping(false);
          partnerTypingTimeoutRef.current = null;
        }, 3500);
      }
    });

    socket.on('chat:warning', (payload: { message: string }) => {
      setChatWarning(payload.message);
    });

    socket.on('chat:ended', (payload: { sessionId: number; reason: string }) => {
      setPartnerTyping(false);
      if (partnerTypingTimeoutRef.current) {
        clearTimeout(partnerTypingTimeoutRef.current);
        partnerTypingTimeoutRef.current = null;
      }
      setChatEndedReason(payload.reason);
    });

    socket.on('account:banned', (payload: { reason: string }) => {
      setInQueue(false);
      setActiveMatch(null);
      setBannedReason(payload.reason || 'Your session has been suspended.');
    });

    socketRef.current = socket;
    setSocketInstance(socket);
  }, [navigate]);

  const refreshGuest = useCallback(async (): Promise<GuestProfile | null> => {
    setLoadingGuest(true);
    try {
      const headers: Record<string, string> = {};
      if (guestTokenRef.current) {
        headers['x-guest-token'] = guestTokenRef.current;
      }
      const res = await fetch('/api/guest/me', {
        credentials: 'include',
        headers,
      });
      if (!res.ok) return null;
      const data = (await res.json()) as GuestProfile;
      if (data.sessionToken) {
        guestTokenRef.current = data.sessionToken;
      }
      setGuest(data);
      if (data.isBanned) {
        setBannedReason('Your session is currently suspended due to safety violations.');
      } else {
        setBannedReason(null);
      }
      if (!socketRef.current && data.sessionToken) {
        connectSocket(data.sessionToken);
      }
      return data;
    } catch {
      return null;
    } finally {
      setLoadingGuest(false);
    }
  }, [connectSocket]);

  useEffect(() => {
    void refreshGuest();
    return () => {
      if (partnerTypingTimeoutRef.current) {
        clearTimeout(partnerTypingTimeoutRef.current);
      }
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketInstance(null);
    };
  }, [refreshGuest]);

  const saveProfile = useCallback(
    async (input: {
      gender: Gender;
      ageConfirmed: boolean;
      nickname: string;
      interests: string;
    }) => {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Requested-With': 'ChatMatch',
        };
        if (guestTokenRef.current) {
          headers['x-guest-token'] = guestTokenRef.current;
        }
        const res = await fetch('/api/guest/profile', {
          method: 'POST',
          credentials: 'include',
          headers,
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) {
          return { ok: false, error: data.error || 'Could not save preferences' };
        }
        if (data.sessionToken) {
          guestTokenRef.current = data.sessionToken;
        }
        setGuest(data);
        if (!socketRef.current || !socketRef.current.connected) {
          connectSocket(guestTokenRef.current);
        }
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error while saving profile' };
      }
    },
    [connectSocket]
  );

  const deleteMyData = useCallback(async () => {
    try {
      const headers: Record<string, string> = {
        'X-Requested-With': 'ChatMatch',
      };
      if (guestTokenRef.current) {
        headers['x-guest-token'] = guestTokenRef.current;
      }
      await fetch('/api/guest/me', {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
    } finally {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketInstance(null);
      guestTokenRef.current = null;
      localStorage.removeItem('cm_setup_draft');
      setActiveMatch(null);
      setMessages([]);
      setInQueue(false);
      setQueueStatus(null);
      setChatEndedReason(null);
      await refreshGuest();
      navigate('/');
    }
  }, [navigate, refreshGuest]);

  const joinQueue = useCallback(() => {
    setChatWarning(null);
    setChatEndedReason(null);
    setActiveMatch(null);
    setMessages([]);
    if (!socketRef.current || !socketRef.current.connected) {
      connectSocket(guestTokenRef.current);
      setTimeout(() => {
        socketRef.current?.emit('queue:join');
      }, 250);
    } else {
      socketRef.current.emit('queue:join');
    }
  }, [connectSocket]);

  const leaveQueue = useCallback(() => {
    socketRef.current?.emit('queue:leave');
    setInQueue(false);
    setQueueStatus(null);
  }, []);

  const retryQueue = useCallback(() => {
    if (!socketRef.current || !socketRef.current.connected) {
      connectSocket(guestTokenRef.current);
      setTimeout(() => {
        socketRef.current?.emit('queue:join');
      }, 250);
    } else {
      socketRef.current.emit('queue:retry');
      if (!inQueue) {
        socketRef.current.emit('queue:join');
      }
    }
  }, [connectSocket, inQueue]);

  const sendMessage = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setChatWarning(null);
    lastTypingEmitRef.current = 0;
    socketRef.current?.emit('chat:message', {
      text: trimmed,
      clientMsgId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    });
  }, []);

  const sendTyping = useCallback((isTyping: boolean) => {
    if (!socketRef.current) return;
    if (isTyping) {
      const now = Date.now();
      if (now - lastTypingEmitRef.current < 900) return;
      lastTypingEmitRef.current = now;
      socketRef.current.emit('chat:typing', { isTyping: true });
    } else {
      lastTypingEmitRef.current = 0;
      socketRef.current.emit('chat:typing', { isTyping: false });
    }
  }, []);

  const endChat = useCallback(() => {
    socketRef.current?.emit('chat:end');
  }, []);

  const resetMatchState = useCallback(() => {
    setActiveMatch(null);
    setMessages([]);
    setChatEndedReason(null);
    setPartnerTyping(false);
  }, []);

  const clearChatWarning = useCallback(() => setChatWarning(null), []);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        lang,
        setLang,
        theme,
        toggleTheme,
        guest,
        loadingGuest,
        refreshGuest,
        saveProfile,
        deleteMyData,
        socket: socketInstance,
        socketConnected,
        queueStatus,
        inQueue,
        activeMatch,
        messages,
        partnerTyping,
        chatEndedReason,
        chatWarning,
        bannedReason,
        clearChatWarning,
        joinQueue,
        leaveQueue,
        retryQueue,
        sendMessage,
        sendTyping,
        endChat,
        resetMatchState,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
