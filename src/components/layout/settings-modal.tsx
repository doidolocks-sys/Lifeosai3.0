"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { toast } from "sonner";
import { useUIStore } from "@/store/ui";
import { useSoundStore } from "@/store/sound";
import { useSettingsStore } from "@/store/settings";
import { playSound } from "@/lib/sounds";

const APP_VERSION = "v0.7";

interface SectionProps {
  title: string;
  icon: string;
  accent: string;
  description?: string;
  children: React.ReactNode;
}

function Section({ title, icon, accent, description, children }: SectionProps) {
  return (
    <NeonCard
      accent="purple"
      hover={false}
      glow={false}
      className="p-4"
    >
      <div className="mb-3 flex items-start gap-2.5">
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md border"
          style={{
            borderColor: `${accent}55`,
            background: `${accent}14`,
            color: accent,
          }}
        >
          <Icon name={icon} size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <h3
            className="font-display text-sm font-bold uppercase tracking-[0.18em]"
            style={{ color: accent }}
          >
            {title}
          </h3>
          {description && (
            <p className="text-[10px] text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </NeonCard>
  );
}

interface RowProps {
  label: string;
  description?: string;
  children: React.ReactNode;
  icon?: string;
}

function Row({ label, description, children, icon }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/30 bg-card/20 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {icon && (
            <Icon
              name={icon}
              size={12}
              className="text-muted-foreground"
            />
          )}
          <span className="text-xs font-semibold text-foreground">{label}</span>
        </div>
        {description && (
          <p className="mt-0.5 text-[10px] leading-tight text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

/**
 * SettingsModal — unified preferences modal (Ctrl/Cmd+,).
 *
 * Consolidates scattered preferences into one place:
 *   1. Aparência — theme info (fixed dark), reduced-motion toggle, scanlines toggle
 *   2. Sons — sound on/off + volume slider (wired to useSoundStore)
 *   3. Sistema — version, reiniciar dados (DELETE /api/log), exportar tudo (/api/export)
 *   4. Atalhos — read-only list of all keyboard shortcuts
 *   5. Sobre — app description + tech stack badges
 */
export function SettingsModal() {
  const open = useUIStore((s) => s.settingsOpen);
  const setOpen = useUIStore((s) => s.setSettingsOpen);

  const soundEnabled = useSoundStore((s) => s.enabled);
  const soundVolume = useSoundStore((s) => s.volume);
  const setSoundEnabled = useSoundStore((s) => s.setEnabled);
  const setSoundVolume = useSoundStore((s) => s.setVolume);

  const scanlinesOn = useSettingsStore((s) => s.scanlinesOn);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);
  const setScanlinesOn = useSettingsStore((s) => s.setScanlinesOn);
  const setReduceMotion = useSettingsStore((s) => s.setReduceMotion);

  const [resetting, setResetting] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Lock body scroll while modal is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [open]);

  function handleSoundToggle(next: boolean) {
    setSoundEnabled(next);
    if (next) {
      // Confirmation chirp so user hears what it sounds like
      setTimeout(() => playSound.capture(), 50);
      toast.success("Sons cyberpunk ativados");
    } else {
      toast.info("Sons desativados");
    }
  }

  function handleVolumeChange(v: number[]) {
    const vol = v[0] ?? 0;
    setSoundVolume(vol / 100);
  }

  async function handleResetData() {
    const ok = window.confirm(
      "Tem certeza que deseja reiniciar todos os dados?\n\n" +
        "Isto irá APAGAR todo o histórico de logs do sistema. " +
        "As tarefas, contas, humores e atividades NÃO serão removidos — " +
        "apenas o histórico de eventos.\n\n" +
        "A página será recarregada após a exclusão."
    );
    if (!ok) return;
    setResetting(true);
    try {
      const res = await fetch("/api/log", { method: "DELETE" });
      const data = (await res.json()) as { ok?: boolean; deleted?: number; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha ao reiniciar dados");
      toast.success(`Histórico reiniciado · ${data.deleted ?? 0} logs removidos`);
      setTimeout(() => {
        window.location.href = "/";
      }, 800);
    } catch (e) {
      toast.error((e as Error).message);
      setResetting(false);
    }
  }

  async function handleExportAll() {
    setExporting(true);
    try {
      const res = await fetch("/api/export");
      if (!res.ok) throw new Error("Falha ao exportar");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("content-disposition") ?? "";
      const match = disposition.match(/filename="?([^";\n]+)"?/);
      a.download = match?.[1] ?? `lifeos-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Backup completo exportado");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExporting(false);
    }
  }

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
            initial={{ scale: 0.95, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl"
          >
            <NeonCard
              accent="purple"
              hover={false}
              className="max-h-[88vh] overflow-y-auto p-6"
            >
              {/* HEADER */}
              <div className="mb-5 flex items-start gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-[#b14dff]/50 bg-[#b14dff]/15 text-[#b14dff]">
                  <Icon name="Settings" size={24} className="animate-pulse-glow" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-xl font-bold uppercase tracking-[0.15em] text-[#b14dff] text-glow-purple">
                    Configurações do Sistema
                  </h3>
                  <p className="truncate text-xs text-muted-foreground">
                    Preferências globais · {APP_VERSION}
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

              {/* SECTIONS GRID */}
              <div className="space-y-4">
                {/* ===== 1. APARÊNCIA ===== */}
                <Section
                  title="Aparência"
                  icon="Palette"
                  accent="#b14dff"
                  description="Tema visual e acessibilidade"
                >
                  <Row
                    label="Tema cyberpunk"
                    description="Tema cyberpunk dark fixo (não há light mode)"
                    icon="Moon"
                  >
                    <div className="rounded-md border border-[#b14dff]/40 bg-[#b14dff]/10 px-2 py-1 text-[9px] font-mono uppercase tracking-wider text-[#b14dff]">
                      Fixo
                    </div>
                  </Row>
                  <Row
                    label="Animações reduced-motion"
                    description="Reduz animações e transições (acessibilidade)"
                    icon="Accessibility"
                  >
                    <Switch
                      checked={reduceMotion}
                      onCheckedChange={(v) => {
                        setReduceMotion(v);
                        playSound.toggle();
                      }}
                      aria-label="Alternar reduced-motion"
                    />
                  </Row>
                  <Row
                    label="Scanlines CRT"
                    description="Mostra a overlay de scanlines no fundo"
                    icon="ScanLine"
                  >
                    <Switch
                      checked={scanlinesOn}
                      onCheckedChange={(v) => {
                        setScanlinesOn(v);
                        playSound.toggle();
                      }}
                      aria-label="Alternar scanlines"
                    />
                  </Row>
                </Section>

                {/* ===== 2. SONS ===== */}
                <Section
                  title="Sons"
                  icon="Volume2"
                  accent="#2bff88"
                  description="Efeitos sonoros cyberpunk sintetizados"
                >
                  <Row
                    label="Sons do sistema"
                    description="Ativa/desativa todos os efeitos sonoros"
                    icon="Volume2"
                  >
                    <Switch
                      checked={soundEnabled}
                      onCheckedChange={handleSoundToggle}
                      aria-label="Alternar sons"
                    />
                  </Row>
                  <div className="rounded-lg border border-border/30 bg-card/20 px-3 py-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Icon
                          name="Volume1"
                          size={12}
                          className="text-muted-foreground"
                        />
                        <span className="text-xs font-semibold text-foreground">
                          Volume
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#2bff88]">
                        {Math.round(soundVolume * 100)}%
                      </span>
                    </div>
                    <Slider
                      value={[Math.round(soundVolume * 100)]}
                      max={100}
                      step={5}
                      onValueChange={handleVolumeChange}
                      disabled={!soundEnabled}
                      className={!soundEnabled ? "opacity-40" : ""}
                    />
                  </div>
                </Section>

                {/* ===== 3. SISTEMA ===== */}
                <Section
                  title="Sistema"
                  icon="Cpu"
                  accent="#22e5ff"
                  description="Versão, reinicialização e backup"
                >
                  <Row
                    label="Versão do sistema"
                    description="Build atual do LIFE OS IA"
                    icon="GitBranch"
                  >
                    <span className="rounded-md border border-[#22e5ff]/40 bg-[#22e5ff]/10 px-2 py-1 font-mono text-[10px] font-bold text-[#22e5ff]">
                      {APP_VERSION}
                    </span>
                  </Row>
                  <Row
                    label="Reiniciar dados"
                    description="Apaga TODO o histórico de logs (tarefas/contas preservadas)"
                    icon="RotateCcw"
                  >
                    <button
                      onClick={handleResetData}
                      disabled={resetting}
                      className="rounded-md border border-[#ff3b5c]/50 bg-[#ff3b5c]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#ff3b5c] transition-colors hover:bg-[#ff3b5c]/20 disabled:opacity-50"
                    >
                      {resetting ? "Reiniciando…" : "Reiniciar"}
                    </button>
                  </Row>
                  <Row
                    label="Exportar tudo"
                    description="Backup JSON completo de todos os dados"
                    icon="Download"
                  >
                    <button
                      onClick={handleExportAll}
                      disabled={exporting}
                      className="rounded-md border border-[#2bff88]/50 bg-[#2bff88]/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#2bff88] transition-colors hover:bg-[#2bff88]/20 disabled:opacity-50"
                    >
                      {exporting ? "Exportando…" : "Exportar"}
                    </button>
                  </Row>
                </Section>

                {/* ===== 4. ATALHOS ===== */}
                <Section
                  title="Atalhos"
                  icon="Keyboard"
                  accent="#ffb627"
                  description="Mapa de atalhos do teclado"
                >
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {SHORTCUTS.map((s) => (
                      <div
                        key={s.label}
                        className="flex items-center justify-between gap-2 rounded-md border border-border/20 bg-card/15 px-2.5 py-1.5"
                      >
                        <span className="truncate text-[11px] text-foreground">
                          {s.label}
                        </span>
                        <kbd className="shrink-0 rounded border border-[#ffb627]/40 bg-[#ffb627]/8 px-1.5 py-0.5 font-mono text-[9px] text-[#ffb627]">
                          {s.combo}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </Section>

                {/* ===== 5. SOBRE ===== */}
                <Section
                  title="Sobre"
                  icon="Hexagon"
                  accent="#ff2d95"
                  description="Informações do aplicativo"
                >
                  <div className="rounded-lg border border-border/30 bg-card/20 p-3 text-xs leading-relaxed text-muted-foreground">
                    <span className="font-display text-sm font-bold text-foreground">
                      LIFE OS IA
                    </span>{" "}
                    — sistema cyberpunk de gestão de vida com 7 módulos
                    integrados (Rotina, Prazo, Flexível, Humor, Paternidade,
                    Gastos, Dashboard). IA neural para captura, retrospective,
                    assistente conversacional e Panic Button. Dark mode fixo,
                    sons sintetizados, gamificação com streaks e achievements.
                  </div>
                  <div>
                    <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                      Stack técnica
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {TECH_STACK.map((t) => (
                        <span
                          key={t.label}
                          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px]"
                          style={{
                            borderColor: `${t.color}44`,
                            background: `${t.color}0d`,
                            color: t.color,
                          }}
                        >
                          <span
                            className="h-1 w-1 rounded-full"
                            style={{ background: t.color }}
                          />
                          {t.label}
                        </span>
                      ))}
                    </div>
                  </div>
                </Section>
              </div>

              {/* FOOTER */}
              <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#b14dff]/15 pt-3">
                <span className="text-[9px] uppercase tracking-[0.25em] text-muted-foreground/60">
                  neural command center · {new Date().getFullYear()}
                </span>
                <button
                  onClick={() => setOpen(false)}
                  className="rounded-md border border-border/40 bg-card/30 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-card/50 hover:text-foreground"
                >
                  Fechar
                </button>
              </div>
            </NeonCard>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const SHORTCUTS: Array<{ label: string; combo: string }> = [
  { label: "Dashboard", combo: "1" },
  { label: "Rotina", combo: "2" },
  { label: "Prazo", combo: "3" },
  { label: "Flexível", combo: "4" },
  { label: "Humor", combo: "5" },
  { label: "Paternidade", combo: "6" },
  { label: "Gastos", combo: "7" },
  { label: "Panic Button", combo: "P" },
  { label: "Registrar humor", combo: "M" },
  { label: "Paleta de comandos", combo: "⌘K" },
  { label: "Quick Capture", combo: "⌘J" },
  { label: "Assistente Neural", combo: "⌘L" },
  { label: "Configurações", combo: "⌘," },
  { label: "Fechar overlay", combo: "Esc" },
];

const TECH_STACK: Array<{ label: string; color: string }> = [
  { label: "Next.js 16", color: "#22e5ff" },
  { label: "Prisma", color: "#2bff88" },
  { label: "Zustand", color: "#ff2d95" },
  { label: "TanStack Query", color: "#ffb627" },
  { label: "ZAI SDK", color: "#b14dff" },
];
