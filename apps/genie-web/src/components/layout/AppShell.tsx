import React from "react";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { Sidebar } from "./Sidebar";

interface AppShellProps {
  children: React.ReactNode;
  showSectionIndex?: boolean;
}

export function AppShell({ children, showSectionIndex = true }: AppShellProps) {
  return (
    <div id="top" className="flex min-h-screen flex-col bg-ivory text-ink">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        {showSectionIndex ? (
          <div className="flex gap-10">
            <div className="min-w-0 flex-1">{children}</div>
            <Sidebar />
          </div>
        ) : (
          children
        )}
      </main>
      <Footer />
    </div>
  );
}
