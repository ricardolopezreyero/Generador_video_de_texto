# Generador Video con Texto SuperLeads

Herramienta web para convertir frases en videos visuales listos para contenido vertical, con portada, texto animado, logos, musica, narracion y exportacion en `WebM`.

## Lo que hace

- Genera piezas en formato:
  - `1080 x 1920`
  - `1920 x 1080`
  - `1080 x 1080`
- Usa fondo negro con texto blanco grande y composicion centrada.
- Muestra portada inicial y cierre final.
- Permite editar:
  - titulo de portada
  - frases
  - prompt de voz IA
  - logos
- Soporta narracion en 3 modos:
  - `Voz IA sincronizada`
  - `Grabar y mezclar voz`
  - `Sin voz`
- Permite elegir microfono.
- Muestra visualizador del microfono en vivo.
- Exporta el guion a `.txt`.
- Exporta video a `WebM`.

## Stack

- `React`
- `Vite`
- `Express`
- `OpenAI API` para TTS
- `webm-muxer`
- `WebCodecs` cuando el navegador lo soporta

## Ejecutar en local

```bash
npm install
npm run dev
```

Esto levanta:

- frontend Vite
- backend local en `http://127.0.0.1:8787`

## Variables de entorno

Crea un archivo `.env.local` con:

```bash
OPENAI_API_KEY=tu_api_key
```

Sin esta variable, la opcion `Voz IA sincronizada` no podra generar narracion.

## Scripts

```bash
npm run dev
npm run build
npm run preview
```

## Flujo recomendado

1. Abre el editor.
2. Define portada y frases.
3. Elige formato.
4. Elige logo desde el selector visual.
5. Selecciona narracion:
   - `Voz IA sincronizada` si quieres TTS
   - `Grabar y mezclar voz` si vas a locutar
6. Si grabas voz:
   - selecciona microfono
   - da `Play`
   - la primera toma se hace sin musica
   - al terminar, las siguientes reproducciones ya mezclan musica + voz
7. Exporta a `WebM` o descarga el guion en `.txt`

## Audio y narracion

### Voz IA sincronizada

- Genera clips por frase con OpenAI.
- Ajusta el tiempo del texto segun la duracion real de la voz.
- Si la API falla, la app deja registro en logs.

### Grabar y mezclar voz

- Permite seleccionar el microfono.
- Activa visualizador de señal en vivo.
- La primera grabacion corre sin musica para que la voz entre limpia.
- Luego mezcla la toma con musica de fondo.

## Logos

El proyecto incluye opciones visuales de logo, incluyendo:

- Ricardo Lopez Reyero
- SuperLeads

Tambien puedes pegar una URL nueva y verla en preview antes de guardar.

## Exportacion

La exportacion intenta primero:

- `WebCodecs` para render mas rapido

Y si el navegador no lo soporta, hace fallback a:

- `MediaRecorder`

## Logs

El panel incluye logs visibles para ayudarte a detectar fallos en:

- voz IA
- microfono
- mezcla
- exportacion
- fallback de navegador

## Estructura principal

```text
index.html
server.mjs
src/App.jsx
src/styles.css
vite.config.js
```

## Notas

- El proyecto esta optimizado para navegadores modernos.
- Algunas funciones de exportacion y audio dependen del soporte del navegador.
- Si cambias de microfono o permisos del sistema, el selector se actualiza automaticamente cuando el navegador reporta cambios de dispositivos.
