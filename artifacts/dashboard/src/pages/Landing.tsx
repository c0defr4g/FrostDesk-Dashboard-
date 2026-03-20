import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { useGetMe } from "@workspace/api-client-react";
import { Redirect } from "wouter";
import { motion } from "framer-motion";
import { ShieldCheck, Zap, MessageSquare } from "lucide-react";

export function Landing() {
  const { data: user } = useGetMe({ query: { retry: false } });

  if (user) return <Redirect to="/servers" />;

  return (
    <div className="min-h-screen bg-background flex flex-col relative overflow-hidden">
      {/* Background image & gradient overlay */}
      <div className="absolute inset-0 z-0">
        <img 
          src={`${import.meta.env.BASE_URL}images/hero-bg.png`} 
          alt="Abstract Background" 
          className="w-full h-full object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/80 to-background"></div>
      </div>

      <Navbar />

      <main className="flex-1 flex flex-col items-center justify-center relative z-10 px-4 pt-20 pb-32">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="max-w-4xl mx-auto text-center"
        >
          <div className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-medium text-primary mb-8 shadow-[0_0_15px_rgba(99,102,241,0.2)]">
            <span className="flex h-2 w-2 rounded-full bg-primary mr-2 animate-pulse"></span>
            The Premium Discord Ticket Solution
          </div>
          
          <h1 className="text-5xl md:text-7xl font-display font-extrabold tracking-tight text-white mb-6 leading-tight">
            Support your community <br className="hidden md:block" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-accent to-purple-400">
              with absolute clarity
            </span>
          </h1>
          
          <p className="mt-4 text-xl text-muted-foreground mb-12 max-w-2xl mx-auto leading-relaxed">
            FrostDesk is the ultimate, modern Discord ticket bot designed to manage requests, streamline support, and look incredible while doing it.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Button asChild size="lg" className="h-14 px-8 rounded-full text-lg bg-white text-black hover:bg-white/90 hover:scale-105 transition-all shadow-xl shadow-white/10">
              <a href="/api/auth/discord">
                Get Started
              </a>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-14 px-8 rounded-full text-lg border-white/20 hover:bg-white/5 hover:text-white transition-all">
              <a href="#features">
                Explore Features
              </a>
            </Button>
          </div>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
          className="mt-32 grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto px-4 w-full"
          id="features"
        >
          {[
            { icon: Zap, title: "Lightning Fast", desc: "Instant ticket creation, highly responsive web dashboard, and seamless Discord integration." },
            { icon: ShieldCheck, title: "Secure & Reliable", desc: "Advanced permission systems and secure HTML transcripts saved directly to your channels." },
            { icon: MessageSquare, title: "Beautiful Panels", desc: "Customizable, stunning ticket panels that match your brand identity perfectly." }
          ].map((feature, i) => (
            <div key={i} className="glass-panel p-8 rounded-3xl hover-elevate group">
              <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-6 group-hover:bg-primary/20 transition-colors border border-primary/20">
                <feature.icon className="h-7 w-7 text-primary" />
              </div>
              <h3 className="text-xl font-bold text-white mb-3">{feature.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </motion.div>
      </main>
    </div>
  );
}
