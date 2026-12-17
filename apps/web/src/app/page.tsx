'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BellRing,
  CheckCircle2,
  Droplets,
  HeartHandshake,
  Lock,
  Mail,
  MapPin,
  Phone,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  BLOOD_GROUPS,
  BRAND_CONFIG,
  DEVELOPER_INFO,
  formatBloodGroup,
  getCompatibleDonorGroups,
  type BloodGroup,
} from '@raktmitra/shared';
import { apiFetch } from '@/lib/api';

interface PublicStatsResponse {
  stats: {
    totalDonors: number;
    availableDonors: number;
    eligibleDonors: number;
    totalRequests: number;
    activeRequests: number;
    completedRequests: number;
    verifiedHospitals: number;
    totalDonationsRecorded: number;
  };
}

interface PublicActiveRequest {
  id: string;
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
}

export default function HomePage() {
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup>('A_POS');
  const [stats, setStats] = useState<PublicStatsResponse['stats'] | null>(null);
  const [activeRequests, setActiveRequests] = useState<PublicActiveRequest[]>([]);

  useEffect(() => {
    apiFetch<PublicStatsResponse>('/public/stats')
      .then((res) => setStats(res.stats))
      .catch(() => setStats(null));

    apiFetch<{ requests: PublicActiveRequest[] }>('/requests/public/active')
      .then((res) => setActiveRequests(res.requests.slice(0, 3)))
      .catch(() => setActiveRequests([]));
  }, []);

  const compatibleDonors = getCompatibleDonorGroups(selectedGroup, 'RBC');

  return (
    <div className="bg-white dark:bg-slate-950">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-br from-white via-red-50/40 to-blue-50/50 py-16 dark:border-slate-800 dark:from-slate-950 dark:via-red-950/15 dark:to-slate-900 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              <Radio className="h-3.5 w-3.5 animate-pulse text-red-600" />
              PostGIS Geospatial Matching • Multi-Wave BullMQ Escalation
            </div>

            <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
              {BRAND_CONFIG.tagline}
            </h1>

            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              {BRAND_CONFIG.description} Donor identities and phone numbers stay protected until verified acceptance.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                href="/emergency-request"
                className="inline-flex items-center gap-2 rounded-2xl bg-red-700 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-red-700/20 transition hover:bg-red-800"
              >
                <Droplets className="h-5 w-5" />
                Request Emergency Blood
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/login?tab=donor"
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-brand-blue bg-white px-6 py-3.5 text-base font-semibold text-brand-blue transition hover:bg-blue-50 dark:border-blue-400 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
              >
                <HeartHandshake className="h-5 w-5" />
                Become a Verified Donor
              </Link>
              <Link
                href="/find-blood"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-700 hover:text-red-700 dark:text-slate-300 dark:hover:text-red-400"
              >
                <MapPin className="h-4 w-4" />
                Search Nearby Donors
              </Link>
            </div>
          </div>

          {/* Live Coordination Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/60 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-red-600" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Live Emergency Coordination Feed
                  </h2>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  DB Live
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {activeRequests.length > 0 ? (
                  activeRequests.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-800/50"
                    >
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-2.5 py-1 text-xs font-bold text-white">
                          {formatBloodGroup(req.bloodGroup)} • {req.unitsRequired}u
                        </span>
                        <span className="text-xs font-semibold text-blue-900 dark:text-blue-300">
                          Wave {req.currentWave} ({req.searchRadiusKm} km)
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                        {req.hospitalName}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>{req.city}</span>
                        <span>{req.hospitalVerified ? 'Hospital Verified' : 'Attendant Request'}</span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    Connect PostgreSQL or start the API to inspect live database requests.
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Protected: patient phones omitted from public feed</span>
                <Link href="/emergency-request" className="font-semibold text-red-700 hover:underline dark:text-red-400">
                  Submit Request →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Real Database-Derived Impact Statistics */}
      <section className="border-b border-slate-200/80 bg-brand-blue py-12 text-white dark:border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">Real-Time Platform Metrics</h2>
              <p className="text-xs text-blue-200">
                Computed directly from the PostgreSQL database (seeded entries are labeled as Demo records).
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: 'Registered Donors', value: stats ? stats.totalDonors : '—' },
              { label: 'Medically Eligible Now', value: stats ? stats.eligibleDonors : '—' },
              { label: 'Active Blood Requests', value: stats ? stats.activeRequests : '—' },
              { label: 'Verified Hospitals', value: stats ? stats.verifiedHospitals : '—' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm"
              >
                <div className="text-3xl font-extrabold tracking-tight">{item.value}</div>
                <div className="mt-1 text-xs font-medium text-blue-100">{item.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How RaktMitra Works */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
              Coordination Workflow
            </span>
            <h2 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
              How Multi-Wave Matching Works
            </h2>
            <p className="mt-3 text-slate-600 dark:text-slate-400">
              Instead of blasting every donor at once, RaktMitra expands outward in disciplined waves using PostGIS distance indexing and BullMQ escalation timers.
            </p>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Verified Request Intake',
                desc: 'Hospital or attendant submits patient blood group, units, urgency, and location. Duplicate checks prevent spam.',
                icon: ShieldCheck,
              },
              {
                step: '02',
                title: 'Wave 1 (5 km PostGIS)',
                desc: 'Compatible, available, rule-eligible donors within 5 km receive priority notifications without exposing phone numbers.',
                icon: MapPin,
              },
              {
                step: '03',
                title: 'Auto-Wave Escalation',
                desc: 'If units remain uncommitted after the wait window, BullMQ expands radius to 15 km (Wave 2) and 30 km (Escalated).',
                icon: BellRing,
              },
              {
                step: '04',
                title: 'Accepted & Live Tracking',
                desc: 'Only when an eligible donor accepts or marks On The Way are contacts revealed, updating the requester via Socket.IO.',
                icon: CheckCircle2,
              },
            ].map((card) => (
              <div
                key={card.step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-red-700 dark:text-red-400">
                    STEP {card.step}
                  </span>
                  <card.icon className="h-5 w-5 text-brand-blue dark:text-blue-400" />
                </div>
                <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Blood Group Compatibility Matrix */}
      <section className="border-y border-slate-200/80 bg-slate-50/70 py-16 dark:border-slate-800 dark:bg-slate-900/40 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="text-xs font-bold uppercase tracking-widest text-blue-900 dark:text-blue-400">
                Medically Reviewed RBC Matrix
              </span>
              <h2 className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                Red Blood Cell Compatibility Explorer
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Select a patient&apos;s blood group to view compatible packed Red Blood Cell (RBC) donor groups.
              </p>
              <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-blue-950 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200">
                <strong>Clinical Boundary:</strong> Red-cell compatibility rules are kept strictly separate from Plasma (FFP) and Platelet protocols inside the domain engine.
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recipient Blood Group
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-8">
                {BLOOD_GROUPS.map((bg) => (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => setSelectedGroup(bg)}
                    className={`rounded-xl py-2.5 text-sm font-bold transition ${
                      selectedGroup === bg
                        ? 'bg-red-700 text-white shadow-sm'
                        : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-red-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {formatBloodGroup(bg)}
                  </button>
                ))}
              </div>

              <div className="mt-6 rounded-2xl bg-slate-50 p-5 dark:bg-slate-800/70">
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Compatible RBC Donors for{' '}
                  <span className="font-extrabold text-red-700 dark:text-red-400">
                    {formatBloodGroup(selectedGroup)}
                  </span>
                  :
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {compatibleDonors.map((donorBg) => (
                    <span
                      key={donorBg}
                      className="rounded-xl border border-red-200 bg-white px-3.5 py-1.5 text-sm font-bold text-red-700 dark:border-red-900/60 dark:bg-slate-900 dark:text-red-300"
                    >
                      {formatBloodGroup(donorBg)}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Key Features */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-center text-3xl font-extrabold text-slate-900 dark:text-white">
            Production-Grade Healthcare Engineering
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                icon: Lock,
                title: 'Privacy-Protected Donor Outreach',
                desc: 'Public search shows only coarse ~1 km area circles. Phone numbers are masked until donor acceptance and verification.',
              },
              {
                icon: Sparkles,
                title: 'Versioned Medical Eligibility Engine',
                desc: 'Admin-editable age, interval, and deferral rules reviewed by medical advisors. Uncertain donors stay Pending Verification.',
              },
              {
                icon: Users,
                title: 'Role-Based Dashboards & Audit Logs',
                desc: 'Dedicated Donor, Requester, Hospital, and Admin workspaces backed by JWT RBAC, abuse reporting, and audit trails.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <feat.icon className="h-6 w-6 text-red-700 dark:text-red-400" />
                <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {feat.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sample Illustrative Scenarios (Explicitly Marked Sample Content) */}
      <section className="border-t border-slate-200/80 bg-slate-50/70 py-14 dark:border-slate-800 dark:bg-slate-900/30">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              Illustrative Coordination Scenarios
            </h2>
            <span className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Sample Illustrative Content
            </span>
          </div>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm italic text-slate-600 dark:text-slate-300">
                &ldquo;Sample Scenario: During an urgent trauma requirement, Wave 1 reached 12 eligible O-negative donors within 5 km while keeping all donor numbers private until confirmation.&rdquo;
              </p>
              <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sample Hospital Blood Bank Coordinator Workflow
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-sm italic text-slate-600 dark:text-slate-300">
                &ldquo;Sample Scenario: After completing a donation, the eligibility engine automatically records the 90-day deferral interval and sends upcoming eligibility reminders.&rdquo;
              </p>
              <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sample Voluntary Donor Journey
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Developer / Creator Section */}
      <section className="py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl border border-slate-200 bg-gradient-to-r from-slate-900 to-brand-blue p-8 text-white shadow-lg">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
              <div>
                <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-100">
                  Developer & Architect
                </span>
                <h2 className="mt-3 text-2xl font-extrabold">{DEVELOPER_INFO.name}</h2>
                <p className="mt-1 text-sm text-blue-100">{DEVELOPER_INFO.attributionLine}</p>
                <p className="mt-2 text-xs text-blue-200">
                  For project queries, feedback, and technical support:
                </p>
              </div>
              <div className="flex flex-col gap-2.5 text-sm">
                <a
                  href={DEVELOPER_INFO.emailHref}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 font-medium text-white transition hover:bg-white/20"
                >
                  <Mail className="h-4 w-4" />
                  {DEVELOPER_INFO.email}
                </a>
                <a
                  href={DEVELOPER_INFO.phoneHref}
                  className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 font-medium text-white transition hover:bg-white/20"
                >
                  <Phone className="h-4 w-4" />
                  {DEVELOPER_INFO.phone}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
