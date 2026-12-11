import { QUESTION_MS } from "./config";

/** Puntaje por velocidad: 1000 si respondes apenas sale la pregunta, bajando
 * linealmente hasta 200 justo en el límite de tiempo. 0 si la respondiste mal
 * o no alcanzaste a responder. Ambas páginas (host y jugador) usan esta misma
 * función para que el puntaje mostrado en vivo coincida siempre con el real. */
export function pointsFor(correct: boolean, answeredAtMs: number, deadlineMs: number): number {
  if (!correct) return 0;
  const start = deadlineMs - QUESTION_MS;
  const frac = Math.min(1, Math.max(0, (answeredAtMs - start) / QUESTION_MS));
  return Math.round(1000 - 800 * frac);
}
