import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileLock2,
  History,
  Lock,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Logo size="md" />
          <div className="flex items-center gap-3">
            {user ? (
              <Link to="/dashboard" className="tv-btn-primary">
                Open Vault
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 hover:text-navy-900"
                >
                  Log in
                </Link>
                <Link to="/register" className="tv-btn-navy">
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-vault-hero relative overflow-hidden py-20 text-white sm:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-300 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              Server-Enforced Authorization &amp; Tamper-Evident Audit Ledger
            </div>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
              Your Documents.
              <br />
              Your Permissions.
              <br />
              <span className="text-blue-400">Your Control.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
              TrustVault is an enterprise-grade confidential document vault built on zero-trust
              server authorization, instant access revocation, private object storage, and
              SHA-256 hash-chained audit logs.
            </p>
            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                to={user ? '/dashboard' : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500"
              >
                {user ? 'Go to Dashboard' : 'Start Securing Documents'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-navy-700 bg-navy-850/90 px-6 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-navy-800"
              >
                Sign In to Existing Vault
              </Link>
            </div>
          </div>

          {/* Enterprise Security Architecture Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-navy-700/80 bg-navy-850/85 p-6 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-navy-700/80 pb-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400">
                    <Lock className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                      Zero-Trust Policy Engine
                    </p>
                    <p className="text-[11px] text-slate-400">Live PostgreSQL Authorization</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Enforced
                </span>
              </div>

              <div className="mt-4 space-y-2.5 text-xs">
                {[
                  { gate: 'G1', label: 'Session & Ownership Verification', state: '200 / 403' },
                  { gate: 'G2', label: 'Immediate Permission Revocation', state: '0 ms lag' },
                  { gate: 'G3', label: 'View-Only Download Blocking', state: 'Inline Only' },
                  { gate: 'G4', label: 'Owner-Only Share & Delete', state: 'Row Locked' },
                  { gate: 'G5', label: 'SHA-256 Append-Only Audit Chain', state: 'Verified' },
                ].map((row) => (
                  <div
                    key={row.gate}
                    className="flex items-center justify-between rounded-xl border border-navy-700/60 bg-navy-900/70 px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-blue-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-300">
                        {row.gate}
                      </span>
                      <span className="font-medium text-slate-200">{row.label}</span>
                    </div>
                    <span className="font-mono text-[11px] text-emerald-400">{row.state}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Highlights */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
              Security engineered into every request
            </h2>
            <p className="mt-3 text-base text-slate-600">
              No public bucket links, no cached bearer URLs, and no client-trusted permission flags.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: FileLock2,
                title: 'Private by Default',
                desc: 'Every uploaded file is stored under an unpredictable UUID key in private storage and streamed only after server verification.',
              },
              {
                icon: Eye,
                title: 'Granular View vs Download',
                desc: 'Share confidential PDFs, images, or text in View-Only mode where download endpoints are blocked at the API layer.',
              },
              {
                icon: ShieldOff,
                title: 'Immediate Revocation',
                desc: 'Revoking a collaborator updates PostgreSQL immediately and invalidates every prior URL or endpoint request on the spot.',
              },
              {
                icon: History,
                title: 'Hash-Chained Audit Trail',
                desc: 'Every upload, view, download, share, revocation, and denied attempt is recorded in an append-only SHA-256 chain.',
              },
            ].map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="tv-card-interactive p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-navy-900">{feature.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works & Security Guarantees */}
      <section className="border-t border-slate-200 bg-slate-50/80 py-20">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div>
            <h2 className="text-2xl font-bold text-navy-900">How TrustVault Works</h2>
            <div className="mt-8 space-y-6">
              {[
                {
                  step: '01',
                  title: 'Upload with Magic-Byte Verification',
                  desc: 'Files are validated by extension, MIME type, and binary signature before entering private storage.',
                },
                {
                  step: '02',
                  title: 'Grant Least-Privilege Access',
                  desc: 'Share by registered email with explicit VIEW or DOWNLOAD capability—only document owners can grant shares.',
                },
                {
                  step: '03',
                  title: 'Monitor & Revoke in Real Time',
                  desc: 'Inspect the cryptographic audit log for your documents and revoke access at any moment with zero propagation lag.',
                },
              ].map((item) => (
                <div key={item.step} className="flex gap-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 font-mono text-xs font-bold text-blue-400 shadow-sm">
                    {item.step}
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-navy-900">{item.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="tv-card p-8">
            <div className="flex items-center gap-2.5 text-sm font-semibold text-navy-900">
              <Lock className="h-4 w-4 text-blue-600" />
              Hard-Gate Security Guarantees
            </div>
            <ul className="mt-6 space-y-4">
              {[
                'Centralized server-side authorization checks on every document endpoint',
                'HTTP-only, Secure, SameSite session cookies with Argon2id password hashing',
                'HMAC-bound CSRF protection on every state-changing API request',
                'Database triggers blocking UPDATE and DELETE on audit_logs',
                'Cryptographic SHA-256 chain verification detecting any log tampering',
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
        TrustVault Secure Document Platform • Built with zero-trust server authorization
      </footer>
    </div>
  );
};
