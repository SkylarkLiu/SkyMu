import { create } from "zustand";

type RuntimeMemoryState = {
  lastIntent?: string;
  setLastIntent: (intent: string) => void;
};

export const useRuntimeMemoryStore = create<RuntimeMemoryState>((set) => ({
  lastIntent: undefined,
  setLastIntent: (intent) => set({ lastIntent: intent }),
}));
