import { useState } from "react";
import { Leaf, ArrowLeft } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import LanguageToggle from "@/components/LanguageToggle";
import { demoAccounts } from "@/lib/demo";

const AuthPage = () => {
  const { t, lang } = useLanguage();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState<"choose" | "login">("choose");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const signIn = async (accountEmail: string, accountPassword: string) => {
    setError("");
    setSubmitting(true);
    const result = await login(accountEmail, accountPassword);
    setSubmitting(false);
    if (result.error) setError(result.error);
    else navigate("/");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="flex items-center justify-between px-4 pt-[env(safe-area-inset-top,12px)] pb-2">
        {step === "login" ? (
          <button aria-label="Back" onClick={() => { setStep("choose"); setError(""); }} className="p-2 -ml-2">
            <ArrowLeft className="h-5 w-5 text-foreground" />
          </button>
        ) : <div />}
        <LanguageToggle />
      </header>
      <div className="flex-1 flex flex-col items-center justify-center px-6 pb-12">
        <div className="flex items-center gap-2 mb-2">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
            <Leaf className="h-5 w-5 text-primary-foreground" />
          </div>
          <span className="text-2xl font-display font-bold text-foreground">{t("appName")}</span>
        </div>
        <p className="text-sm text-muted-foreground font-body mb-4">{t("tagline")}</p>
        <div className="mb-6 w-full max-w-sm rounded-xl border border-primary/20 bg-primary/5 p-3 text-center text-xs text-muted-foreground">
          <p className="font-semibold text-primary">{lang === "ms" ? "Mod demo" : "Demo mode"}</p>
          <p className="mt-1">{lang === "ms"
            ? "Pilih akaun contoh. Tiada bayaran sebenar atau e-mel pengesahan. Perubahan ditetapkan semula apabila halaman dimuat semula."
            : "Choose a sample account. No real payments or confirmation emails. Changes reset on refresh."}</p>
          <p className="mt-1">{lang === "ms" ? "Kata laluan demo" : "Demo password"}: demo123456</p>
        </div>
        {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}
        {step === "choose" ? (
          <div className="w-full max-w-sm space-y-3">
            <Button className="w-full h-12 text-base font-display" onClick={() => setStep("login")}>{t("loginBtn")}</Button>
            <p className="text-center text-xs text-muted-foreground">{lang === "ms" ? "Pendaftaran baharu dihentikan sementara dalam mod demo." : "New registration is paused during the demo."}</p>
            <div className="pt-4 border-t border-border mt-6">
              <p className="text-xs text-muted-foreground text-center mb-3">{t("demoAccounts")}</p>
              <div className="space-y-1.5">
                {demoAccounts.map(account => (
                  <button key={account.id} disabled={submitting} onClick={() => signIn(account.email, "demo123456")}
                    className="w-full text-left px-3 py-3 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors disabled:opacity-50">
                    <span className="text-xs font-medium text-foreground">{account.role === "admin" ? "Demo Admin" : t(account.role === "vendor" ? "roleVendor" : account.role === "composter" ? "roleComposter" : "roleUser")}</span>
                    <span className="text-[11px] text-muted-foreground ml-2">{account.email}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={event => { event.preventDefault(); signIn(email, password); }} className="w-full max-w-sm space-y-4">
            <h2 className="text-xl font-display font-bold text-foreground">{t("loginTitle")}</h2>
            <div className="space-y-2">
              <Label htmlFor="login-email">{t("emailLabel")}</Label>
              <Input id="login-email" type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="student@demo.com" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-password">{t("passwordLabel")}</Label>
              <Input id="login-password" type="password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="demo123456" />
            </div>
            <Button type="submit" className="w-full h-11" disabled={submitting}>{submitting ? "..." : t("loginBtn")}</Button>
            <button type="button" className="w-full text-sm text-primary" onClick={() => { setStep("choose"); setError(""); }}>{t("demoAccounts")}</button>
          </form>
        )}
      </div>
    </div>
  );
};
export default AuthPage;
