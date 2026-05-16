"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Compass, Bell, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { ComingSoonSheet } from "@/components/ComingSoonSheet";

interface Tab {
  id: "home" | "explore" | "notifications" | "profile";
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  placeholder: boolean;
}

const TABS: Tab[] = [
  { id: "home",          label: "होम",       icon: Home,    href: "/", placeholder: false },
  { id: "explore",       label: "एक्सप्लोर",  icon: Compass, placeholder: true },
  { id: "notifications", label: "सूचनाएँ",   icon: Bell,    placeholder: true },
  { id: "profile",       label: "प्रोफ़ाइल",  icon: User,    placeholder: true },
];

/**
 * Bottom navigation. Home is the only real tab — search moved into the top bar.
 * The other three tabs are clearly labeled as placeholders ("जल्द" pill badge
 * + 60% opacity) and open a "coming soon" bottom sheet on tap.
 */
export function BottomNav() {
  const pathname = usePathname();
  const [sheetTab, setSheetTab] = useState<string | null>(null);
  const isHome = pathname === "/";

  return (
    <>
      <nav
        className="shrink-0 safe-pb bg-card border-t border-border z-10"
        aria-label="मुख्य नेविगेशन"
      >
        <ul className="grid grid-cols-4">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === "home" && isHome;
            const placeholder = tab.placeholder;

            const inner = (
              <span
                className={cn(
                  "relative flex flex-col items-center justify-center gap-0.5 py-2.5 px-1 text-[10.5px] focus:outline-none focus-visible:bg-secondary/40",
                  placeholder ? "opacity-60" : "opacity-100",
                  isActive ? "text-coral" : "text-foreground",
                )}
              >
                <Icon className={cn("h-5 w-5", isActive && "drop-shadow-[0_0_6px_rgba(24,119,242,0.55)]")} aria-hidden />
                <span lang="hi" className="leading-none">{tab.label}</span>
                {placeholder && (
                  <span
                    className="absolute top-1 right-3 inline-flex items-center justify-center rounded-full bg-saffron text-saffron-foreground text-[8px] font-bold leading-none px-1 py-px"
                    aria-label="जल्द आ रहा है"
                  >
                    जल्द
                  </span>
                )}
                {isActive && (
                  <span
                    className="absolute -top-px left-1/2 -translate-x-1/2 h-0.5 w-8 bg-coral rounded-full"
                    aria-hidden
                  />
                )}
              </span>
            );

            return (
              <li key={tab.id} className="flex">
                {placeholder ? (
                  <button
                    type="button"
                    onClick={() => setSheetTab(tab.label)}
                    className="flex-1 cursor-default"
                    aria-label={`${tab.label} — preview, coming soon`}
                  >
                    {inner}
                  </button>
                ) : (
                  <Link href={tab.href ?? "/"} className="flex-1" aria-current={isActive ? "page" : undefined}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <ComingSoonSheet
        open={sheetTab !== null}
        tabLabel={sheetTab ?? ""}
        onClose={() => setSheetTab(null)}
      />
    </>
  );
}
