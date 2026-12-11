"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { supabase, supabaseReady, type GameRow, type PlayerRow } from "@/lib/supabase";
import { GAME_CODE, QUESTION_MS, REVEAL_PAUSE_MS } from "@/lib/config";
import { QUESTIONS } from "@/lib/questions";
import { pointsFor } from "@/lib/score";
import { Monster } from "@/components/Monster";
import { Leaderboard, type LbRow } from "@/components/Leaderboard";

type HostScreen = "loading" | "error" | "lobby" | "live" | "board" | "podium";

const OPTION_COLORS = ["#e5484d", "#3b82f6", "#f59e0b", "#10b981"];

export default function HostPage() {
  const [manualMode, setManualMode] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");
  // Cada reinicio de partida suma 1 acá, lo que cambia el link (y por lo
  // tanto el QR) aunque el destino real siga siendo el mismo origen.
  const [round, setRound] = useState(0);
  // Ref de callback (no un useRef normal): el <canvas> solo existe una vez que
  // la pantalla "lobby" se monta, lo que pasa después de conectar a Supabase.
  // Guardar el nodo en estado hace que el efecto de abajo se vuelva a correr
  // cuando el canvas por fin aparece, en vez de perder la carrera porque
  // joinUrl ya se había fijado antes de que el canvas existiera.
  const [canvasEl, setCanvasEl] = useState<HTMLCanvasElement | null>(null);
  const canvasRef = useCallback((node: HTMLCanvasElement | null) => {
    setCanvasEl(node);
  }, []);

  // Se calcula tras el montaje (no durante el render) porque esta página se
  // prerrenderiza de forma estática y ahí no existe `window`. Se vuelve a
  // calcular cada vez que `round` cambia (reinicio de partida).
  useEffect(() => {
    if (typeof window === "undefined") return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect */
    setJoinUrl(window.location.origin + "/?r=" + round);
  }, [round]);

  useEffect(() => {
    if (joinUrl && canvasEl) {
      QRCode.toCanvas(canvasEl, joinUrl, { width: 176, margin: 1, color: { dark: "#171308", light: "#ffffff" } }).catch(() => {});
    }
  }, [joinUrl, canvasEl]);

  const bumpRound = useCallback(() => setRound((r) => r + 1), []);

  return (
    <main className="flex-1 flex flex-col mx-auto w-full max-w-5xl px-8 py-8 gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 rounded-full bg-accent" />
          <h1 className="font-display text-xl">JSChile · Trivia Live — Panel del anfitrión</h1>
        </div>
        <label className="flex items-center gap-2 text-muted text-sm font-bold cursor-pointer">
          <input type="checkbox" checked={manualMode} onChange={(e) => setManualMode(e.target.checked)} />
          Modo manual (sin wifi)
        </label>
      </div>

      {manualMode ? <ManualHost /> : <ConnectedHost joinUrl={joinUrl} canvasRef={canvasRef} onReset={bumpRound} />}
    </main>
  );
}

function ConnectedHost({
  joinUrl,
  canvasRef,
  onReset,
}: {
  joinUrl: string;
  canvasRef: (node: HTMLCanvasElement | null) => void;
  onReset: () => void;
}) {
  const [screen, setScreen] = useState<HostScreen>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [game, setGame] = useState<GameRow | null>(null);
  const [players, setPlayers] = useState<Record<string, PlayerRow>>({});
  const [answeredIds, setAnsweredIds] = useState<Set<string>>(new Set());
  const [revealedCorrect, setRevealedCorrect] = useState<number | null>(null);
  const [boardRows, setBoardRows] = useState<LbRow[]>([]);
  const [podiumRows, setPodiumRows] = useState<LbRow[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);

  const gameRef = useRef<GameRow | null>(null);
  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    if (!supabaseReady) return; // se muestra un error directamente en el render, sin tocar el estado aquí.
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const { data: initialExisting, error } = await supabase.from("games").select("*").eq("code", GAME_CODE).maybeSingle();
      let existing = initialExisting;
      if (cancelled) return;
      if (error) {
        setScreen("error");
        setErrorMsg(error.message);
        return;
      }
      if (!existing) {
        const created = await supabase.from("games").insert({ code: GAME_CODE }).select().single();
        if (created.error) {
          setScreen("error");
          setErrorMsg(created.error.message);
          return;
        }
        existing = created.data;
      }
      setGame(existing as GameRow);
      setScreen(screenForPhase((existing as GameRow).phase));

      const { data: existingPlayers } = await supabase.from("players").select("*").eq("game_id", existing!.id);
      const map: Record<string, PlayerRow> = {};
      for (const p of existingPlayers ?? []) map[p.id] = p as PlayerRow;
      setPlayers(map);

      channel = supabase
        .channel(`host-${existing!.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${existing!.id}` }, (payload) => {
          setGame(payload.new as GameRow);
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `game_id=eq.${existing!.id}` }, (payload) => {
          if (payload.eventType === "DELETE") {
            setPlayers((prev) => {
              const next = { ...prev };
              delete next[(payload.old as PlayerRow).id];
              return next;
            });
          } else {
            const row = payload.new as PlayerRow;
            setPlayers((prev) => ({ ...prev, [row.id]: row }));
          }
        })
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "answers", filter: `game_id=eq.${existing!.id}` }, (payload) => {
          const row = payload.new as { player_id: string; question_index: number };
          if (row.question_index === gameRef.current?.question_index) {
            setAnsweredIds((prev) => new Set(prev).add(row.player_id));
          }
        })
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, []);

  // countdown visual durante la pregunta
  useEffect(() => {
    if (!game || game.phase !== "question" || !game.question_deadline) return;
    const deadlineMs = Date.parse(game.question_deadline);
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [game?.phase, game?.question_deadline, game]);

  const startOrNext = useCallback(async () => {
    const current = gameRef.current;
    if (!current) return;
    const nextIndex = current.question_index + 1;
    if (nextIndex >= QUESTIONS.length) {
      const { data: rows } = await supabase.from("players").select("id, nickname, score").eq("game_id", current.id).order("score", { ascending: false }).limit(200);
      setPodiumRows((rows ?? []) as LbRow[]);
      const { data: updated } = await supabase.from("games").update({ phase: "podium" }).eq("id", current.id).select().single();
      if (updated) setGame(updated as GameRow);
      setScreen("podium");
      return;
    }
    setAnsweredIds(new Set());
    setRevealedCorrect(null);
    const deadline = new Date(Date.now() + QUESTION_MS).toISOString();
    const { data, error } = await supabase
      .from("games")
      .update({ phase: "question", question_index: nextIndex, question_deadline: deadline })
      .eq("id", current.id)
      .select()
      .single();
    if (!error && data) {
      setGame(data as GameRow);
      setScreen("live");
    }
  }, []);

  const revealNow = useCallback(async () => {
    const current = gameRef.current;
    if (!current || current.phase !== "question") return;
    const idx = current.question_index;
    const q = QUESTIONS[idx];
    const deadlineMs = current.question_deadline ? Date.parse(current.question_deadline) : Date.now();

    const { data: answerRows } = await supabase.from("answers").select("player_id, choice, answered_at").eq("game_id", current.id).eq("question_index", idx);

    await Promise.all(
      (answerRows ?? []).map(async (row) => {
        const correct = row.choice === q.correct;
        const pts = pointsFor(correct, Date.parse(row.answered_at), deadlineMs);
        if (pts <= 0) return;
        const currentScore = players[row.player_id]?.score ?? 0;
        await supabase.from("players").update({ score: currentScore + pts }).eq("id", row.player_id);
      })
    );

    setRevealedCorrect(q.correct);
    const { data: updated } = await supabase.from("games").update({ phase: "reveal" }).eq("id", current.id).select().single();
    if (updated) setGame(updated as GameRow);

    const { data: top } = await supabase.from("players").select("id, nickname, score").eq("game_id", current.id).order("score", { ascending: false }).limit(8);
    setBoardRows((top ?? []) as LbRow[]);

    setTimeout(() => setScreen("board"), REVEAL_PAUSE_MS);
  }, [players]);

  const resetGame = useCallback(async () => {
    const current = gameRef.current;
    if (!current) return;
    if (typeof window !== "undefined" && !window.confirm("¿Reiniciar la partida? Se borrará el puntaje y todos los jugadores tendrán que volver a unirse.")) {
      return;
    }
    await supabase.from("answers").delete().eq("game_id", current.id);
    await supabase.from("players").delete().eq("game_id", current.id);
    const { data: updated } = await supabase
      .from("games")
      .update({ phase: "lobby", question_index: -1, question_deadline: null })
      .eq("id", current.id)
      .select()
      .single();
    setPlayers({});
    setAnsweredIds(new Set());
    setRevealedCorrect(null);
    setBoardRows([]);
    setPodiumRows([]);
    if (updated) setGame(updated as GameRow);
    setScreen("lobby");
    onReset();
  }, [onReset]);

  if (!supabaseReady)
    return (
      <div className="bg-surface border border-line rounded-2xl p-6 text-center">
        <p className="text-muted">Falta configurar Supabase (variables de entorno en Vercel).</p>
      </div>
    );
  if (screen === "loading") return <div className="flex-1 flex items-center justify-center text-muted font-bold">Conectando…</div>;
  if (screen === "error")
    return (
      <div className="bg-surface border border-line rounded-2xl p-6 text-center">
        <p className="text-muted">{errorMsg}</p>
      </div>
    );

  const playerCount = Object.keys(players).length;
  const answeredCount = answeredIds.size;

  return (
    <>
      <div className="flex justify-end -mb-2">
        <button onClick={resetGame} className="text-xs font-bold text-muted underline underline-offset-2 hover:text-foreground">
          ↺ Reiniciar partida
        </button>
      </div>

      {screen === "lobby" && (
        <div className="flex-1 flex flex-col gap-6">
          <div className="grid md:grid-cols-2 gap-6 flex-1">
            <div className="bg-surface border border-line rounded-2xl p-7">
              <h2 className="font-display text-xl mb-2">Únete escaneando el código</h2>
              <p className="text-muted text-sm mb-4">O entra directo desde el navegador con este link:</p>
              <div className="font-mono text-accent bg-surface-2 rounded-lg px-4 py-3 break-all mb-4">{joinUrl}</div>
              <div className="bg-white rounded-2xl p-3 w-fit">
                <canvas ref={canvasRef} />
              </div>
            </div>
            <div className="bg-surface border border-line rounded-2xl p-7">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-xl">Jugadores conectados</h2>
                <span className="bg-accent text-accent-ink rounded-full px-3 py-1 font-extrabold text-sm">{playerCount}</span>
              </div>
              <div className="flex flex-wrap gap-2 max-h-64 overflow-auto">
                {Object.values(players).map((p) => (
                  <span key={p.id} className="flex items-center gap-2 bg-surface-2 rounded-full pl-1 pr-3 py-1 font-bold text-sm">
                    <Monster seed={p.id} size={22} />
                    {p.nickname}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <button onClick={startOrNext} className="rounded-xl bg-accent text-accent-ink font-extrabold px-6 py-4">
              Comenzar trivia →
            </button>
          </div>
        </div>
      )}

      {screen === "live" && game && (
        <div className="flex-1 flex flex-col bg-surface border border-line rounded-2xl p-7">
          <div className="flex items-center justify-between">
            <span className="text-muted font-extrabold text-sm uppercase tracking-wide">
              Pregunta {game.question_index + 1} / {QUESTIONS.length} {QUESTIONS[game.question_index].cat === "cyber" ? "· ciberseguridad" : "· JavaScript"}
            </span>
            <span className="font-display text-5xl tabular-nums">{secondsLeft}</span>
          </div>
          <p className="font-display text-3xl my-5 leading-snug">{QUESTIONS[game.question_index].q}</p>
          <div className="grid grid-cols-2 gap-4">
            {QUESTIONS[game.question_index].opts.map((opt, i) => (
              <div
                key={i}
                className="rounded-2xl p-6 font-extrabold text-xl text-white"
                style={{
                  background: OPTION_COLORS[i],
                  opacity: revealedCorrect !== null && revealedCorrect !== i ? 0.35 : 1,
                  outline: revealedCorrect === i ? "4px solid #fff" : "none",
                }}
              >
                {opt}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-6">
            <span className="text-muted font-bold">
              {answeredCount} de {playerCount} respondieron
            </span>
            <button onClick={revealNow} disabled={revealedCorrect !== null} className="rounded-xl bg-surface-2 border border-line px-5 py-3 font-extrabold disabled:opacity-40">
              Revelar ahora
            </button>
          </div>
        </div>
      )}

      {screen === "board" && (
        <div className="flex-1 flex flex-col gap-6">
          <div className="flex-1 bg-surface border border-line rounded-2xl p-7 flex flex-col justify-center">
            <h2 className="font-display text-2xl mb-5">Tabla de posiciones</h2>
            <Leaderboard rows={boardRows} />
          </div>
          <div className="flex justify-end">
            <button onClick={startOrNext} className="rounded-xl bg-accent text-accent-ink font-extrabold px-6 py-4">
              {game && game.question_index + 1 >= QUESTIONS.length ? "Ver podio final →" : "Siguiente pregunta →"}
            </button>
          </div>
        </div>
      )}

      {screen === "podium" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-7 text-center">
          <h2 className="font-display text-3xl">🏆 Resultados finales</h2>
          <div className="flex items-end gap-4">
            {[1, 0, 2].map((pos) => {
              const row = podiumRows[pos];
              if (!row) return null;
              const heights = [170, 220, 130];
              const colors = ["#c9cdd6", "var(--accent)", "#cd9a5b"];
              return (
                <div
                  key={pos}
                  className="w-36 rounded-t-xl flex flex-col items-center justify-end p-3 font-extrabold text-accent-ink"
                  style={{ height: heights[pos], background: colors[pos] }}
                >
                  <Monster seed={row.id} size={32} />
                  <span className="mt-1 text-center">{row.nickname}</span>
                  <span>{row.score}</span>
                </div>
              );
            })}
          </div>
          <div className="w-full max-w-xl max-h-64 overflow-auto">
            <Leaderboard rows={podiumRows} />
          </div>
        </div>
      )}
    </>
  );
}

function screenForPhase(phase: GameRow["phase"]): HostScreen {
  if (phase === "question") return "live";
  if (phase === "reveal") return "board";
  if (phase === "podium") return "podium";
  return "lobby";
}

function ManualHost() {
  const [index, setIndex] = useState(-1);
  const [revealed, setRevealed] = useState(false);

  if (index === -1) {
    return (
      <div className="flex-1 flex flex-col gap-6">
        <div className="bg-surface border border-line rounded-2xl p-7">
          <h2 className="font-display text-xl mb-2">Modo manual activo</h2>
          <p className="text-muted text-sm">
            No hace falta que nadie se conecte. Proyectas la pregunta, la audiencia responde a mano alzada o gritando, y tú marcas la respuesta correcta.
          </p>
        </div>
        <div className="flex justify-end">
          <button onClick={() => setIndex(0)} className="rounded-xl bg-accent text-accent-ink font-extrabold px-6 py-4">
            Comenzar trivia →
          </button>
        </div>
      </div>
    );
  }

  if (index >= QUESTIONS.length) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-6">
        <h2 className="font-display text-3xl text-center">🏆 ¡Trivia terminada! Hora de entregar los premios.</h2>
        <button
          onClick={() => {
            setIndex(-1);
            setRevealed(false);
          }}
          className="rounded-xl bg-accent text-accent-ink font-extrabold px-6 py-4"
        >
          ↺ Jugar de nuevo
        </button>
      </div>
    );
  }

  const q = QUESTIONS[index];

  return (
    <div className="flex-1 flex flex-col bg-surface border border-line rounded-2xl p-7">
      <div className="flex justify-end -mt-1 -mb-3">
        <button
          onClick={() => {
            if (window.confirm("¿Reiniciar la partida desde la primera pregunta?")) {
              setIndex(-1);
              setRevealed(false);
            }
          }}
          className="text-xs font-bold text-muted underline underline-offset-2 hover:text-foreground"
        >
          ↺ Reiniciar
        </button>
      </div>
      <span className="text-muted font-extrabold text-sm uppercase tracking-wide">
        Pregunta {index + 1} / {QUESTIONS.length} {q.cat === "cyber" ? "· ciberseguridad" : "· JavaScript"}
      </span>
      <p className="font-display text-3xl my-5 leading-snug">{q.q}</p>
      <div className="grid grid-cols-2 gap-4">
        {q.opts.map((opt, i) => (
          <div
            key={i}
            className="rounded-2xl p-6 font-extrabold text-xl text-white"
            style={{ background: OPTION_COLORS[i], opacity: revealed && revealed !== null && i !== q.correct ? 0.35 : 1, outline: revealed && i === q.correct ? "4px solid #fff" : "none" }}
          >
            {opt}
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-3 mt-6">
        <button onClick={() => setRevealed(true)} disabled={revealed} className="rounded-xl bg-surface-2 border border-line px-5 py-3 font-extrabold disabled:opacity-40">
          Revelar
        </button>
        <button
          onClick={() => {
            setIndex((i) => i + 1);
            setRevealed(false);
          }}
          className="rounded-xl bg-accent text-accent-ink font-extrabold px-5 py-3"
        >
          Siguiente →
        </button>
      </div>
    </div>
  );
}
