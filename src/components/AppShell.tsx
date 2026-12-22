import type { ReactNode } from 'react';

interface AppShellProps {
  sidebar?: ReactNode;
  main: ReactNode;
  afterMain?: ReactNode;
  inert?: boolean;
}

/**
 * Visual composition boundary for the signed-in application.
 *
 * State and route selection stay in App; this component owns only the order
 * of the top-level visual regions.
 */
export function AppShell({
  sidebar,
  main,
  afterMain,
  inert,
}: AppShellProps) {
  return (
    <div inert={inert} aria-hidden={inert || undefined} className="flex h-dvh overflow-hidden bg-background text-on-background">
      {sidebar}
      {main}
      {afterMain}
    </div>
  );
}
