'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Filter, Lock, MapPin, Search, ShieldCheck } from 'lucide-react';
import {
  BLOOD_GROUPS,
  formatBloodGroup,
  type BloodGroup,
} from '@raktmitra/shared';
import { CITY_PRESETS, apiFetch } from '@/lib/api';
import { DonorMap, type CoarseDonorMapItem } from '@/components/map/DonorMap';

export default function FindBloodPage() {
  const [bloodGroup, setBloodGroup] = useState<BloodGroup | ''>('A_POS');
  const [city, setCity] = useState('New Delhi');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [radiusKm, setRadiusKm] = useState(25);
  const [center, setCenter] = useState<[number, number]>([28.6139, 77.209]);
  const [donors, setDonors] = useState<CoarseDonorMapItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (bloodGroup) params.set('bloodGroup', bloodGroup);
      if (city.trim()) params.set('city', city.trim());
      params.set('availableOnly', String(availableOnly));
      params.set('radiusKm', String(radiusKm));

      const matchedPreset = CITY_PRESETS.find(
        (c) => c.name.toLowerCase() === city.trim().toLowerCase(),
      );
      if (matchedPreset) {
        params.set('latitude', String(matchedPreset.latitude));
        params.set('longitude', String(matchedPreset.longitude));
        setCenter([matchedPreset.latitude, matchedPreset.longitude]);
      }

      const data = await apiFetch<{ count: number; donors: CoarseDonorMapItem[] }>(
        `/donors/search?${params.toString()}`,
      );
      setDonors(data.donors);
      if (data.donors.length > 0 && !matchedPreset) {
        setCenter([data.donors[0]!.coarseLatitude, data.donors[0]!.coarseLongitude]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search donors');
    } finally {
      setLoading(false);
    }
  }, [bloodGroup, city, availableOnly, radiusKm]);

  useEffect(() => {
    void runSearch();
  }, [runSearch]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
            Geospatial Discovery
          </span>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            Find Compatible Blood Donors
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Search compatible RBC blood groups by city or area. Only approximate ~1 km neighborhoods are shown publicly; donor contacts are revealed exclusively after emergency acceptance.
          </p>
        </div>

        <Link
          href="/emergency-request"
          className="rounded-xl bg-red-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800"
        >
          Trigger Multi-Wave Alert
        </Link>
      </div>

      {/* Filters Bar */}
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-4 md:grid-cols-5">
          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Recipient Blood Group
            </label>
            <select
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as BloodGroup | '')}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">All Groups</option>
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {formatBloodGroup(bg)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              City / Area
            </label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. New Delhi, Bengaluru"
              list="city-presets"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <datalist id="city-presets">
              {CITY_PRESETS.map((c) => (
                <option key={c.name} value={c.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Radius (km)
            </label>
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value={5}>5 km (Wave 1)</option>
              <option value={15}>15 km (Wave 2)</option>
              <option value={25}>25 km</option>
              <option value={50}>50 km</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-red-700 focus:ring-red-600"
              />
              <Filter className="h-4 w-4 text-slate-400" />
              Available donors only
            </label>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void runSearch()}
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-900 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              {loading ? 'Searching...' : 'Search Donors'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Map + Results Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DonorMap center={center} donors={donors} />
        </div>

        <div className="lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Compatible Matches ({donors.length})
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5" /> Contacts Masked
            </span>
          </div>

          <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {donors.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No compatible donors found for this filter. Try expanding the radius or submitting an emergency request to trigger multi-wave escalation.
              </div>
            ) : (
              donors.map((d) => (
                <div
                  key={d.donorId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {d.displayName}
                        </span>
                        <span className="rounded-md bg-red-700 px-2 py-0.5 text-xs font-bold text-white">
                          {formatBloodGroup(d.bloodGroup)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <MapPin className="h-3.5 w-3.5" />
                        <span>
                          Approx. {d.areaLabel}, {d.city}
                          {d.distanceKm > 0 ? ` (~${d.distanceKm} km)` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          d.isAvailable
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {d.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-900 dark:text-blue-300">
                        <ShieldCheck className="h-3 w-3" />
                        {d.eligibilityStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
