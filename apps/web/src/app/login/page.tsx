'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, HeartHandshake, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import {
  BLOOD_GROUPS,
  formatBloodGroup,
  loginSchema,
  registerDonorSchema,
  registerHospitalSchema,
  registerRequesterSchema,
} from '@raktmitra/shared';
import type { z } from 'zod';
import { CITY_PRESETS, apiFetch } from '@/lib/api';
import { useAuthTheme, type AuthUser } from '@/components/providers/AuthThemeProvider';

type AuthTab = 'login' | 'donor' | 'requester' | 'hospital';

export default function LoginRegisterPage() {
  const router = useRouter();
  const { setSession } = useAuthTheme();
  const [tab, setTab] = useState<AuthTab>('login');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Login Form
  const loginForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  // Donor Form
  const donorForm = useForm<z.infer<typeof registerDonorSchema>>({
    resolver: zodResolver(registerDonorSchema),
    defaultValues: {
      bloodGroup: 'O_POS',
      city: 'New Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      isAvailable: true,
      isFirstTimeDonorConfirmed: true,
      consentAccepted: true,
    },
  });

  // Requester Form
  const requesterForm = useForm<z.infer<typeof registerRequesterSchema>>({
    resolver: zodResolver(registerRequesterSchema),
    defaultValues: {
      city: 'New Delhi',
      relationToPatient: 'Family / Attendant',
      consentAccepted: true,
    },
  });

  // Hospital Form
  const hospitalForm = useForm<z.infer<typeof registerHospitalSchema>>({
    resolver: zodResolver(registerHospitalSchema),
    defaultValues: {
      city: 'New Delhi',
      latitude: 28.6139,
      longitude: 77.209,
      consentAccepted: true,
    },
  });

  const redirectByRole = (role: AuthUser['role']) => {
    router.push(`/dashboard/${role.toLowerCase()}`);
  };

  const handleLogin = async (values: z.infer<typeof loginSchema>) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(res.token, res.user);
      redirectByRole(res.user.role);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Login failed');
    }
  };

  const handleDonorRegister = async (values: z.infer<typeof registerDonorSchema>) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/register/donor', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(res.token, res.user);
      redirectByRole('DONOR');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Donor registration failed');
    }
  };

  const handleRequesterRegister = async (values: z.infer<typeof registerRequesterSchema>) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/register/requester', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(res.token, res.user);
      redirectByRole('REQUESTER');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Requester registration failed');
    }
  };

  const handleHospitalRegister = async (values: z.infer<typeof registerHospitalSchema>) => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/register/hospital', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSession(res.token, res.user);
      redirectByRole('HOSPITAL');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hospital registration failed');
    }
  };

  const fillDemoAccount = (email: string) => {
    setTab('login');
    loginForm.setValue('email', email);
    loginForm.setValue('password', 'RaktMitraDemo#2026');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white">
          RaktMitra Role-Based Access Portal
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Sign in or register as a Voluntary Donor, Patient/Attendant Requester, Hospital Blood Bank, or Admin.
        </p>
      </div>

      {/* Role Tabs */}
      <div className="mt-8 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4">
        {[
          { id: 'login', label: 'Sign In', icon: KeyRound },
          { id: 'donor', label: 'Donor Signup', icon: HeartHandshake },
          { id: 'requester', label: 'Patient / Attendant', icon: UserPlus },
          { id: 'hospital', label: 'Hospital Signup', icon: Building2 },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTab(item.id as AuthTab);
              setErrorMsg(null);
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${
              tab === item.id
                ? 'bg-red-700 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        {tab === 'login' && (
          <div className="grid gap-8 md:grid-cols-12">
            <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4 md:col-span-7">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                Sign In to Your Dashboard
              </h2>
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <input
                  {...loginForm.register('email')}
                  type="email"
                  placeholder="name@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {loginForm.formState.errors.email && (
                  <p className="mt-1 text-xs text-red-600">
                    {loginForm.formState.errors.email.message}
                  </p>
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <input
                  {...loginForm.register('password')}
                  type="password"
                  placeholder="Enter password"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {loginForm.formState.errors.password && (
                  <p className="mt-1 text-xs text-red-600">
                    {loginForm.formState.errors.password.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loginForm.formState.isSubmitting}
                className="w-full rounded-xl bg-red-700 py-3 text-sm font-bold text-white transition hover:bg-red-800"
              >
                {loginForm.formState.isSubmitting ? 'Signing In...' : 'Sign In'}
              </button>
            </form>

            {/* Clearly labeled Demo Seed Accounts for Testing */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950 md:col-span-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                <ShieldCheck className="h-4 w-4" />
                Sample Demo Accounts
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Click any seeded demo role below to populate login credentials (for local evaluation):
              </p>
              <div className="mt-3 space-y-2">
                {[
                  { label: 'Donor (O- Eligible)', email: 'donor.aarav@demo.raktmitra.org' },
                  { label: 'Requester (Family)', email: 'requester.meera@demo.raktmitra.org' },
                  { label: 'Hospital (Verified)', email: 'hospital.citycare@demo.raktmitra.org' },
                  { label: 'Admin (Moderator)', email: 'admin@demo.raktmitra.org' },
                ].map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemoAccount(acc.email)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-red-300 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {acc.label}
                    </span>
                    <span className="text-red-700 dark:text-red-400">Fill →</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'donor' && (
          <form onSubmit={donorForm.handleSubmit(handleDonorRegister)} className="space-y-4">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Voluntary Donor Registration
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Full Name</label>
                <input
                  {...donorForm.register('fullName')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Email</label>
                <input
                  {...donorForm.register('email')}
                  type="email"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Password (8+ chars, Uppercase & Number)</label>
                <input
                  {...donorForm.register('password')}
                  type="password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Mobile Number (Protected)</label>
                <input
                  {...donorForm.register('phone')}
                  placeholder="+919876543210"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Blood Group</label>
                <select
                  {...donorForm.register('bloodGroup')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {formatBloodGroup(bg)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Date of Birth</label>
                <input
                  {...donorForm.register('dateOfBirth')}
                  type="date"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <select
                  {...donorForm.register('city')}
                  onChange={(e) => {
                    donorForm.setValue('city', e.target.value);
                    const p = CITY_PRESETS.find((c) => c.name === e.target.value);
                    if (p) {
                      donorForm.setValue('latitude', p.latitude);
                      donorForm.setValue('longitude', p.longitude);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold">Approximate Area / Locality</label>
                <input
                  {...donorForm.register('areaLabel')}
                  placeholder="e.g. Green Park"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Last Donation Date (leave blank if first time)</label>
                <input
                  {...donorForm.register('lastDonationDate')}
                  type="date"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div className="flex items-end gap-4 pb-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" {...donorForm.register('isFirstTimeDonorConfirmed')} />
                  First-time / history confirmed
                </label>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" {...donorForm.register('isAvailable')} />
                  Available now
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" {...donorForm.register('consentAccepted')} />
              I consent to coarse neighborhood matching and protected emergency notifications.
            </label>

            <button
              type="submit"
              disabled={donorForm.formState.isSubmitting}
              className="rounded-xl bg-red-700 px-6 py-3 text-sm font-bold text-white hover:bg-red-800"
            >
              {donorForm.formState.isSubmitting ? 'Registering...' : 'Complete Donor Registration'}
            </button>
          </form>
        )}

        {tab === 'requester' && (
          <form onSubmit={requesterForm.handleSubmit(handleRequesterRegister)} className="space-y-4">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Patient / Attendant Registration
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Full Name</label>
                <input
                  {...requesterForm.register('fullName')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Email</label>
                <input
                  {...requesterForm.register('email')}
                  type="email"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Password (8+ chars)</label>
                <input
                  {...requesterForm.register('password')}
                  type="password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Mobile Number</label>
                <input
                  {...requesterForm.register('phone')}
                  placeholder="+919876543210"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <input
                  {...requesterForm.register('city')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Relation to Patient</label>
                <input
                  {...requesterForm.register('relationToPatient')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" {...requesterForm.register('consentAccepted')} />
              I agree to use donor contact details strictly for this medical coordination.
            </label>
            <button
              type="submit"
              disabled={requesterForm.formState.isSubmitting}
              className="rounded-xl bg-brand-blue px-6 py-3 text-sm font-bold text-white hover:bg-blue-900"
            >
              Register as Requester
            </button>
          </form>
        )}

        {tab === 'hospital' && (
          <form onSubmit={hospitalForm.handleSubmit(handleHospitalRegister)} className="space-y-4">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              Hospital / Blood Centre Registration
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold">Authorized Officer Name</label>
                <input
                  {...hospitalForm.register('fullName')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Official Email</label>
                <input
                  {...hospitalForm.register('email')}
                  type="email"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Password (8+ chars)</label>
                <input
                  {...hospitalForm.register('password')}
                  type="password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Hospital Contact Phone</label>
                <input
                  {...hospitalForm.register('phone')}
                  placeholder="+919876543210"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Hospital Name</label>
                <input
                  {...hospitalForm.register('hospitalName')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Clinical Registration Number</label>
                <input
                  {...hospitalForm.register('registrationNumber')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">Address</label>
                <input
                  {...hospitalForm.register('address')}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="text-xs font-semibold">City</label>
                <select
                  {...hospitalForm.register('city')}
                  onChange={(e) => {
                    hospitalForm.setValue('city', e.target.value);
                    const p = CITY_PRESETS.find((c) => c.name === e.target.value);
                    if (p) {
                      hospitalForm.setValue('latitude', p.latitude);
                      hospitalForm.setValue('longitude', p.longitude);
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {CITY_PRESETS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" {...hospitalForm.register('consentAccepted')} />
              Confirm hospital authorization for emergency verification.
            </label>
            <button
              type="submit"
              disabled={hospitalForm.formState.isSubmitting}
              className="rounded-xl bg-brand-blue px-6 py-3 text-sm font-bold text-white hover:bg-blue-900"
            >
              Submit Hospital for Verification
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
