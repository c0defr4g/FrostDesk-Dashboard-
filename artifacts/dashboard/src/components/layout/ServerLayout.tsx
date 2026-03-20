import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";

interface ServerLayoutProps {
  guildId: string;
  children: React.ReactNode;
}

export function ServerLayout({ guildId, children }: ServerLayoutProps) {
  const style = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "4rem",
  };

  return (
    <SidebarProvider style={style as React.CSSProperties}>
      <div className="flex min-h-[calc(100vh-4rem)] w-full">
        <AppSidebar guildId={guildId} />
        <div className="flex flex-col flex-1 w-full overflow-hidden relative">
          <div className="absolute top-4 left-4 z-10 md:hidden">
             <SidebarTrigger className="bg-card border border-white/10 shadow-lg text-white" />
          </div>
          <main className="flex-1 overflow-y-auto p-4 md:p-8">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
