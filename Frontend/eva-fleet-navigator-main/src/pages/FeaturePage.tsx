import { useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { useLanguage, TranslationKey } from "@/contexts/LanguageContext";
import { findFeature } from "@/features/registry";
import { DemoView } from "@/demo/LazyDemos";
import evaLogo from "@/assets/eva-logo.png";
import ParticleField from "@/components/ParticleField";
import ThemeToggle from "@/components/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";

const roleLabel: Record<string, TranslationKey> = { worker: "role.worker", "bus-driver": "role.bus", "truck-driver": "role.truck" };

const FeaturePage = () => {
  const { role, featureId, id } = useParams<{ role?: string; featureId?: string; id?: string }>();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const feature = findFeature(role, featureId ?? id);

  // Each feature page opens at the top (the intro page was scrolled down to the cards).
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: "instant" }); }, [feature]);

  // Go back inside the app when there is somewhere to go back to; otherwise (opened from a link) to the role's intro or home.
  const back = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(feature?.role ? `/intro/${feature.role}` : "/");
  };

  if (!feature) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center max-w-md">
          <h1 className="text-2xl font-display font-bold mb-3">{t("feature.notFound")}</h1>
          <p className="text-sm text-muted-foreground mb-6">{t("feature.notFoundDesc")}</p>
          <button onClick={() => navigate("/")} className="btn-premium">{t("notfound.back")}</button>
        </div>
      </div>
    );
  }

  const Icon = feature.icon;

  return (
    <div className="min-h-screen bg-gradient-mesh relative overflow-hidden">
      <ParticleField count={15} />
      <div className="fixed inset-0 grid-bg opacity-20 pointer-events-none" />

      {/* Header */}
      <header className="relative z-20 flex items-center justify-between px-6 lg:px-12 py-6">
        <div className="flex items-center gap-4">
          <button onClick={back} className="text-muted-foreground hover:text-foreground transition-colors" aria-label={t("feature.back")} title={t("feature.back")}>
            <ArrowLeft className="w-5 h-5 rtl:rotate-180" />
          </button>
          <img src={evaLogo} alt="EVA Transport" className="h-10 w-auto rounded-lg" />
          <span className="font-display font-bold text-sm hidden sm:block">{t("eva.transport")}</span>
        </div>
        <div className="flex items-center gap-3">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </header>

      {/* Hero */}
      <section className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16 text-center">
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5, type: "spring" }}
          className="w-20 h-20 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center mx-auto mb-8"
          style={{ boxShadow: "0 0 40px hsl(var(--glow-primary))" }}
        >
          <Icon className="w-10 h-10 text-primary" />
        </motion.div>

        {feature.role && (
          <p className="text-xs tracking-[0.3em] uppercase text-primary mb-3">{t("feature.forRole")} {t(roleLabel[feature.role])}</p>
        )}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="font-display text-3xl sm:text-5xl font-bold mb-4"
        >
          {t(feature.titleKey)}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="text-lg text-muted-foreground max-w-xl mx-auto mb-10"
        >
          {t(feature.descKey)}
        </motion.p>

        <ul className="max-w-xl mx-auto space-y-3 text-start" aria-label={t("feature.whatYouGet")}>
          {feature.bullets.map((b) => (
            <li key={b} className="glass-card p-4 flex items-start gap-3">
              <CheckCircle className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <span className="text-sm">{t(b)}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Interactive Demo */}
      <section className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 pb-20">
        <div className="text-center mb-8">
          <p className="text-xs tracking-[0.3em] uppercase text-primary mb-3">{t("feature.demo")}</p>
          <div className="w-12 h-0.5 bg-primary mx-auto" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          data-demo={feature.demo}
          data-testid="feature-demo"
        >
          <DemoView key={feature.slug} demo={feature.demo} />
        </motion.div>
      </section>

      <footer className="relative z-10 text-center py-8 text-xs text-muted-foreground border-t border-border/30">
        {t("footer.copyright")}
      </footer>
    </div>
  );
};

export default FeaturePage;
