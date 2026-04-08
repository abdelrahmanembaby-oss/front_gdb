import { motion, AnimatePresence } from "framer-motion";
import type { SubagentState } from "../types/chat.types";

interface SubagentProgressProps {
  state: SubagentState;
}

export default function SubagentProgress({ state }: SubagentProgressProps) {
  const isDone = !state.active && state.step === "Done";

  return (
    <AnimatePresence>
      {(state.active || !isDone) && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2 }}
          className="overflow-hidden"
        >
          <div className="px-3 py-2.5 bg-indigo-50 border-b border-indigo-100 flex items-start gap-2.5">
            {/* Icon */}
            <div className="mt-0.5 shrink-0">
              {state.active ? (
                <motion.div
                  className="w-4 h-4 rounded-full border-2 border-indigo-400 border-t-transparent"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.8, repeat: Infinity, ease: "linear" }}
                />
              ) : (
                <div className="w-4 h-4 rounded-full bg-indigo-400 flex items-center justify-center">
                  <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              )}
            </div>

            <div className="flex-1 min-w-0">
              {/* Header row */}
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-semibold text-indigo-600 uppercase tracking-wider">
                  External Data Agent
                </span>
                {state.active && (
                  <span className="inline-flex gap-0.5">
                    {[0, 1, 2].map((i) => (
                      <motion.span
                        key={i}
                        className="w-1 h-1 rounded-full bg-indigo-400"
                        animate={{ opacity: [0.3, 1, 0.3] }}
                        transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                      />
                    ))}
                  </span>
                )}
              </div>

              {/* Step */}
              <AnimatePresence mode="wait">
                <motion.p
                  key={state.step + (state.searchQuery || "")}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className="text-xs text-indigo-700 mt-0.5 truncate"
                >
                  {state.searchQuery ? (
                    <>
                      <span className="text-indigo-400 mr-1">↳</span>
                      {state.searchQuery}
                    </>
                  ) : (
                    state.step
                  )}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
