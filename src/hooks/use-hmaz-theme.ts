import { useSyncExternalStore } from "react";

// Tema claro/escuro compartilhado entre todas as telas e a barra de abas.
const globalTheme = globalThis as unknown as {
  __hmazIsDark?: boolean;
  __hmazListeners?: Set<() => void>;
};
if (!globalTheme.__hmazListeners) {
  globalTheme.__hmazListeners = new Set();
}

const assinar = (aoMudar: () => void) => {
  globalTheme.__hmazListeners!.add(aoMudar);
  return () => {
    globalTheme.__hmazListeners!.delete(aoMudar);
  };
};

const lerTema = () => !!globalTheme.__hmazIsDark;

export function useGlobalTheme() {
  const isDark = useSyncExternalStore(assinar, lerTema, lerTema);

  const toggleTheme = () => {
    globalTheme.__hmazIsDark = !globalTheme.__hmazIsDark;
    globalTheme.__hmazListeners!.forEach((fn) => fn());
  };

  return { isDark, toggleTheme };
}
