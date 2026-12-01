"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { collection, deleteDoc, deleteField, doc, onSnapshot, setDoc, writeBatch } from "firebase/firestore";
import { useAuth } from "@/components/providers";
import { Alert, Spinner } from "@/components/ui";
import { getDb } from "@/lib/firebase";
import { DEFAULT_SLEEP_SETTINGS, type Night, type NightInput, type SleepSettings } from "../lib/types";

/**
 * Dados em `users/{uid}/modules/sleep`:
 * - o próprio documento → { settings: { goalHours, targetBed, targetWake }, bedSince?: "YYYY-MM-DDTHH:MM" }
 *   (`bedSince` = tocou em "Vou dormir" e ainda não registrou o acordar)
 * - `nights/{YYYY-MM-DD}` → noite que terminou nesse dia: { bedTime, wakeTime, latencyMin, awakenings,
 *   awakeMin, quality, mood, tags[], notes, createdAt }
 */
export interface SleepData {
  settings: SleepSettings;
  /** Mais recentes primeiro. */
  nights: Night[];
  nightsById: Record<string, Night>;
  bedSince: string | null;

  saveSettings: (data: Partial<SleepSettings>) => Promise<void>;
  /** Grava a noite com id = dia em que acordou; se o dia mudou ao editar, remove o registro antigo. */
  saveNight: (data: NightInput, previousId?: string) => Promise<void>;
  removeNight: (id: string) => Promise<void>;
  /** "Vou dormir": guarda a hora de deitar até registrar o acordar. */
  startSleep: (at: string) => Promise<void>;
  cancelSleep: () => Promise<void>;
}

const SleepContext = createContext<SleepData | null>(null);

export function SleepDataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const uid = user!.uid;
  const [nightsRaw, setNightsRaw] = useState<Night[]>([]);
  const [settings, setSettings] = useState<SleepSettings>(DEFAULT_SLEEP_SETTINGS);
  const [bedSince, setBedSince] = useState<string | null>(null);
  const [ready, setReady] = useState({ nights: false, module: false });
  const [error, setError] = useState(false);

  const moduleDoc = useCallback(() => doc(getDb(), "users", uid, "modules", "sleep"), [uid]);
  const nightRef = useCallback((id: string) => doc(moduleDoc(), "nights", id), [moduleDoc]);

  useEffect(() => {
    const unsubNights = onSnapshot(
      collection(moduleDoc(), "nights"),
      (snap) => {
        setNightsRaw(snap.docs.map((d) => ({ ...(d.data() as Omit<Night, "id">), id: d.id })));
        setReady((r) => ({ ...r, nights: true }));
      },
      () => setError(true),
    );
    const unsubModule = onSnapshot(
      moduleDoc(),
      (snap) => {
        const data = snap.data();
        setSettings({ ...DEFAULT_SLEEP_SETTINGS, ...(data?.settings as Partial<SleepSettings> | undefined) });
        setBedSince(typeof data?.bedSince === "string" ? data.bedSince : null);
        setReady((r) => ({ ...r, module: true }));
      },
      () => setError(true),
    );
    return () => {
      unsubNights();
      unsubModule();
    };
  }, [moduleDoc]);

  const nights = useMemo(
    () =>
      nightsRaw
        .map((n) => ({
          ...n,
          latencyMin: n.latencyMin ?? 0,
          awakenings: n.awakenings ?? 0,
          awakeMin: n.awakeMin ?? 0,
          quality: n.quality ?? 3,
          mood: n.mood ?? "ok",
          tags: n.tags ?? [],
          notes: n.notes ?? "",
        }))
        .sort((a, b) => b.id.localeCompare(a.id)),
    [nightsRaw],
  );
  const nightsById = useMemo(() => Object.fromEntries(nights.map((n) => [n.id, n])), [nights]);

  const value = useMemo<SleepData>(
    () => ({
      settings,
      nights,
      nightsById,
      bedSince,

      saveSettings: (data) => setDoc(moduleDoc(), { settings: { ...settings, ...data } }, { merge: true }),

      saveNight: async (data, previousId) => {
        const id = data.wakeTime.slice(0, 10);
        const batch = writeBatch(getDb());
        if (previousId && previousId !== id) batch.delete(nightRef(previousId));
        batch.set(nightRef(id), { ...data, createdAt: nightsById[previousId ?? id]?.createdAt ?? Date.now() });
        // Registrar o acordar encerra o "Vou dormir" em andamento.
        if (bedSince) batch.set(moduleDoc(), { bedSince: deleteField() }, { merge: true });
        await batch.commit();
      },
      removeNight: (id) => deleteDoc(nightRef(id)),

      startSleep: (at) => setDoc(moduleDoc(), { bedSince: at }, { merge: true }),
      cancelSleep: () => setDoc(moduleDoc(), { bedSince: deleteField() }, { merge: true }),
    }),
    [settings, nights, nightsById, bedSince, moduleDoc, nightRef],
  );

  if (error) {
    return (
      <Alert tone="danger" title="Não foi possível carregar seu sono">
        Verifique sua conexão e se as regras do Firestore permitem acesso a <code>{"users/{uid}/**"}</code>.
      </Alert>
    );
  }
  if (!ready.nights || !ready.module) {
    return (
      <div style={{ display: "flex", justifyContent: "center", padding: "4rem 0", color: "var(--color-primary)" }}>
        <Spinner label="Carregando sono" />
      </div>
    );
  }

  return <SleepContext.Provider value={value}>{children}</SleepContext.Provider>;
}

export function useSleep(): SleepData {
  const ctx = useContext(SleepContext);
  if (!ctx) throw new Error("useSleep precisa ser usado dentro de <SleepDataProvider>.");
  return ctx;
}
