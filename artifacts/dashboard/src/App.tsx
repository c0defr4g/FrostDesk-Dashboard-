import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";

import { Landing }         from "@/pages/Landing";
import { Servers }         from "@/pages/Servers";
import { ServerDashboard } from "@/pages/ServerDashboard";
import { ServerPanels }    from "@/pages/ServerPanels";
import { ServerTickets }   from "@/pages/ServerTickets";
import { ServerTranscripts } from "@/pages/ServerTranscripts";
import { TicketDetails }   from "@/pages/TicketDetails";
import { Account }         from "@/pages/Account";
import Subscription         from "@/pages/Subscription";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: false,
    }
  }
});

function Router() {
  return (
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
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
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
