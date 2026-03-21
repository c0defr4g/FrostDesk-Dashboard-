import { AppSidebar } from "./AppSidebar";

interface ServerLayoutProps {
  guildId: string;
  guildName?: string;
  guildIcon?: string;
  children: React.ReactNode;
}

export function ServerLayout({ guildId, guildName, guildIcon, children }: ServerLayoutProps) {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-background">
      <AppSidebar guildId={guildId} guildName={guildName} guildIcon={guildIcon} />
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 md:p-8 pt-14 md:pt-8">
          {children}
        </div>
      </main>
    </div>
  );
}
