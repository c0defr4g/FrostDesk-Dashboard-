import { Link, useLocation } from "wouter";
import { LayoutDashboard, MessageSquare, Settings, SquareStack, FileText } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

interface AppSidebarProps {
  guildId: string;
}

export function AppSidebar({ guildId }: AppSidebarProps) {
  const [location] = useLocation();

  const items = [
    { title: "Dashboard", url: `/servers/${guildId}`, icon: LayoutDashboard },
    { title: "Panels", url: `/servers/${guildId}/panels`, icon: SquareStack },
    { title: "Tickets", url: `/servers/${guildId}/tickets`, icon: MessageSquare },
    { title: "Transcripts", url: `/servers/${guildId}/transcripts`, icon: FileText },
    { title: "Settings", url: `/servers/${guildId}/settings`, icon: Settings },
  ];

  return (
    <Sidebar className="border-r border-white/5 bg-card/30 backdrop-blur-xl">
      <SidebarContent>
        <SidebarGroup className="pt-6">
          <SidebarGroupLabel className="text-muted-foreground uppercase tracking-wider text-xs font-bold mb-2">Management</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => {
                const isActive = location === item.url;
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton 
                      asChild 
                      isActive={isActive}
                      className={`
                        my-1 rounded-xl transition-all duration-200
                        ${isActive ? 'bg-primary/10 text-primary font-semibold' : 'text-muted-foreground hover:bg-white/5 hover:text-white'}
                      `}
                    >
                      <Link href={item.url} className="flex items-center gap-3 px-3 py-2.5">
                        <item.icon className={`h-5 w-5 ${isActive ? 'text-primary' : ''}`} />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
