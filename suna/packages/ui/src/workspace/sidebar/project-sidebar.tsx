'use client';

import { uiRoutes } from '../../lib/routes';
import { Button } from '../../primitives/button';
import Hint from '../../primitives/hint';
import { Kbd, KbdGroup } from '../../primitives/kbd';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '../../primitives/sidebar';
import { NotificationBell } from '../../internal/notifications/notification-bell';
import { ComputerConnectModal } from '../../internal/tunnel/computer-connect';
import { ConnectMcpModal } from '../../internal/layout/connect-mcp-modal';
import { ProjectMcpNavItem } from './footer/project-mcp-nav';
import { ProjectComputerNavItem } from './footer/project-computer-nav';
import { ProjectManifestIssuesAlert } from './footer/project-manifest-issues-alert';
import { ProjectSandboxAlert } from './footer/project-sandbox-alert';
import { ProjectRepositoryDisconnectedAlert } from '../repository-disconnected';
import { CustomizeSidebarModal } from './customize-sidebar-modal';
import { NewAgentModalProvider } from '../../internal/layout/project-capability-nav';
import { ProjectMemoryNavItem } from './footer/project-memory-nav';
import { ProjectNavItems } from './project-nav-items';
import { ProjectSessionList } from './project-session-list';
import { ProjectSpacesNav } from './project-spaces-nav';
import { TradingAgentsSessionsList } from './trading-agents-nav';
import { useIsCreatingProjectSession } from '../../internal/hooks/projects/new-session-guard';
import { useNewProjectSession } from '../../internal/hooks/projects/use-new-project-session';
import { isPortraitMobileViewport, useIsMobile } from '../../internal/hooks';
import { useTranslations } from '../../i18n';
import { cn } from '../../internal/lib/utils';
import { useBillingAccountId } from '../../internal/stores/billing-account-context';
import { useFeatureFlag } from '@kortix/sdk/react';
import { AppsModal } from '../../internal/apps-and-extensions/apps-modal';
import { useAppsModalStore } from '../../internal/stores/apps-modal-store';
import { ProjectChromeNavItem } from './footer/project-chrome-nav';
import {
  MagnifyingGlassIcon,
  NavigationArrowIcon,
  ChartLineUp,
  TrendUp,
  Notebook,
  Receipt,
  ChatCircleDots,
  Sliders,
  HardDrives,
  AppWindow,
  PlugsConnectedIcon,
} from '@phosphor-icons/react';
import { UiLink as Link, useUiPathname, useUiSearchParams } from '../../providers/ui-provider';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { SidebarBalanceWarning } from './footer/project-balance-warning';
import { SidebarUpgradeButton } from './footer/project-upgrade-button';
import { SidebarGlyph as PanelLeft } from '../../icons/sidebar-toggle';
import { Close } from '../../icons/close';

const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);
const modSymbol = isMac ? '⌘' : 'Ctrl';


export function ProjectSidebar({
  projectId,
  menu,
  onOpenSearch,
}: {
  projectId: string;
  /**
   * Opens the host's search (apps/web: its command palette). Without it, the
   * header has no Search button.
   */
  onOpenSearch?: () => void;
  /**
   * The header's first control: who is signed in, the workspace, account
   * actions (apps/web passes `WorkspaceSwitcher`). Without it, the header
   * shows only the sidebar's own buttons.
   */
  menu?: ReactNode;
}) {
  const tI18nComplete = useTranslations('hardcodedUi.i18nComplete');
  const t = useTranslations('sidebar');
  const tCommon = useTranslations('common');
  const { state, setOpenMobile, toggleSidebar, peek } = useSidebar();
  const isExpanded = state === 'expanded';
  const isMobile = useIsMobile();
  const sessionsGroupRef = useRef<HTMLDivElement>(null);
  // Mounted outside <Sidebar>: the mobile sheet unmounts its content on close.
  const [computerConnectOpen, setComputerConnectOpen] = useState(false);
  const [connectMcpOpen, setConnectMcpOpen] = useState(false);

  const pathname = useUiPathname();
  const searchParams = useUiSearchParams();
  const currentTab = searchParams.get('tab');

  const accountId = useBillingAccountId();
  // Channels replace New session and the session list (fail-closed: off until the project answers).
  const channels = useFeatureFlag(projectId, 'project_channels').enabled;
  const chrome = useFeatureFlag(projectId, 'chrome').enabled;

  // Open the project composer without creating a durable session.
  const newSession = useNewProjectSession(projectId);
  const creatingSession = useIsCreatingProjectSession(projectId);
  // Cmd+J only. The row itself is an anchor (below), so the keyboard path is
  // the one entry point left that has to ask the hook to navigate.
  const handleNewSession = useCallback(() => {
    newSession();
    if (isPortraitMobileViewport()) setOpenMobile(false);
  }, [newSession, setOpenMobile]);
  // The anchor performs the navigation; this keeps the row's one side effect.
  const handleNewSessionClick = useCallback(() => {
    if (isPortraitMobileViewport()) setOpenMobile(false);
  }, [setOpenMobile]);
  // Shared by the row's anchor and its creating-session state, which stays a
  // real <button> so `disabled` still holds. The shortcut hint is desktop
  // only: a phone has no keyboard, and the tap's sticky hover revealed the
  // hint anyway (KRTX-2005).
  const newSessionRowBody = (
    <>
      <span className="shrink-0">
        <NavigationArrowIcon className="rotate-90" />
      </span>
      <span>{t('newSession')}</span>
    </>
  );

  // Mobile: the sidebar is a Sheet, so leaving it open would stack the palette
  // dialog on top of it. Dismiss it first — same order as opening a new
  // session from here.
  const handleOpenSearch = useCallback(() => {
    if (isPortraitMobileViewport()) setOpenMobile(false);
    onOpenSearch?.();
  }, [setOpenMobile, onOpenSearch]);

  const handleOpenStockSearch = useCallback(() => {
    if (isPortraitMobileViewport()) setOpenMobile(false);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('kortix:open-stock-search'));
    }
  }, [setOpenMobile]);

  // Close mobile sidebar automatically when switching tabs in vertical (portrait) mode;
  // keep it open in horizontal (landscape) mode.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const closeIfPortrait = () => {
      if (isPortraitMobileViewport()) setOpenMobile(false);
    };
    window.addEventListener('trading-tab-change', closeIfPortrait);
    return () => window.removeEventListener('trading-tab-change', closeIfPortrait);
  }, [setOpenMobile]);

  useEffect(() => {
    if (channels) return;
    const handler = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        (event.key === 'j' || event.key === 'J')
      ) {
        event.preventDefault();
        handleNewSession();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [channels, handleNewSession]);

  return (
    // The New agent modal mounts beside <Sidebar>, outside the mobile sheet.
    <NewAgentModalProvider projectId={projectId}>
      <Sidebar
        collapsible="offcanvas"
        variant="inset"
        // No background here. This className lands on the sidebar CONTAINER —
        // the square positioning box — while the visible card is the rounded
        // inner box, which already carries `bg-sidebar`. Painting it twice put a
        // square fill behind the flyout card and it showed at all four corners.
        className="[scrollbar-width:'none'] [-ms-overflow-style:'none'] [&::-webkit-scrollbar]:hidden"
      >
        <SidebarHeader
          className="kx-project-sidebar-header space-y-2"
          data-peek={peek ? '' : undefined}
        >
              <div
                className={cn(
                  'flex w-full items-center gap-1',
                  !peek && 'kx-titlebar-row kx-titlebar-band-height kx-project-sidebar-titlebar',
                )}
              >
                {menu ? <div className="min-w-0">{menu}</div> : null}
                <div className="ml-auto flex shrink-0 items-center gap-0.5">
                  <NotificationBell
                    projectId={projectId}
                    surface="bg-sidebar"
                    onNavigate={() => {
                      if (isPortraitMobileViewport()) setOpenMobile(false);
                    }}
                  />
                  {isMobile && (
                    <Button
                      type="button"
                      aria-label={tCommon('close')}
                      variant="ghost"
                      size="icon"
                      onClick={() => setOpenMobile(false)}
                      className="shrink-0 hit-area-y-3"
                    >
                      <Close />
                    </Button>
                  )}
                  {/* Desktop sidebar close / collapse toggle */}
                  {!isMobile && !peek && (
                    <Hint
                      side="bottom"
                      label={
                        <span className="flex items-center gap-1.5">
                          {t('collapse')}
                          <KbdGroup>
                            <Kbd>{modSymbol}</Kbd>
                            <Kbd>B</Kbd>
                          </KbdGroup>
                        </span>
                      }
                    >
                      <Button
                        type="button"
                        aria-label={t('collapse')}
                        variant="ghost"
                        size="icon"
                        onClick={toggleSidebar}
                        className="shrink-0 cursor-pointer text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100"
                      >
                        <PanelLeft className="cn-rtl-flip" />
                      </Button>
                    </Hint>
                  )}
                </div>
              </div>
            </SidebarHeader>
            {/* One icon lane for every row (Jay, 2026-10-12). Session rows inset
          their status mark by `px-2`; the menu-button recipe insets by
          `px-3`, which put the nav and footer icons ~3.7px right of the
          session marks. `pl-2` here puts every icon at the same x, and its
          centre on the workspace avatar's centre in the header above
          (header `p-2` + switcher `px-1` + half of the `size-6` tile). Left
          side only: right padding still clears trailing badges. */}
            <SidebarContent className="relative min-h-0 flex-1 [scrollbar-width:'none'] overflow-hidden [-ms-overflow-style:'none'] [&::-webkit-scrollbar]:hidden [&_[data-sidebar=menu-button]]:pl-2">
              <div className="flex h-full min-h-0 flex-col space-y-2">
                <SidebarGroup className="py-0">
                  <SidebarMenu>
                    {/* Dedicated Chart menu item */}
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={currentTab === 'chart'}
                        className="group/menu-button text-sidebar-foreground relative cursor-pointer font-sans"
                      >
                        <Link
                          href={`/projects/${projectId}?tab=chart`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <ChartLineUp className="size-4" />
                          </span>
                          <span>Chart</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={currentTab === 'overview'}
                        className="group/menu-button text-sidebar-foreground relative cursor-pointer font-sans"
                      >
                        <Link
                          href={`/projects/${projectId}?tab=overview`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <TrendUp className="size-4" />
                          </span>
                          <span>Overview</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={currentTab === 'journal'}
                        className="group/menu-button text-sidebar-foreground relative cursor-pointer"
                      >
                        <Link
                          href={`/projects/${projectId}?tab=journal`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <Notebook className="size-4" />
                          </span>
                          <span>Journal</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={currentTab === 'orders'}
                        className="group/menu-button text-sidebar-foreground relative cursor-pointer"
                      >
                        <Link
                          href={`/projects/${projectId}?tab=orders`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <Receipt className="size-4" />
                          </span>
                          <span>Orders</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        isActive={currentTab === 'performance'}
                        className="group/menu-button text-sidebar-foreground relative cursor-pointer"
                      >
                        <Link
                          href={`/projects/${projectId}?tab=performance`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <svg width={16} height={16} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="size-4">
                              <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
                                <path d="M11 13v-2c0-.465 0-.697-.051-.888a1.5 1.5 0 0 0-1.06-1.06C9.696 9 9.464 9 9 9s-.697 0-.888.051a1.5 1.5 0 0 0-1.06 1.06C7 10.303 7 10.536 7 11v2c0 .465 0 .697.051.888a1.5 1.5 0 0 0 1.06 1.06C8.304 15 8.536 15 9 15s.697 0 .888-.051a1.5 1.5 0 0 0 1.06-1.06C11 13.697 11 13.464 11 13m8-1V8c0-.465 0-.697-.051-.888a1.5 1.5 0 0 0-1.06-1.06C17.697 6 17.464 6 17 6s-.698 0-.888.051a1.5 1.5 0 0 0-1.06 1.06C15 7.304 15 7.536 15 8v4c0 .465 0 .697.051.888a1.5 1.5 0 0 0 1.06 1.06c.191.052.424.052.889.052s.698 0 .888-.051a1.5 1.5 0 0 0 1.06-1.06C19 12.697 19 12.464 19 12M9 9V5m0 10v2m8-11V3m0 11v3" />
                                <path d="M3 3v10c0 3.771 0 5.657 1.172 6.828S7.229 21 11 21h10" />
                              </g>
                            </svg>
                          </span>
                          <span>Performance</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

              {/* Connectors (Gmail, GitHub, Slack, Notion, Google Drive, Composio) */}
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  className="group/menu-button text-sidebar-foreground relative cursor-pointer"
                >
                  <Link
                    href={`/projects/${projectId}/admin/connectors`}
                    onClick={() => {
                      if (isPortraitMobileViewport()) setOpenMobile(false);
                    }}
                  >
                    <span className="shrink-0">
                      <PlugsConnectedIcon className="size-4" />
                    </span>
                    <span>Connectors</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

                    {/* Customize */}
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        className="group/menu-button text-sidebar-foreground relative"
                      >
                        <Link
                          href={`/projects/${projectId}/customize/agents`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <Sliders className="size-4" />
                          </span>
                          <span>Customize</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    {/* Drive */}
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        className="group/menu-button text-sidebar-foreground relative"
                      >
                        <Link
                          href={`/projects/${projectId}/drive`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                          }}
                        >
                          <span className="shrink-0">
                            <HardDrives className="size-4" />
                          </span>
                          <span>Drive</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    {/* Apps */}
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        asChild
                        className="group/menu-button text-sidebar-foreground relative"
                      >
                        <Link
                          href={`/projects/${projectId}/apps`}
                          onClick={() => {
                            if (isPortraitMobileViewport()) setOpenMobile(false);
                            useAppsModalStore.getState().setOpen(true);
                          }}
                        >
                          <span className="shrink-0">
                            <AppWindow className="size-4" />
                          </span>
                          <span>Apps</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>

                    {/* Channels on: the Company memory, the first row under the new-thread slot. */}
                    {channels ? <ProjectMemoryNavItem projectId={projectId} /> : null}
                  </SidebarMenu>
                </SidebarGroup>

                <SidebarGroup className="min-h-0 flex-1 flex-col py-0" ref={sessionsGroupRef}>
                  {channels ? (
                    <ProjectSpacesNav projectId={projectId} />
                  ) : (
                    <TradingAgentsSessionsList projectId={projectId} />
                  )}
                </SidebarGroup>

                <SidebarGroup className="mt-auto">
                  <SidebarMenu className="gap-1">
                    {/* Status only, then the two connect rows (Jay, 2026-10-12).
                  Navigation lives in the top group. The ChatGPT connect row
                  left the sidebar: it stays in Settings → Connected. */}
                    <ProjectRepositoryDisconnectedAlert projectId={projectId} />
                    <ProjectSandboxAlert projectId={projectId} />
                    <ProjectManifestIssuesAlert projectId={projectId} />
                    <SidebarBalanceWarning accountId={accountId} />
                    {/* Connect MCP over Connect your computer: one block, 1px seam,
                  inner corners rounded-sm. Either row can be absent (dismissed,
                  or a paired computer), so the corners come from the siblings
                  that render and an empty block collapses. A plain <li>, not
                  SidebarMenuItem: its `group/menu-item` would make hovering one
                  row light up the other row's badge and dismiss. */}
                    <li className="not-has-[li]:hidden">
                      <SidebarMenu className="gap-px [&>li:not(:first-child)>[data-sidebar=menu-button]]:rounded-t-sm [&>li:not(:last-child)>[data-sidebar=menu-button]]:rounded-b-sm">
                        <ProjectMcpNavItem onOpenConnect={() => setConnectMcpOpen(true)} />
                        <ProjectComputerNavItem
                          projectId={projectId}
                          onOpenConnect={() => setComputerConnectOpen(true)}
                        />
                        {chrome ? (
                          <ProjectChromeNavItem onOpenConnect={() => useAppsModalStore.getState().setOpen(true)} />
                        ) : null}
                      </SidebarMenu>
                    </li>
                    {/* Last (Jay, 2026-09-03). It is the only paid call to action in
                  this group, and above the nav rows it put a sell between the
                  user and the links they actually use. */}
                    <SidebarUpgradeButton accountId={accountId} />
                  </SidebarMenu>
                </SidebarGroup>
              </div>
            </SidebarContent>

            <SidebarRail aria-label={t('resize')} title={t('resizeHelp')} />
      </Sidebar>
      <ComputerConnectModal
        projectId={projectId}
        open={computerConnectOpen}
        onOpenChange={setComputerConnectOpen}
      />
      <AppsModal
        chrome={chrome}
        onOpenComputer={() => setComputerConnectOpen(true)}
        onOpenMcp={() => setConnectMcpOpen(true)}
      />
      <ConnectMcpModal open={connectMcpOpen} onOpenChange={setConnectMcpOpen} />
      <CustomizeSidebarModal projectId={projectId} />
    </NewAgentModalProvider>
  );
}
