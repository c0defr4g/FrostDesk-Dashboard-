import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import { useEffect } from "react";
import { useGetMe } from "@workspace/api-client-react";
import { BlacklistedPage } from "@/pages/Blacklisted";

import { Landing }           from "@/pages/Landing";
import { Servers }           from "@/pages/Servers";
import { ServerDashboard }   from "@/pages/ServerDashboard";
import { ServerPanels }      from "@/pages/ServerPanels";
import { ServerTickets }     from "@/pages/ServerTickets";
import { ServerTranscripts } from "@/pages/ServerTranscripts";
import { TicketDetails }     from "@/pages/TicketDetails";
import { Account }           from "@/pages/Account";
import Subscription          from "@/pages/Subscription";

import AdminLogin     from "@/pages/admin/AdminLogin";
import AdminOverview  from "@/pages/admin/AdminOverview";
import AdminUsers     from "@/pages/admin/AdminUsers";
import AdminCoupons   from "@/pages/admin/AdminCoupons";
import AdminLogs      from "@/pages/admin/AdminLogs";
import AdminDB        from "@/pages/admin/AdminDB";
import AdminSettings  from "@/pages/admin/AdminSettings";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    }
  }
});

// Intercept blacklisted users on any protected route
function BlacklistGate({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const isAdminRoute = location.startsWith("/admin");
  const isPublicRoute = location === "/" || isAdminRoute;
  const { data: user } = useGetMe({ query: { enabled: !isPublicRoute, retry: false } });

  if (!isPublicRoute && user && (user as any).blacklisted) {
    return (
      <BlacklistedPage
        reason={(user as any).blacklistReason ?? null}
        expiresAt={(user as any).blacklistExpiresAt ?? null}
      />
    );
  }
  return <>{children}</>;
}

function Router() {
  return (
    <BlacklistGate>
    <Switch>
      <Route path="/"                                           component={Landing}          />
      <Route path="/servers"                                    component={Servers}          />
      <Route path="/servers/:guildId"                           component={ServerDashboard}  />
      <Route path="/servers/:guildId/panels"                    component={ServerPanels}     />
      <Route path="/servers/:guildId/tickets"                   component={ServerTickets}    />
      <Route path="/servers/:guildId/tickets/:ticketId"         component={TicketDetails}    />
      <Route path="/servers/:guildId/transcripts"               component={ServerTranscripts}/>
      <Route path="/servers/:guildId/account"                   component={Account}          />
      <Route path="/servers/:guildId/subscription"              component={Subscription}     />

      {/* Admin panel */}
      <Route path="/admin/login"    component={AdminLogin}    />
      <Route path="/admin"          component={AdminOverview} />
      <Route path="/admin/users"    component={AdminUsers}    />
      <Route path="/admin/coupons"  component={AdminCoupons}  />
      <Route path="/admin/logs"     component={AdminLogs}     />
      <Route path="/admin/db"       component={AdminDB}       />
      <Route path="/admin/settings" component={AdminSettings} />

      <Route component={NotFound} />
    </Switch>
    </BlacklistGate>
  );
}

function App() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  useEffect(() => {
    // Track one visit per session
    const key = "frostpanel_visited";
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      fetch(`${apiBase}/api/track-visit`, { method: "POST" }).catch(() => {});
    }
  }, []);

  return (
    <div className="dark text-foreground bg-background min-h-screen">
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </div>
  );
}

export default App;
