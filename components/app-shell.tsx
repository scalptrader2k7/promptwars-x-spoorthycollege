import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./ui/icon";

export function AppShell({ active, children }: { active: "scanner" | "benchmark"; children: ReactNode }) {
  return <div className="app-shell">
    <aside className="app-rail" aria-label="Product workspace">
      <Link href="/" className="brand"><span className="brand-mark"><Icon name="shield" /></span><span>Scam Shield<span className="brand-caption">Clarity before you act.</span></span></Link>
      <nav className="app-navigation" aria-label="Main navigation">
        <Link href="/" aria-current={active === "scanner" ? "page" : undefined}><Icon name="scan" /><span>Scanner</span></Link>
        <Link href="/benchmark" aria-label="View measured detection benchmark" aria-current={active === "benchmark" ? "page" : undefined}><Icon name="chart" /><span>Benchmark</span></Link>
      </nav>
      <div className="rail-note"><Icon name="lock" /><p>No scan history<span>External checks require your consent.</span></p></div>
      <p className="rail-credit">PromptWars × Sphoorthy Engineering College<span>Non-commercial MVP</span></p>
    </aside>
    <div className="app-body">{children}</div>
  </div>;
}
