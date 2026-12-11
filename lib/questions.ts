export type Question = {
  cat: "js" | "cyber";
  q: string;
  opts: [string, string, string, string];
  correct: 0 | 1 | 2 | 3;
};

export const QUESTIONS: Question[] = [
  { cat: "js", q: "¿En qué año nació JavaScript?", opts: ["1990", "1995", "2000", "2008"], correct: 1 },
  { cat: "js", q: "¿Quién creó JavaScript en apenas 10 días?", opts: ["Brendan Eich", "Dennis Ritchie", "James Gosling", "Guido van Rossum"], correct: 0 },
  { cat: "cyber", q: '¿Qué significa la "S" en HTTPS?', opts: ["Simple", "Secure", "Server", "Standard"], correct: 1 },
  { cat: "js", q: "¿Qué devuelve typeof null en JavaScript?", opts: ['"null"', '"object"', '"undefined"', '"boolean"'], correct: 1 },
  { cat: "js", q: "¿Qué motor de JavaScript usa Google Chrome?", opts: ["SpiderMonkey", "Chakra", "V8", "JavaScriptCore"], correct: 2 },
  { cat: "cyber", q: "¿Qué es el phishing?", opts: ["Un virus que borra archivos", "Hacerse pasar por alguien confiable para robar datos", "Un tipo de antivirus", "Un protocolo de red"], correct: 1 },
  { cat: "js", q: '¿Qué significa "NaN"?', opts: ["New and Null", "Not a Number", "Numeric and Null", "None as Number"], correct: 1 },
  { cat: "js", q: "¿Qué runtime permite correr JavaScript fuera del navegador?", opts: ["Node.js", "Django", "Laravel", "Flask"], correct: 0 },
  { cat: "cyber", q: "¿Qué significan las siglas 2FA?", opts: ["Autenticación de dos factores", "Firewall de dos capas", "Formato de archivo avanzado", "Función de alta frecuencia"], correct: 0 },
  { cat: "js", q: "¿Qué palabra clave declara una variable que NO se puede reasignar?", opts: ["let", "var", "const", "static"], correct: 2 },
  { cat: "js", q: "¿Qué método agrega un elemento al final de un array?", opts: ["push()", "pop()", "shift()", "unshift()"], correct: 0 },
  { cat: "cyber", q: "¿Para qué sirve un gestor de contraseñas?", opts: ["Para espiar a otros usuarios", "Para generar y guardar contraseñas únicas y seguras", "Para acelerar internet", "Para bloquear anuncios"], correct: 1 },
  { cat: "js", q: "¿Qué operador compara valor Y tipo, sin convertir?", opts: ["==", "===", "=", "~="], correct: 1 },
  { cat: "cyber", q: "¿Qué hace una VPN?", opts: ["Aumenta la velocidad del procesador", "Cifra y oculta tu conexión a internet", "Elimina virus automáticamente", "Comprime archivos pesados"], correct: 1 },
  { cat: "js", q: '¿Qué es un "callback" en JavaScript?', opts: ["Una función pasada como argumento", "Un tipo de variable", "Un error de sintaxis", "Un bucle infinito"], correct: 0 },
  { cat: "cyber", q: 'En ciberseguridad, ¿qué es la "ingeniería social"?', opts: ["Programar redes sociales", "Manipular personas (no sistemas) para obtener acceso", "Diseñar interfaces de usuario", "Un tipo de encriptación"], correct: 1 },
];
