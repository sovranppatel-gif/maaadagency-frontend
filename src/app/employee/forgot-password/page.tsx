"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { ApiError, http } from "@/lib/http";

type ResetStep = "EMAIL" | "OTP" | "NEW_PASSWORD" | "DONE";

export default function EmployeeForgotPasswordPage() {
  const [step, setStep] = useState<ResetStep>("EMAIL");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function handleRequestOtp(event?: FormEvent) {
    event?.preventDefault();
    setError("");
    setNotice("");
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) {
      setError("Enter your registered Employee email address.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await http.post<{ message: string }>(
        "/auth/forgot-password/request-otp",
        { email: cleaned },
        { skipAuthRetry: true }
      );
      setNotice(
        res.message ||
          "If an active Employee account matches this email, a 6-digit verification OTP has been dispatched."
      );
      setCooldown(60);
      setStep("OTP");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not send verification OTP. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(event: FormEvent) {
    event.preventDefault();
    setError("");
    const cleanedOtp = otp.replace(/\D/g, "");
    if (cleanedOtp.length !== 6) {
      setError("Please enter the 6-digit numeric OTP from your email.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await http.post<{ verified: boolean; resetToken: string; expiresInMinutes: number }>(
        "/auth/forgot-password/verify-otp",
        { email: email.trim().toLowerCase(), otp: cleanedOtp },
        { skipAuthRetry: true }
      );
      setResetToken(res.resetToken);
      setNotice(`Code verified. Complete your new password within ${res.expiresInMinutes} minutes.`);
      setStep("NEW_PASSWORD");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "OTP verification failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (newPassword.length < 12) {
      setError("New password must be at least 12 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await http.post<{ message: string }>(
        "/auth/forgot-password/reset",
        {
          email: email.trim().toLowerCase(),
          resetToken,
          newPassword,
        },
        { skipAuthRetry: true }
      );
      setNotice(res.message || "Your password has been updated.");
      setStep("DONE");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset password.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0e0f11] px-4 py-12 text-[#eceae4]">
      <div className="w-full max-w-md rounded-2xl border border-[#26282d] bg-[#131417] p-6 shadow-2xl sm:p-7">
        <div className="text-center">
          <Image
            src="/images/logo.png"
            alt="Maa Ad Agency"
            width={180}
            height={80}
            className="mx-auto h-11 w-auto"
            priority
          />
          <span className="mx-auto mt-5 flex h-11 w-11 items-center justify-center rounded-full bg-[#1a1c20] text-[#eceae4]">
            {step === "DONE" ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : step === "OTP" ? (
              <ShieldCheck className="h-5 w-5 text-[#c5161d]" />
            ) : (
              <KeyRound className="h-5 w-5" />
            )}
          </span>
          <h1 className="mt-4 text-lg font-bold text-white">
            {step === "EMAIL" && "Forgot Employee Password"}
            {step === "OTP" && "Verify 6-Digit OTP"}
            {step === "NEW_PASSWORD" && "Create New Password"}
            {step === "DONE" && "Password Updated"}
          </h1>
          <p className="mt-1.5 text-xs leading-5 text-[#a9aaae]">
            {step === "EMAIL" && "Enter your registered Employee email address to receive a one-time 6-digit verification code."}
            {step === "OTP" && `Enter the 6-digit code dispatched for ${email.trim().toLowerCase()}.`}
            {step === "NEW_PASSWORD" && "Choose a strong password (minimum 12 characters). All existing sessions will be signed out."}
            {step === "DONE" && "You can now sign in to the Employee Portal with your new password."}
          </p>
        </div>

        {/* Step Indicator */}
        {step !== "DONE" && (
          <div className="mt-5 grid grid-cols-3 gap-1.5" aria-hidden>
            {(["EMAIL", "OTP", "NEW_PASSWORD"] as const).map((s, idx) => {
              const activeIdx = step === "EMAIL" ? 0 : step === "OTP" ? 1 : 2;
              return (
                <div
                  key={s}
                  className={`h-1 rounded-full transition-colors ${
                    idx <= activeIdx ? "bg-[#c5161d]" : "bg-[#26282d]"
                  }`}
                />
              );
            })}
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </p>
        )}
        {notice && step !== "DONE" && (
          <p role="status" className="mt-4 rounded-xl border border-white/10 bg-[#1a1c20] px-3.5 py-2.5 text-xs text-[#d6d7db]">
            {notice}
          </p>
        )}

        {step === "EMAIL" && (
          <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-[#c9cad0]">
              Work Email Address
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777981]" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@maaadagency.com"
                  className="w-full rounded-xl border border-[#2b2e35] bg-[#191b20] py-2.5 pl-9 pr-3 text-sm text-white placeholder-[#686a72] outline-none focus:border-[#c5161d]"
                />
              </div>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c5161d] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#9c1116] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Send Verification Code
            </button>
          </form>
        )}

        {step === "OTP" && (
          <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-[#c9cad0]">
              6-Digit Email OTP
              <input
                type="text"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="••••••"
                className="mt-1.5 w-full rounded-xl border border-[#2b2e35] bg-[#191b20] px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.4em] text-white placeholder-[#686a72] outline-none focus:border-[#c5161d]"
              />
            </label>
            <button
              type="submit"
              disabled={submitting || otp.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c5161d] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#9c1116] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Verify Code
            </button>
            <div className="flex items-center justify-between pt-1 text-xs text-[#a9aaae]">
              <button
                type="button"
                onClick={() => {
                  setStep("EMAIL");
                  setError("");
                  setOtp("");
                }}
                className="inline-flex items-center gap-1 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Change email
              </button>
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => void handleRequestOtp()}
                className="inline-flex items-center gap-1 font-semibold text-[#eceae4] hover:text-white disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
            </div>
          </form>
        )}

        {step === "NEW_PASSWORD" && (
          <form onSubmit={handleResetPassword} className="mt-5 space-y-4">
            <label className="block text-xs font-semibold text-[#c9cad0]">
              New Password (min 12 chars)
              <div className="relative mt-1.5">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={12}
                  maxLength={128}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 12 characters"
                  className="w-full rounded-xl border border-[#2b2e35] bg-[#191b20] py-2.5 pl-3 pr-10 text-sm text-white placeholder-[#686a72] outline-none focus:border-[#c5161d]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8b8d94] hover:text-white"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
            <label className="block text-xs font-semibold text-[#c9cad0]">
              Confirm New Password
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={12}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="mt-1.5 w-full rounded-xl border border-[#2b2e35] bg-[#191b20] px-3 py-2.5 text-sm text-white placeholder-[#686a72] outline-none focus:border-[#c5161d]"
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#c5161d] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#9c1116] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Reset Password
            </button>
          </form>
        )}

        {step === "DONE" && (
          <div className="mt-5 text-center">
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-300">
              {notice}
            </p>
            <Link
              href="/employee/login"
              className="mt-5 inline-flex w-full items-center justify-center rounded-xl bg-[#c5161d] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#9c1116]"
            >
              Continue to Employee Login
            </Link>
          </div>
        )}

        {step !== "DONE" && (
          <div className="mt-6 border-t border-[#26282d] pt-4 text-center">
            <Link href="/employee/login" className="text-xs font-semibold text-[#a9aaae] hover:text-white">
              Back to Employee Sign In
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}
