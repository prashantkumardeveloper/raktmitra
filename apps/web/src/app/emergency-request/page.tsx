'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Building2, CheckCircle2, Droplets, ShieldCheck } from 'lucide-react';
import {
  BLOOD_GROUPS,
  createBloodRequestSchema,
  formatBloodGroup,
} from '@raktmitra/shared';
import type { z } from 'zod';
import { CITY_PRESETS, apiFetch } from '@/lib/api';
import { useAuthTheme } from '@/components/providers/AuthThemeProvider';

type RequestFormValues = z.infer<typeof createBloodRequestSchema>;

interface VerifiedHospital {
  id: string;
  hospitalName: string;
  address: string;
  city: string;
  latitude: number;
  longitude: number;
}

export default function EmergencyRequestPage() {
  const router = useRouter();
  const { user, token } = useAuthTheme();
  const [verifiedHospitals, setVerifiedHospitals] = useState<VerifiedHospital[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{ id: string; notified: number } | null>(null);

  const defaultRequiredDate = new Date(Date.now() + 4 * 3600 * 1000).toISOString().slice(0, 16);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RequestFormValues>({
    resolver: zodResolver(createBloodRequestSchema),
    defaultValues: {
      bloodGroup: 'A_POS',
      component: 'RBC',
      unitsRequired: 1,
      city: 'New Delhi',
      latitude: 28.5672,
      longitude: 77.21,
      requiredDate: defaultRequiredDate,
      urgency: 'URGENT',
    },
  });

  const selectedHospitalId = watch('hospitalId');

  useEffect(() => {
    apiFetch<{ hospitals: VerifiedHospital[] }>('/hospitals/verified')
      .then((res) => setVerifiedHospitals(res.hospitals))
      .catch(() => setVerifiedHospitals([]));
  }, []);

  const handleSelectVerifiedHospital = (hospitalId: string) => {
    setValue('hospitalId', hospitalId || undefined);
    const match = verifiedHospitals.find((h) => h.id === hospitalId);
    if (match) {
      setValue('hospitalName', match.hospitalName);
      setValue('hospitalAddress', match.address);
      setValue('city', match.city);
      setValue('latitude', match.latitude);
      setValue('longitude', match.longitude);
    }
  };

  const handleCityPreset = (cityName: string) => {
    setValue('city', cityName);
    const preset = CITY_PRESETS.find((c) => c.name === cityName);
    if (preset) {
      setValue('latitude', preset.latitude);
      setValue('longitude', preset.longitude);
    }
  };

  const onSubmit = async (values: RequestFormValues) => {
    setSubmitError(null);
    if (!token) {
      setSubmitError('Please sign in or register first to submit a traceable emergency request.');
      return;
    }
    try {
      const payload = {
        ...values,
        requiredDate: new Date(values.requiredDate).toISOString(),
      };
      const res = await apiFetch<{ request: { id: string }; wave1NotifiedCount: number }>(
        '/requests',
        {
          method: 'POST',
          token,
          body: JSON.stringify(payload),
        },
      );
      setCreatedResult({ id: res.request.id, notified: res.wave1NotifiedCount });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create blood request');
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
            Multi-Wave Dispatch
          </span>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            Submit Emergency Blood Request
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Immediately launches Wave 1 PostGIS matching and schedules automatic radius expansion if needed.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {user?.role === 'HOSPITAL' || selectedHospitalId ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" /> Hospital Verification Linked
            </span>
          ) : (
            <span>Attendant Submission (Pending Hospital Check)</span>
          )}
        </div>
      </div>

      {!user && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
            <span>Authentication is required to prevent spam and protect donor privacy.</span>
          </div>
          <Link
            href="/login?tab=requester"
            className="rounded-xl bg-brand-blue px-4 py-2 text-xs font-semibold text-white"
          >
            Login / Quick Register
          </Link>
        </div>
      )}

      {createdResult && (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100">
          <div className="flex items-center gap-2 text-lg font-bold">
            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            Emergency Request Dispatched (Wave 1 Active)
          </div>
          <p className="mt-2 text-sm">
            Request ID: <code className="font-mono">{createdResult.id}</code> • Wave 1 notified{' '}
            <strong>{createdResult.notified}</strong> eligible nearby donor(s).
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() =>
                router.push(
                  user?.role === 'HOSPITAL' ? '/dashboard/hospital' : '/dashboard/requester',
                )
              }
              className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Track Real-Time Responses →
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-8 space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8"
      >
        {submitError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
            {submitError}
          </div>
        )}

        {/* Verified Hospital Quick Link */}
        {verifiedHospitals.length > 0 && (
          <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 dark:border-blue-900/40 dark:bg-blue-950/20">
            <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
              <Building2 className="h-4 w-4" />
              Link a Verified Hospital (Optional)
            </label>
            <select
              onChange={(e) => handleSelectVerifiedHospital(e.target.value)}
              className="mt-2 w-full rounded-xl border border-blue-200 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">-- Enter hospital details manually --</option>
              {verifiedHospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hospitalName} ({h.city}) — Verified
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Patient Name
            </label>
            <input
              {...register('patientName')}
              placeholder="Patient full name"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.patientName && (
              <p className="mt-1 text-xs text-red-600">{errors.patientName.message}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Blood Group
              </label>
              <select
                {...register('bloodGroup')}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {formatBloodGroup(bg)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Component
              </label>
              <select
                {...register('component')}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                <option value="RBC">RBC / Whole</option>
                <option value="PLASMA">Plasma</option>
                <option value="PLATELETS">Platelets</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Units
              </label>
              <input
                type="number"
                min={1}
                max={20}
                {...register('unitsRequired', { valueAsNumber: true })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Hospital Name
            </label>
            <input
              {...register('hospitalName')}
              placeholder="e.g. City Care Emergency Hospital"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.hospitalName && (
              <p className="mt-1 text-xs text-red-600">{errors.hospitalName.message}</p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              City
            </label>
            <select
              {...register('city')}
              onChange={(e) => handleCityPreset(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              {CITY_PRESETS.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Hospital Address
          </label>
          <input
            {...register('hospitalAddress')}
            placeholder="Street address, ward/floor reference"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          {errors.hospitalAddress && (
            <p className="mt-1 text-xs text-red-600">{errors.hospitalAddress.message}</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Urgency Level
            </label>
            <select
              {...register('urgency')}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="CRITICAL">CRITICAL (Immediate)</option>
              <option value="URGENT">URGENT (Hours)</option>
              <option value="STANDARD">STANDARD (Scheduled)</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Required Date & Time
            </label>
            <input
              type="datetime-local"
              {...register('requiredDate')}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Latitude
            </label>
            <input
              type="number"
              step="0.0001"
              {...register('latitude', { valueAsNumber: true })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Longitude
            </label>
            <input
              type="number"
              step="0.0001"
              {...register('longitude', { valueAsNumber: true })}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Attendant Name
            </label>
            <input
              {...register('attendantName')}
              placeholder="Primary hospital attendant"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.attendantName && (
              <p className="mt-1 text-xs text-red-600">{errors.attendantName.message}</p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Attendant Contact Number
            </label>
            <input
              {...register('attendantPhone')}
              placeholder="+919876543210"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            {errors.attendantPhone && (
              <p className="mt-1 text-xs text-red-600">{errors.attendantPhone.message}</p>
            )}
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Additional Clinical / Gate Information
          </label>
          <textarea
            {...register('notes')}
            rows={3}
            placeholder="Blood bank counter floor, requisition slip info, etc."
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center gap-2 rounded-2xl bg-red-700 px-6 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-red-800 disabled:opacity-60"
        >
          <Droplets className="h-4 w-4" />
          {isSubmitting ? 'Dispatching Wave 1...' : 'Submit Emergency Request'}
        </button>
      </form>
    </div>
  );
}
