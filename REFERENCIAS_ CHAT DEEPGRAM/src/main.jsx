import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { toHiragana } from 'wanakana';
import { greeting } from '../shared/greeting.js';
import './style.css';

const longVowels = { ā: 'aa', ē: 'ee', ī: 'ii', ō: 'ou', ū: 'uu' };
const stages = ['Entrada', 'Menú', 'Ingredientes', 'Pedido', 'Cuenta'];

function phonetic(text) {
  return text.normalize('NFC').replace(/[\p{Script=Latin}'’]+/gu, (word) =>
    toHiragana(word.toLowerCase().replaceAll('’', "'")
      .replace(/[āēīōū]/g, (vowel) => longVowels[vowel])));
}

function parseReply(text) {
  const [japanese, ...fields] = text.split(/\[\s*(KANJI|CORRECCION|NOTA|ROMAJI|ES|EXPLICACION|APOYO_ES|ENTRADA|ETAPA)\s*\]\s*[:：]?\s*/i);
  const reply = { japanese: japanese.trim() };
  for (let i = 0; i < fields.length; i += 2) {
    reply[fields[i].toUpperCase()] = fields[i + 1].trim();
  }
  return reply;
}

function inputLanguage(reply) {
  if (reply?.APOYO_ES || /^ESPANOL[。.]?$/i.test(reply?.ENTRADA || '')) return 'es';
  if (/^ROMAJI[。.]?$/i.test(reply?.ENTRADA || '')) return 'ja-Latn';
  if (/^JAPONES[。.]?$/i.test(reply?.ENTRADA || '')) return 'ja';
  return undefined;
}

function WaiterMessage({ reply, showRomaji, showSpanish }) {
  return (
    <div className="waiter-row">
      <span className="avatar" aria-hidden="true" />
      <article className="bubble waiter">
        <h2>Mesero</h2>
        {reply.japanese && <p lang="ja">{reply.japanese}</p>}
        {showRomaji && reply.ROMAJI && <p className="support" lang="ja-Latn">{reply.ROMAJI}</p>}
        {showSpanish && reply.ES && <p className="support">{reply.ES}</p>}
        {reply.EXPLICACION && (
          <div className="language-help" lang="es">
            <strong>Explicación en español</strong>
            <p>{reply.EXPLICACION}</p>
          </div>
        )}
      </article>
    </div>
  );
}

function App() {
  const [status, setStatus] = useState('connecting');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState([]);
  const [busy, setBusy] = useState(false);
  const [showRomaji, setShowRomaji] = useState(false);
  const [showSpanish, setShowSpanish] = useState(false);
  const [visitedStages, setVisitedStages] = useState([1]);
  const socket = useRef(null);
  const input = useRef(null);
  const history = useRef(null);
  const awaiting = useRef(false);
  const stage = visitedStages.at(-1);

  function connect() {
    socket.current?.close();
    awaiting.current = false;
    setBusy(false);
    setStatus('connecting');
    setNotice('');
    setDraft('');
    setTurns([]);
    setVisitedStages([1]);
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/chat`);
    socket.current = ws;
    let chunks = [];

    function release() {
      awaiting.current = false;
      setBusy(false);
    }

    ws.onmessage = ({ data }) => {
      if (socket.current !== ws) return;
      const event = JSON.parse(data);
      if (event.type === 'ready') setStatus('ready');
      if (event.type === 'text') chunks.push(event.content);
      if (event.type === 'done') {
        const reply = parseReply(chunks.join('\n'));
        chunks = [];
        if (reply.japanese || reply.EXPLICACION || reply.CORRECCION || reply.APOYO_ES) {
          const isRomaji = inputLanguage(reply) === 'ja-Latn';
          setTurns((previous) => previous.map((turn, index) =>
            index === previous.length - 1
              ? { ...turn, reply, kana: isRomaji ? phonetic(turn.original) : turn.original }
              : turn));
          if (/^[1-5][。.]?$/.test(reply.ETAPA || '')) {
            const next = Number.parseInt(reply.ETAPA, 10);
            setVisitedStages((visited) => [...visited.filter((item) => item !== next), next]);
          }
        } else {
          setNotice((current) => current || 'No llegó una respuesta de texto. Puedes volver a enviar tu mensaje.');
        }
        release();
      }
      if (event.type === 'error' || event.type === 'warning') setNotice(event.message);
    };
    ws.onclose = () => {
      if (socket.current !== ws) return;
      setStatus('closed');
      release();
      setNotice((current) => current || 'La conexión se cerró.');
    };
  }

  useEffect(() => {
    connect();
    return () => {
      const ws = socket.current;
      socket.current = null;
      ws?.close();
    };
  }, []);
  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight;
  }, [turns, busy, showRomaji, showSpanish]);

  function submit(event) {
    event.preventDefault();
    const original = draft.trim();
    const ws = socket.current;
    if (!original || status !== 'ready' || awaiting.current || ws?.readyState !== WebSocket.OPEN) return;
    awaiting.current = true;
    ws.send(JSON.stringify({ content: original }));
    setTurns((previous) => [...previous, { original, kana: original }]);
    setDraft('');
    setNotice('');
    setBusy(true);
    input.current?.focus();
  }

  return (
    <main className="room">
      <ol className="journey" aria-label="Etapas de la práctica">
        {stages.map((label, index) => {
          const number = index + 1;
          const visited = number !== stage && visitedStages.includes(number);
          return (
            <li key={label} className={visited ? 'complete' : undefined}
              aria-current={number === stage ? 'step' : undefined}>
              <span className="step-dot" aria-hidden="true">{visited ? '✓' : number}</span>
              {label}
            </li>
          );
        })}
      </ol>
      <header className="heading">
        <h1>Tu primer pedido en Tokio</h1>
        <p>Practica una conversación en un restaurante japonés.</p>
      </header>
      <div className="scene">
        <img src="/restaurante-tokio.png" width="1536" height="1024"
          alt="Un mesero te recibe en un restaurante de Tokio iluminado por un farol de papel." />
      </div>
      <section className="chat" aria-label="Chat con el mesero">
        <div className="toolbar">
          <span className={`status ${status}`} role="status">
            {{ connecting: 'Conectando', ready: 'En línea', closed: 'Sin conexión' }[status]}
          </span>
          <div className="options">
            <label><input type="checkbox" checked={showRomaji} onChange={(e) => setShowRomaji(e.target.checked)} /> Romaji</label>
            <label><input type="checkbox" checked={showSpanish} onChange={(e) => setShowSpanish(e.target.checked)} /> Español</label>
            <button type="button" className="restart" onClick={connect}>Volver a empezar</button>
          </div>
        </div>

        <div ref={history} className="messages" role="log" aria-label="Historial de conversación" tabIndex="0">
          <WaiterMessage reply={greeting} showRomaji={showRomaji} showSpanish={showSpanish} />
          {turns.map(({ original, kana, reply }, index) => (
            <React.Fragment key={index}>
              <article className="bubble user">
                <h2>Tú</h2>
                <p lang={inputLanguage(reply)}>{original}</p>
                {reply?.APOYO_ES ? (
                  <div className="language-help">
                    <strong>Español · modo de apoyo</strong>
                    <p>Practica esta frase en japonés:</p>
                    <p lang="ja">{reply.APOYO_ES}</p>
                  </div>
                ) : (
                  <dl>
                    {kana !== original && !/\p{Script=Latin}/u.test(kana) &&
                      <><dt>Conversión fonética · hiragana</dt><dd lang="ja">{kana}</dd></>}
                    {/\p{Script=Han}/u.test(reply?.KANJI || '') && reply.KANJI !== original &&
                      <><dt>Escritura contextual · kanji</dt><dd lang="ja">{reply.KANJI}</dd></>}
                    {reply?.CORRECCION &&
                      <><dt>Forma sugerida</dt><dd lang={inputLanguage(reply)}>{reply.CORRECCION}</dd>
                        {reply.NOTA && <><dt>Por qué</dt><dd lang="es">{reply.NOTA}</dd></>}</>}
                  </dl>
                )}
              </article>
              {reply && <WaiterMessage reply={reply} showRomaji={showRomaji} showSpanish={showSpanish} />}
            </React.Fragment>
          ))}
          {busy && <p className="waiting">El mesero está respondiendo…</p>}
        </div>

        <aside className="mission" aria-labelledby="mission-title">
          <span className="mission-icon" aria-hidden="true">✦</span>
          <div>
            <h2 id="mission-title">Tu misión</h2>
            <p>Pide tu mesa, revisa el menú y haz tu primer pedido en japonés.</p>
          </div>
        </aside>
        {notice && <div className="notice" role="alert">{notice}</div>}
        <form className="composer" onSubmit={submit}>
          <label htmlFor="message">Tu mensaje</label>
          <div className="entry">
            <input ref={input} id="message" value={draft} onChange={(e) => setDraft(e.target.value)}
              aria-describedby="practice-note"
              placeholder="Escribe en romaji o japonés" autoComplete="off" maxLength={1000}
              onKeyDown={(e) => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); }} />
            <button type="submit" disabled={status !== 'ready' || busy || !draft.trim()}>Enviar <span aria-hidden="true">↗</span></button>
          </div>
          <p id="practice-note" className="practice-note">Practica en japonés o romaji. Puedes recurrir al español si necesitas ayuda.</p>
        </form>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
