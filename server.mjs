import 'dotenv/config'
import express from 'express'
import OpenAI from 'openai'

const app = express()
const port = Number(process.env.PORT || 8787)
const openaiApiKey = process.env.OPENAI_API_KEY

app.use(express.json({ limit: '1mb' }))

if (!openaiApiKey) {
  console.warn('OPENAI_API_KEY no esta configurada. La narracion IA no funcionara hasta definirla.')
}

const client = openaiApiKey ? new OpenAI({ apiKey: openaiApiKey }) : null

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    ttsReady: Boolean(client),
  })
})

app.post('/api/tts-lines', async (req, res) => {
  if (!client) {
    res.status(503).json({
      error: 'OPENAI_API_KEY no esta configurada en el backend local.',
    })
    return
  }

  const lines = Array.isArray(req.body?.lines)
    ? req.body.lines.map((line) => String(line).trim()).filter(Boolean)
    : []
  const voice = typeof req.body?.voice === 'string' && req.body.voice.trim()
    ? req.body.voice.trim()
    : 'sage'
  const model = typeof req.body?.model === 'string' && req.body.model.trim()
    ? req.body.model.trim()
    : 'gpt-4o-mini-tts'
  const prompt = typeof req.body?.prompt === 'string' && req.body.prompt.trim()
    ? req.body.prompt.trim()
    : 'Habla en espanol neutro para TikTok, tono natural, claro y emocionalmente sobrio. Manten buen ritmo, diccion limpia y energia sutilmente inspiradora.'

  if (!lines.length) {
    res.status(400).json({
      error: 'Debes enviar al menos una frase.',
    })
    return
  }

  try {
    const clips = []

    for (const line of lines) {
      const response = await client.audio.speech.create({
        model,
        voice,
        response_format: 'wav',
        input: line,
        instructions: prompt,
      })

      const arrayBuffer = await response.arrayBuffer()
      clips.push({
        text: line,
        mimeType: 'audio/wav',
        base64Audio: Buffer.from(arrayBuffer).toString('base64'),
      })
    }

    res.json({
      clips,
      voice,
      model,
      prompt,
    })
  } catch (error) {
    res.status(500).json({
      error: error?.message || 'No se pudo generar la narracion.',
    })
  }
})

app.listen(port, () => {
  console.log(`API local lista en http://127.0.0.1:${port}`)
})
