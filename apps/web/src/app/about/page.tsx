import React from 'react';
import { Code2, Database, Layers, Mail, Phone, Radio, Shield } from 'lucide-react';
import { BRAND_CONFIG, DEVELOPER_INFO } from '@raktmitra/shared';

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
        About RaktMitra
      </span>
      <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
        {BRAND_CONFIG.tagline}
      </h1>
      <p className="mt-4 text-lg leading-relaxed text-slate-600 dark:text-slate-300">
        {BRAND_CONFIG.description}
      </p>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Project Mission</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            RaktMitra aims to eliminate chaotic social-media broadcasts during medical emergencies by providing structured, privacy-respecting, hospital-verifiable donor coordination backed by medically reviewed eligibility rules.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Problem Statement</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Families searching for urgent blood often face fragmented WhatsApp forwards, unverified requests, donor fatigue from untargeted alerts, and severe privacy leaks when personal phone numbers are posted publicly.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Proposed Solution</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            A multi-wave geospatial dispatch engine using PostGIS to locate compatible, eligible donors nearby, BullMQ to expand radius automatically if needed, and Socket.IO to synchronize acceptance in real time while keeping contacts masked until accepted.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">How the Platform Works</h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-400">
            <li>1. Donors register with coarse public area, blood group, and donation history.</li>
            <li>2. Eligibility Engine evaluates age, interval, and deferrals against approved rules.</li>
            <li>3. Wave 1 notifies closest compatible donors; Wave 2 & Escalation widen radius automatically.</li>
            <li>4. Contacts are unlocked only after explicit donor acceptance.</li>
          </ul>
        </div>
      </div>

      {/* Technology Stack */}
      <section className="mt-12 rounded-3xl border border-slate-200 bg-slate-50 p-8 dark:border-slate-800 dark:bg-slate-900/50">
        <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Technology Used</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Code2, title: 'Frontend', desc: 'Next.js App Router, TypeScript, Tailwind CSS, React Hook Form, Zod, Leaflet (OSM)' },
            { icon: Layers, title: 'Backend', desc: 'Node.js, Express Service Layer, JWT Auth, RBAC, Helmet, Rate Limiting' },
            { icon: Database, title: 'Data & Geo', desc: 'PostgreSQL, Prisma ORM, PostGIS Geography GIST Indexes' },
            { icon: Radio, title: 'Async & Live', desc: 'Redis, BullMQ Wave Scheduler, Socket.IO, SMTP/SMS/Web Push' },
          ].map((t) => (
            <div key={t.title} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <t.icon className="h-5 w-5 text-red-700 dark:text-red-400" />
              <h3 className="mt-2 font-bold text-slate-900 dark:text-white">{t.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{t.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Developed By Section */}
      <section className="mt-12 rounded-3xl border border-slate-200 bg-brand-blue p-8 text-white">
        <div className="flex items-start gap-3">
          <Shield className="mt-1 h-6 w-6 shrink-0 text-blue-300" />
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-200">
              Developed By
            </span>
            <h2 className="mt-1 text-2xl font-extrabold">{DEVELOPER_INFO.name}</h2>
            <p className="mt-1 text-sm text-blue-100">{DEVELOPER_INFO.attributionLine}</p>
            <p className="mt-3 text-sm text-blue-100">
              For project queries, feedback, and technical support:
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-sm">
              <a
                href={DEVELOPER_INFO.emailHref}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 font-medium hover:bg-white/20"
              >
                <Mail className="h-4 w-4" />
                {DEVELOPER_INFO.email}
              </a>
              <a
                href={DEVELOPER_INFO.phoneHref}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 font-medium hover:bg-white/20"
              >
                <Phone className="h-4 w-4" />
                {DEVELOPER_INFO.phone}
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
