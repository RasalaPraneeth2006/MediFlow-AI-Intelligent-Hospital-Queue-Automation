"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import en from "@/locales/en/translation.json";
import hi from "@/locales/hi/translation.json";
import ta from "@/locales/ta/translation.json";
import te from "@/locales/te/translation.json";
import { readSession, updatePatientInSession } from "./session";

export type LangCode = "en" | "te" | "hi" | "ta";

export const SUPPORTED_LANGS: { code: LangCode; label: string; native: string }[] = [
  { code: "en", label: "English", native: "English" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
];

const STORAGE_KEY = "mediflow.lang.v1";

type Dict = Record<string, unknown>;
const DICTS: Record<LangCode, Dict> = { en, te, hi, ta };

function isLang(v: unknown): v is LangCode {
  return v === "en" || v === "te" || v === "hi" || v === "ta";
}

function lookup(dict: Dict, key: string): string | undefined {
  const parts = key.split(".");
  let cur: unknown = dict;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return typeof cur === "string" ? cur : undefined;
}

function format(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

type I18nCtx = {
  lang: LangCode;
  setLang: (next: LangCode, opts?: { syncServer?: boolean }) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const Ctx = createContext<I18nCtx>({
  lang: "en",
  setLang: () => {},
  t: (key, vars) => format(lookup(en, key) ?? key, vars),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LangCode>("en");

  // Restore saved language after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    try {
      const session = readSession();
      const serverLang = session?.kind === "patient" ? session.patient.preferred_language : undefined;
      const stored = localStorage.getItem(STORAGE_KEY);
      if (isLang(serverLang)) {
        setLangState(serverLang);
        localStorage.setItem(STORAGE_KEY, serverLang);
      } else if (isLang(stored)) {
        setLangState(stored);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = lang === "en" ? "en-IN" : `${lang}-IN`;
    }
  }, [lang]);

  const setLang = useCallback((next: LangCode, opts: { syncServer?: boolean } = {}) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
    if (opts.syncServer !== false) {
      const session = readSession();
      if (session?.kind === "patient") {
        // Dynamically import api to avoid circular dependency with session/api
        import("./api").then(({ api }) => {
          api.patient
            .updateMe({ preferred_language: next })
            .then((updated) => updatePatientInSession(updated))
            .catch(() => {});
        });
      }
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const str = lookup(DICTS[lang], key) ?? lookup(DICTS.en, key) ?? key;
      return format(str, vars);
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nCtx {
  return useContext(Ctx);
}
