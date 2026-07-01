"use client";

import { Icon } from "@/components/cyber/icon";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";

export function ThemeToggle() {
  // System is locked to dark — this is a decorative status indicator.
  return (
    <CyberTooltip
      label="Modo escuro"
      description="Cyberpunk dark mode · fixo"
      accent="purple"
    >
      <div
        aria-label="Modo escuro cyberpunk (fixo)"
        className="grid h-10 w-10 place-items-center rounded-lg border border-[#b14dff]/30 bg-[#b14dff]/10 text-[#b14dff]"
      >
        <Icon name="Moon" size={16} />
      </div>
    </CyberTooltip>
  );
}
