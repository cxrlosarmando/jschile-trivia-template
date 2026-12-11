import { Monster } from "./Monster";

export type LbRow = { id: string; nickname: string; score: number };

export function Leaderboard({ rows, highlightId }: { rows: LbRow[]; highlightId?: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      {rows.map((row, i) => (
        <div
          key={row.id}
          className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 font-bold ${
            row.id === highlightId ? "bg-surface-2 outline outline-2 outline-accent" : "bg-surface-2"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-muted w-5 shrink-0 text-sm">{i + 1}</span>
            <Monster seed={row.id} size={28} />
            <span className="truncate">{row.nickname}</span>
          </div>
          <span className="shrink-0 tabular-nums">{row.score}</span>
        </div>
      ))}
      {rows.length === 0 && <p className="text-muted text-sm">Todavía no hay puntajes.</p>}
    </div>
  );
}
