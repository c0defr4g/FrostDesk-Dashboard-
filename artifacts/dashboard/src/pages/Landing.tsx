import { useGetMe } from "@workspace/api-client-react";
import { Redirect } from "wouter";
import { motion } from "framer-motion";
import {
  ShieldCheck, Zap, MessageSquare, ArrowRight, Ticket,
  ScrollText, Settings2, Palette, Users, LayoutTemplate,
  ChevronRight, Check,
} from "lucide-react";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/\$/, "");

const DiscordIcon = () => (
  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
    <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
  </svg>
);

const fade = (delay = 0) => ({
  initial: { opacity: 0, y: 22 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.48, delay, ease: "easeOut" },
});

const FEATURES = [
  {
    icon: LayoutTemplate,
    title: "Custom Ticket Panels",
    desc: "Build unlimited embed panels with up to 5 buttons each. Post them to any channel with a single click.",
  },
  {
    icon: Ticket,
    title: "Full Ticket Lifecycle",
    desc: "Open, close, claim, unclaim, reopen, and delete tickets — all with Discord buttons, no commands needed.",
  },
  {
    icon: ScrollText,
    title: "HTML Transcripts",
    desc: "Every closed ticket automatically generates a full HTML transcript saved to your chosen channel.",
  },
  {
    icon: Users,
    title: "Staff Claim System",
    desc: "Staff can claim tickets to take ownership, renaming the channel and locking it to that agent.",
  },
  {
    icon: Palette,
    title: "Full Customisation",
    desc: "Change button labels, emojis, colours, embed colours, and messages for every single bot action.",
  },
  {
    icon: ShieldCheck,
    title: "Role-Based Access",
    desc: "Configure staff and admin roles per server. Discord OAuth2 ensures only authorised users can access the dashboard.",
  },
  {
    icon: Settings2,
    title: "Per-Server Settings",
    desc: "Ticket name format, max open tickets, log channel, transcript channel, welcome message — all configurable.",
  },
  {
    icon: Zap,
    title: "Real-Time Dashboard",
    desc: "Monitor open tickets, view stats, read ticket history, and manage everything from a clean web UI.",
  },
];

const STEPS = [
  { n: "01", title: "Add the Bot",        desc: "Invite FrostPanel to your Discord server with the required permissions." },
  { n: "02", title: "Create a Panel",     desc: "Design your ticket embed, add buttons, and set categories and staff roles." },
  { n: "03", title: "Post to Discord",    desc: "Send the panel to any channel. Users click a button to open a private ticket." },
  { n: "04", title: "Manage Everything",  desc: "Staff handle tickets with buttons. You monitor and configure everything here." },
];

export function Landing() {
  const { data: user } = useGetMe({ query: { retry: false } });
  if (user) return <Redirect to="/servers" />;

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden text-white">

      {/* Background glows */}
      <div className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-[-160px] left-1/2 -translate-x-1/2 w-[700px] h-[500px] rounded-full bg-primary/10 blur-[160px]" />
        <div className="absolute top-[60%] right-[-10%] w-[400px] h-[400px] rounded-full bg-primary/5 blur-[120px]" />
        {/* Subtle grid */}
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(139,92,246,1) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,1) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />
      </div>

      {/* ── Nav ────────────────────────────────────────────────────────── */}
      <nav className="relative z-10 flex items-center justify-between px-6 md:px-16 py-5 border-b border-white/[0.05]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/25">
            <span className="text-primary font-black text-sm">FP</span>
          </div>
          <span className="font-bold text-white">Frost<span className="text-primary">Panel</span></span>
        </div>
        <div className="flex items-center gap-3">
          <a href="#features" className="hidden sm:block text-sm text-white/50 hover:text-white transition-colors">Features</a>
          <a href="#how" className="hidden sm:block text-sm text-white/50 hover:text-white transition-colors">How it works</a>
          <a
            href={`${BASE}/api/auth/discord`}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors shadow-lg shadow-primary/20"
          >
            <DiscordIcon />
            Login
          </a>
        </div>
      </nav>

      {/* ── Hero ───────────────────────────────────────────────────────── */}
      <main className="relative z-10 flex flex-col items-center text-center px-6 pt-20 pb-8">
        <motion.div {...fade(0)} className="max-w-4xl mx-auto">

          {/* Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold text-primary mb-7">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Premium Discord Ticket System
          </div>

          <h1 className="text-5xl md:text-[72px] font-extrabold leading-[1.06] tracking-tight mb-6">
            The Ultimate<br />
            <span className="text-primary">Ticket Dashboard</span>
          </h1>

          <p className="text-lg md:text-xl text-white/55 max-w-2xl mx-auto leading-relaxed mb-10">
            FrostPanel gives your Discord server a professional support system — custom panels,
            staff claiming, auto-transcripts, and a full management dashboard, all in one place.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-16">
            <a
              href={`${BASE}/api/auth/discord`}
              className="flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-white font-bold text-base hover:bg-primary/85 transition-colors shadow-xl shadow-primary/20"
            >
              <DiscordIcon />
              Get Started Free
            </a>
            <a
              href="#features"
              className="flex items-center gap-2 px-8 py-3.5 rounded-xl border border-white/10 text-white/60 font-semibold text-base hover:bg-white/5 hover:text-white transition-colors"
            >
              See Features
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          {/* Quick-check list */}
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/45">
            {["Free to use", "No credit card", "Works on any server", "Setup in minutes"].map(t => (
              <span key={t} className="flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 text-primary" /> {t}
              </span>
            ))}
          </div>
        </motion.div>
      </main>

      {/* ── Stats bar ──────────────────────────────────────────────────── */}
      <motion.div {...fade(0.15)} className="relative z-10 mx-6 md:mx-16 my-16">
        <div className="rounded-2xl border border-white/8 bg-card px-6 py-8 grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-0 divide-y-0 md:divide-x md:divide-white/[0.07]">
          {[
            { val: "5",         label: "Buttons per Panel" },
            { val: "7",         label: "Customisable Actions" },
            { val: "100%",      label: "Discord OAuth2 Secured" },
            { val: "Auto",      label: "HTML Transcripts" },
          ].map((s, i) => (
            <div key={i} className="flex flex-col items-center gap-1 px-4">
              <span className="text-3xl font-extrabold text-primary">{s.val}</span>
              <span className="text-xs text-white/45 text-center">{s.label}</span>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ── Features ───────────────────────────────────────────────────── */}
      <section id="features" className="relative z-10 px-6 md:px-16 pb-24">
        <motion.div {...fade(0.1)} className="text-center mb-12">
          <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-3">Features</p>
          <h2 className="text-3xl md:text-4xl font-extrabold text-white">Everything you need</h2>
          <p className="text-white/45 mt-3 max-w-xl mx-auto text-sm leading-relaxed">
            Every feature is built around one goal: making Discord support fast, organised, and effortless.
          </p>
        </motion.div>

        <motion.div {...fade(0.18)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 max-w-7xl mx-auto">
          {FEATURES.map((f, i) => (
            <div
              key={i}
              className="rounded-xl border border-white/8 bg-card p-5 hover:border-primary/30 hover:bg-primary/[0.03] transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center mb-4 group-hover:bg-primary/15 transition-colors">
                <f.icon className="w-5 h-5 text-primary" />
              </div>
              <h3 className="font-bold text-white text-sm mb-1.5">{f.title}</h3>
              <p className="text-xs text-white/45 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </motion.div>
      </section>

      {/* ── How it works ───────────────────────────────────────────────── */}
      <section id="how" className="relative z-10 px-6 md:px-16 pb-24">
        <div className="max-w-5xl mx-auto">
          <motion.div {...fade(0.1)} className="text-center mb-12">
            <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-3">How it works</p>
            <h2 className="text-3xl md:text-4xl font-extrabold text-white">Up and running in minutes</h2>
          </motion.div>

          <motion.div {...fade(0.18)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STEPS.map((s, i) => (
              <div key={i} className="relative rounded-xl border border-white/8 bg-card p-6">
                <span className="text-4xl font-extrabold text-primary/15 leading-none block mb-3">{s.n}</span>
                <h3 className="font-bold text-white mb-2 text-sm">{s.title}</h3>
                <p className="text-xs text-white/45 leading-relaxed">{s.desc}</p>
                {i < STEPS.length - 1 && (
                  <ChevronRight className="hidden lg:block absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-white/15 z-10" />
                )}
              </div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── What's included ────────────────────────────────────────────── */}
      <section className="relative z-10 px-6 md:px-16 pb-24">
        <div className="max-w-4xl mx-auto rounded-2xl border border-white/8 bg-card overflow-hidden">
          <div className="grid md:grid-cols-2">
            <div className="p-10 flex flex-col justify-center">
              <p className="text-xs font-semibold text-primary uppercase tracking-widest mb-3">What's included</p>
              <h2 className="text-3xl font-extrabold text-white mb-4">Built for real support teams</h2>
              <p className="text-sm text-white/45 leading-relaxed mb-6">
                FrostPanel handles the entire ticket workflow — from the first button click to the final transcript — so your staff can focus on helping, not managing.
              </p>
              <a
                href={`${BASE}/api/auth/discord`}
                className="self-start flex items-center gap-2 px-6 py-3 rounded-xl bg-primary text-white font-bold text-sm hover:bg-primary/85 transition-colors shadow-lg shadow-primary/20"
              >
                <DiscordIcon />
                Start Now
              </a>
            </div>
            <div className="border-t md:border-t-0 md:border-l border-white/[0.06] p-10">
              <ul className="space-y-3">
                {[
                  "Custom embed panels with up to 5 buttons",
                  "Ticket open / close / reopen / delete",
                  "Staff claim & unclaim system",
                  "Ephemeral close confirmation prompt",
                  "Auto HTML transcript generation",
                  "Per-button emoji, label, colour & message",
                  "Per-button embed colour customisation",
                  "Role-based staff & admin permissions",
                  "Ticket log & transcript channels",
                  "Per-server settings dashboard",
                ].map((item, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span className="text-white/70">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ── Final CTA ──────────────────────────────────────────────────── */}
      <section className="relative z-10 px-6 md:px-16 pb-24">
        <motion.div {...fade(0.1)} className="max-w-2xl mx-auto text-center">
          <div className="absolute inset-0 -z-10 flex justify-center">
            <div className="w-[600px] h-[200px] rounded-full bg-primary/8 blur-[100px]" />
          </div>
          <h2 className="text-3xl md:text-4xl font-extrabold text-white mb-4">Ready to get started?</h2>
          <p className="text-white/45 text-sm leading-relaxed mb-8">
            Add FrostPanel to your server today. No setup fees, no subscription — just a powerful ticket system ready in minutes.
          </p>
          <a
            href={`${BASE}/api/auth/discord`}
            className="inline-flex items-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-white font-bold text-base hover:bg-primary/85 transition-colors shadow-xl shadow-primary/20"
          >
            <DiscordIcon />
            Login with Discord
            <ArrowRight className="w-4 h-4" />
          </a>
        </motion.div>
      </section>

      {/* ── Footer ─────────────────────────────────────────────────────── */}
      <footer className="relative z-10 border-t border-white/[0.05] px-6 md:px-16 py-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/25">
            <span className="text-primary font-black text-[10px]">FP</span>
          </div>
          <span className="text-sm font-bold text-white/70">Frost<span className="text-primary">Panel</span></span>
        </div>
        <p className="text-xs text-white/30">Premium Discord Ticket System</p>
      </footer>

    </div>
  );
}
