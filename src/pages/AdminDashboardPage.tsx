import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle,
  Eye,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  AdminGuestItem,
  AdminReport,
  AdminSessionMessage,
  AdminStats,
} from '../types/chat';
import type { AdminSession } from './AdminLoginPage';

function MiniBarChart({
  title,
  data,
  barColor,
}: {
  title: string;
  data: { day: string; count: number }[];
  barColor: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-5">
      <h3 className="text-sm font-semibold text-[#1E1216] dark:text-white">{title}</h3>
      {data.length === 0 ? (
        <div className="py-10 text-center text-xs text-[#7A616A] dark:text-[#A9929B]">
          No activity recorded in the last 14 days yet.
        </div>
      ) : (
        <div className="mt-4 flex items-end gap-2 h-32">
          {data.map((item) => {
            const pct = Math.max(8, Math.round((item.count / maxVal) * 100));
            return (
              <div key={item.day} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                <span className="font-mono text-[10px] text-[#7A616A] tabular-nums">
                  {item.count}
                </span>
                <div className="w-full flex items-end justify-center h-20">
                  <div
                    className={`w-full max-w-[26px] rounded-t ${barColor}`}
                    style={{ height: `${pct}%` }}
                    title={`${item.day}: ${item.count}`}
                  />
                </div>
                <span className="font-mono text-[10px] text-[#8D727B] truncate max-w-full">
                  {item.day.slice(5)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AdminDashboardPage({
  session,
  onLogout,
}: {
  session: AdminSession | null;
  onLogout: () => void;
}) {
  const { navigate } = useApp();
  const [tab, setTab] = useState<'overview' | 'reports' | 'guests'>('overview');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reportFilter, setReportFilter] = useState<string>('all');
  const [guestsList, setGuestsList] = useState<AdminGuestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [inspectSessionId, setInspectSessionId] = useState<number | null>(null);
  const [transcript, setTranscript] = useState<AdminSessionMessage[]>([]);
  const [loadingTranscript, setLoadingTranscript] = useState(false);

  const [banGuestId, setBanGuestId] = useState<number | null>(null);
  const [banReason, setBanReason] = useState('Violation of community safety rules');
  const [banHours, setBanHours] = useState<string>('24');

  useEffect(() => {
    if (!session) {
      navigate('/admin/login');
    }
  }, [session, navigate]);

  const fetchAll = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const headers = { Authorization: `Bearer ${session.token}` };
      const [statsRes, reportsRes, guestsRes] = await Promise.all([
        fetch('/api/admin/stats', { headers }),
        fetch(`/api/admin/reports?status=${encodeURIComponent(reportFilter)}`, { headers }),
        fetch('/api/admin/guests', { headers }),
      ]);

      if (statsRes.status === 401 || statsRes.status === 403) {
        onLogout();
        return;
      }

      const [statsData, reportsData, guestsData] = await Promise.all([
        statsRes.json(),
        reportsRes.json(),
        guestsRes.json(),
      ]);

      setStats(statsData);
      setReports(reportsData.reports ?? []);
      setGuestsList(guestsData.guests ?? []);
    } catch {
      setError('Failed to fetch dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [session, reportFilter, onLogout]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  if (!session) return null;

  const openTranscript = async (sessionId: number) => {
    setInspectSessionId(sessionId);
    setLoadingTranscript(true);
    try {
      const res = await fetch(`/api/admin/sessions/${sessionId}/messages`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      const data = await res.json();
      setTranscript(data.messages ?? []);
    } finally {
      setLoadingTranscript(false);
    }
  };

  const removeOffensiveMessage = async (messageId: number) => {
    await fetch(`/api/admin/messages/${messageId}/remove`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    setTranscript((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, isRemoved: true, message: '[Removed by moderator]' } : m
      )
    );
  };

  const updateReportStatus = async (
    reportId: number,
    status: 'reviewed' | 'actioned' | 'dismissed'
  ) => {
    await fetch(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({ status }),
    });
    await fetchAll();
  };

  const submitBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banGuestId) return;
    const durationHours = banHours === 'permanent' ? null : Number(banHours);
    await fetch(`/api/admin/guests/${banGuestId}/ban`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session.token}`,
      },
      body: JSON.stringify({
        reason: banReason,
        durationHours,
      }),
    });
    setBanGuestId(null);
    await fetchAll();
  };

  const unbanGuest = async (guestId: number) => {
    await fetch(`/api/admin/guests/${guestId}/unban`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    await fetchAll();
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#F2E0E0] dark:border-[#2E1E28]">
        <div>
          <p className="text-xs text-[#7A616A] dark:text-[#A9929B]">
            Admin Console · {session.admin.email}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#1E1216] dark:text-white">
            Moderation & Queue Operations
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => fetchAll()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#24171F] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onLogout();
              navigate('/admin/login');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex items-center gap-1 p-1 rounded-full bg-[#FAF0F0] dark:bg-[#1E141B] border border-[#EDD7D7] dark:border-[#34222D] w-fit">
        {(['overview', 'reports', 'guests'] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize transition-colors cursor-pointer ${
              tab === item
                ? 'bg-white dark:bg-[#2F1F29] text-[#1E1216] dark:text-white shadow-xs'
                : 'text-[#6E545D] dark:text-[#B39CA5] hover:text-[#1E1216] dark:hover:text-white'
            }`}
          >
            {item === 'reports'
              ? `Reports (${stats?.totals.pendingReports ?? 0})`
              : item === 'guests'
              ? 'Guests & Bans'
              : 'Overview'}
          </button>
        ))}
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {tab === 'overview' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {[
              { label: 'Active Sockets', value: stats?.live.activeUsers ?? 0 },
              { label: 'Active Chats', value: stats?.live.activeChats ?? 0 },
              { label: 'Male Queue', value: stats?.live.maleQueue ?? 0 },
              { label: 'Female Queue', value: stats?.live.femaleQueue ?? 0 },
              { label: 'Other Queue', value: stats?.live.otherQueue ?? 0 },
              { label: 'Pending Reports', value: stats?.totals.pendingReports ?? 0 },
              { label: 'Banned Guests', value: stats?.totals.bannedGuests ?? 0 },
              {
                label: 'Avg Duration',
                value: `${stats?.totals.avgChatDurationSeconds ?? 0}s`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-4"
              >
                <div className="text-[11px] font-medium text-[#7A616A] dark:text-[#A9929B]">
                  {kpi.label}
                </div>
                <div className="mt-1.5 font-mono text-2xl font-bold text-[#1E1216] dark:text-white tabular-nums">
                  {loading && !stats ? '—' : kpi.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <MiniBarChart
              title="Chats per Day (Last 14 Days)"
              data={stats?.analytics.chatsPerDay ?? []}
              barColor="bg-rose-500 dark:bg-rose-500"
            />
            <MiniBarChart
              title="Reports per Day (Last 14 Days)"
              data={stats?.analytics.reportsPerDay ?? []}
              barColor="bg-amber-500 dark:bg-amber-500"
            />
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'pending', 'reviewed', 'actioned', 'dismissed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReportFilter(st)}
                className={`px-3.5 py-1.5 rounded-full border text-xs font-medium capitalize cursor-pointer ${
                  reportFilter === st
                    ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200'
                    : 'border-[#EED9D9] dark:border-[#32202B] text-[#6E545D] dark:text-[#B39CA5]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#F2E0E0] dark:border-[#2E1E28] text-[#7A616A] dark:text-[#A9929B]">
                  <th className="py-3 px-4 font-medium">Report</th>
                  <th className="py-3 px-4 font-medium">Reported Guest</th>
                  <th className="py-3 px-4 font-medium">Reason</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2E0E0] dark:divide-[#2E1E28]">
                {reports.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#7A616A]">
                      No reports matching this filter.
                    </td>
                  </tr>
                ) : (
                  reports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-[#FFF8F8] dark:hover:bg-[#22161E]">
                      <td className="py-3 px-4 font-mono tabular-nums">
                        #{rep.id} · Session #{rep.chatSessionId}
                        <div className="text-[11px] text-[#8D727B]">
                          {new Date(rep.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#1E1216] dark:text-white">
                          Guest #{rep.reportedGuestId} ({rep.reportedGuest?.nickname ?? 'Unknown'})
                        </div>
                        <div className="text-[11px] text-[#7A616A] tabular-nums">
                          {rep.reportedGuest?.gender} · {rep.reportedGuest?.reportCount ?? 0} total reports
                          {rep.reportedGuest?.isBanned ? ' · BANNED' : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-[#2F1D23] dark:text-[#F0DFE5]">
                          {rep.reason}
                        </div>
                        {rep.details && (
                          <div className="text-[11px] text-[#7A616A] truncate">{rep.details}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize font-medium">{rep.status}</td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openTranscript(rep.chatSessionId)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E7CECE] dark:border-[#3A2532] hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Transcript</span>
                        </button>

                        {!rep.reportedGuest?.isBanned && (
                          <button
                            type="button"
                            onClick={() => setBanGuestId(rep.reportedGuestId)}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Ban</span>
                          </button>
                        )}

                        {rep.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => updateReportStatus(rep.id, 'dismissed')}
                            className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-[#5C454D] dark:text-[#CDBAC2] cursor-pointer"
                          >
                            <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Dismiss</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'guests' && (
        <div className="mt-6 rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#F2E0E0] dark:border-[#2E1E28] text-[#7A616A] dark:text-[#A9929B]">
                <th className="py-3 px-4 font-medium">Guest ID</th>
                <th className="py-3 px-4 font-medium">Nickname & Gender</th>
                <th className="py-3 px-4 font-medium text-right">Reports</th>
                <th className="py-3 px-4 font-medium">Moderation State</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E0E0] dark:divide-[#2E1E28]">
              {guestsList.map((g) => (
                <tr key={g.id} className="hover:bg-[#FFF8F8] dark:hover:bg-[#22161E]">
                  <td className="py-3 px-4 font-mono tabular-nums">#{g.id}</td>
                  <td className="py-3 px-4">
                    <span className="font-medium text-[#1E1216] dark:text-white">{g.nickname}</span>
                    <span className="text-[#8D727B]"> · {g.gender}</span>
                  </td>
                  <td className="py-3 px-4 font-mono text-right tabular-nums">{g.reportCount}</td>
                  <td className="py-3 px-4">
                    {g.isBanned ? (
                      <span className="text-rose-700 dark:text-rose-400 font-semibold">
                        Banned {g.banExpiresAt ? `until ${new Date(g.banExpiresAt).toLocaleDateString()}` : '(Permanent)'}
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium">Active</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {g.isBanned ? (
                      <button
                        type="button"
                        onClick={() => unbanGuest(g.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-emerald-400 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Unban</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setBanGuestId(g.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Ban</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {inspectSessionId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-[#F2E0E0] dark:border-[#2E1E28]">
              <h3 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
                Session #{inspectSessionId} Transcript
              </h3>
              <button
                type="button"
                onClick={() => setInspectSessionId(null)}
                className="p-1.5 rounded-full hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-2.5 text-xs">
              {loadingTranscript ? (
                <div className="py-8 text-center text-[#7A616A]">Loading messages…</div>
              ) : transcript.length === 0 ? (
                <div className="py-8 text-center text-[#7A616A]">
                  No messages were sent in this session.
                </div>
              ) : (
                transcript.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-start justify-between gap-4 rounded-xl border border-[#F2E0E0] dark:border-[#2E1E28] p-3"
                  >
                    <div>
                      <div className="font-mono text-[11px] text-[#7A616A] tabular-nums">
                        Guest #{m.senderGuestId} · {new Date(m.createdAt).toLocaleTimeString()}
                      </div>
                      <p
                        className={`mt-1 text-sm ${
                          m.isRemoved
                            ? 'italic text-[#8D727B]'
                            : 'text-[#1E1216] dark:text-white'
                        }`}
                      >
                        {m.message}
                      </p>
                    </div>

                    {!m.isRemoved && (
                      <button
                        type="button"
                        onClick={() => removeOffensiveMessage(m.id)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-rose-300 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {banGuestId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitBan}
            className="w-full max-w-md rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
              Suspend / Ban Guest #{banGuestId}
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] mb-1">
                Duration
              </label>
              <select
                value={banHours}
                onChange={(e) => setBanHours(e.target.value)}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3 py-2 text-sm text-[#1E1216] dark:text-white"
              >
                <option value="24">24 Hours</option>
                <option value="168">7 Days</option>
                <option value="720">30 Days</option>
                <option value="permanent">Permanent Ban</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3B262D] dark:text-[#EAD8DF] mb-1">
                Reason
              </label>
              <textarea
                rows={3}
                required
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3 py-2 text-sm text-[#1E1216] dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBanGuestId(null)}
                className="px-4 py-2 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Ban
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
