import {
  createContext,
  useContext,
  useMemo,
  useState,
  useLayoutEffect,
  type CSSProperties,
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
import { ThemeToggle } from "@/features/theme";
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
  const nextSegments = navigation.location?.pathname.split("/").filter(Boolean);
  const nextModule =
    nextSegments?.[0] === "m"
      ? decodeURIComponent(nextSegments[1] ?? "")
      : undefined;
  const currentResource = matches.some(
    (match) =>
      match.params.chapterId || match.params.topicId || match.params.sessionId,
  );
  const nextResource = ["c", "t", "s"].includes(nextSegments?.[0] ?? "");
  const changingModule =
    pending &&
    (nextResource
      ? !(currentModule || currentResource)
      : currentResource && nextModule
        ? false
        : currentModule !== nextModule);

  const [sidebar, setSidebar] = useState<HTMLDivElement | null>(null);
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [account, setAccount] = useState<HTMLDivElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const slots = useMemo(
    () => ({
      sidebar,
      header,
      account,
      overlay,
      openAccount: () => navigate("/settings"),
    }),
    [sidebar, header, account, overlay, navigate],
  );
  return (
    <LayoutSlotsContext.Provider value={slots}>
      <AppLayoutFrame
        onOpenHome={() => navigate("/")}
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
                pending ? "hidden" : "flex items-center gap-2 empty:hidden sm:gap-3"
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
}: AppLayoutProps & {
  pending?: boolean;
}) {
  const [headerActionsTarget, setHeaderActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const [footer, setFooter] = useState<HTMLDivElement | null>(null);
  const [footerHeight, setFooterHeight] = useState<number>();
  useLayoutEffect(() => {
    if (!footer) return;
    const measure = () => {
      const height = footer.getBoundingClientRect().height;
      if (height > 0) setFooterHeight(height);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(footer);
    return () => observer.disconnect();
  }, [footer]);

  return (
    <>
      <SidebarProvider
        style={
          {
            "--workspace-footer-height": footerHeight
              ? `${footerHeight}px`
              : undefined,
          } as CSSProperties
        }
      >
        <Sidebar>
          <AppSidebarHeader onOpenHome={onOpenHome} />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {sidebar}
          </div>
          <SidebarFooter ref={setFooter} className="shrink-0 border-t">
            {accountMenu(() => navigate("/settings"))}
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
                      : "flex min-w-0 items-center gap-2 empty:hidden sm:gap-3"
                  }
                />
              </div>
            </header>
            {children}
          </SidebarInset>
        </AppHeaderActionsProvider>
        {overlay}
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
      <ThemeToggle className="ml-auto" />
    </SidebarHeader>
  );
}
