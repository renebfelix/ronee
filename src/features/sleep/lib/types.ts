/** Como acordou. */
export type Mood = "rested" | "ok" | "tired";

/**
 * Uma noite de sono. O id do documento é a data em que acordou ("YYYY-MM-DD"): uma noite por dia.
 * Horários locais como texto "YYYY-MM-DDTHH:MM" (sem fuso, como o resto do app).
 */
export interface Night {
  id: string;
  /** Deitou na cama. */
  bedTime: string;
  /** Acordou de vez. */
  wakeTime: string;
  /** Minutos até pegar no sono. */
  latencyMin: number;
  /** Vezes que acordou durante a noite. */
  awakenings: number;
  /** Minutos acordado durante a noite (somando os despertares). */
  awakeMin: number;
  /** 1 a 5. */
  quality: number;
  mood: Mood;
  /** Chaves de `HABITS`. */
  tags: string[];
  notes: string;
  createdAt: number;
}

export type NightInput = Omit<Night, "id" | "createdAt">;

export interface SleepSettings {
  /** Meta de sono por noite, em horas. */
  goalHours: number;
  /** Horários-alvo ("HH:MM"). */
  targetBed: string;
  targetWake: string;
}

export const DEFAULT_SLEEP_SETTINGS: SleepSettings = { goalHours: 8, targetBed: "23:00", targetWake: "07:00" };
