// Identificador fijo de la partida. Cámbialo (o usa la variable de entorno)
// si vas a reusar este proyecto para otro evento sin que se mezclen los datos.
export const GAME_CODE = process.env.NEXT_PUBLIC_GAME_CODE || "mi-trivia-live";

// Duración de cada pregunta, en milisegundos.
export const QUESTION_MS = 30000;

// Segundos que se muestra la pantalla de "revelar" antes de pasar a la tabla
// de posiciones (en modo conectado; en modo manual el anfitrión avanza solo).
export const REVEAL_PAUSE_MS = 3500;
