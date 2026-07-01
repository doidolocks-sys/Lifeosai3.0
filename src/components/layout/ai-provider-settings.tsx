"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useUIStore } from "@/store/ui";
import { useLog } from "@/hooks/use-log";
import { cn } from "@/lib/utils";

// ===== Types =====
interface AiProviderT {
  id: string;
  name: string;
  label: string;
  apiKey: string | null;
  hasApiKey: boolean;
  model: string | null;
  baseUrl: string | null;
  active: boolean;
  config: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ProvidersResponse {
  providers: AiProviderT[];
  error?: string;
}

interface ActiveResponse {
  provider: AiProviderT | null;
  error?: string;
}

// Provider name options + metadata
const PROVIDER_OPTIONS: Array<{
  value: string;
  label: string;
  hint: string;
  needsBaseUrl: boolean;
  defaultModel: string;
}> = [
  {
    value: "zai",
    label: "ZAI (padrão)",
    hint: "Built-in · sem chave necessária",
    needsBaseUrl: false,
    defaultModel: "",
  },
  {
    value: "openai",
    label: "OpenAI",
    hint: "GPT-4o, GPT-4o-mini · https://api.openai.com/v1",
    needsBaseUrl: false,
    defaultModel: "gpt-4o-mini",
  },
  {
    value: "anthropic",
    label: "Anthropic",
    hint: "Claude · https://api.anthropic.com/v1/messages",
    needsBaseUrl: false,
    defaultModel: "claude-3-5-sonnet-20241022",
  },
  {
    value: "groq",
    label: "Groq",
    hint: "Llama, Mixtral (rápido) · https://api.groq.com/openai/v1",
    needsBaseUrl: false,
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    value: "together",
    label: "Together AI",
    hint: "Vários modelos open-source",
    needsBaseUrl: false,
    defaultModel: "meta-llama/Llama-3-70b-chat-hf",
  },
  {
    value: "openrouter",
    label: "OpenRouter",
    hint: "Gateway para muitos modelos",
    needsBaseUrl: false,
    defaultModel: "openai/gpt-4o-mini",
  },
  {
    value: "deepseek",
    label: "DeepSeek",
    hint: "Modelos DeepSeek · https://api.deepseek.com/v1",
    needsBaseUrl: false,
    defaultModel: "deepseek-chat",
  },
  {
    value: "mistral",
    label: "Mistral",
    hint: "Modelos Mistral · https://api.mistral.ai/v1",
    needsBaseUrl: false,
    defaultModel: "mistral-small-latest",
  },
  {
    value: "openai-compatible",
    label: "OpenAI-compatible (custom)",
    hint: "Qualquer endpoint /v1/chat/completions compatível",
    needsBaseUrl: true,
    defaultModel: "",
  },
  {
    value: "local",
    label: "Local (LM Studio / Ollama)",
    hint: "Servidor local — exige baseUrl",
    needsBaseUrl: true,
    defaultModel: "",
  },
  {
    value: "ollama",
    label: "Ollama",
    hint: "Servidor local Ollama — exige baseUrl",
    needsBaseUrl: true,
    defaultModel: "llama3.1",
  },
];

const PROVIDER_LABEL_MAP: Record<string, string> = PROVIDER_OPTIONS.reduce(
  (acc, p) => {
    acc[p.value] = p.label;
    return acc;
  },
  {} as Record<string, string>
);

function providerNeedsBaseUrl(name: string): boolean {
  return PROVIDER_OPTIONS.find((p) => p.value === name)?.needsBaseUrl ?? false;
}

function providerDefaultModel(name: string): string {
  return PROVIDER_OPTIONS.find((p) => p.value === name)?.defaultModel ?? "";
}

// ===== Main component =====
export function AiProviderSettings() {
  const open = useUIStore((s) => s.aiProviderOpen);
  const setOpen = useUIStore((s) => s.setAiProviderOpen);

  const qc = useQueryClient();
  const { log } = useLog();

  const { data, isLoading } = useQuery<ProvidersResponse>({
    queryKey: ["ai-providers"],
    queryFn: async () => {
      const res = await fetch("/api/ai-provider");
      return (await res.json()) as ProvidersResponse;
    },
    enabled: open,
  });

  const { data: activeData } = useQuery<ActiveResponse>({
    queryKey: ["ai-provider-active"],
    queryFn: async () => {
      const res = await fetch("/api/ai-provider/active");
      return (await res.json()) as ActiveResponse;
    },
    enabled: open,
  });

  const providers = data?.providers ?? [];
  const activeProvider = activeData?.provider ?? null;

  // ===== Mutations =====
  const activateMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/ai-provider/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: true }),
      });
      const d = (await res.json()) as { provider?: AiProviderT; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha ao ativar");
      return d;
    },
    onSuccess: async (data) => {
      qc.invalidateQueries({ queryKey: ["ai-providers"] });
      qc.invalidateQueries({ queryKey: ["ai-provider-active"] });
      await log({
        module: "DASHBOARD",
        action: "AI_PROVIDER_ACTIVATE",
        title: `Provedor IA ativado: ${data.provider?.label ?? ""}`,
        description: `Provedor ${data.provider?.name} agora é o ativo.`,
        entityType: "AI_PROVIDER",
        entityId: data.provider?.id,
      });
      toast.success("Provedor ativado.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/ai-provider/${id}`, { method: "DELETE" });
      const d = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha ao excluir");
      return d;
    },
    onSuccess: async (_, deletedId) => {
      qc.invalidateQueries({ queryKey: ["ai-providers"] });
      qc.invalidateQueries({ queryKey: ["ai-provider-active"] });
      await log({
        module: "DASHBOARD",
        action: "AI_PROVIDER_DELETE",
        title: "Provedor IA excluído",
        description: `ID ${deletedId}. Se era o ativo, sistema caiu para o ZAI padrão.`,
        entityType: "AI_PROVIDER",
        entityId: deletedId,
      });
      toast.success("Provedor excluído.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.95, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl"
          >
            <NeonCard
              accent="cyan"
              hover={false}
              className="max-h-[88vh] overflow-y-auto p-6"
            >
              {/* HEADER */}
              <div className="mb-5 flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff]">
                  <Icon name="Cpu" size={24} className="animate-pulse-glow" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-xl font-bold uppercase tracking-[0.15em] text-[#22e5ff] text-glow-cyan">
                    Configuração de IA — Provedores
                  </h3>
                  <p className="truncate text-xs text-muted-foreground">
                    Troque dinamicamente o motor de IA. Sem provedor ativo, o
                    sistema usa o ZAI padrão.
                  </p>
                </div>
                <button
                  onClick={() => setOpen(false)}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Fechar"
                >
                  <Icon name="X" size={20} />
                </button>
              </div>

              {/* ACTIVE PROVIDER BANNER */}
              <div className="mb-4 rounded-lg border border-[#2bff88]/25 bg-[#2bff88]/5 p-3">
                <div className="flex items-center gap-2 text-[#2bff88]">
                  <Icon name="Activity" size={14} />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                    Provedor ativo agora
                  </span>
                </div>
                {activeProvider ? (
                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-display text-sm font-bold text-foreground">
                      {activeProvider.label}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {activeProvider.name}
                      {activeProvider.model ? ` · ${activeProvider.model}` : ""}
                    </span>
                  </div>
                ) : (
                  <div className="mt-1.5 text-sm text-foreground">
                    ZAI padrão (built-in){" "}
                    <span className="text-[10px] text-muted-foreground">
                      — sem chave necessária
                    </span>
                  </div>
                )}
              </div>

              {/* PROVIDERS LIST */}
              <div className="mb-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    Provedores configurados ({providers.length})
                  </span>
                </div>
                {isLoading ? (
                  <div className="space-y-2">
                    {[1, 2].map((i) => (
                      <div
                        key={i}
                        className="h-16 w-full animate-pulse rounded-lg border border-[#22e5ff]/15 bg-[#22e5ff]/5"
                      />
                    ))}
                  </div>
                ) : providers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#22e5ff]/20 bg-[#22e5ff]/5 p-6 text-center">
                    <Icon
                      name="Cpu"
                      size={28}
                      className="mx-auto mb-2 text-[#22e5ff]/50"
                    />
                    <p className="text-sm text-muted-foreground">
                      Nenhum provedor configurado. Adicione o primeiro abaixo.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {providers.map((p) => (
                      <ProviderRow
                        key={p.id}
                        provider={p}
                        onActivate={() => activateMutation.mutate(p.id)}
                        isActivating={
                          activateMutation.isPending &&
                          activateMutation.variables === p.id
                        }
                        onDeleted={() => deleteMutation.mutate(p.id)}
                        isDeleting={
                          deleteMutation.isPending &&
                          deleteMutation.variables === p.id
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* NOTE */}
              <div className="mb-4 rounded-lg border border-[#b14dff]/25 bg-[#b14dff]/5 p-3 text-xs text-muted-foreground">
                <div className="mb-1 flex items-center gap-1.5 text-[#b14dff]">
                  <Icon name="ShieldAlert" size={12} />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                    Segurança
                  </span>
                </div>
                Se nenhum provedor estiver ativo, o sistema usa o ZAI padrão. A
                chave é armazenada localmente no banco SQLite deste dispositivo.
                Nunca compartilhe sua chave de API.
              </div>

              {/* FOOTER */}
              <div className="flex items-center justify-between gap-2">
                <AddProviderButton
                  onCreated={async (label) => {
                    qc.invalidateQueries({ queryKey: ["ai-providers"] });
                    qc.invalidateQueries({ queryKey: ["ai-provider-active"] });
                    await log({
                      module: "DASHBOARD",
                      action: "AI_PROVIDER_CREATE",
                      title: `Provedor IA criado: ${label}`,
                      entityType: "AI_PROVIDER",
                    });
                    toast.success("Provedor criado.");
                  }}
                />
                <Button
                  variant="ghost"
                  onClick={() => setOpen(false)}
                  className="text-muted-foreground"
                >
                  Fechar
                </Button>
              </div>
            </NeonCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ===== Provider row =====
function ProviderRow({
  provider,
  onActivate,
  isActivating,
  onDeleted,
  isDeleting,
}: {
  provider: AiProviderT;
  onActivate: () => void;
  isActivating: boolean;
  onDeleted: () => void;
  isDeleting: boolean;
}) {
  const qc = useQueryClient();
  const { log } = useLog();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    latencyMs?: number;
    response?: string;
    error?: string;
  } | null>(null);

  const testMutation = useMutation({
    mutationFn: async () => {
      setTestResult(null);
      const res = await fetch("/api/ai-provider/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: provider.id }),
      });
      const d = await res.json();
      return d as {
        ok: boolean;
        provider: { name: string; label: string; model: string } | null;
        latencyMs: number;
        response: string;
        error?: string;
      };
    },
    onSuccess: async (data) => {
      setTestResult({
        ok: data.ok,
        latencyMs: data.latencyMs,
        response: data.response,
        error: data.error,
      });
      if (data.ok) {
        toast.success(
          `✓ Conexão OK · ${data.latencyMs}ms · resposta: "${data.response.slice(0, 30)}"`,
          { duration: 4000 }
        );
        await log({
          module: "DASHBOARD",
          action: "AI_PROVIDER_TEST",
          title: `Teste de conexão OK: ${provider.label} (${data.latencyMs}ms)`,
          entityType: "AI_PROVIDER",
          entityId: provider.id,
        });
      } else {
        toast.error(`Falha na conexão: ${data.error ?? "erro desconhecido"}`, {
          duration: 6000,
        });
      }
    },
    onError: (e: Error) => {
      setTestResult({ ok: false, error: e.message });
      toast.error(`Erro no teste: ${e.message}`);
    },
  });

  const editMutation = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch(`/api/ai-provider/${provider.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = (await res.json()) as { provider?: AiProviderT; error?: string };
      if (!res.ok) throw new Error(d.error ?? "Falha ao atualizar");
      return d;
    },
    onSuccess: async (data) => {
      qc.invalidateQueries({ queryKey: ["ai-providers"] });
      qc.invalidateQueries({ queryKey: ["ai-provider-active"] });
      await log({
        module: "DASHBOARD",
        action: "AI_PROVIDER_UPDATE",
        title: `Provedor IA atualizado: ${data.provider?.label ?? ""}`,
        entityType: "AI_PROVIDER",
        entityId: provider.id,
      });
      toast.success("Provedor atualizado.");
      setEditing(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const accentHex = provider.active ? "#2bff88" : "#22e5ff";
  const isZai = provider.name === "zai";

  return (
    <div
      className="rounded-lg border bg-card/40 p-3 transition-colors"
      style={{ borderColor: `${accentHex}33` }}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div
          className="grid h-9 w-9 shrink-0 place-items-center rounded-md border"
          style={{
            borderColor: `${accentHex}55`,
            background: `${accentHex}12`,
            color: accentHex,
          }}
        >
          <Icon
            name={isZai ? "Hexagon" : provider.name === "anthropic" ? "Sparkles" : "Cpu"}
            size={16}
          />
        </div>

        {/* Info */}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-foreground">
              {provider.label}
            </span>
            {provider.active && (
              <span
                className="rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: `${accentHex}66`,
                  background: `${accentHex}1a`,
                  color: accentHex,
                }}
              >
                ● Active
              </span>
            )}
            <span className="font-mono text-[10px] text-muted-foreground">
              {PROVIDER_LABEL_MAP[provider.name] ?? provider.name}
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {provider.model ? (
              <span className="font-mono">{provider.model}</span>
            ) : (
              <span className="italic opacity-70">sem modelo definido</span>
            )}
            {provider.hasApiKey && !isZai && (
              <span className="ml-2 text-[#2bff88]">🔑 chave setada</span>
            )}
            {!provider.hasApiKey && !isZai && (
              <span className="ml-2 text-[#ff3b5c]">⚠ sem chave</span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1">
          {!provider.active && (
            <Button
              size="sm"
              variant="ghost"
              disabled={isActivating}
              onClick={onActivate}
              className="h-7 border border-[#2bff88]/40 px-2 text-[10px] text-[#2bff88] hover:bg-[#2bff88]/15"
            >
              <Icon
                name={isActivating ? "Loader2" : "Power"}
                size={11}
                className={cn("mr-1", isActivating && "animate-spin")}
              />
              Ativar
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={testMutation.isPending}
            onClick={() => testMutation.mutate()}
            className="h-7 border border-[#22e5ff]/30 px-2 text-[10px] text-[#22e5ff] hover:bg-[#22e5ff]/15"
          >
            <Icon
              name={testMutation.isPending ? "Loader2" : "Wifi"}
              size={11}
              className={cn("mr-1", testMutation.isPending && "animate-spin")}
            />
            Testar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setEditing(true)}
            className="h-7 px-2 text-[10px] text-muted-foreground hover:text-foreground"
          >
            <Icon name="Pencil" size={11} className="mr-1" />
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmDelete(true)}
            disabled={isDeleting}
            className="h-7 px-2 text-[10px] text-[#ff3b5c]/70 hover:bg-[#ff3b5c]/10 hover:text-[#ff3b5c]"
          >
            <Icon
              name={isDeleting ? "Loader2" : "Trash2"}
              size={11}
              className={cn("mr-1", isDeleting && "animate-spin")}
            />
            Excluir
          </Button>
        </div>
      </div>

      {/* Test result strip */}
      {testResult && (
        <div
          className="mt-2 flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[10px]"
          style={{
            borderColor: testResult.ok ? "#2bff8855" : "#ff3b5c55",
            background: testResult.ok ? "#2bff880d" : "#ff3b5c0d",
            color: testResult.ok ? "#2bff88" : "#ff3b5c",
          }}
        >
          <Icon
            name={testResult.ok ? "CheckCircle2" : "XCircle"}
            size={12}
            className="shrink-0"
          />
          {testResult.ok ? (
            <span className="font-mono">
              ✓ {testResult.latencyMs}ms · resposta: "{testResult.response?.slice(0, 40)}"
            </span>
          ) : (
            <span className="font-mono break-all">
              {testResult.error}
            </span>
          )}
          <button
            onClick={() => setTestResult(null)}
            aria-label="Fechar resultado"
            className="ml-auto shrink-0 opacity-60 hover:opacity-100"
          >
            <Icon name="X" size={10} />
          </button>
        </div>
      )}

      {/* Edit dialog */}
      <ProviderEditDialog
        open={editing}
        onOpenChange={setEditing}
        provider={provider}
        onSubmit={(payload) => editMutation.mutate(payload)}
        isPending={editMutation.isPending}
      />

      {/* Delete confirm dialog */}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent className="border-[#ff3b5c]/40 bg-[#0e0e20]">
          <DialogHeader>
            <DialogTitle className="font-display text-base uppercase tracking-[0.15em] text-[#ff3b5c]">
              Excluir provedor
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Excluir{" "}
            <strong className="text-foreground">{provider.label}</strong>?
            {provider.active && (
              <>
                {" "}
                Este é o provedor ativo — o sistema voltará automaticamente
                para o ZAI padrão.
              </>
            )}
          </p>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setConfirmDelete(false)}
              className="text-muted-foreground"
            >
              Cancelar
            </Button>
            <Button
              onClick={() => {
                onDeleted();
                setConfirmDelete(false);
              }}
              className="border border-[#ff3b5c]/50 bg-[#ff3b5c]/15 text-[#ff3b5c] hover:bg-[#ff3b5c]/25"
            >
              <Icon name="Trash2" size={14} className="mr-1.5" />
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ===== Add Provider button + nested dialog =====
function AddProviderButton({
  onCreated,
}: {
  onCreated: (label: string) => void | Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff] hover:bg-[#22e5ff]/25"
      >
        <Icon name="Plus" size={14} className="mr-1.5" />
        Adicionar provedor
      </Button>

      <ProviderEditDialog
        open={open}
        onOpenChange={setOpen}
        provider={null}
        onSubmit={async (payload) => {
          const res = await fetch("/api/ai-provider", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const d = (await res.json()) as {
            provider?: AiProviderT;
            error?: string;
          };
          if (!res.ok) throw new Error(d.error ?? "Falha ao criar provedor");
          await onCreated(d.provider?.label ?? "");
          setOpen(false);
        }}
        isPending={false}
      />
    </>
  );
}

// ===== Provider create/edit dialog (shared form) =====
interface ProviderFormState {
  name: string;
  label: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  active: boolean;
}

function ProviderEditDialog({
  open,
  onOpenChange,
  provider,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  provider: AiProviderT | null; // null = create mode
  onSubmit: (payload: Record<string, unknown>) => void | Promise<void>;
  isPending: boolean;
}) {
  const isEdit = provider !== null;
  // Key forces a fresh form mount each time the dialog opens or the provider
  // changes — this avoids setState-in-effect warnings while still resetting
  // the form state cleanly between sessions.
  const formKey = open
    ? `open-${provider?.id ?? "new"}`
    : `closed-${provider?.id ?? "new"}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto border-[#22e5ff]/40 bg-[#0e0e20] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-base uppercase tracking-[0.15em] text-[#22e5ff]">
            {isEdit ? "Editar provedor" : "Adicionar provedor"}
          </DialogTitle>
        </DialogHeader>
        <ProviderForm
          key={formKey}
          provider={provider}
          isPending={isPending}
          onSubmit={onSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Inner form component. Mounted fresh (via `key`) each time the dialog opens
 * so its initial useState can be derived from the provider prop without
 * triggering setState-in-effect warnings.
 */
function ProviderForm({
  provider,
  isPending,
  onSubmit,
  onCancel,
}: {
  provider: AiProviderT | null;
  isPending: boolean;
  onSubmit: (payload: Record<string, unknown>) => void | Promise<void>;
  onCancel: () => void;
}) {
  const isEdit = provider !== null;
  const [form, setForm] = useState<ProviderFormState>(() => {
    if (provider) {
      return {
        name: provider.name,
        label: provider.label,
        apiKey: provider.hasApiKey ? "••••••••" : "",
        model: provider.model ?? "",
        baseUrl: provider.baseUrl ?? "",
        active: provider.active,
      };
    }
    return {
      name: "openai",
      label: "",
      apiKey: "",
      model: "gpt-4o-mini",
      baseUrl: "",
      active: false,
    };
  });
  const [error, setError] = useState<string | null>(null);

  const needsBaseUrl = providerNeedsBaseUrl(form.name);
  const isZai = form.name === "zai";
  const isAnthropic = form.name === "anthropic";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.label.trim()) {
      setError("Label é obrigatório.");
      return;
    }
    if (!isZai && !form.apiKey.trim() && !provider?.hasApiKey) {
      setError("API key é obrigatória para este provedor.");
      return;
    }
    if (!isZai && !form.model.trim()) {
      setError("Model é obrigatório para este provedor.");
      return;
    }
    if (needsBaseUrl && !form.baseUrl.trim()) {
      setError("baseUrl é obrigatório para este provedor.");
      return;
    }

    const payload: Record<string, unknown> = {
      label: form.label.trim(),
      name: form.name,
      active: form.active,
    };
    if (!isZai) {
      payload.model = form.model.trim();
      if (form.apiKey.trim() && form.apiKey !== "••••••••") {
        payload.apiKey = form.apiKey.trim();
      }
      if (needsBaseUrl) {
        payload.baseUrl = form.baseUrl.trim();
      }
    }

    try {
      await onSubmit(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao salvar");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {/* Name select */}
      <div className="space-y-1.5">
        <Label className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Tipo de provedor
        </Label>
        <Select
          value={form.name}
          onValueChange={(v) => {
            const def = providerDefaultModel(v);
            setForm((s) => ({
              ...s,
              name: v,
              model: def || s.model,
            }));
          }}
          disabled={isEdit}
        >
          <SelectTrigger className="w-full border-[#22e5ff]/30 bg-card/60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-[#22e5ff]/30 bg-[#0e0e20]">
            {PROVIDER_OPTIONS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                <div className="flex flex-col">
                  <span className="font-semibold">{p.label}</span>
                  <span className="text-[10px] text-muted-foreground">
                    {p.hint}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Label */}
      <div className="space-y-1.5">
        <Label
          htmlFor="provider-label"
          className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
        >
          Nome de exibição (label)
        </Label>
        <Input
          id="provider-label"
          value={form.label}
          onChange={(e) =>
            setForm((s) => ({ ...s, label: e.target.value }))
          }
          placeholder="Ex.: OpenAI Produção"
          className="border-[#22e5ff]/30 bg-card/60"
        />
      </div>

      {/* Model — hidden for ZAI */}
      {!isZai && (
        <div className="space-y-1.5">
          <Label
            htmlFor="provider-model"
            className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Modelo
          </Label>
          <Input
            id="provider-model"
            value={form.model}
            onChange={(e) =>
              setForm((s) => ({ ...s, model: e.target.value }))
            }
            placeholder={isAnthropic ? "claude-3-5-sonnet-20241022" : "gpt-4o-mini"}
            className="border-[#22e5ff]/30 bg-card/60 font-mono text-sm"
          />
        </div>
      )}

      {/* API key — hidden for ZAI */}
      {!isZai && (
        <div className="space-y-1.5">
          <Label
            htmlFor="provider-apikey"
            className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            API Key
          </Label>
          <Input
            id="provider-apikey"
            type="password"
            value={form.apiKey}
            onChange={(e) =>
              setForm((s) => ({ ...s, apiKey: e.target.value }))
            }
            placeholder={isEdit ? "•••••••• (deixe para manter)" : "sk-..."}
            className="border-[#22e5ff]/30 bg-card/60 font-mono text-sm"
            autoComplete="off"
          />
          {isEdit && (
            <p className="text-[10px] text-muted-foreground">
              Preencha apenas se quiser trocar a chave existente.
            </p>
          )}
        </div>
      )}

      {/* baseUrl — only for openai-compatible/local/ollama */}
      {needsBaseUrl && (
        <div className="space-y-1.5">
          <Label
            htmlFor="provider-baseurl"
            className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            Base URL
          </Label>
          <Input
            id="provider-baseurl"
            value={form.baseUrl}
            onChange={(e) =>
              setForm((s) => ({ ...s, baseUrl: e.target.value }))
            }
            placeholder="https://api.exemplo.com/v1"
            className="border-[#22e5ff]/30 bg-card/60 font-mono text-sm"
          />
        </div>
      )}

      {/* Active switch */}
      <div className="flex items-center justify-between rounded-lg border border-[#b14dff]/25 bg-[#b14dff]/5 p-3">
        <div>
          <Label
            htmlFor="provider-active"
            className="text-xs font-semibold uppercase tracking-wider text-[#b14dff]"
          >
            Definir como ativo
          </Label>
          <p className="text-[10px] text-muted-foreground">
            Ao ativar, todos os outros provedores serão desativados.
          </p>
        </div>
        <Switch
          id="provider-active"
          checked={form.active}
          onCheckedChange={(v) => setForm((s) => ({ ...s, active: v }))}
        />
      </div>

      {/* Error message */}
      {error && (
        <div className="rounded-lg border border-[#ff3b5c]/40 bg-[#ff3b5c]/10 p-2 text-xs text-[#ff3b5c]">
          {error}
        </div>
      )}

      <DialogFooter>
        <Button
          type="button"
          variant="ghost"
          onClick={onCancel}
          className="text-muted-foreground"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={isPending}
          className="border border-[#22e5ff]/50 bg-[#22e5ff]/15 text-[#22e5ff] hover:bg-[#22e5ff]/25"
        >
          <Icon
            name={isPending ? "Loader2" : "Save"}
            size={14}
            className={cn("mr-1.5", isPending && "animate-spin")}
          />
          {isEdit ? "Salvar alterações" : "Criar provedor"}
        </Button>
      </DialogFooter>
    </form>
  );
}
