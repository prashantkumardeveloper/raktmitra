'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Lock, Phone, PlusCircle, Radio, Unlock, XCircle } from 'lucide-react';
import { formatBloodGroup, type BloodGroup } from '@raktmitra/shared';
import { apiFetch, createRealtimeSocket } from '@/lib/api';
import { useAuthTheme } from '@/components/providers/AuthThemeProvider';

interface RequesterRequestItem {
  id: string;
  patientName: string;
  bloodGroup: BloodGroup;
  component: string;
  unitsRequired: number;
  hospitalName: string;
  city: string;
  urgency: string;
  hospitalVerified: boolean;
  status: string;
  currentWave: number;
  searchRadiusKm: number;
  createdAt: string;
  matches: Array<{
    id: string;
    waveNumber: number;
    distanceKm: number;
    status: string;
    contactRevealed: boolean;
    donor: {
      id: string;
      displayName: string;
      bloodGroup: BloodGroup;
      areaLabel: string;
      phone: string;
      phoneMasked: boolean;
    };
  }>;
}

export default function RequesterDashboardPage() {
  const { user, token } = useAuthTheme();
  const [requests, setRequests] = useState<RequesterRequestItem[]>([]);
  const [liveEventBanner, setLiveEventBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadRequests = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch<{ requests: RequesterRequestItem[] }>('/requests/my', { token });
      setRequests(res.requests);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  useEffect(() => {
    if (!token) return;
    const socket = createRealtimeSocket(token);
    const onLiveUpdate = (label: string) => {
      setLiveEventBanner(`Live Update: ${label} at ${new Date().toLocaleTimeString()}`);
      void loadRequests();
    };
    socket.on('donor:accepted', () => onLiveUpdate('A compatible donor accepted your request!'));
    socket.on('donor:on_the_way', () => onLiveUpdate('Accepted donor is on the way!'));
    socket.on('donor:declined', () => onLiveUpdate('A donor declined; wave coordination continuing'));
    socket.on('donor:cancelled', () => onLiveUpdate('A donor cancelled acceptance'));
    socket.on('request:escalated', () => onLiveUpdate('Search radius automatically expanded'));
    socket.on('request:completed', () => onLiveUpdate('Request marked completed'));
    return () => {
      socket.disconnect();
    };
  }, [token, loadRequests]);

  const cancelRequest = async (id: string) => {
    if (!token) return;
    await apiFetch(`/requests/${id}/cancel`, { method: 'POST', token });
    await loadRequests();
  };

  const completeRequest = async (id: string) => {
    if (!token) return;
    await apiFetch(`/requests/${id}/complete`, { method: 'POST', token });
    await loadRequests();
  };

  if (!user || !['REQUESTER', 'ADMIN'].includes(user.role)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Requester Login Required</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Sign in with a Patient/Attendant account to manage active emergency requests.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
            Requester Coordination Console
          </span>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            Active & Past Blood Requests
          </h1>
        </div>

        <Link
          href="/emergency-request"
          className="inline-flex items-center gap-2 rounded-2xl bg-red-700 px-5 py-3 text-sm font-bold text-white hover:bg-red-800"
        >
          <PlusCircle className="h-4 w-4" />
          New Emergency Request
        </Link>
      </div>

      {liveEventBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
          <Radio className="h-4 w-4 animate-pulse text-emerald-600" />
          {liveEventBanner}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading your blood requests...</p>
      ) : requests.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 p-10 text-center text-sm text-slate-500">
          No requests submitted yet. Create an emergency request to initiate Wave 1 donor matching.
        </div>
      ) : (
        <div className="space-y-6">
          {requests.map((r) => (
            <div
              key={r.id}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-red-700 px-2.5 py-1 text-xs font-bold text-white">
                      {formatBloodGroup(r.bloodGroup)} • {r.unitsRequired}u ({r.component})
                    </span>
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
                      {r.status} • Wave {r.currentWave} ({r.searchRadiusKm} km)
                    </span>
                    {r.hospitalVerified && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Hospital Verified
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">
                    Patient: {r.patientName} — {r.hospitalName}
                  </h2>
                  <p className="text-xs text-slate-500">{r.city}</p>
                </div>

                {!['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(r.status) && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void completeRequest(r.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => void cancelRequest(r.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-300 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-4 w-4" /> Cancel Request
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Matched & Notified Donors ({r.matches.length})
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {r.matches.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {m.donor.displayName}
                        </span>
                        <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                          {formatBloodGroup(m.donor.bloodGroup)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {m.donor.areaLabel} (~{m.distanceKm} km) • Wave {m.waveNumber}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-blue-900 dark:text-blue-300">
                          {m.status}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono">
                          {m.donor.phoneMasked ? (
                            <Lock className="h-3.5 w-3.5 text-slate-400" />
                          ) : (
                            <Unlock className="h-3.5 w-3.5 text-emerald-600" />
                          )}
                          <Phone className="h-3 w-3" />
                          {m.donor.phone}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
