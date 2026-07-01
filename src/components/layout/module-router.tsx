"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useNavStore } from "@/store/nav";
import { DashboardModule } from "@/components/modules/dashboard/dashboard-module";
import { RotinaModule } from "@/components/modules/rotina/rotina-module";
import { PrazoModule } from "@/components/modules/prazo/prazo-module";
import { FlexivelModule } from "@/components/modules/flexivel/flexivel-module";
import { HumorModule } from "@/components/modules/humor/humor-module";
import { PaternidadeModule } from "@/components/modules/paternidade/paternidade-module";
import { GastosModule } from "@/components/modules/gastos/gastos-module";
import { MODULE_MAP, ACCENT_HEX, type ModuleId } from "@/lib/modules";

const ROUTERS: Record<ModuleId, React.ComponentType> = {
  DASHBOARD: DashboardModule,
  ROTINA: RotinaModule,
  PRAZO: PrazoModule,
  FLEXIVEL: FlexivelModule,
  HUMOR: HumorModule,
  PATERNIDADE: PaternidadeModule,
  GASTOS: GastosModule,
};

/**
 * Wraps each module with a per-accent neon flash overlay and staggered
 * content reveal. The accent colour is derived from the module definition.
 */
function ModuleTransitionWrapper({
  children,
  moduleId,
}: {
  children: React.ReactNode;
  moduleId: ModuleId;
}) {
  const accent = ACCENT_HEX[MODULE_MAP[moduleId].accent];

  return (
    <motion.div
      key={moduleId}
      className="relative"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.15 }}
    >
      {/* Neon flash overlay — sweeps across then fades out */}
      <motion.div
        initial={{ scaleX: 1, opacity: 0.5 }}
        animate={{ scaleX: 0, opacity: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 50,
          background: `linear-gradient(90deg, transparent, ${accent}33, transparent)`,
          transformOrigin: "center",
          pointerEvents: "none",
        }}
      />

      {/* Horizontal accent line sweep on exit */}
      <motion.div
        initial={{ scaleX: 1, opacity: 0.6 }}
        animate={{ scaleX: 0, opacity: 0 }}
        transition={{ duration: 0.35, ease: "easeOut", delay: 0.05 }}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 2,
          background: `linear-gradient(90deg, transparent, ${accent}, transparent)`,
          boxShadow: `0 0 12px ${accent}`,
          transformOrigin: "center",
          pointerEvents: "none",
          zIndex: 10,
        }}
      />

      {/* Staggered content reveal */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

export function ModuleRouter() {
  const activeModule = useNavStore((s) => s.activeModule);
  const Active = ROUTERS[activeModule];

  return (
    <AnimatePresence mode="wait">
      <ModuleTransitionWrapper moduleId={activeModule}>
        <Active />
      </ModuleTransitionWrapper>
    </AnimatePresence>
  );
}
