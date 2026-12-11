"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { supabase, supabaseReady, type GameRow } from "@/lib/supabase";
import { GAME_CODE } from "@/lib/config";
import { QUESTIONS } from "@/lib/questions";
import { pointsFor } from "@/lib/score";
import { Monster } from "@/components/Monster";
import { Leaderboard, type LbRow } from "@/components/Leaderboard";

type Screen = "loading" | "join" | "waiting" | "question" | "answered" | "reveal" | "final" | "error";

const LS_KEY = `jsc_player_${GAME_CODE}`;

type RevealInfo = { correct: boolean; points: number; total: number; timedOut: boolean };

export default function PlayerPage() {
  const [screen, setScreen] = useState<Screen>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [nicknameInput, setNicknameInput] = useState("");
  const [nickname, setNickname] = useState("");
  const [joining, setJoining] = useState(false);
  const [game, setGame] = useState<GameRow | null>(null);
  const [myChoice, setMyChoice] = useState<number | null>(null);
  const [reveal, setReveal] = useState<RevealInfo | null>(null);
  const [topRows, setTopRows] = useState<LbRow[]>([]);
  const [finalRows, setFinalRows] = useState<LbRow[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const nicknameRef = useRef("");
  const playerIdRef = useRef<string | null>(null);
  const answeredIndexRef = useRef<number>(-1);
  const timebarRef = useRef<HTMLDivElement | null>(null);

  // Restaura identidad guardada localmente (sobrevive a un refresco de página).
  // localStorage solo existe en el navegador, así que esto debe leerse después
  // del montaje (no durante el render) para no romper la hidratación; por eso
  // va en un efecto aunque dispare un re-render adicional la primera vez.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { id: string; nickname: string };
        playerIdRef.current = saved.id;
        nicknameRef.current = saved.nickname;
        /* eslint-disable react-hooks/set-state-in-effect */
        setPlayerId(saved.id);
        setNickname(saved.nickname);
        /* eslint-enable react-hooks/set-state-in-effect */
      }
    } catch {
      // localStorage puede fallar o no estar disponible; no es crítico.
    }
  }, []);

  const ensurePlayerRow = useCallback(async (gameId: string, nick: string) => {
    let id = playerIdRef.current;
    if (!id) {
      id = crypto.randomUUID();
      playerIdRef.current = id;
      setPlayerId(id);
    }
    const { error } = await supabase.from("players").upsert({ id, game_id: gameId, nickname: nick }, { onConflict: "id" });
    if (error) throw error;
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ id, nickname: nick }));
    } catch {
      // ignorar
    }
    return id;
  }, []);

  const loadReveal = useCallback(async (row: GameRow) => {
    const idx = row.question_index;
    const q = QUESTIONS[idx];
    const playerId = playerIdRef.current;
    const deadlineMs = row.question_deadline ? Date.parse(row.question_deadline) : Date.now();

    const [{ data: myAnswer }, { data: top }] = await Promise.all([
      playerId
        ? supabase.from("answers").select("choice, answered_at").eq("game_id", row.id).eq("player_id", playerId).eq("question_index", idx).maybeSingle()
        : Promise.resolve({ data: null }),
      supabase.from("players").select("id, nickname, score").eq("game_id", row.id).order("score", { ascending: false }).limit(5),
    ]);

    let total = 0;
    if (playerId) {
      const { data: me } = await supabase.from("players").select("score").eq("id", playerId).maybeSingle();
      total = me?.score ?? 0;
    }

    if (!myAnswer) {
      setReveal({ correct: false, points: 0, total, timedOut: true });
    } else {
      const correct = myAnswer.choice === q.correct;
      const points = pointsFor(correct, Date.parse(myAnswer.answered_at), deadlineMs);
      setReveal({ correct, points, total, timedOut: false });
    }
    setTopRows((top ?? []) as LbRow[]);
    setScreen("reveal");
  }, []);

  const loadFinal = useCallback(async (row: GameRow) => {
    const { data } = await supabase.from("players").select("id, nickname, score").eq("game_id", row.id).order("score", { ascending: false }).limit(100);
    const rows = (data ?? []) as LbRow[];
    setFinalRows(rows);
    const idx = rows.findIndex((r) => r.id === playerIdRef.current);
    setMyRank(idx >= 0 ? idx + 1 : null);
    setScreen("final");
  }, []);

  const applyPhase = useCallback(
    (row: GameRow) => {
      if (row.phase === "lobby") {
        if (nicknameRef.current && playerIdRef.current) {
          // Puede que el anfitrión haya reiniciado la partida (borrando jugadores).
          // Verificamos que nuestra fila todavía exista antes de asumir que seguimos dentro.
          const pid = playerIdRef.current;
          void supabase
            .from("players")
            .select("id")
            .eq("id", pid)
            .maybeSingle()
            .then(({ data }) => {
              if (data) {
                setScreen("waiting");
              } else {
                nicknameRef.current = "";
                playerIdRef.current = null;
                answeredIndexRef.current = -1;
                setNickname("");
                setPlayerId(null);
                try {
                  localStorage.removeItem(LS_KEY);
                } catch {
                  // ignorar
                }
                setScreen("join");
              }
            });
        } else {
          setScreen("join");
        }
      } else if (row.phase === "question") {
        if (answeredIndexRef.current === row.question_index) {
          setScreen("answered");
        } else {
          setMyChoice(null);
          setScreen(nicknameRef.current ? "question" : "join");
        }
      } else if (row.phase === "reveal") {
        void loadReveal(row);
      } else if (row.phase === "podium") {
        void loadFinal(row);
      }
    },
    [loadReveal, loadFinal]
  );

  useEffect(() => {
    if (!supabaseReady) return; // se muestra un error directamente en el render, sin tocar el estado aquí.
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    (async () => {
      const { data, error } = await supabase.from("games").select("*").eq("code", GAME_CODE).maybeSingle();
      if (cancelled) return;
      if (error) {
        setScreen("error");
        setErrorMsg(error.message);
        return;
      }
      if (!data) {
        setScreen("error");
        setErrorMsg("El anfitrión todavía no ha abierto el juego. Espera un momento y recarga.");
        return;
      }
      setGame(data as GameRow);
      applyPhase(data as GameRow);

      channel = supabase
        .channel(`game-${data.id}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${data.id}` },
          (payload) => {
            const row = payload.new as GameRow;
            setGame(row);
            applyPhase(row);
          }
        )
        .subscribe();
    })();

    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Anima la barra de tiempo manipulando el DOM directamente (un "sistema
  // externo" al estado de React), en vez de guardar Date.now() en estado:
  // así no hace falta leer el reloj durante el render ni disparar un
  // re-render solo para arrancar la animación.
  useEffect(() => {
    const el = timebarRef.current;
    if (!el || game?.phase !== "question" || !game.question_deadline) return;
    const remaining = Math.max(0, Date.parse(game.question_deadline) - Date.now());
    el.style.animation = "none";
    void el.offsetWidth; // fuerza reflow para reiniciar la animación
    el.style.animation = `shrink-width ${remaining}ms linear forwards`;
  }, [game?.phase, game?.question_index, game?.question_deadline]);

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    const nick = nicknameInput.trim().slice(0, 18);
    if (!nick || !game) return;
    setJoining(true);
    try {
      await ensurePlayerRow(game.id, nick);
      nicknameRef.current = nick;
      setNickname(nick);
      applyPhase(game);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setJoining(false);
    }
  }

  async function handleAnswer(choice: number) {
    if (!game || myChoice !== null) return;
    setMyChoice(choice);
    answeredIndexRef.current = game.question_index;
    setScreen("answered");
    const playerId = playerIdRef.current;
    if (!playerId) return;
    const { error } = await supabase
      .from("answers")
      .insert({ game_id: game.id, player_id: playerId, question_index: game.question_index, choice });
    if (error && error.code !== "23505") {
      // 23505 = ya existía una respuesta para esta pregunta; no es un error real.
      console.warn("No se pudo guardar la respuesta:", error.message);
    }
  }

  if (!supabaseReady) {
    return (
      <main className="flex-1 flex flex-col items-center justify-center px-5 py-6 text-center gap-3">
        <h2 className="font-display text-xl">No se pudo conectar</h2>
        <p className="text-muted text-sm">Falta configurar Supabase (variables de entorno en Vercel).</p>
      </main>
    );
  }

  return (
    <main className="flex-1 flex flex-col mx-auto w-full max-w-md px-5 py-6" style={{ paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))" }}>
      <header className="flex items-center gap-2 mb-5">
        <span className="h-3 w-3 rounded-full bg-accent" />
        <span className="text-muted text-xs font-extrabold uppercase tracking-wide">JSChile · Trivia Live</span>
      </header>

      {screen === "loading" && (
        <div className="flex-1 flex items-center justify-center text-muted font-bold">Conectando…</div>
      )}

      {screen === "error" && (
        <div className="flex-1 flex flex-col justify-center gap-3 bg-surface border border-line rounded-2xl p-6 text-center">
          <h2 className="font-display text-xl">No se pudo conectar</h2>
          <p className="text-muted text-sm">{errorMsg}</p>
        </div>
      )}

      {screen === "join" && (
        <div className="flex-1 flex flex-col justify-center gap-4 bg-surface border border-line rounded-2xl p-6">
          <h2 className="font-display text-2xl leading-tight">Entra al juego</h2>
          <p className="text-muted text-sm">Trivia de JavaScript y ciberseguridad. 30 segundos por pregunta, puntos por velocidad.</p>
          <form onSubmit={handleJoin} className="flex flex-col gap-3 mt-2">
            <input
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              maxLength={18}
              placeholder="Tu nombre o apodo"
              autoComplete="off"
              required
              className="w-full rounded-xl border border-line bg-surface-2 px-4 py-4 font-bold text-base outline-none focus:outline-2 focus:outline-accent"
            />
            <button
              type="submit"
              disabled={joining}
              className="w-full rounded-xl bg-accent px-5 py-4 font-extrabold text-accent-ink disabled:opacity-50"
            >
              {joining ? "Entrando…" : "Unirme"}
            </button>
          </form>
        </div>
      )}

      {screen === "waiting" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 bg-surface border border-line rounded-2xl p-6 text-center">
          <Monster seed={playerId ?? nickname} size={64} />
          <span className="h-3 w-3 rounded-full bg-accent pulse-dot" />
          <h2 className="font-display text-xl">¡Hola, {nickname}!</h2>
          <p className="text-muted text-sm">Esperando a que el anfitrión empiece…</p>
        </div>
      )}

      {screen === "question" && game && (
        <div className="flex-1 flex flex-col gap-4">
          <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
            <div ref={timebarRef} className="timebar-fill" />
          </div>
          <span className="text-muted text-xs font-extrabold uppercase tracking-wide">
            Pregunta {game.question_index + 1} de {QUESTIONS.length}
          </span>
          <p className="font-display text-2xl leading-snug">{QUESTIONS[game.question_index].q}</p>
          <div className="grid grid-cols-2 gap-3 mt-1">
            {QUESTIONS[game.question_index].opts.map((opt, i) => (
              <button
                key={i}
                onClick={() => handleAnswer(i)}
                className={`option-${i} rounded-2xl px-4 py-5 min-h-[84px] text-left font-extrabold text-white flex items-center`}
                style={{ background: OPTION_COLORS[i] }}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {screen === "answered" && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 bg-surface border border-line rounded-2xl p-6 text-center">
          <span className="h-3 w-3 rounded-full bg-accent pulse-dot" />
          <h2 className="font-display text-xl">¡Respuesta enviada!</h2>
          <p className="text-muted text-sm">Esperando a que se revele la respuesta…</p>
        </div>
      )}

      {screen === "reveal" && reveal && (
        <div className="flex-1 flex flex-col gap-6">
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="font-display text-5xl" style={{ color: reveal.timedOut ? "var(--bad)" : reveal.correct ? "var(--good)" : "var(--bad)" }}>
              {reveal.timedOut ? "⏱" : reveal.correct ? "✓" : "✗"}
            </span>
            <p>
              {reveal.timedOut
                ? "No alcanzaste a responder"
                : reveal.correct
                ? `¡Correcto! +${reveal.points} puntos`
                : "Incorrecto esta vez"}
            </p>
            <p className="text-muted text-sm">
              Puntaje total: <b className="text-foreground">{reveal.total}</b>
            </p>
          </div>
          <Leaderboard rows={topRows} highlightId={playerId} />
        </div>
      )}

      {screen === "final" && (
        <div className="flex-1 flex flex-col gap-5 bg-surface border border-line rounded-2xl p-6">
          <h2 className="font-display text-2xl text-center">¡Trivia terminada! 🎉</h2>
          <p className="text-muted text-sm text-center">
            {myRank ? `Terminaste en el puesto #${myRank}.` : "Gracias por jugar."}
          </p>
          <Leaderboard rows={finalRows.slice(0, 10)} highlightId={playerId} />
          <a
            href="https://jschile.org"
            target="_blank"
            rel="noopener noreferrer"
            className="block text-center rounded-xl border border-line bg-surface-2 px-5 py-4 font-extrabold"
          >
            Sumarte a JSChile → jschile.org
          </a>
        </div>
      )}
    </main>
  );
}

const OPTION_COLORS = ["#e5484d", "#3b82f6", "#f59e0b", "#10b981"];
