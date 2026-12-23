"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button, Card } from "@/components/ui/primitives";

const isDemo =
  process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
  !process.env.NEXT_PUBLIC_SUPABASE_URL;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"otp" | "password">("otp");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpStep, setOtpStep] = useState<"email" | "code">("email");
  const [otpCode, setOtpCode] = useState("");
  const [loading, setLoading] = useState(false);

  const normalizedEmail = email.trim().toLowerCase();

  const sendOtpCode = async () => {
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      setOtpStep("code");
      setOtpCode("");
      toast.success("שלחנו קוד אימות בן 6 ספרות למייל שלך");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בשליחת הקוד");
    } finally {
      setLoading(false);
    }
  };

  const verifyOtpCode = async () => {
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      toast.error("נא להזין קוד בן 6 ספרות");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanCode,
        type: "email",
      });
      if (error) throw error;
      toast.success("התחברת בהצלחה");
      // replace (not push + refresh): one server round-trip, and login isn't kept in history.
      // "/" is dynamic, so the navigation already fetches fresh data with the new session.
      router.replace("/");
    } catch (err) {
      toast.error(
        err instanceof Error && err.message.toLowerCase().includes("expired")
          ? "הקוד פג תוקף — נא לשלוח קוד חדש"
          : "קוד אימות שגוי או שפג תוקפו"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      toast.success("נכנסת למצב ההדגמה");
      router.push("/");
      return;
    }

    if (mode === "otp") {
      if (otpStep === "email") {
        await sendOtpCode();
      } else {
        await verifyOtpCode();
      }
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) throw error;
      toast.success("התחברת בהצלחה");
      router.replace("/");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "שגיאה בהתחברות");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[var(--bg)] relative overflow-hidden">
      {/* Subtle decorative glow */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-emerald-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-teal-500/10 blur-3xl" />

      <div className="w-full max-w-md relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25">
            <Zap className="h-7 w-7 fill-white" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">SmartEC</h1>
          <p className="text-sm text-[var(--text-muted)]">
            ניהול וניטור מוני חשמל חכמים בזמן אמת
          </p>
        </div>

        <Card className="p-6 space-y-5">
          {isDemo && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3.5 text-xs text-amber-800 dark:text-amber-300 space-y-2">
              <div className="flex items-center gap-1.5 font-bold">
                <Sparkles className="h-4 w-4" />
                מצב הדגמה פעיל
              </div>
              <p className="leading-relaxed">
                המערכת טרם חוברה למפתחות Supabase/ThingsBoard — ניתן להיכנס ישירות להתרשם
                מכל המסכים והגרפים עם נתונים מדומים.
              </p>
              <Button
                type="button"
                className="w-full mt-1"
                onClick={() => router.push("/")}
              >
                כניסה ללוח הבקרה (הדגמה)
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </div>
          )}

          {/* Method tabs */}
          <div className="grid grid-cols-2 rounded-xl bg-[var(--surface-muted)] p-1 border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setMode("otp")}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === "otp"
                  ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              קוד חד-פעמי (6 ספרות)
            </button>
            <button
              type="button"
              onClick={() => setMode("password")}
              className={`py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mode === "password"
                  ? "bg-[var(--surface)] text-emerald-600 dark:text-emerald-400 shadow-xs"
                  : "text-[var(--text-muted)]"
              }`}
            >
              מייל וסיסמה
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "otp" && otpStep === "code" ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                  שלחנו קוד אימות בן 6 ספרות אל{" "}
                  <strong dir="ltr" className="inline-block">
                    {normalizedEmail}
                  </strong>
                  .
                </div>

                <div className="space-y-1.5">
                  <label
                    className="text-xs font-semibold text-[var(--text)]"
                    htmlFor="otp-code"
                  >
                    הזן את הקוד מהמייל
                  </label>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      maxLength={6}
                      dir="ltr"
                      value={otpCode}
                      onChange={(e) =>
                        setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      placeholder="123456"
                      className="w-full h-12 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-10 text-center text-2xl font-extrabold tracking-[0.4em] tabular-nums outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={loading || otpCode.length !== 6}
                  className="w-full h-11"
                >
                  {loading ? "מאמת..." : "אימות וכניסה"}
                </Button>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep("email");
                      setOtpCode("");
                    }}
                    className="inline-flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                    שינוי כתובת מייל
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={sendOtpCode}
                    className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3" />
                    שלח קוד חדש
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label
                    className="text-xs font-semibold text-[var(--text)]"
                    htmlFor="email"
                  >
                    כתובת מייל (זו שהוזנה בהתקנת המונה)
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="email"
                      type="email"
                      required
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-9 pl-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-left"
                    />
                  </div>
                </div>

                {mode === "password" && (
                  <div className="space-y-1.5">
                    <label
                      className="text-xs font-semibold text-[var(--text)]"
                      htmlFor="password"
                    >
                      סיסמה
                    </label>
                    <input
                      id="password"
                      type="password"
                      required
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 text-left"
                    />
                  </div>
                )}

                <Button type="submit" disabled={loading} className="w-full h-11">
                  {loading
                    ? mode === "otp"
                      ? "שולח קוד..."
                      : "מתחבר..."
                    : mode === "otp"
                      ? "שלח קוד אימות למייל"
                      : "התחברות"}
                </Button>
              </>
            )}
          </form>

          <div className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)] pt-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>כל לקוח רואה רק את המונים המשוייכים לכתובת המייל שלו</span>
          </div>
        </Card>
      </div>
    </div>
  );
}
