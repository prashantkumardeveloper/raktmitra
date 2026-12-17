'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail, Phone, Send, UserCheck } from 'lucide-react';
import { DEVELOPER_INFO, supportFeedbackSchema } from '@raktmitra/shared';
import type { z } from 'zod';
import { apiFetch } from '@/lib/api';

type SupportValues = z.infer<typeof supportFeedbackSchema>;

export default function ContactSupportPage() {
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SupportValues>({
    resolver: zodResolver(supportFeedbackSchema),
  });

  const onSubmit = async (values: SupportValues) => {
    setErrorMsg(null);
    setSubmittedMsg(null);
    try {
      const res = await apiFetch<{ message: string }>('/public/support', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSubmittedMsg(res.message);
      reset();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit feedback.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <span className="text-xs font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
          Contact & Support
        </span>
        <h1 className="mt-2 text-4xl font-extrabold text-slate-900 dark:text-white">
          Technical Support & Feedback
        </h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">
          Reach out for platform questions, hospital onboarding assistance, or technical feedback.
        </p>
      </div>

      <div className="mt-10 grid gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <div className="rounded-2xl bg-red-50 p-3 text-red-700 dark:bg-red-950/60 dark:text-red-300">
                <UserCheck className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Developer Contact
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {DEVELOPER_INFO.name}
                </h2>
              </div>
            </div>

            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              {DEVELOPER_INFO.attributionLine} For project queries, feedback and technical support:
            </p>

            <div className="mt-5 space-y-3 text-sm">
              <a
                href={DEVELOPER_INFO.emailHref}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 font-medium text-blue-900 transition hover:bg-blue-50 dark:border-slate-800 dark:text-blue-300 dark:hover:bg-slate-800"
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span>Support Email: {DEVELOPER_INFO.email}</span>
              </a>
              <a
                href={DEVELOPER_INFO.phoneHref}
                className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 font-medium text-blue-900 transition hover:bg-blue-50 dark:border-slate-800 dark:text-blue-300 dark:hover:bg-slate-800"
              >
                <Phone className="h-4 w-4 shrink-0" />
                <span>Support Phone: {DEVELOPER_INFO.phone}</span>
              </a>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8"
          >
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Send Feedback</h2>

            {submittedMsg && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {submittedMsg}
              </div>
            )}

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Your Name
                </label>
                <input
                  {...register('name')}
                  placeholder="Enter your full name"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <input
                  {...register('email')}
                  type="email"
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>
            </div>

            <div className="mt-4">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Subject
              </label>
              <input
                {...register('subject')}
                placeholder="Topic of inquiry or feedback"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.subject && (
                <p className="mt-1 text-xs text-red-600">{errors.subject.message}</p>
              )}
            </div>

            <div className="mt-4">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Message
              </label>
              <textarea
                {...register('message')}
                rows={4}
                placeholder="Describe your feedback or support question..."
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.message && (
                <p className="mt-1 text-xs text-red-600">{errors.message.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-red-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {isSubmitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
