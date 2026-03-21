import { useGetMe } from "@workspace/api-client-react";
import { Redirect } from "wouter";
import { motion } from "framer-motion";
import { ShieldCheck, Zap, MessageSquare, ArrowRight } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

const DiscordIcon = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
  </svg>
);

export function Landing() {
  const { data: user } = useGetMe({ query: { retry: false } });
  if (user) return <Redirect to="/servers" />;

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      {/* Subtle grid */}
      <div
        className="absolute inset-0 z-0 opacity-[0.03]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(139,92,246,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,0.8) 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />
      {/* Purple glow */}
      <div className="absolute top-[-120px] left-1/2 -translate-x-1/2 w-[600px] h-[400px] rounded-full bg-primary/10 blur-[140px] pointer-events-none" />

      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-6 md:px-12 py-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/25">
            <span className="text-primary font-black text-sm">FP</span>
          </div>
          <span className="font-bold text-white">Frost<span className="text-primary">Panel</span></span>
        </div>
        <a
          href={`${BASE}/api/auth/discord`}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors shadow-lg shadow-primary/20"
        >
          <DiscordIcon />
          Login with Discord
        </a>
      </nav>

      {/* Hero */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 pt-10 pb-24 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="max-w-3xl mx-auto"
        >
          {/* Pill badge */}
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-4 py-1.5 text-xs font-medium text-primary mb-8">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Premium Discord Ticket System
          </div>

          <h1 className="text-5xl md:text-7xl font-extrabold text-white leading-[1.08] tracking-tight mb-6">
            The Ultimate<br />
            <span className="text-primary">Ticket Dashboard</span>
          </h1>

          <p className="text-lg text-muted-foreground mb-10 max-w-xl mx-auto leading-relaxed">
            FrostPanel is a modern Discord ticket bot dashboard. Manage support tickets,
            claim them, view transcripts, and configure your server — all in one place.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <a
              href={`${BASE}/api/auth/discord`}
              className="flex items-center gap-2 px-7 py-3.5 rounded-xl bg-primary text-white font-bold text-base hover:bg-primary/85 transition-colors shadow-xl shadow-primary/20"
            >
              <DiscordIcon />
              Get Started Free
            </a>
            <a
              href="#features"
              className="flex items-center gap-2 px-7 py-3.5 rounded-xl border border-white/10 text-white/70 font-semibold text-base hover:bg-white/5 hover:text-white transition-colors"
            >
              View Features
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </motion.div>

        {/* Feature cards */}
        <motion.div
          id="features"
          initial={{ opacity: 0, y: 36 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.2 }}
          className="mt-24 grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto w-full"
        >
          {[
            { icon: Zap,          title: "Lightning Fast",
              desc: "Instant ticket creation and a blazing-fast dashboard, optimised for real-time support workflows." },
            { icon: ShieldCheck,  title: "Secure & Reliable",
              desc: "Role-based permissions, Discord OAuth2, and HTML transcripts stored safely in your database." },
            { icon: MessageSquare,title: "4 Category Panels",
              desc: "Support, Buy Rank, Partnership, and Complaint — each creating private ticket channels instantly." },
          ].map((f, i) => (
            <div key={i} className="rounded-xl border border-white/8 bg-card p-6 text-left hover:border-primary/30 transition-colors">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-bold text-white mb-2">{f.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </motion.div>
      </main>
    </div>
  );
}
