import { useEffect, useState } from "react";
import { useAuth, roleHome } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Mail, Lock, UserIcon, Eye, EyeOff, CheckCircle, Loader2 } from "lucide-react";
import evaLogo from "@/assets/eva-logo.png";
import ParticleField from "@/components/ParticleField";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import ThemeToggle from "@/components/ThemeToggle";
import { api, errorMessage } from "@/lib/api";
import type { SetupStatusDto } from "@/lib/types";
import { roleLabelKey } from "@/lib/roles";
import SignOutDialog from "@/components/SignOutDialog";

const roleLabelKeys: Record<string, "role.worker" | "role.bus" | "role.truck"> = {
  worker: "role.worker",
  "bus-driver": "role.bus",
  "truck-driver": "role.truck",
};

/**
 * Sign-in against the API. There is no public registration: accounts are created by the
 * administrator. The form is always shown (also when a session exists – see the card above it),
 * and after sign-in the dashboard is chosen only from the role stored on the server.
 */
const LoginPage = () => {
  const { user, pendingRole, setPendingRole, login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [requiresSetup, setRequiresSetup] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    api.get<SetupStatusDto>("/api/setup/status", { skipAuthRefresh: true })
      .then((s) => setRequiresSetup(s.requiresSetup && s.setupEnabled))
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");

    if (!email || !password) {
      setError(t("login.error.fields"));
      return;
    }

    setIsLoading(true);
    try {
      const signedIn = await login(email.trim(), password);
      setIsSuccess(true);
      await new Promise((r) => setTimeout(r, 600));
      navigate(signedIn.mustChangePassword ? "/change-password" : roleHome[signedIn.role], { replace: true });
    } catch (err) {
      setError(errorMessage(err) || t("auth.invalid"));
    } finally {
      setIsLoading(false);
    }
  };

  const formVariants = {
    enter: { opacity: 0, x: -40, scale: 0.98 },
    center: { opacity: 1, x: 0, scale: 1 },
    exit: { opacity: 0, x: 40, scale: 0.98 },
  };

  return (
    <div className="min-h-screen flex bg-background relative overflow-hidden">
      <ParticleField count={15} />

      {/* ── Left side - Visual ── */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/images/login-bg.jpg')" }}
        />
        <div className="eva-login-veil absolute inset-0 bg-gradient-to-r from-background via-background/60 to-background" />
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 via-transparent to-background/40" />

        <motion.div
          className="absolute w-[500px] h-[500px] rounded-full"
          style={{
            left: '20%', top: '40%',
            background: 'radial-gradient(circle, hsl(var(--primary) / 0.08), transparent 60%)',
          }}
          animate={{ scale: [1, 1.3, 1], opacity: [0.3, 0.6, 0.3] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="absolute top-8 start-8 z-10">
          <motion.img
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            src={evaLogo}
            alt="EVA Transport"
            className="h-14 w-auto rounded-lg"
          />
        </div>

        <div className="relative z-10 flex flex-col justify-end p-12 pb-20">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.8 }}
          >
            <div className="w-12 h-0.5 bg-primary mb-6" />
            <h2 className="font-display text-4xl font-bold leading-tight mb-4">
              {t("login.visual.title1")}<br />
              <span className="text-gradient-wide italic">{t("login.visual.title2")}</span>
            </h2>
            <p className="text-muted-foreground text-sm max-w-sm leading-relaxed">
              {t("login.visual.desc")}
            </p>
          </motion.div>
        </div>

        <div className="absolute bottom-8 start-12 z-10">
          <p className="text-xs text-muted-foreground tracking-widest uppercase">
            {t("login.visual.footer")}
          </p>
        </div>
      </div>

      {/* ── Right side - Form ── */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-16 relative z-10">
        {/* Top controls */}
        <div className="absolute top-5 end-5 z-20 flex items-center gap-2">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>

        <AnimatePresence>
          {isSuccess && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-50"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", damping: 15 }}
                className="flex flex-col items-center gap-4"
              >
                <div className="w-20 h-20 rounded-full bg-success/10 border border-success/30 flex items-center justify-center" style={{ boxShadow: "0 0 40px hsl(142 71% 45% / 0.2)" }}>
                  <CheckCircle className="w-10 h-10 text-success" />
                </div>
                <p className="font-display font-semibold text-lg">{t("login.success.title")}</p>
                <p className="text-sm text-muted-foreground">{t("login.success.desc")}</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
          className="w-full max-w-md"
        >
          {/* Mobile logo */}
          <div className="lg:hidden flex items-center gap-3 mb-10">
            <img src={evaLogo} alt="EVA Transport" className="h-10 w-auto rounded-lg" />
            <span className="font-display font-bold text-lg">EVA Transport</span>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-xs tracking-[0.25em] uppercase text-muted-foreground mb-2"
          >
            {t("login.welcome")}
          </motion.p>

          <AnimatePresence mode="wait">
            <motion.h1
              key="signin"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="font-display text-2xl sm:text-3xl font-bold mb-1"
            >
              {t("login.signin")}
            </motion.h1>
          </AnimatePresence>

          <div className="w-10 h-0.5 bg-primary mt-3 mb-8" />

          {/* Role badge (from the landing page; the real role comes from the server) */}
          {pendingRole && (
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 }} className="mb-8">
              <p className="text-xs tracking-[0.15em] uppercase text-muted-foreground mb-2">{t("login.role")}</p>
              <div className="flex items-center gap-3 flex-wrap">
                <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-primary/30 bg-primary/5" style={{ boxShadow: "0 0 20px hsl(var(--glow-primary))" }}>
                  <div className="w-2 h-2 rounded-full bg-primary animate-glow-pulse" />
                  <span className="text-sm font-medium text-primary">{t(roleLabelKeys[pendingRole])}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingRole(null)}
                  className="text-xs text-muted-foreground hover:text-primary transition-colors underline underline-offset-4 min-h-[44px] px-2"
                >
                  {t("login.change.role")}
                </button>
              </div>
            </motion.div>
          )}

          {/* Existing session: never redirect automatically – let the visitor choose. */}
          {user && !isSuccess && (
            <div className="mb-8 p-4 rounded-xl border border-primary/30 bg-primary/5 space-y-3" data-testid="signed-in-card">
              <p className="text-sm">
                {t("auth.signedInAs")} <span className="font-semibold">{user.name}</span> ({t(roleLabelKey[user.role])}).
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => navigate(user.mustChangePassword ? "/change-password" : roleHome[user.role])}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90">
                  {t("auth.continueDashboard")} <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                </button>
                <button type="button" onClick={() => setConfirmSignOut(true)}
                  className="px-4 py-2 rounded-lg border border-border text-xs font-medium hover:bg-secondary">
                  {t("auth.switchAccount")}
                </button>
              </div>
            </div>
          )}
          <SignOutDialog open={confirmSignOut} onOpenChange={setConfirmSignOut} />

          {/* Animated form */}
          <AnimatePresence mode="wait">
            <motion.form
              key="login-form"
              variants={formVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
              onSubmit={handleSubmit}
              className="space-y-5"
              noValidate
            >

              <div>
                <label htmlFor="login-email" className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-3">{t("login.email")}</label>
                <div className="relative group">
                  <Mail className="absolute start-0 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder={t("login.email.placeholder")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-transparent border-b border-border ps-7 pb-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-all duration-300 input-glow"
                  />
                </div>
              </div>

              <div>
                  <label htmlFor="login-password" className="block text-xs tracking-[0.15em] uppercase text-muted-foreground mb-3">{t("login.password")}</label>
                  <div className="relative group">
                    <Lock className="absolute start-0 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-transparent border-b border-border ps-7 pe-8 pb-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary transition-all duration-300 input-glow"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute end-0 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
              </div>

              <AnimatePresence>
                {error && (
                  <motion.p
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -5 }}
                    className="text-sm text-destructive"
                    role="alert"
                  >
                    {error}
                  </motion.p>
                )}
                {info && (
                  <motion.p initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} className="text-sm text-success" role="status">
                    {info}
                  </motion.p>
                )}
              </AnimatePresence>

              {/* No self-service reset: the administrator sets passwords (email is not configured). */}
              <p className="text-xs text-muted-foreground text-end" data-testid="ask-admin">{t("auth.askAdmin")}</p>

              <motion.button
                type="submit"
                disabled={isLoading}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                className="btn-premium w-full flex items-center justify-center gap-3 mt-4 disabled:opacity-70 min-h-[48px]"
              >
                {isLoading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    {t("login.submit.signin")}
                    <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                  </>
                )}
              </motion.button>
            </motion.form>
          </AnimatePresence>

          {/* No public sign-up: accounts are created by administrators. */}
          <div className="mt-8 space-y-2">
            <p className="text-xs text-muted-foreground flex items-start gap-2"><UserIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />{t("auth.noSignup")}</p>
            {requiresSetup && (
              <Link to="/setup" className="text-xs text-primary hover:underline">{t("auth.setup.link")}</Link>
            )}
          </div>

          <div className="mt-6">
            <button
              type="button"
              onClick={() => navigate("/")}
              className="text-xs text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              {t("login.back")}
            </button>
          </div>

          <div className="hidden lg:block mt-16">
            <p className="text-xs text-muted-foreground/50 tracking-widest uppercase">
              {t("fleet.system")}
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default LoginPage;
