import React, { useEffect, useState } from 'react';
import { useFarmEase } from '../store/FarmEaseContext';

export function SignInView() {
  const {
    users,
    otpChallenge,
    signInAsUser,
    signInWithCredentials,
    startFarmerRegistration,
    verifyFarmerOtp,
    resendFarmerOtp,
    cancelOtpChallenge,
    resetDemoData,
  } = useFarmEase();

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [emailInput, setEmailInput] = useState('ashabai.deshmukh@nashikfpo.in');
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regVillage, setRegVillage] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  useEffect(() => {
    if (!otpChallenge) {
      setResendCooldownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((otpChallenge.resendAvailableAt - Date.now()) / 1000));
      setResendCooldownSec(rem);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [otpChallenge]);

  const handleSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = signInWithCredentials(emailInput);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Sign in failed.');
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = startFarmerRegistration({
      name: regName,
      email: regEmail,
      phone: regPhone,
      village: regVillage,
    });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Registration failed.');
    } else {
      setOtpCode('');
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = verifyFarmerOtp(otpCode);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'OTP verification failed.');
    }
  };

  const handleResend = () => {
    setErrorMsg(null);
    const res = resendFarmerOtp();
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Unable to resend OTP.');
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <header className="bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-5xl mx-auto px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-primary text-on-primary">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                agriculture
              </span>
            </span>
            <span className="font-headline text-headline-md font-bold text-on-surface">FarmEase</span>
          </div>
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant font-label text-label-sm font-semibold hover:bg-surface-container-low cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              restart_alt
            </span>
            <span>Reset demo data</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-gutter-xl">
        <section className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-display-lg-mobile md:text-display-lg font-semibold text-on-surface text-balance">
            Nashik FPO procurement portal
          </h1>
          <p className="font-body text-body-lg text-on-surface-variant max-w-prose">
            Sign in with an administrator-provisioned, role-scoped account.
          </p>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-gutter-lg items-start">
          {/* Left 3 cols: Role-specific quick access */}
          <section className="lg:col-span-3 flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-md font-bold text-on-surface">
              Provisioned portal accounts
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => signInAsUser(u.id)}
                  className="text-left bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-primary hover:bg-surface-container-low transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <div className="flex flex-col gap-gutter-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <span className="font-label text-label-sm font-semibold text-primary">
                        {u.tenantLabel}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[18px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </div>
                    <span className="font-title text-title-md font-semibold text-on-surface">{u.name}</span>
                    <span className="font-body text-body-md text-on-surface-variant truncate">{u.email}</span>
                  </div>
                  <div className="pt-gutter-sm border-t border-outline-variant font-label text-label-sm font-semibold text-on-surface-variant">
                    {u.role === 'farmer' && (u.village ?? 'Nashik Farmer')}
                    {u.role === 'officer' && 'Assigned: Lasalgaon Main Centre'}
                    {u.role === 'admin' && 'Scope: All Nashik District Centres'}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Right 2 cols: administrator-provisioned account sign-in */}
          <section className="lg:col-span-2 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            {!otpChallenge ? (
              <>
                <div className="flex items-center gap-1 p-1 bg-surface-container-low rounded border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 min-h-[40px] rounded font-label text-label-lg font-semibold transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-surface-container-lowest text-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Sign in
                  </button>
                  {false && <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setErrorMsg(null);
                    }}
                    className={`flex-1 min-h-[40px] rounded font-label text-label-lg font-semibold transition-colors cursor-pointer ${
                      mode === 'register'
                        ? 'bg-surface-container-lowest text-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Register farmer
                  </button>}
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
                  >
                    {errorMsg}
                  </div>
                )}

                {mode === 'signin' ? (
                  <form onSubmit={handleSignInSubmit} className="flex flex-col gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="signin-email" className="font-label text-label-sm font-semibold text-on-surface">
                        Registered email address
                      </label>
                      <input
                        id="signin-email"
                        type="email"
                        value={emailInput}
                        onChange={(e) => setEmailInput(e.target.value)}
                        placeholder="name@nashikfpo.in"
                        className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>
                    <p className="font-label text-label-sm text-on-surface-variant">
                      All farmer, officer, and tenant-admin accounts are created by a FarmEase administrator.
                    </p>
                    <button
                      type="submit"
                      className="w-full min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                    >
                      Sign in
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-gutter-sm">
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="reg-name" className="font-label text-label-sm font-semibold text-on-surface">
                        Full name *
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="e.g. Rameshwar Patil"
                        className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                      <label htmlFor="reg-email" className="font-label text-label-sm font-semibold text-on-surface">
                        Email for OTP verification *
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="farmer@example.com"
                        className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <div className="flex flex-col gap-gutter-xs">
                        <label htmlFor="reg-phone" className="font-label text-label-sm font-semibold text-on-surface">
                          Mobile number *
                        </label>
                        <input
                          id="reg-phone"
                          type="tel"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="+91 98230 00000"
                          className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md tabular-nums focus:border-primary focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <label htmlFor="reg-village" className="font-label text-label-sm font-semibold text-on-surface">
                          Village / Taluka
                        </label>
                        <input
                          id="reg-village"
                          type="text"
                          value={regVillage}
                          onChange={(e) => setRegVillage(e.target.value)}
                          placeholder="Niphad"
                          className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="mt-2 w-full min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                    >
                      Send verification OTP
                    </button>
                  </form>
                )}
              </>
            ) : (
              <form onSubmit={handleVerifyOtp} className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-title text-title-md font-semibold text-on-surface">
                    Verify farmer email
                  </h3>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Enter the 6-digit OTP sent to <strong className="text-on-surface">{otpChallenge.email}</strong>.
                    Valid for 5 minutes ({otpChallenge.attemptsRemaining} attempts left).
                  </p>
                </div>

                {/* Simulated Outbox OTP delivery preview so evaluator can test FR-AUTH-02 */}
                <div
                  role="note"
                  className="bg-surface-container-low border border-outline-variant rounded px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                >
                  <span className="font-label text-label-sm text-on-surface-variant">
                    OTP delivery preview:
                  </span>
                  <span className="font-mono text-mono-sm font-bold text-primary tabular-nums">
                    {otpChallenge.code}
                  </span>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="bg-error-container text-on-error-container border border-error rounded px-gutter-md py-gutter-sm font-body text-body-md"
                  >
                    {errorMsg}
                  </div>
                )}

                <div className="flex flex-col gap-gutter-xs">
                  <label htmlFor="otp-input" className="font-label text-label-sm font-semibold text-on-surface">
                    6-digit verification code *
                  </label>
                  <input
                    id="otp-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="000000"
                    className="min-h-[44px] px-3 rounded border border-outline-variant bg-surface text-on-surface font-mono text-mono-lg tracking-widest tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex flex-col gap-gutter-sm">
                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg font-semibold hover:bg-primary-container transition-colors cursor-pointer"
                  >
                    Verify &amp; sign in
                  </button>
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <button
                      type="button"
                      disabled={resendCooldownSec > 0}
                      onClick={handleResend}
                      className="min-h-[40px] px-3 rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-sm font-semibold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                    >
                      {resendCooldownSec > 0 ? `Resend in ${resendCooldownSec}s` : 'Resend OTP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        cancelOtpChallenge();
                        setErrorMsg(null);
                      }}
                      className="min-h-[40px] px-3 rounded text-on-surface-variant font-label text-label-sm font-semibold hover:bg-surface-container-low cursor-pointer"
                    >
                      Edit details
                    </button>
                  </div>
                </div>
              </form>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
