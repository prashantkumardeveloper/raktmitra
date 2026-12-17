'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Building2, CheckCircle2, Clock, PlusCircle, ShieldCheck } from 'lucide-react';
import { formatBloodGroup, type BloodGroup } from '@raktmitra/shared';
import { apiFetch } from '@/lib/api';
import { useAuthTheme } from '@/components/providers/AuthThemeProvider';

interface HospitalOverview {
  hospital: {
    id: string;
    hospitalName: string;
    registrationNumber: string;
    address: string;
    city: string;
    verificationStatus: string;
  };
  requests: Array<{
    id: string;
    patientName: string;
    bloodGroup: BloodGroup;
    unitsRequired: number;
    status: string;
    currentWave: number;
    matchesCount: number;
    acceptedCount: number;
    matches: Array<{
      id: string;
      status: string;
      distanceKm: number;
      donorName: string;
      donorPhone: string | null;
      bloodGroup: BloodGroup;
    }>;
  }>;
}

export default function HospitalDashboardPage() {
  const { user, token } = useAuthTheme();
  const [data, setData] = useState<HospitalOverview | null>(null);

  const loadData = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<HospitalOverview>('/hospitals/me', { token });
    setData(res);
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const markCompleted = async (id: string) => {
    if (!token) return;
    await apiFetch(`/requests/${id}/complete`, { method: 'POST', token });
    await loadData();
  };

  if (!user || user.role !== 'HOSPITAL') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Hospital Account Required</h1>
      </div>
    );
  }

  if (!data) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-sm">Loading hospital console...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-blue-50 p-3 text-brand-blue dark:bg-blue-950/60 dark:text-blue-300">
            <Building2 className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {data.hospital.hospitalName}
            </h1>
            <p className="text-xs text-slate-500">
              Reg: {data.hospital.registrationNumber} • {data.hospital.address}, {data.hospital.city}
            </p>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-slate-800">
              {data.hospital.verificationStatus === 'VERIFIED' ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" /> Verified Clinical Partner
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                  <Clock className="h-4 w-4" /> Status: {data.hospital.verificationStatus}
                </span>
              )}
            </div>
          </div>
        </div>

        <Link
          href="/emergency-request"
          className="inline-flex items-center gap-2 rounded-2xl bg-red-700 px-5 py-3 text-sm font-bold text-white hover:bg-red-800"
        >
          <PlusCircle className="h-4 w-4" />
          Create Verified Request
        </Link>
      </div>

      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">
          Hospital Requests & Donor Responses ({data.requests.length})
        </h2>
        {data.requests.map((r) => (
          <div
            key={r.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="rounded bg-red-700 px-2 py-0.5 text-xs font-bold text-white">
                  {formatBloodGroup(r.bloodGroup)} • {r.unitsRequired}u
                </span>
                <span className="ml-2 text-sm font-bold text-slate-900 dark:text-white">
                  {r.patientName}
                </span>
                <span className="ml-2 text-xs text-slate-500">
                  {r.status} • Wave {r.currentWave} • {r.acceptedCount}/{r.matchesCount} accepted
                </span>
              </div>

              {!['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(r.status) && (
                <button
                  type="button"
                  onClick={() => void markCompleted(r.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <CheckCircle2 className="h-4 w-4" /> Complete Donation
                </button>
              )}
            </div>

            {r.matches.length > 0 && (
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {r.matches.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="font-bold">{m.donorName}</div>
                    <div className="text-slate-500">
                      {formatBloodGroup(m.bloodGroup)} • {m.distanceKm} km • {m.status}
                    </div>
                    {m.donorPhone && <div className="mt-1 font-mono">{m.donorPhone}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
