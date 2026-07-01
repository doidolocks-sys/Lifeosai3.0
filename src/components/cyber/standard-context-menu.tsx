"use client";

import * as React from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Icon } from "@/components/cyber/icon";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLog } from "@/hooks/use-log";
import { toast } from "sonner";
import { MODULES, ACCENT_HEX, type ModuleId } from "@/lib/modules";
import { useNavStore } from "@/store/nav";
import { playSound } from "@/lib/sounds";

export interface StandardContextMenuProps {
  /** module the item belongs to — for logging + link ownership */
  ownerModule: ModuleId;
  /** entity id of the item, optional (for list-level "Adicionar" menus pass null) */
  ownerEntityId?: string | null;
  /** accent hex for styling */
  accentHex: string;
  /** children = the trigger element */
  children: React.ReactNode;
  /** Add handler — opens the module's create form/dialog */
  onAdd?: () => void;
  /** Edit handler */
  onEdit?: () => void;
  /** Delete handler */
  onDelete?: () => void;
  /** Extra custom items to append after the standard 5 */
  extraItems?: React.ReactNode;
}

/**
 * Standard context menu (right-click) with the 5 mandatory options:
 * 1. Adicionar
 * 2. Editar
 * 3. Excluir
 * 4. Adicionar Link Externo (URL)
 * 5. Adicionar Link Interno (atalho para outro módulo/item)
 *
 * Links are persisted to the QuickLink model and log to global history.
 */
export function StandardContextMenu({
  ownerModule,
  ownerEntityId = null,
  accentHex,
  children,
  onAdd,
  onEdit,
  onDelete,
  extraItems,
}: StandardContextMenuProps) {
  const qc = useQueryClient();
  const { log } = useLog();
  const setModule = useNavStore((s) => s.setModule);
  const [extUrl, setExtUrl] = React.useState("");
  const [extLabel, setExtLabel] = React.useState("");
  const [intTarget, setIntTarget] = React.useState<ModuleId>("DASHBOARD");
  const [intLabel, setIntLabel] = React.useState("");

  const addLink = useMutation({
    mutationFn: async (payload: {
      kind: "EXTERNAL" | "INTERNAL";
      url?: string;
      targetModule?: string;
      label?: string;
    }) => {
      const res = await fetch("/api/quick-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerModule,
          ownerEntityId,
          ...payload,
        }),
      });
      if (!res.ok) throw new Error("Falha ao criar link");
      return res.json();
    },
    onSuccess: async (_d, payload) => {
      await log({
        module: ownerModule,
        action: "LINK_ADD",
        title: `Link ${payload.kind === "EXTERNAL" ? "externo" : "interno"} adicionado`,
        description:
          payload.kind === "EXTERNAL"
            ? payload.url
            : `→ ${payload.targetModule}`,
        entityType: "QUICK_LINK",
        meta: { kind: payload.kind, ownerEntityId },
      });
      qc.invalidateQueries({ queryKey: ["quick-links", ownerModule] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Link adicionado ao item.");
      setExtUrl("");
      setExtLabel("");
      setIntLabel("");
    },
    onError: () => toast.error("Não foi possível adicionar o link."),
  });

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-60 border bg-[#0b0b1c]/95 backdrop-blur-xl" style={{ borderColor: `${accentHex}40` }}>
        {/* 1. Adicionar */}
        {onAdd && (
          <ContextMenuItem
            onClick={onAdd}
            onMouseEnter={() => playSound.hover()}
            className="text-[#2bff88] focus:bg-[#2bff88]/10 focus:text-[#2bff88]"
          >
            <Icon name="Plus" size={14} className="mr-2" />
            Adicionar
          </ContextMenuItem>
        )}
        {/* 2. Editar */}
        {onEdit && (
          <ContextMenuItem
            onClick={onEdit}
            onMouseEnter={() => playSound.hover()}
            className="focus:bg-[#22e5ff]/10 focus:text-[#22e5ff]"
          >
            <Icon name="Pencil" size={14} className="mr-2" />
            Editar
          </ContextMenuItem>
        )}
        {/* 3. Excluir */}
        {onDelete && (
          <ContextMenuItem
            onClick={onDelete}
            onMouseEnter={() => playSound.hover()}
            className="text-[#ff3b5c] focus:bg-[#ff3b5c]/10 focus:text-[#ff3b5c]"
          >
            <Icon name="Trash2" size={14} className="mr-2" />
            Excluir
          </ContextMenuItem>
        )}

        {(onAdd || onEdit || onDelete) && <ContextMenuSeparator className="bg-border/50" />}

        {/* 4. Adicionar Link Externo */}
        <ContextMenuSub>
          <ContextMenuSubTrigger
            onMouseEnter={() => playSound.hover()}
            className="text-[#ffb627] focus:bg-[#ffb627]/10 focus:text-[#ffb627]"
          >
            <Icon name="ExternalLink" size={14} className="mr-2" />
            Adicionar Link Externo
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-64 border-[#ffb627]/30 bg-[#0b0b1c]/95">
            <div className="space-y-2 p-2">
              <input
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded border border-[#ffb627]/30 bg-card/60 px-2 py-1.5 text-xs outline-none focus:border-[#ffb627]/60"
              />
              <input
                value={extLabel}
                onChange={(e) => setExtLabel(e.target.value)}
                placeholder="Rótulo (opcional)"
                className="w-full rounded border border-[#ffb627]/30 bg-card/60 px-2 py-1.5 text-xs outline-none focus:border-[#ffb627]/60"
              />
              <button
                disabled={!extUrl.trim()}
                onClick={() =>
                  addLink.mutate({
                    kind: "EXTERNAL",
                    url: extUrl.trim(),
                    label: extLabel.trim() || undefined,
                  })
                }
                className="w-full rounded border border-[#ffb627]/50 bg-[#ffb627]/15 px-2 py-1.5 text-xs font-semibold text-[#ffb627] transition-colors hover:bg-[#ffb627]/25 disabled:opacity-40"
              >
                <Icon name="Plus" size={11} className="mr-1 inline" />
                Adicionar link
              </button>
            </div>
          </ContextMenuSubContent>
        </ContextMenuSub>

        {/* 5. Adicionar Link Interno */}
        <ContextMenuSub>
          <ContextMenuSubTrigger
            onMouseEnter={() => playSound.hover()}
            className="text-[#b14dff] focus:bg-[#b14dff]/10 focus:text-[#b14dff]"
          >
            <Icon name="Link2" size={14} className="mr-2" />
            Adicionar Link Interno
          </ContextMenuSubTrigger>
          <ContextMenuSubContent className="w-64 border-[#b14dff]/30 bg-[#0b0b1c]/95">
            <div className="space-y-2 p-2">
              <div className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                Atalho para módulo
              </div>
              <select
                value={intTarget}
                onChange={(e) => setIntTarget(e.target.value as ModuleId)}
                className="w-full rounded border border-[#b14dff]/30 bg-card/60 px-2 py-1.5 text-xs outline-none focus:border-[#b14dff]/60"
              >
                {MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                value={intLabel}
                onChange={(e) => setIntLabel(e.target.value)}
                placeholder="Rótulo (opcional)"
                className="w-full rounded border border-[#b14dff]/30 bg-card/60 px-2 py-1.5 text-xs outline-none focus:border-[#b14dff]/60"
              />
              <button
                onClick={() =>
                  addLink.mutate({
                    kind: "INTERNAL",
                    targetModule: intTarget,
                    label: intLabel.trim() || undefined,
                  })
                }
                className="w-full rounded border border-[#b14dff]/50 bg-[#b14dff]/15 px-2 py-1.5 text-xs font-semibold text-[#b14dff] transition-colors hover:bg-[#b14dff]/25"
              >
                <Icon name="Plus" size={11} className="mr-1 inline" />
                Criar atalho
              </button>
              {ownerEntityId && (
                <p className="text-[9px] text-muted-foreground">
                  Atalho vinculado a este item. Clicar leva ao módulo{" "}
                  {intTarget}.
                </p>
              )}
              {!ownerEntityId && (
                <p className="text-[9px] text-muted-foreground">
                  Atalho no nível do módulo {ownerModule}.
                </p>
              )}
            </div>
          </ContextMenuSubContent>
        </ContextMenuSub>

        {extraItems && (
          <>
            <ContextMenuSeparator className="bg-border/50" />
            {extraItems}
          </>
        )}

        {/* Navigate via internal link quick action */}
        <ContextMenuSeparator className="bg-border/50" />
        <ContextMenuItem
          onClick={() => setModule(ownerModule)}
          onMouseEnter={() => playSound.hover()}
          className="text-muted-foreground focus:bg-card/40"
        >
          <Icon name="CornerUpLeft" size={14} className="mr-2" />
          Ir para {ownerModule}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
