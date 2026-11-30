# Tu primer pedido en Tokio

Prototipo local en React para conversar por escrito con un mesero japonés. Cada pestaña abre su propia sesión de Deepgram. El agente mantiene el contexto entre mensajes de esa sesión. El historial se conserva en la página durante la conversación.

## Ejecución local

Requiere Node.js 22.13 o posterior, npm y una clave de Deepgram con acceso a Voice Agent. Desde esta carpeta, en PowerShell:

```powershell
npm install
Copy-Item .env.example .env
```

Abre `.env` con tu editor y completa `DEEPGRAM_API_KEY=` con tu clave real. Guarda el archivo y ejecuta:

```powershell
npm run build
npm start
```

Abre [Tu primer pedido en Tokio](http://127.0.0.1:3000). Usa la URL que imprime el servidor si cambias `PORT`. Cuando aparezca **En línea**, escribe `futari desu` o una frase propia y pulsa **Enviar**. Después, pide algo como `osusume wa nan desu ka?` o `それを二つお願いします` para probar la continuidad del diálogo. Puedes activar **Romaji** o **Español** para ver las ayudas del mesero. Si escribes en español, el mesero lo marcará como apoyo y sugerirá una frase para practicar en japonés.

## Prompt del mesero

`prompt.txt` es un ejemplo provisional. Guarda tu prompt en UTF-8 en `prompt.local.txt` y configura `WAITER_PROMPT_FILE=prompt.local.txt` en `.env`. Reinicia el servidor tras cambiar las variables de entorno. El servidor añade al final del prompt instrucciones de formato para mostrar escritura contextual, corrección, romaji y traducción.

## Conexión y datos

- Node lee la clave de `DEEPGRAM_API_KEY` en el servidor y la usa en la cabecera de autenticación del WebSocket a Deepgram. `.env` y `prompt.local.txt` están excluidos de Git. El servidor sirve únicamente la compilación de React y acepta conexiones de la propia página local.
- Deepgram recibe el mensaje original mediante `InjectUserMessage` tras confirmar `SettingsApplied`. El servidor mantiene la sesión con `KeepAlive` y recoge los eventos `ConversationText` del mesero. Deepgram puede generar audio como parte del servicio Voice Agent. El servidor descarta esos datos y el navegador solo recibe texto. La página bloquea el acceso al micrófono mediante `Permissions-Policy`.
- Tras la respuesta del mesero, WanaKana convierte fonéticamente los mensajes identificados como romaji y conserva los caracteres japoneses ya escritos. La escritura en kanji y la posible corrección se muestran por separado cuando están disponibles.
- Tras una desconexión, el botón **Iniciar una nueva conversación** abre otra sesión y empieza un historial nuevo.

[Flujo WebSocket de Deepgram](https://developers.deepgram.com/docs/voice-agent-message-flow) · [WanaKana](https://wanakana.com/)
