import React from 'react';
import Link from 'next/link';
import { Mail, Phone, ShieldAlert } from 'lucide-react';
import { BRAND_CONFIG, DEVELOPER_INFO } from '@raktmitra/shared';
import { RaktMitraLogo } from '@/components/brand/RaktMitraLogo';

export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <RaktMitraLogo size={34} />
            <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-400">
              {BRAND_CONFIG.tagline}
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {BRAND_CONFIG.description}
            </p>
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{BRAND_CONFIG.medicalDisclaimer}</span>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Platform
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              <li>
                <Link href="/find-blood" className="hover:text-red-700 dark:hover:text-red-400">
                  Find Compatible Donors
                </Link>
              </li>
              <li>
                <Link href="/emergency-request" className="hover:text-red-700 dark:hover:text-red-400">
                  Submit Emergency Request
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-red-700 dark:hover:text-red-400">
                  Donor & Hospital Portal
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-red-700 dark:hover:text-red-400">
                  About Architecture & Mission
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-red-700 dark:hover:text-red-400">
                  Contact & Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-900 dark:text-white">
              Developer & Support
            </h3>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
              {DEVELOPER_INFO.attributionLine}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {DEVELOPER_INFO.role}
            </p>
            <div className="mt-3 space-y-2 text-sm">
              <a
                href={DEVELOPER_INFO.emailHref}
                className="flex items-center gap-2 text-blue-900 hover:underline dark:text-blue-300"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span className="truncate">{DEVELOPER_INFO.email}</span>
              </a>
              <a
                href={DEVELOPER_INFO.phoneHref}
                className="flex items-center gap-2 text-blue-900 hover:underline dark:text-blue-300"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span>{DEVELOPER_INFO.phone}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {BRAND_CONFIG.appName}. Engineered by {DEVELOPER_INFO.name}.
          </p>
          <p>Privacy-First Coarse Geolocation • PostGIS + BullMQ + Socket.IO</p>
        </div>
      </div>
    </footer>
  );
}
