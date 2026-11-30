# Japonés en contexto

Prototipo web para practicar japonés. El escenario principal es **Tu primer pedido en Tokio**, en Maruya Shokudō. El modo Escribir del restaurante usa Deepgram. El progreso se guarda en el navegador.

## Probar el chat escrito del restaurante

Requiere Node.js 24. El servidor lee `DEEPGRAM_API_KEY` del entorno o de un archivo privado `.env` en la raíz. Si ya tienes la clave en `REFERENCIAS_ CHAT DEEPGRAM/.env`, puede usar ese archivo. Para iniciar la app ejecuta:

```powershell
npm start
```

Abre `http://127.0.0.1:3000/`, entra al restaurante en modo **Escribir** y prueba `ひとりです`, `kitsune udon o kudasai` y `hai`. Para completar las misiones intermedias, pide antes la carta con `メニューをください` y pregunta `きつねうどんに何が入っていますか`. Si el servidor devuelve un error, el campo conserva el texto y puedes pulsar **Enviar** otra vez.

El servidor descarta el audio de Deepgram y usa sus cuatro campos de texto para mostrar el diálogo y las ayudas de lectura. El modo Hablar del restaurante y el chat libre mantienen su funcionamiento actual. Cada turno escrito abre una conexión de Deepgram, carga el historial reciente y se cierra después de la respuesta o al salir del restaurante. El servidor acepta hasta 1.000 caracteres por mensaje, cuatro turnos simultáneos y 30 por minuto.

Ejecuta `node verify-deepgram.mjs` para probar la integración con respuestas de prueba, o `node --env-file-if-exists=.env verify-deepgram.mjs --live` para hacer tres turnos reales con Deepgram.

## Probar en Windows

Instala Python 3.12 y abre PowerShell en la carpeta del proyecto.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run streamlit_app.py
```

Streamlit muestra la dirección local. Para usar Escribir desde Streamlit, configura `RESTAURANT_TEXT_API_URL` con la URL del backend Node que termina en `/api/restaurant/text`. El notebook `Japonés en contexto.ipynb` incluye una exportación HTML y los pasos de publicación.

## Subir a GitHub

1. Crea un repositorio vacío llamado `japones-en-contexto` en tu cuenta u organización. Escoge quién podrá acceder al repositorio y a la aplicación.
2. En la carpeta del proyecto, ejecuta estos comandos. Reemplaza `TU_USUARIO` por la cuenta u organización propietaria.

```powershell
git init -b main
git add .
git status --short
git commit -m "Publicar prototipo de Japonés en contexto"
git remote add origin https://github.com/TU_USUARIO/japones-en-contexto.git
git push -u origin main
```

Conserva `src/` en la raíz. Para Streamlit, puedes subir `3.Escenarios/`, `4. iconos/` y `6.Tipografia_fuente/` por separado en la raíz o dentro de `RECURSOS/`. Para abrir `index.html` directamente, usa la estructura original con `RECURSOS/`. Respeta los nombres exactos, incluidas las tildes, los espacios y las mayúsculas. El archivo `.gitignore` excluye los materiales de referencia y los archivos de trabajo de Illustrator.

## Publicar en Streamlit Community Cloud

1. Inicia sesión en [Streamlit Community Cloud](https://share.streamlit.io/) y conecta la cuenta de GitHub que tiene acceso al repositorio.
2. Pulsa **Create app** y selecciona el repositorio `TU_USUARIO/japones-en-contexto`, la rama `main` y el archivo principal `streamlit_app.py`.
3. Usa Python 3.12 y pulsa **Deploy**. Para el modo Escribir, despliega también el backend Node con HTTPS, configura allí `DEEPGRAM_API_KEY` y `APP_ORIGIN` con el origen exacto de tu app de Streamlit. En Streamlit configura `RESTAURANT_TEXT_API_URL` con la URL pública HTTPS del endpoint. La clave de Deepgram solo va en el backend Node.
4. Abre el enlace generado en un celular. Comprueba el registro de invitado, los íconos de navegación, la carta de Maruya, la conversación y el cierre del escenario. Recarga la misma URL y comprueba que se conserva el progreso.

[Guía oficial de despliegue](https://docs.streamlit.io/deploy/streamlit-community-cloud/deploy-your-app/deploy)

Si el despliegue indica que falta el CSS, ejecuta `git ls-tree -r --name-only HEAD -- src/styles.css` en el repositorio conectado. Debe devolver exactamente `src/styles.css`. Si la salida está vacía, añade ese archivo, haz el commit y sube la rama que usa Streamlit. El empaquetador obtiene la ruta desde `index.html` y distingue mayúsculas y minúsculas también en Windows.

El progreso del servidor local y el de la URL publicada se guardan por separado, porque el navegador usa un almacenamiento por origen.
