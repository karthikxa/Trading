import { Suspense } from 'react';
import { AuthClient } from './auth-client';

function AuthInitialShell() {
  return (
    <div className="bg-background relative flex min-h-svh flex-col">
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-24">
        <div className="w-full max-w-[380px] space-y-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="bg-foreground text-background flex size-10 items-center justify-center rounded-xl shadow-sm">
              <svg width="20" height="20" viewBox="0 0 270 270" fill="none" aria-hidden="true">
                <path
                  d="M69.9 58.5H201.3V81.3L113.1 182.7H202.5V211.5H66.9V186.9L155.1 87.3H69.9V58.5Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <h1 className="text-foreground text-xl font-semibold tracking-tight">
              Welcome to Zed
            </h1>
            <p className="text-muted-foreground text-sm">
              Sign in or create an account to continue
            </p>
          </div>
          <div className="space-y-3">
            <div className="bg-muted/60 h-10 w-full animate-pulse rounded-lg" />
            <div className="bg-muted/80 h-10 w-full animate-pulse rounded-lg" />
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<AuthInitialShell />}>
      <AuthClient />
    </Suspense>
  );
}
