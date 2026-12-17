'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarClock,
  CheckCircle2,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatBloodGroup, type BloodGroup, type EligibilityStatus } from '@raktmitra/shared';
import { apiFetch, createRealtimeSocket } from '@/lib/api';
import { useAuthTheme } from '@/components/providers/AuthThemeProvider';

interface DonorDashboardData {
  profile: {
    id: string;
    bloodGroup: BloodGroup;
    city: string;
    areaLabel: string;
    isAvailable: boolean;
    lastDonationDate: string | null;
    eligibilityStatus: EligibilityStatus;
    eligibilityRuleVersion: number | null;
    temporaryDeferralUntil: string | null;
  };
  eligibility: {
    status: EligibilityStatus;
    isEligible: boolean;
    ruleVersion: number | null;
    reasons: string[];
    nextEligibleDate: string | null;
  };
  matches: Array<{
    id: string;
    requestId: string;
    waveNumber: number;
    distanceKm: number;
    status: string;
    notifiedAt: string;
    request: {
      id: string;
      bloodGroup: BloodGroup;
      component: string;
      unitsRequired: number;
      hospitalName: string;
      hospitalAddress: string;
      city: string;
      urgency: string;
      hospitalVerified: boolean;
      status: string;
      attendantName: string;
      attendantPhone: string | null;
    };
  }>;
  donations: Array<{
    id: string;
    bloodGroup: BloodGroup;
    unitsDonated: number;
    hospitalName: string;
    donatedAt: string;
    verifiedByHospital: boolean;
  }>;
  notifications: Array<{
    id: string;
    title: string;
    body: string;
    channel: string;
    status: string;
    createdAt: string;
  }>;
  impact: {
    totalDonations: number;
    livesImpactedEstimate: number;
  };
}

export default function DonorDashboardPage() {
  const { user, token, logout } = useAuthTheme();
  const [data, setData] = useState<DonorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastDonationInput, setLastDonationInput] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<DonorDashboardData>('/donors/me', { token });
      setData(res);
      setLastDonationInput(
        res.profile.lastDonationDate ? res.profile.lastDonationDate.slice(0, 10) : '',
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to load donor dashboard');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!token) return;
    const socket = createRealtimeSocket(token);
    socket.on('donor:notified', () => {
      void loadDashboard();
    });
    return () => {
      socket.disconnect();
    };
  }, [token, loadDashboard]);

  const toggleAvailability = async () => {
    if (!token || !data) return;
    try {
      await apiFetch('/donors/me', {
        method: 'PATCH',
        token,
        body: JSON.stringify({ isAvailable: !data.profile.isAvailable }),
      });
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to update availability');
    }
  };

  const updateLastDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    try {
      await apiFetch('/donors/me', {
        method: 'PATCH',
        token,
        body: JSON.stringify({
          lastDonationDate: lastDonationInput ? new Date(lastDonationInput).toISOString() : null,
          isFirstTimeDonorConfirmed: !lastDonationInput,
        }),
      });
      setFeedback('Donation date updated and eligibility re-evaluated.');
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const respondToMatch = async (
    matchId: string,
    action: 'ACCEPT' | 'DECLINE' | 'ON_THE_WAY' | 'CANCEL_ACCEPTANCE',
  ) => {
    if (!token) return;
    try {
      await apiFetch(`/donors/matches/${matchId}/respond`, {
        method: 'POST',
        token,
        body: JSON.stringify({ action }),
      });
      setFeedback(`Response recorded: ${action.replace(/_/g, ' ')}`);
      await loadDashboard();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const deleteAccount = async () => {
    if (!token) return;
    if (!window.confirm('Delete and anonymize your RaktMitra donor account?')) return;
    await apiFetch('/auth/me', { method: 'DELETE', token });
    logout();
  };

  if (!user || user.role !== 'DONOR') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Donor Authentication Required</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Please sign in with a Donor account to access your donor dashboard.
        </p>
      </div>
    );
  }

  if (loading || !data) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-sm">Loading donor workspace...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
            Donor Workspace
          </span>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            Welcome, {user.fullName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {data.profile.areaLabel}, {data.profile.city} • Blood Group{' '}
            <strong className="text-red-700 dark:text-red-400">
              {formatBloodGroup(data.profile.bloodGroup)}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void toggleAvailability()}
          className={`inline-flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold shadow-sm transition ${
            data.profile.isAvailable
              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
              : 'bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200'
          }`}
        >
          {data.profile.isAvailable ? (
            <ToggleRight className="h-5 w-5" />
          ) : (
            <ToggleLeft className="h-5 w-5" />
          )}
          {data.profile.isAvailable ? 'Available for Emergencies' : 'Currently Unavailable'}
        </button>
      </div>

      {feedback && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* KPI & Eligibility Cards */}
      <div className="grid gap-6 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Eligibility Status
            </span>
            {data.eligibility.isEligible ? (
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-600" />
            )}
          </div>
          <div className="mt-3 text-xl font-extrabold text-slate-900 dark:text-white">
            {data.eligibility.status.replace(/_/g, ' ')}
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            {data.eligibility.reasons[0]}
          </p>
          <p className="mt-2 text-[11px] font-semibold text-blue-900 dark:text-blue-300">
            Evaluated under Rule v{data.eligibility.ruleVersion ?? 'N/A'}
          </p>
          {data.eligibility.nextEligibleDate && (
            <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              <CalendarClock className="h-4 w-4" />
              Next Eligible: {new Date(data.eligibility.nextEligibleDate).toLocaleDateString()}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Donation Record & Date
            </span>
            <Activity className="h-5 w-5 text-red-700" />
          </div>
          <form onSubmit={updateLastDonation} className="mt-3 space-y-2.5">
            <label className="block text-xs text-slate-600 dark:text-slate-400">
              Last Donation Date
            </label>
            <input
              type="date"
              value={lastDonationInput}
              onChange={(e) => setLastDonationInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="submit"
              className="rounded-xl bg-brand-blue px-4 py-2 text-xs font-semibold text-white hover:bg-blue-900"
            >
              Recalculate Eligibility
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Impact Summary
          </span>
          <div className="mt-3 text-3xl font-extrabold text-red-700 dark:text-red-400">
            {data.impact.totalDonations}
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Verified / Recorded Donations (Up to ~{data.impact.livesImpactedEstimate} lives supported)
          </div>
          <button
            type="button"
            onClick={() => void deleteAccount()}
            className="mt-6 inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 hover:underline"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete & Anonymize My Account
          </button>
        </div>
      </div>

      {/* Nearby / Assigned Requests */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-red-700" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Nearby Emergency Requests ({data.matches.length})
          </h2>
        </div>

        <div className="mt-4 space-y-4">
          {data.matches.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No emergency match invitations assigned yet. Keep availability active to receive Wave 1 alerts.
            </p>
          ) : (
            data.matches.map((m) => (
              <div
                key={m.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 md:flex-row md:items-center"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-red-700 px-2.5 py-1 text-xs font-bold text-white">
                      {formatBloodGroup(m.request.bloodGroup)} • {m.request.unitsRequired}u
                    </span>
                    <span className="rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
                      Wave {m.waveNumber} • {m.distanceKm} km away
                    </span>
                    <span className="text-xs font-bold uppercase text-slate-500">
                      Status: {m.status}
                    </span>
                  </div>
                  <h3 className="mt-2 font-bold text-slate-900 dark:text-white">
                    {m.request.hospitalName} ({m.request.city})
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {m.request.hospitalAddress} • Attendant: {m.request.attendantName}
                    {m.request.attendantPhone ? ` (${m.request.attendantPhone})` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {m.status === 'NOTIFIED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void respondToMatch(m.id, 'ACCEPT')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void respondToMatch(m.id, 'DECLINE')}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                      >
                        <XCircle className="h-4 w-4" /> Decline
                      </button>
                    </>
                  )}
                  {m.status === 'ACCEPTED' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void respondToMatch(m.id, 'ON_THE_WAY')}
                        className="inline-flex items-center gap-1 rounded-xl bg-brand-blue px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-900"
                      >
                        <Navigation className="h-4 w-4" /> Mark On The Way
                      </button>
                      <button
                        type="button"
                        onClick={() => void respondToMatch(m.id, 'CANCEL_ACCEPTANCE')}
                        className="rounded-xl border border-red-300 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                      >
                        Cancel Acceptance
                      </button>
                    </>
                  )}
                  {m.status === 'ON_THE_WAY' && (
                    <button
                      type="button"
                      onClick={() => void respondToMatch(m.id, 'CANCEL_ACCEPTANCE')}
                      className="rounded-xl border border-red-300 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Cancel Trip
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Donation History */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Donation History</h2>
        {data.donations.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No completed donations logged on platform yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2">Hospital</th>
                  <th className="py-2">Group</th>
                  <th className="py-2">Units</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.donations.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 font-medium">{d.hospitalName}</td>
                    <td className="py-2.5">{formatBloodGroup(d.bloodGroup)}</td>
                    <td className="py-2.5">{d.unitsDonated}</td>
                    <td className="py-2.5">{new Date(d.donatedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
