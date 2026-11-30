import express from 'express';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import WebSocket, { WebSocketServer } from 'ws';
import { greeting } from '../shared/greeting.js';

const port = Number(process.env.PORT || 3000);
const host = '127.0.0.1';
const key = process.env.DEEPGRAM_API_KEY?.trim();
const app = express();
app.disable('x-powered-by');
app.use((_request, response, next) => {
  response.setHeader('Permissions-Policy', 'microphone=()');
  next();
});
app.use(express.static(resolve('dist')));

const server = createServer(app);
const sockets = new WebSocketServer({ noServer: true, maxPayload: 8192 });
server.on('upgrade', (request, socket, head) => {
  if (request.url !== '/chat' || request.headers.origin !== `http://${host}:${port}`) {
    socket.destroy();
    return;
  }
  sockets.handleUpgrade(request, socket, head, (client) => sockets.emit('connection', client));
});

const conversationInstructions = `

Estas instrucciones de práctica y formato se aplican además de la descripción del restaurante.
Comienza con una respuesta corta del mesero, solo en japonés.
El saludo inicial ya figura en el historial. Responde a la intención del cliente sin repetir
el saludo ni preguntar automáticamente cuántas personas son. Usa japonés natural y cortés
de nivel A0–A1: frases cortas, vocabulario frecuente y una pregunta a la vez si hace falta.
Responde primero a lo que el cliente realmente pregunta o pide, incluso si cambia de tema
dentro del restaurante. Conserva los acuerdos y las preguntas o acciones pendientes del
historial. Retoma lo pendiente cuando encaje, sin repetir preguntas ya contestadas ni
forzar el orden de las etapas. Si el tema es completamente ajeno al restaurante, redirige
con cortesía hacia la situación del restaurante, sin inventar un nuevo pedido.

Evalúa por separado si entendiste la intención y si la frase japonesa está bien escrita.
Aunque la entiendas, revisa las letras del romaji tal como se escribieron y detecta errores
claros de escritura, vocabulario o gramática pertinentes para A0–A1. Corrige brevemente uno
relevante por turno, manteniendo el significado. Distingue erratas de variantes válidas
de romanización, macrones opcionales, puntuación, espacios y partículas que se pueden omitir
en el habla. Acepta frases cortas y formulaciones válidas aunque sean inesperadas o informales.
Si no hay error claro, omite la corrección. Una escritura con kanji no equivale a una corrección.
Continúa atendiendo la intención del cliente en la respuesta del mesero.

Si el cliente pide una explicación en español, dala incluso si el control de traducción
está apagado. Explica exactamente lo que pregunta, con palabras sencillas y, si ayuda,
un ejemplo breve en japonés o romaji. Usa el japonés para mantener el diálogo del restaurante.
En una solicitud de explicación, no traduzcas la solicitud como si fuera una frase de práctica.

Después del diálogo principal añade cada ayuda en su propia línea con estas etiquetas exactas:
[KANJI] Escritura contextual del último mensaje del cliente con kanji, si aporta algo.
[CORRECCION] Forma sugerida en la escritura del estudiante: romaji para una frase en romaji,
japonés para una frase en kana o kanji. Inclúyela si hay un error claro, incluso si entendiste la frase.
[NOTA] Junto a cada CORRECCION, explica en español qué cambió y por qué, en una frase corta.
[ROMAJI] Romanización Hepburn de lo que dice el mesero.
[ES] Traducción al español de lo que dice el mesero.
[EXPLICACION] Respuesta breve en español a la solicitud explícita de explicación del cliente.
[APOYO_ES] Para una intervención del cliente en español dentro de la escena, una frase breve
en japonés que comunique su intención. Si incluyes EXPLICACION, omite APOYO_ES.
[ENTRADA] Clasifica siempre el último mensaje del cliente con un solo valor: ROMAJI si contiene
japonés escrito en letras latinas (puede combinarse con kana o kanji); JAPONES si el japonés
está escrito en kana o kanji sin romaji; ESPANOL si es español; OTRO si la lengua es dudosa
o distinta. Palabras sueltas como «sushi» no bastan para inferir ROMAJI en una frase en español.
[ETAPA] Un solo número cuando la acción o pregunta del cliente corresponda claramente a un objetivo:
1 entrada o mesa, 2 menú o recomendaciones, 3 ingredientes o restricciones, 4 pedido, 5 cuenta.
Las etapas son objetivos flexibles: pueden saltarse, repetirse o retomarse. Omite ETAPA si
el cliente solo saluda, agradece o no aborda un objetivo claro. No avances por número de turnos
ni porque tú introdujiste otro tema. Cuando el mensaje sea en español, omite KANJI y CORRECCION.
Si el mensaje es japonés en romaji, kana o kanji, omite APOYO_ES.
En KANJI conserva las palabras, partículas y gramática que usó el cliente. Si la intención es
ambigua o no puedes proponer una escritura fiel con kanji, omite esa línea. Si hay una
corrección, omite KANJI y usa CORRECCION y NOTA. Omite las líneas sin contenido. No uses Markdown.
`;

function send(socket, message) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

sockets.on('connection', (client) => {
  client.on('error', () => client.terminate());
  function fail(message) {
    send(client, { type: 'error', message });
    client.close(1011);
  }

  if (!key) {
    fail('Configura DEEPGRAM_API_KEY en el archivo .env y reinicia el servidor.');
    return;
  }

  let prompt;
  try {
    prompt = readFileSync(process.env.WAITER_PROMPT_FILE || 'prompt.txt', 'utf8').trim();
    if (!prompt) throw new Error('Prompt vacío');
  } catch {
    fail('Revisa que WAITER_PROMPT_FILE apunte a un archivo UTF-8 con el prompt del mesero.');
    return;
  }

  const upstream = new WebSocket('wss://agent.deepgram.com/v1/agent/converse', {
    headers: { Authorization: `Token ${key}` },
    handshakeTimeout: 15000,
  });
  let phase = 'welcome';
  let pending = false;
  let turnTimer;
  const connectionTimer = setTimeout(() => fail('Deepgram tardó demasiado en iniciar la sesión.'), 18000);
  const keepAlive = setInterval(() => {
    if (phase === 'ready') send(upstream, { type: 'KeepAlive' });
  }, 5000);

  function finishTurn() {
    pending = false;
    clearTimeout(turnTimer);
    send(client, { type: 'done' });
  }

  client.on('close', () => {
    clearTimeout(connectionTimer);
    clearTimeout(turnTimer);
    clearInterval(keepAlive);
    upstream.close();
  });

  upstream.on('error', () => fail('No se pudo conectar a Deepgram. Revisa la clave y la conexión.'));
  upstream.on('close', () => {
    if (client.readyState === WebSocket.OPEN) fail('Deepgram cerró la sesión.');
  });

  upstream.on('message', (data, isBinary) => {
    if (isBinary) return;
    let event;
    try {
      event = JSON.parse(data.toString());
    } catch {
      fail('Deepgram devolvió un evento ilegible.');
      return;
    }

    if (event.type === 'Welcome' && phase === 'welcome') {
      phase = 'settings';
      send(upstream, {
        type: 'Settings',
        audio: {
          input: { encoding: 'linear16', sample_rate: 16000 },
          output: { encoding: 'linear16', sample_rate: 24000, container: 'none' },
        },
        agent: {
          language: 'ja',
          context: { messages: [{ type: 'History', role: 'assistant', content: greeting.japanese }] },
          listen: { provider: { type: 'deepgram', model: 'nova-3', language: 'ja' } },
          think: {
            provider: { type: 'open_ai', model: 'gpt-4o', temperature: 0.3 },
            prompt: prompt + conversationInstructions,
          },
          speak: { provider: { type: 'deepgram', version: 'v2', model: 'flux-hayato-ja' } },
        },
      });
    } else if (event.type === 'SettingsApplied' && phase === 'settings') {
      clearTimeout(connectionTimer);
      phase = 'ready';
      send(client, { type: 'ready' });
    } else if (event.type === 'ConversationText' && event.role === 'assistant' &&
        pending && typeof event.content === 'string') {
      send(client, { type: 'text', content: event.content });
    } else if (event.type === 'AgentAudioDone' && pending) {
      finishTurn();
    } else if (event.type === 'InjectionRefused' && pending) {
      send(client, { type: 'warning', message: 'Deepgram rechazó el mensaje. Puedes enviarlo de nuevo.' });
      finishTurn();
    } else if (event.type === 'Error') {
      const code = /^[A-Z0-9_]+$/.test(event.code) ? ` (${event.code})` : '';
      fail(`Deepgram devolvió un error${code}.`);
    }
  });

  client.on('message', (data, isBinary) => {
    if (isBinary || phase !== 'ready' || pending) return;
    let content;
    try {
      content = JSON.parse(data.toString())?.content;
    } catch {
      return;
    }
    if (typeof content !== 'string' || !content.trim() || content.length > 1000) return;
    pending = true;
    turnTimer = setTimeout(() => fail('El mesero tardó demasiado en responder.'), 60000);
    send(upstream, { type: 'InjectUserMessage', content });
  });
});

server.listen(port, host, () => console.log(`Tu primer pedido en Tokio en http://${host}:${port}`));
