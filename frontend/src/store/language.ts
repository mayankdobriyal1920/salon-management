// T09 — Language store for SalonStudio i18n.
//
// Persists the user's language preference in localStorage so it survives
// page reloads and is applied consistently across the app.
//
// Usage:
//   import { useLanguage } from "@/store/language";
//   const { lang, setLang } = useLanguage();

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { Language } from "@/lib/i18n";

const STORAGE_KEY = "salondesk.lang.v1";

export type LanguageState = {
  lang: Language;
  setLang: (lang: Language) => void;
};

export const useLanguage = create<LanguageState>()(
  persist(
    (set) => ({
      lang: "en",
      setLang: (lang) => set({ lang }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
    }
  )
);