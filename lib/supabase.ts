import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseReady = Boolean(url && anonKey);

if (!supabaseReady && typeof window !== "undefined") {
  console.warn(
    "Faltan NEXT_PUBLIC_SUPABASE_URL y/o NEXT_PUBLIC_SUPABASE_ANON_KEY. Configúralas en las variables de entorno de Vercel."
  );
}

export const supabase = createClient(url ?? "https://placeholder.supabase.co", anonKey ?? "placeholder", {
  realtime: { params: { eventsPerSecond: 10 } },
});

export type GameRow = {
  id: string;
  code: string;
  phase: "lobby" | "question" | "reveal" | "podium";
  question_index: number;
  question_deadline: string | null;
  created_at: string;
};

export type PlayerRow = {
  id: string;
  game_id: string;
  nickname: string;
  score: number;
  created_at: string;
};

export type AnswerRow = {
  id: string;
  game_id: string;
  player_id: string;
  question_index: number;
  choice: number;
  answered_at: string;
};
