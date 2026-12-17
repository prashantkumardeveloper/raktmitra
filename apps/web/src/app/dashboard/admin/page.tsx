'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, ShieldCheck, Users } from 'lucide-react';
import { eligibilityRuleSchema, formatBloodGroup, type BloodGroup } from '@raktmitra/shared';
import type { z } from 'zod';
import { apiFetch } from '@/lib/api';
import { useAuthTheme } from '@/components/providers/AuthThemeProvider';

interface AdminOverviewData {
  stats: {
    totalDonors: number;
    totalRequests: number;
    activeRequests: number;
    completedRequests: number;
    verifiedHospitals: number;
  };
  hospitals: Array<{
    id: string;
    hospitalName: string;
    registrationNumber: string;
    city: string;
    verificationStatus: string;
  }>;
  donors: Array<{
    id: string;
    userId: string;
    fullName: string;
    email: string;
    bloodGroup: BloodGroup;
    city: string;
    eligibilityStatus: string;
    eligibilityRuleVersion: number | null;
    isBlocked: boolean;
  }>;
  reports: Array<{
    id: string;
    category: string;
    description: string;
    status: string;
    createdAt: string;
  }>;
  eligibilityRules: Array<{
    id: string;
    version: number;
    name: string;
    minAgeYears: number;
    maxAgeYears: number;
    minDonationIntervalDays: number;
    approvedByMedicalAdvisor: string;
    isActive: boolean;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
}

export default function AdminDashboardPage() {
  const { user, token } = useAuthTheme();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const ruleForm = useForm<z.infer<typeof eligibilityRuleSchema>>({
    resolver: zodResolver(eligibilityRuleSchema),
    defaultValues: {
      name: 'Updated Medical Board Protocol',
      minAgeYears: 18,
      maxAgeYears: 65,
      minDonationIntervalDays: 90,
      approvedByMedicalAdvisor: '',
      isActive: true,
    },
  });

  const loadOverview = useCallback(async () => {
    if (!token) return;
    const res = await apiFetch<AdminOverviewData>('/admin/overview', { token });
    setData(res);
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const verifyHospital = async (id: string, status: 'VERIFIED' | 'REJECTED' | 'SUSPENDED') => {
    if (!token) return;
    await apiFetch(`/admin/hospitals/${id}/verify`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    });
    setStatusMsg(`Hospital status updated to ${status}`);
    await loadOverview();
  };

  const toggleBlockUser = async (userId: string, isBlocked: boolean) => {
    if (!token) return;
    await apiFetch(`/admin/users/${userId}/block`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        isBlocked,
        reason: isBlocked ? 'Blocked via Admin moderation console' : null,
      }),
    });
    await loadOverview();
  };

  const resolveReport = async (id: string, status: 'RESOLVED' | 'DISMISSED') => {
    if (!token) return;
    await apiFetch(`/admin/reports/${id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({ status }),
    });
    await loadOverview();
  };

  const createRule = async (values: z.infer<typeof eligibilityRuleSchema>) => {
    if (!token) return;
    await apiFetch('/admin/eligibility-rules', {
      method: 'POST',
      token,
      body: JSON.stringify(values),
    });
    setStatusMsg('New medically approved eligibility rule activated and donors re-evaluated.');
    await loadOverview();
  };

  if (!user || user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-bold">Admin Authorization Required</h1>
      </div>
    );
  }

  if (!data) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-sm">Loading admin console...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
          Governance & Safety Console
        </span>
        <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
          RaktMitra Admin Dashboard
        </h1>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {statusMsg}
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Total Registered Donors', val: data.stats.totalDonors },
          { label: 'Total Blood Requests', val: data.stats.totalRequests },
          { label: 'Pending / Active Requests', val: data.stats.activeRequests },
          { label: 'Completed Requests', val: data.stats.completedRequests },
        ].map((k) => (
          <div
            key={k.label}
            className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-2xl font-extrabold text-slate-900 dark:text-white">{k.val}</div>
            <div className="mt-1 text-xs font-medium text-slate-500">{k.label}</div>
          </div>
        ))}
      </div>

      {/* Hospital Verification */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Building2 className="h-5 w-5 text-brand-blue" /> Hospital Verification
        </h2>
        <div className="mt-4 space-y-3">
          {data.hospitals.map((h) => (
            <div
              key={h.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 p-4 dark:border-slate-800"
            >
              <div>
                <div className="font-bold">{h.hospitalName}</div>
                <div className="text-xs text-slate-500">
                  {h.registrationNumber} • {h.city} • Status: <strong>{h.verificationStatus}</strong>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void verifyHospital(h.id, 'VERIFIED')}
                  className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  Verify
                </button>
                <button
                  type="button"
                  onClick={() => void verifyHospital(h.id, 'SUSPENDED')}
                  className="rounded-xl border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700"
                >
                  Suspend
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Eligibility Rules Management */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <ShieldCheck className="h-5 w-5 text-red-700" /> Eligibility Rules Versions
          </h2>
          <div className="mt-4 space-y-3">
            {data.eligibilityRules.map((rule) => (
              <div
                key={rule.id}
                className="rounded-2xl border border-slate-100 p-4 text-xs dark:border-slate-800"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    v{rule.version} — {rule.name}
                  </span>
                  {rule.isActive && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  Age: {rule.minAgeYears}-{rule.maxAgeYears} yrs • Interval: {rule.minDonationIntervalDays} days
                </p>
                <p className="mt-1 text-blue-900 dark:text-blue-300">
                  Approved by: {rule.approvedByMedicalAdvisor}
                </p>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={ruleForm.handleSubmit(createRule)}
          className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6"
        >
          <h3 className="text-lg font-bold">Publish Approved Eligibility Rule</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="text-xs font-semibold">Rule Name</label>
              <input
                {...ruleForm.register('name')}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Min Age (yrs)</label>
              <input
                type="number"
                {...ruleForm.register('minAgeYears', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Max Age (yrs)</label>
              <input
                type="number"
                {...ruleForm.register('maxAgeYears', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Min Interval (days)</label>
              <input
                type="number"
                {...ruleForm.register('minDonationIntervalDays', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="text-xs font-semibold">Medical Advisor Name</label>
              <input
                {...ruleForm.register('approvedByMedicalAdvisor')}
                placeholder="Dr. Name, Blood Bank Officer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
          <button
            type="submit"
            className="mt-4 rounded-xl bg-brand-blue px-4 py-2.5 text-xs font-bold text-white"
          >
            Activate New Rule & Re-Evaluate Donors
          </button>
        </form>
      </section>

      {/* Donor Management & Abuse Reports */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Users className="h-5 w-5 text-red-700" /> Donor Management ({data.donors.length})
          </h2>
          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
            {data.donors.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 p-3 dark:border-slate-800"
              >
                <div>
                  <span className="font-bold">{d.fullName}</span> • {formatBloodGroup(d.bloodGroup)} •{' '}
                  {d.city}
                  <div className="text-slate-500">
                    {d.eligibilityStatus} (rule v{d.eligibilityRuleVersion ?? '—'})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void toggleBlockUser(d.userId, !d.isBlocked)}
                  className={`rounded-lg px-3 py-1 font-semibold ${
                    d.isBlocked
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {d.isBlocked ? 'Unblock' : 'Block'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="text-lg font-bold">Abuse Reports ({data.reports.length})</h2>
          <div className="mt-3 space-y-2 text-xs">
            {data.reports.length === 0 ? (
              <p className="text-slate-500">No abuse reports queued.</p>
            ) : (
              data.reports.map((rep) => (
                <div key={rep.id} className="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                  <div className="font-bold">
                    {rep.category} ({rep.status})
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-400">{rep.description}</p>
                  {rep.status === 'OPEN' && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => void resolveReport(rep.id, 'RESOLVED')}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-white"
                      >
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => void resolveReport(rep.id, 'DISMISSED')}
                        className="rounded bg-slate-200 px-2.5 py-1 text-slate-800"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Audit Logs */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-lg font-bold">Security Audit Logs</h2>
        <div className="mt-3 max-h-60 overflow-y-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2">Timestamp</th>
                <th className="py-2">Action</th>
                <th className="py-2">Entity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2">{new Date(log.createdAt).toLocaleString()}</td>
                  <td className="py-2 font-mono font-semibold">{log.action}</td>
                  <td className="py-2">
                    {log.entityType} {log.entityId ? `(${log.entityId.slice(0, 8)})` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
