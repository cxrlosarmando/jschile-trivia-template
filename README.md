# 🎮 Trivia Live — template Next.js + Supabase

Plantilla open-source de una trivia tipo Kahoot, para correr tus propias
trivias en vivo en charlas, meetups o eventos: la gente se une desde el
celular escaneando un QR y responde en tiempo real, mientras el anfitrión
proyecta las preguntas desde `/host`.

Hecha originalmente para una actividad de [JSChile](https://jschile.org) —
siéntete libre de forkearla, modificarla y usarla para lo que quieras.

## ✨ Qué incluye

- **Jugador** (`/`): se une con un nickname, responde con el celular,
  puntaje por velocidad, ve la tabla de posiciones y el podio final.
- **Anfitrión** (`/host`): QR + link para unirse, proyecta la pregunta
  en vivo, revela la respuesta correcta, controla el avance, y puede
  **reiniciar la partida** en cualquier momento.
- **Modo manual** (sin Supabase/wifi): el anfitrión proyecta y la gente
  responde a mano alzada — útil como respaldo si falla la conexión.
- Avatares ("monitos") generados por código a partir del id de cada
  jugador — sin imágenes externas.
- Costo **$0**: Vercel (plan Hobby) + Supabase (plan Free).

## 🧱 Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS v4 ·
Supabase (Postgres + Realtime) · `qrcode`

## 🚀 Cómo usarla

1. **Cloná el repo e instalá dependencias**

   ```bash
   git clone <este-repo>
   cd jschile-trivia-template
   npm install
   ```

2. **Creá un proyecto en [Supabase](https://supabase.com)** (gratis) y
   corré el esquema de `supabase/schema.sql` en el SQL Editor. Esto crea
   las tablas `games`, `players` y `answers` con RLS abierto (pensado
   para una trivia pública de un evento, no para datos sensibles).

3. **Configurá las variables de entorno** — copiá `.env.local.example`
   a `.env.local` y completá con los datos de tu proyecto Supabase
   (`Project Settings → API`):

   ```
   NEXT_PUBLIC_SUPABASE_URL=...
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   NEXT_PUBLIC_GAME_CODE=mi-evento-2026   # opcional, identifica la partida
   ```

4. **Corré en local**: `npm run dev` y abrí `http://localhost:3000/host`.

5. **Deployá en [Vercel](https://vercel.com)** (gratis, subdominio
   `*.vercel.app`): importá el repo y agregá las mismas variables de
   entorno del paso 3 en la configuración del proyecto. Importante:
   si tu proyecto de Vercel tiene activada la protección "Vercel
   Authentication" (SSO), desactívala para el dominio de producción —
   si no, nadie va a poder entrar escaneando el QR.

## ✏️ Cómo personalizarla

- **Preguntas**: editá `lib/questions.ts` (arreglo simple de
  `{ cat, q, opts, correct }`).
- **Tiempo por pregunta / pausa de revelación**: `lib/config.ts`.
- **Colores y tipografía**: `app/globals.css` (tokens en `@theme inline`,
  Tailwind v4 — no hay `tailwind.config.js`).
- **Puntaje**: la fórmula de puntos por velocidad está en `lib/score.ts`.

## 🔄 Reiniciar una partida

En `/host` hay un botón **"↺ Reiniciar partida"** que borra jugadores y
respuestas, y vuelve todo a cero — útil para correr varias rondas
seguidas con distinto público (cada reinicio también cambia el QR).

## 📄 Licencia

MIT — usala, modificala y compartila como quieras.
