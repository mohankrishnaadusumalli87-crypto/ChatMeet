import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Flag,
  Heart,
  LogOut,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { ReportModal } from '../components/ReportModal';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';

export function ChatPage() {
  const {
    lang,
    guest,
    activeMatch,
    messages,
    partnerTyping,
    chatEndedReason,
    chatWarning,
    clearChatWarning,
    socket,
    socketConnected,
    sendMessage,
    sendTyping,
    endChat,
    joinQueue,
    resetMatchState,
    navigate,
  } = useApp();

  const t = getCopy(lang);
  const [draft, setDraft] = useState('');
  const [isStrangerTyping, setIsStrangerTyping] = useState(partnerTyping);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const strangerTypingClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setIsStrangerTyping(partnerTyping);
  }, [partnerTyping]);

  // Direct Socket.IO listener for matched user's typing status in ChatPage
  useEffect(() => {
    if (!socket || !activeMatch) return;

    const clearTimer = () => {
      if (strangerTypingClearRef.current) {
        clearTimeout(strangerTypingClearRef.current);
        strangerTypingClearRef.current = null;
      }
    };

    const handlePartnerTyping = (payload: { sessionId?: number; isTyping: boolean }) => {
      if (payload.sessionId !== undefined && payload.sessionId !== activeMatch.sessionId) {
        return;
      }
      const typing = Boolean(payload?.isTyping);
      setIsStrangerTyping(typing);
      clearTimer();
      if (typing) {
        strangerTypingClearRef.current = setTimeout(() => {
          setIsStrangerTyping(false);
        }, 3500);
      }
    };

    const handleIncomingMessage = (msg: { fromSelf?: boolean }) => {
      if (!msg.fromSelf) {
        clearTimer();
        setIsStrangerTyping(false);
      }
    };

    const handleSessionEnd = () => {
      clearTimer();
      setIsStrangerTyping(false);
    };

    socket.on('chat:partner_typing', handlePartnerTyping);
    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:ended', handleSessionEnd);

    return () => {
      clearTimer();
      socket.off('chat:partner_typing', handlePartnerTyping);
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:ended', handleSessionEnd);
    };
  }, [socket, activeMatch]);

  useEffect(() => {
    if (!activeMatch) {
      navigate('/setup');
    }
  }, [activeMatch, navigate]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStrangerTyping, chatEndedReason]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (strangerTypingClearRef.current) clearTimeout(strangerTypingClearRef.current);
    };
  }, []);

  if (!activeMatch) return null;

  const isEnded = Boolean(chatEndedReason);

  const handleInputChange = (value: string) => {
    setDraft(value);
    if (isEnded) return;
    const hasText = value.trim().length > 0;
    sendTyping(hasText);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (hasText) {
      typingTimeoutRef.current = setTimeout(() => {
        sendTyping(false);
      }, 1500);
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEnded || !draft.trim()) return;
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    sendMessage(draft);
    setDraft('');
    sendTyping(false);
  };

  const handleNextMatch = () => {
    if (!isEnded) {
      endChat();
    }
    resetMatchState();
    joinQueue();
    navigate('/queue');
  };

  const handleBlockConfirm = async () => {
    setBlocking(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ChatMatch',
      };
      if (guest?.sessionToken) {
        headers['x-guest-token'] = guest.sessionToken;
      }
      await fetch('/api/chat/block', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ sessionId: activeMatch.sessionId }),
      });
    } finally {
      setBlocking(false);
      setBlockConfirmOpen(false);
    }
  };

  const endedText =
    chatEndedReason === 'self_ended'
      ? t.chat.endedSelf
      : chatEndedReason === 'partner_disconnected'
      ? t.chat.endedPartnerDisconnected
      : chatEndedReason === 'admin_terminated'
      ? t.chat.endedAdmin
      : t.chat.endedPartnerLeft;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 flex flex-col h-[calc(100vh-112px)] min-h-[540px]">
      {/* Safety Reminder Banner */}
      <div className="mb-3 rounded-xl border border-amber-300/90 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/35 px-4 py-2.5 flex items-center gap-2.5 text-xs font-medium text-amber-950 dark:text-amber-200 shrink-0">
        <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
        <span>{t.safetyBanner}</span>
      </div>

      {/* Chat Room Container */}
      <div className="flex-1 flex flex-col rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] overflow-hidden">
        {/* Partner Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-[#F2E0E0] dark:border-[#2E1E28] flex flex-wrap items-center justify-between gap-3 bg-[#FFF8F8] dark:bg-[#21151D]">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-rose-100 dark:bg-rose-950/70 flex items-center justify-center shrink-0">
              <Heart className="w-4 h-4 text-rose-600 dark:text-rose-400 fill-current" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-semibold text-[#1E1216] dark:text-white truncate">
                  {activeMatch.partnerNickname}
                </span>
                <span aria-hidden="true" className="text-[#B79DA5]">·</span>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5C454D] dark:text-[#CDBAC2]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isEnded
                        ? 'bg-slate-400'
                        : socketConnected
                        ? 'bg-emerald-600'
                        : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>
                    {isEnded
                      ? t.chat.ended
                      : socketConnected
                      ? t.chat.connected
                      : t.chat.reconnecting}
                  </span>
                </span>
              </div>
              {activeMatch.partnerInterests && (
                <p className="mt-0.5 text-xs text-[#7A616A] dark:text-[#A9929B] truncate">
                  {t.chat.interestsPrefix} {activeMatch.partnerInterests}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer whitespace-nowrap"
            >
              <Flag className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>{t.chat.reportUser}</span>
            </button>

            <button
              type="button"
              onClick={() => setBlockConfirmOpen(true)}
              disabled={isEnded}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.chat.blockUser}</span>
            </button>

            {!isEnded && (
              <button
                type="button"
                onClick={endChat}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.chat.endChat}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNextMatch}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.chat.nextMatch}</span>
            </button>
          </div>
        </div>

        {/* Message List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3">
          {messages.length === 0 && (
            <div className="py-12 text-center text-sm text-[#7A616A] dark:text-[#A9929B] max-w-md mx-auto">
              {t.chat.emptyMessages}
            </div>
          )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.fromSelf ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                  msg.fromSelf
                    ? 'bg-rose-600 text-white rounded-br-sm'
                    : 'bg-[#FFF3F3] dark:bg-[#261820] text-[#1E1216] dark:text-[#FDF4F5] border border-[#F0DADA] dark:border-[#3A2532] rounded-bl-sm'
                }`}
              >
                {msg.text}
              </div>
              <span className="mt-1 text-[11px] text-[#8D727B] dark:text-[#967E87] tabular-nums">
                {msg.fromSelf ? guest?.nickname : activeMatch.partnerNickname} ·{' '}
                {new Date(msg.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))}

          {isStrangerTyping && !isEnded && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm bg-[#FFF3F3] dark:bg-[#261820] border border-[#F0DADA] dark:border-[#3A2532] px-3.5 py-2 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              <span className="inline-flex items-center gap-1" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-bounce [animation-delay:-0.2s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-bounce [animation-delay:-0.1s]" />
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-bounce" />
              </span>
              <span>{t.chat.typing}</span>
            </div>
          )}

          {isEnded && (
            <div className="mt-4 rounded-2xl border border-[#F2E0E0] dark:border-[#2E1E28] bg-[#FFF8F8] dark:bg-[#21151D] p-5 text-center">
              <p className="text-sm font-medium text-[#1E1216] dark:text-white">
                {endedText}
              </p>
              <div className="mt-3.5 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleNextMatch}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.chat.nextMatch}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetMatchState();
                    navigate('/setup');
                  }}
                  className="px-5 py-2 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer"
                >
                  {t.chat.backToSetup}
                </button>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Moderation Warning Banner */}
        {chatWarning && (
          <div className="mx-4 mb-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{chatWarning}</span>
            </div>
            <button
              type="button"
              onClick={clearChatWarning}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleSend}
          className="p-3 sm:p-4 border-t border-[#F2E0E0] dark:border-[#2E1E28] bg-white dark:bg-[#191016] flex items-center gap-2.5"
        >
          <input
            type="text"
            maxLength={1000}
            disabled={isEnded}
            value={draft}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={isEnded ? t.chat.ended : t.chat.placeholder}
            className="flex-1 rounded-full border border-[#E5CCCC] dark:border-[#3A2532] bg-[#FFF9F9] dark:bg-[#130C10] px-5 py-2.5 text-sm text-[#1E1216] dark:text-white disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-rose-600"
          />
          <button
            type="submit"
            disabled={isEnded || !draft.trim()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t.chat.send}</span>
          </button>
        </form>
      </div>

      {/* Block confirmation dialog */}
      {blockConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6">
            <h3 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
              {t.chat.blockConfirmTitle}
            </h3>
            <p className="mt-2 text-sm text-[#5C454D] dark:text-[#CDBAC2]">
              {t.chat.blockConfirmDesc}
            </p>
            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setBlockConfirmOpen(false)}
                className="px-4 py-2 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-sm font-medium text-[#3B262D] dark:text-[#EAD8DF] cursor-pointer"
              >
                {t.controls.cancel}
              </button>
              <button
                type="button"
                disabled={blocking}
                onClick={handleBlockConfirm}
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                {t.chat.confirmBlock}
              </button>
            </div>
          </div>
        </div>
      )}

      <ReportModal
        open={reportOpen}
        sessionId={activeMatch.sessionId}
        onClose={() => setReportOpen(false)}
        onReported={() => {}}
      />
    </div>
  );
}
