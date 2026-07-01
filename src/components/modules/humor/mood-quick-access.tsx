"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Icon } from "@/components/cyber/icon";
import { NeonCard } from "@/components/cyber/neon-card";
import { CyberTooltip } from "@/components/cyber/cyber-tooltip";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { useNavStore } from "@/store/nav";
import { useUIStore } from "@/store/ui";
import { useLog } from "@/hooks/use-log";
import { toast } from "sonner";
import { MOOD_OPTIONS, type MoodKey } from "@/lib/humor";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export function MoodQuickAccess() {
  const open = useUIStore((s) => s.moodOpen);
  const setOpen = useUIStore((s) => s.setMoodOpen);
  const [mood, setMood] = useState<MoodKey>("EQUILIBRADO");
  const [intensity, setIntensity] = useState(5);
  const [trigger, setTrigger] = useState("");
  const [reflection, setReflection] = useState("");
  const setModule = useNavStore((s) => s.setModule);
  const { log } = useLog();
  const qc = useQueryClient();

  const save = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/humor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classification: mood,
          intensity,
          trigger,
          reflection,
        }),
      });
      if (!res.ok) throw new Error("Falha ao registrar humor");
      return res.json();
    },
    onSuccess: async () => {
      await log({
        module: "HUMOR",
        action: "CREATE",
        title: `Humor registrado: ${mood} (${intensity}/10)`,
        description: trigger || reflection || undefined,
        entityType: "MOOD",
      });
      qc.invalidateQueries({ queryKey: ["humor"] });
      qc.invalidateQueries({ queryKey: ["logs"] });
      toast.success("Humor registrado no histórico neural.");
      setOpen(false);
      setTrigger("");
      setReflection("");
      setIntensity(5);
      setMood("EQUILIBRADO");
    },
    onError: () => toast.error("Não foi possível registrar o humor."),
  });

  const current = MOOD_OPTIONS[mood];

  return (
    <>
      <CyberTooltip
        label="Registrar Humor"
        description="Quick-access · 5 classificações + intensidade"
        shortcut="M"
        accent="magenta"
      >
        <button
          onClick={() => setOpen(true)}
          aria-label="Registrar humor — acesso rápido [M]"
          className="group relative grid h-10 place-items-center rounded-lg border px-2.5 text-sm transition-all"
          style={{
            borderColor: `${current.hex}55`,
            background: `${current.hex}12`,
            color: current.hex,
          }}
        >
          <span className="flex items-center gap-2">
            <Icon name={current.icon} size={16} className="animate-pulse-glow" />
            <span className="hidden text-[11px] font-semibold uppercase tracking-[0.2em] sm:inline">
              Humor
            </span>
          </span>
        </button>
      </CyberTooltip>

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
              initial={{ scale: 0.92, y: 14 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.92, y: 14 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md"
            >
              <NeonCard accent={current.accentKey} className="p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="grid h-10 w-10 place-items-center rounded-lg border"
                      style={{
                        borderColor: `${current.hex}66`,
                        background: `${current.hex}18`,
                        color: current.hex,
                      }}
                    >
                      <Icon name={current.icon} size={20} />
                    </div>
                    <div>
                      <h3
                        className="font-display text-base font-bold uppercase tracking-[0.18em]"
                        style={{ color: current.hex }}
                      >
                        Humor
                      </h3>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                        Registro rápido
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setModule("HUMOR")}
                    className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
                  >
                    abrir módulo →
                  </button>
                </div>

                {/* classification */}
                <div className="grid grid-cols-5 gap-1.5">
                  {(Object.keys(MOOD_OPTIONS) as MoodKey[]).map((k) => {
                    const opt = MOOD_OPTIONS[k];
                    const sel = mood === k;
                    return (
                      <button
                        key={k}
                        onClick={() => setMood(k)}
                        className="flex flex-col items-center gap-1 rounded-lg border px-1 py-2 transition-all"
                        style={{
                          borderColor: sel ? opt.hex : `${opt.hex}33`,
                          background: sel ? `${opt.hex}1a` : "transparent",
                          color: opt.hex,
                          boxShadow: sel ? `0 0 16px ${opt.hex}33` : undefined,
                        }}
                      >
                        <Icon name={opt.icon} size={16} />
                        <span className="text-[8px] uppercase tracking-wider">
                          {opt.short}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* intensity */}
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                      Intensidade
                    </label>
                    <span
                      className="font-display text-sm font-bold"
                      style={{ color: current.hex }}
                    >
                      {intensity}/10
                    </span>
                  </div>
                  <Slider
                    value={[intensity]}
                    min={0}
                    max={10}
                    step={1}
                    onValueChange={(v) => setIntensity(v[0])}
                  />
                </div>

                {/* trigger */}
                <div className="mt-4">
                  <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    Gatilho
                  </label>
                  <Input
                    value={trigger}
                    onChange={(e) => setTrigger(e.target.value)}
                    placeholder="O que disparou esse humor?"
                    className="bg-card/60"
                  />
                </div>

                {/* reflection */}
                <div className="mt-3">
                  <label className="mb-1.5 block text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                    Reflexão
                  </label>
                  <Textarea
                    value={reflection}
                    onChange={(e) => setReflection(e.target.value)}
                    placeholder="Reflexão sobre o momento..."
                    rows={2}
                    className="bg-card/60 resize-none"
                  />
                </div>

                <div className="mt-5 flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    onClick={() => setOpen(false)}
                    className="text-muted-foreground"
                  >
                    Cancelar
                  </Button>
                  <Button
                    onClick={() => save.mutate()}
                    disabled={save.isPending}
                    style={{
                      borderColor: `${current.hex}66`,
                      background: `${current.hex}22`,
                      color: current.hex,
                    }}
                    className="border"
                  >
                    <Icon name="Save" size={14} className="mr-1.5" />
                    {save.isPending ? "Salvando..." : "Registrar"}
                  </Button>
                </div>
              </NeonCard>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
