import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Outlet, useNavigate, useNavigation, useMatches } from "react-router";
import {
  Sidebar,
  SidebarFooter,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";

import { AppHeaderActionsProvider } from "@/layout/app-header-actions";
import { BookOpen } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { InAppReviewReminder } from "@/features/preferences/components/in-app-review-reminder";
import { AccountSettingsSheet } from "@/features/auth/account-settings-sheet";
import {
  ModuleSidebarSkeleton,
  WorkspaceActionsSkeleton,
  WorkspaceLoadingSkeleton,
} from "@/features/notes/components/workspace-loading-skeleton";
import { NavLink } from "react-router";

type AppLayoutProps = {
  accountMenu: (onOpenAccount: () => void) => ReactNode;
  children: ReactNode;
  header?: ReactNode;
  onOpenHome: () => void;
  overlay?: ReactNode;
  sidebar: ReactNode;
};

type LayoutSlots = {
  sidebar: HTMLDivElement | null;
  header: HTMLDivElement | null;
  account: HTMLDivElement | null;
  overlay: HTMLDivElement | null;
  openAccount: () => void;
};
const LayoutSlotsContext = createContext<LayoutSlots | null>(null);

// Keep the shell mounted across global and module routes; routes replace slots.
export function AppLayoutHost() {
  const navigate = useNavigate();
  const navigation = useNavigation();
  const matches = useMatches();
  const pending = navigation.state === "loading";
  const currentModule = matches.find((match) => match.params.moduleSlug)?.params
    .moduleSlug;
  const nextSegment = navigation.location?.pathname.split("/")[1];
  const globalSegments = [
    "",
    "welcome",
    "modules",
    "calendar",
    "statistics",
    "trash",
  ];
  const nextModule =
    nextSegment && !globalSegments.includes(nextSegment)
      ? nextSegment
      : undefined;
  const changingModule = pending && currentModule !== nextModule;

  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [account, setAccount] = useState<HTMLDivElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const slots = useMemo(
    () => ({
      sidebar,
      header,
      account,
      overlay,
      openAccount: () => setAccountOpen(true),
    }),
    [sidebar, header, account, overlay],
  );
  return (
    <LayoutSlotsContext.Provider value={slots}>
      <AppLayoutFrame
        onOpenHome={() => navigate("/")}
        accountSettings={{ open: accountOpen, onOpenChange: setAccountOpen }}
        pending={pending}
        sidebar={
          <>
            <div
              ref={setSidebar}
              className={
                changingModule ? "hidden" : "flex min-h-0 flex-1 flex-col"
              }
            />
            {changingModule && <ModuleSidebarSkeleton />}
          </>
        }
        header={
          <>
            <div
              ref={setHeader}
              className={
                pending ? "hidden" : "flex items-center gap-2 sm:gap-3"
              }
            />
            {pending && (
              <WorkspaceActionsSkeleton
                pathname={navigation.location?.pathname}
              />
            )}
          </>
        }
        accountMenu={() => <div ref={setAccount} />}
        overlay={
          <>
            <div ref={setOverlay} />
          </>
        }
      >
        <div className={pending ? "hidden" : "contents"}>
          <Outlet />
        </div>
        {pending && (
          <WorkspaceLoadingSkeleton pathname={navigation.location?.pathname} />
        )}
      </AppLayoutFrame>
    </LayoutSlotsContext.Provider>
  );
}

export function AppLayout(props: AppLayoutProps) {
  const slots = useContext(LayoutSlotsContext);
  if (!slots) return <AppLayoutFrame {...props} />;
  return (
    <>
      {slots.sidebar && createPortal(props.sidebar, slots.sidebar)}
      {slots.header && createPortal(props.header, slots.header)}
      {slots.account &&
        createPortal(props.accountMenu(slots.openAccount), slots.account)}
      {slots.overlay && createPortal(props.overlay, slots.overlay)}
      {props.children}
    </>
  );
}

function AppLayoutFrame({
  accountMenu,
  children,
  header,
  onOpenHome,
  overlay,
  sidebar,
  pending = false,
  accountSettings,
}: AppLayoutProps & {
  pending?: boolean;
  accountSettings?: { open: boolean; onOpenChange: (open: boolean) => void };
}) {
  const [headerActionsTarget, setHeaderActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);

  return (
    <>
      <InAppReviewReminder />
      <SidebarProvider>
        <Sidebar>
          <AppSidebarHeader onOpenHome={onOpenHome} />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {sidebar}
          </div>
          <SidebarFooter className="shrink-0 border-t">
            {accountMenu(() =>
              accountSettings
                ? accountSettings.onOpenChange(true)
                : setAccountSettingsOpen(true),
            )}
          </SidebarFooter>
        </Sidebar>
        <AppHeaderActionsProvider target={headerActionsTarget}>
          <SidebarInset className="h-svh max-h-svh min-w-0 overflow-hidden">
            <header className="relative z-30 flex h-14 shrink-0 items-center border-b bg-background/95 px-2 backdrop-blur sm:px-6 justify-between">
              <SidebarTrigger className="shrink-0 focus-visible:ring-2 focus-visible:ring-ring/70 mr-2" />
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                {header}
                <div
                  ref={setHeaderActionsTarget}
                  className={
                    pending
                      ? "hidden"
                      : "flex min-w-0 items-center gap-2 sm:gap-3"
                  }
                />
              </div>
            </header>
            {children}
          </SidebarInset>
        </AppHeaderActionsProvider>
        {overlay}
        <AccountSettingsSheet
          open={accountSettings?.open ?? accountSettingsOpen}
          onOpenChange={accountSettings?.onOpenChange ?? setAccountSettingsOpen}
        />
      </SidebarProvider>
    </>
  );
}

function AppSidebarHeader({ onOpenHome }: { onOpenHome: () => void }) {
  const { isMobile, setOpenMobile } = useSidebar();

  const handleOpenHome = () => {
    onOpenHome();
    if (isMobile) setOpenMobile(false);
  };

  return (
    <SidebarHeader className="h-14 shrink-0 flex-row items-center border-b px-2 py-0">
      <NavLink
        to={"/"}
        className={`${buttonVariants({ variant: "ghost" })} min-w-0 justify-start px-2 font-semibold focus-visible:ring-2 focus-visible:ring-ring/70`}
        onClick={handleOpenHome}
      >
        <BookOpen className="text-primary" />
        <span className="truncate">Sylabio</span>
      </NavLink>
    </SidebarHeader>
  );
}
