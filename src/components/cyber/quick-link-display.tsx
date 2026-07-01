"use client";

import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/components/cyber/icon";
import { useNavStore } from "@/store/nav";
import type { ModuleId } from "@/lib/modules";

interface QuickLinkDisplayProps {
  ownerModule: string;
  ownerId: string;
}

/**
 * Fetches and displays QuickLinks attached to a task item.
 * Shows external links as clickable badges (open in new tab)
 * and internal links as badges that navigate to the target module.
 */
export function QuickLinkDisplay({ ownerModule, ownerId }: QuickLinkDisplayProps) {
  const setModule = useNavStore((s) => s.setModule);

  const { data: linksData } = useQuery<{
    links: {
      id: string;
      kind: string;
      url?: string | null;
      targetModule?: string | null;
      label?: string | null;
    }[];
  }>({
    queryKey: ["quick-links", ownerModule, ownerId],
    queryFn: async () => {
      const res = await fetch(
        `/api/quick-link?ownerModule=${ownerModule}&ownerEntityId=${ownerId}`
      );
      return res.json();
    },
    enabled: !!ownerId,
  });

  const links = linksData?.links ?? [];
  if (links.length === 0) return null;

  return (
    <>
      {links.map((link) => (
        <a
          key={link.id}
          href={link.kind === "EXTERNAL" && link.url ? link.url : "#"}
          onClick={(e) => {
            if (link.kind === "INTERNAL" && link.targetModule) {
              e.preventDefault();
              setModule(link.targetModule as ModuleId);
            }
          }}
          target={link.kind === "EXTERNAL" ? "_blank" : undefined}
          rel={link.kind === "EXTERNAL" ? "noopener noreferrer" : undefined}
          className="flex items-center gap-1 rounded-full border border-[#22e5ff]/30 bg-[#22e5ff]/10 px-2 py-0.5 text-[#22e5ff] transition-colors hover:bg-[#22e5ff]/20"
          title={link.label || (link.kind === "EXTERNAL" ? link.url : link.targetModule)}
        >
          <Icon name={link.kind === "EXTERNAL" ? "ExternalLink" : "Link2"} size={9} />
          <span className="text-[10px]">
            {link.label || (link.kind === "EXTERNAL" ? "Link" : link.targetModule)}
          </span>
        </a>
      ))}
    </>
  );
}
