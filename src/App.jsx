import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrayBufferTarget, Muxer } from 'webm-muxer'

const defaultLines = [
  'Cada botella de plástico que compras, dura minutos.',
  'Pero su basura se queda años.',
  'Ya no necesitamos más plástico para tomar agua.',
  'Necesitamos una mejor idea.',
  'Agua natural 2.0.',
  'Una botella de vidrio, bonita, fría y reutilizable.',
  'La usas. La devuelves. La vuelven a limpiar.',
  'Y vuelve a vivir una vez más.',
  'Así nace una economía que ayuda a todos.',
  'Gana quien la transporta.',
  'Gana quien la limpia.',
  'Gana quien la vende.',
  'Y gana el mundo, porque hay menos basura en la calle.',
  'Tomar agua también puede ser una forma de limpiar el planeta.',
  'Este puede ser el inicio del fin de la botella de plástico.',
]

const defaultCoverTitle = 'El inicio del fin de la botella de plástico'
const MIN_TYPING_DURATION_MS = 520
const HOLD_AFTER_TYPING_MS = 180
const OUTRO_START_AFTER_MS = 1500
const NEXT_SCENE_AFTER_MS = 2050
const END_TITLE_HOLD_MS = 2200
const START_TITLE_HOLD_MS = 1800
const EXPORT_FPS = 30
const STORAGE_KEY = 'tiktok-text-video-maker:v2'
const LOGO_COOKIE_KEY = 'tiktok_text_video_logo_urls'
const DEFAULT_AUDIO_URL = '/audio/default-background.wav'
const AUDIO_SAMPLE_RATE = 48_000
const AUDIO_BITRATE = 128_000
const DEFAULT_TTS_VOICE = 'sage'
const DEFAULT_TTS_MODEL = 'gpt-4o-mini-tts'
const DEFAULT_TTS_PROMPT =
  'Habla en espanol neutro para TikTok, tono natural, claro y emocionalmente sobrio. Manten buen ritmo, diccion limpia y energia sutilmente inspiradora.'
const defaultLogoUrl =
  'https://assets.cdn.filesafe.space/oJZ21k8uxJN71kkkhwF9/media/699deeca590acb2c15174445.svg'
const superLeadsLogoUrl =
  'https://assets.cdn.filesafe.space/E6Gh1sE1RnPtadmL7wmG/media/69cde95a69eb1fa3e7917e1d.svg'
const presetLogoOptions = [
  {
    label: 'Ricardo Lopez Reyero',
    url: defaultLogoUrl,
  },
  {
    label: 'SuperLeads',
    url: superLeadsLogoUrl,
  },
]

const formatOptions = [
  {
    id: 'vertical',
    label: 'Vertical',
    dimensions: '1080 x 1920',
    aspectRatio: '9 / 16',
    frameClassName: 'format-vertical',
    width: 1080,
    height: 1920,
  },
  {
    id: 'horizontal',
    label: 'Horizontal',
    dimensions: '1920 x 1080',
    aspectRatio: '16 / 9',
    frameClassName: 'format-horizontal',
    width: 1920,
    height: 1080,
  },
  {
    id: 'square',
    label: 'Cuadrado',
    dimensions: '1080 x 1080',
    aspectRatio: '1 / 1',
    frameClassName: 'format-square',
    width: 1080,
    height: 1080,
  },
]

const audioOptions = [
  {
    id: 'default',
    label: 'Original',
    description: 'Pista instrumental base',
  },
  {
    id: 'variation-beta',
    label: 'Variacion similar beta',
    description: 'Version inspirada en la pista base',
  },
]

const narrationOptions = [
  {
    id: 'openai-sync',
    label: 'Voz IA sincronizada',
    description: 'Genera voz con OpenAI y sincroniza cada frase',
  },
  {
    id: 'record-sync',
    label: 'Grabar y mezclar voz',
    description: 'Reproduce, graba tu voz y luego la mezcla',
  },
  {
    id: 'none',
    label: 'Sin voz',
    description: 'Solo musica de fondo',
  },
]

const textToLines = (value) =>
  value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)

const sanitizeFileName = (value) =>
  value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, '')
    .trim()
    .replace(/\s+/g, ' ') || 'Portada'

const formatFileTimestamp = (date = new Date()) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')

  return `${year}_${month}_${day}_${hours}_${minutes}`
}

const buildExportBaseName = (title, format) =>
  sanitizeFileName(`${title} ${format.dimensions} ${formatFileTimestamp()}`)

const parseLogoUrls = (value) =>
  value
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean)

const mergeUniqueLogoUrls = (items) => Array.from(new Set(items.filter(Boolean)))

const getCookieValue = (name) => {
  if (typeof document === 'undefined') {
    return null
  }

  const prefix = `${name}=`
  const entry = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(prefix))

  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null
}

const setCookieValue = (name, value) => {
  if (typeof document === 'undefined') {
    return
  }

  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${60 * 60 * 24 * 365}`
}

const getStoredLogoUrls = () => {
  const raw = getCookieValue(LOGO_COOKIE_KEY)

  if (!raw) {
    return presetLogoOptions.map((option) => option.url)
  }

  const parsed = parseLogoUrls(raw)
  return parsed.length
    ? mergeUniqueLogoUrls([...parsed, ...presetLogoOptions.map((option) => option.url)])
    : presetLogoOptions.map((option) => option.url)
}

const getStoredProject = () => {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw)

    return {
      coverTitle:
        typeof parsed.coverTitle === 'string' && parsed.coverTitle.trim()
          ? parsed.coverTitle.trim()
          : defaultCoverTitle,
      lines: Array.isArray(parsed.lines)
        ? parsed.lines.map((line) => String(line).trim()).filter(Boolean)
        : defaultLines,
      selectedFormatId: formatOptions.some((option) => option.id === parsed.selectedFormatId)
        ? parsed.selectedFormatId
        : 'vertical',
      selectedAudioId: audioOptions.some((option) => option.id === parsed.selectedAudioId)
        ? parsed.selectedAudioId
        : 'default',
      narrationMode: narrationOptions.some((option) => option.id === parsed.narrationMode)
        ? parsed.narrationMode
        : 'openai-sync',
      selectedMicId:
        typeof parsed.selectedMicId === 'string' && parsed.selectedMicId.trim()
          ? parsed.selectedMicId.trim()
          : 'default',
      ttsPrompt:
        typeof parsed.ttsPrompt === 'string' && parsed.ttsPrompt.trim()
          ? parsed.ttsPrompt.trim()
          : DEFAULT_TTS_PROMPT,
    }
  } catch {
    return null
  }
}

const getTypingBaseDelay = (text) =>
  text.length < 28 ? 54 : text.length < 50 ? 44 : 36

const getLineTiming = (text) => {
  const baseDelay = getTypingBaseDelay(text)
  let elapsed = 0

  text.split('').forEach((character) => {
    elapsed += baseDelay

    if (character === ',') {
      elapsed += 110
    }

    if (character === '.' || character === ';' || character === ':') {
      elapsed += 170
    }
  })

  const typingDuration = Math.max(elapsed, MIN_TYPING_DURATION_MS)

  return {
    revealMoments: text.split('').map((_, index) => {
      let revealElapsed = 0

      text
        .slice(0, index + 1)
        .split('')
        .forEach((character) => {
          revealElapsed += baseDelay

          if (character === ',') {
            revealElapsed += 110
          }

          if (character === '.' || character === ';' || character === ':') {
            revealElapsed += 170
          }
        })

      return revealElapsed
    }),
    typingDuration,
    holdAt: typingDuration + HOLD_AFTER_TYPING_MS,
    outroAt: typingDuration + OUTRO_START_AFTER_MS,
    nextAt: typingDuration + NEXT_SCENE_AFTER_MS,
  }
}

const getNarrationTiming = (text, voiceDurationMs) => {
  const effectiveDuration = Math.max(voiceDurationMs, 900)
  const revealDuration = Math.max(effectiveDuration - 260, 420)
  const perCharacter = revealDuration / Math.max(text.length, 1)

  return {
    revealMoments: text.split('').map((_, index) => Math.round((index + 1) * perCharacter)),
    typingDuration: revealDuration,
    holdAt: Math.min(revealDuration + 120, Math.max(effectiveDuration - 180, revealDuration)),
    outroAt: Math.max(effectiveDuration - 150, revealDuration + 120),
    nextAt: effectiveDuration,
  }
}

const formatDuration = (durationMs) => {
  const totalTenths = Math.round(durationMs / 100)
  const minutes = Math.floor(totalTenths / 600)
  const seconds = Math.floor((totalTenths % 600) / 10)
  const tenths = totalTenths % 10

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`
}

const formatSavedTime = (timestamp) => {
  if (!timestamp) {
    return 'Listo'
  }

  return new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(timestamp)
}

const getPlaybackPlan = (lines, endingTitle, narrationDurationsMs = []) => {
  let startAt = 0
  const scenes = [
    {
      id: 'opening-title',
      type: 'opening-title',
      text: endingTitle,
      startAt: 0,
      endAt: START_TITLE_HOLD_MS,
    },
  ]

  startAt += START_TITLE_HOLD_MS

  const lineScenes = lines.map((text, index) => {
    const narrationDuration = narrationDurationsMs[index]
    const timing = narrationDuration
      ? getNarrationTiming(text, narrationDuration)
      : getLineTiming(text)
    const scene = {
      id: `line-${startAt}`,
      type: 'line',
      text,
      timing,
      startAt,
      endAt: startAt + timing.nextAt,
    }

    startAt += timing.nextAt
    return scene
  })

  scenes.push(...lineScenes)

  scenes.push({
    id: 'ending-title',
    type: 'ending-title',
    text: endingTitle,
    startAt,
    endAt: startAt + END_TITLE_HOLD_MS,
  })

  return {
    scenes,
    totalDurationMs: startAt + END_TITLE_HOLD_MS,
  }
}

const getSupportedWebMMimeType = () => {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]

  return candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) || 'video/webm'
}

const resolveAudioEncoderConfig = async () => {
  if (typeof AudioEncoder === 'undefined') {
    return null
  }

  const candidate = {
    codec: 'opus',
    sampleRate: AUDIO_SAMPLE_RATE,
    numberOfChannels: 2,
    bitrate: AUDIO_BITRATE,
  }

  try {
    const support = await AudioEncoder.isConfigSupported(candidate)
    return support.supported ? candidate : null
  } catch {
    return null
  }
}

const getVideoEncoderCandidates = (format) => {
  const bitrate = Math.round(Math.max(format.width * format.height * 2.4, 3_000_000))

  return [
    {
      encoderCodec: 'vp09.00.10.08',
      muxerCodec: 'V_VP9',
      width: format.width,
      height: format.height,
      bitrate,
      framerate: EXPORT_FPS,
      latencyMode: 'quality',
    },
    {
      encoderCodec: 'vp8',
      muxerCodec: 'V_VP8',
      width: format.width,
      height: format.height,
      bitrate: Math.round(bitrate * 0.82),
      framerate: EXPORT_FPS,
      latencyMode: 'quality',
    },
  ]
}

const resolveVideoEncoderConfig = async (format) => {
  if (typeof VideoEncoder === 'undefined') {
    return null
  }

  for (const candidate of getVideoEncoderCandidates(format)) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec: candidate.encoderCodec,
        width: candidate.width,
        height: candidate.height,
        bitrate: candidate.bitrate,
        framerate: candidate.framerate,
        latencyMode: candidate.latencyMode,
      })

      if (support.supported) {
        return candidate
      }
    } catch {
      continue
    }
  }

  return null
}

const getCurrentScene = (scenes, elapsedMs) =>
  scenes.find((scene) => elapsedMs < scene.endAt) || scenes[scenes.length - 1]

const getApproxPlaybackOffsetMs = ({
  playbackPlan,
  activeScene,
  lineIndex,
  phase,
  visibleText,
  currentLine,
}) => {
  if (activeScene === 'cover' || activeScene === 'opening-title') {
    return 0
  }

  if (activeScene === 'ending-title') {
    const endingScene = playbackPlan.scenes.find((scene) => scene.type === 'ending-title')
    return endingScene?.startAt ?? playbackPlan.totalDurationMs
  }

  const lineScenes = playbackPlan.scenes.filter((scene) => scene.type === 'line')
  const currentScene = lineScenes[lineIndex]

  if (!currentScene) {
    return 0
  }

  if (phase === 'done') {
    return playbackPlan.totalDurationMs
  }

  if (phase === 'typing') {
    const revealIndex = Math.max(visibleText.length - 1, 0)
    return currentScene.startAt + (currentScene.timing.revealMoments[revealIndex] ?? 0)
  }

  if (phase === 'holding') {
    return currentScene.startAt + currentScene.timing.holdAt
  }

  if (phase === 'outro') {
    return currentScene.startAt + currentScene.timing.outroAt
  }

  return currentScene.startAt
}

const ensureStereoAudioBuffer = (audioBuffer) => {
  const stereoBuffer = new AudioBuffer({
    length: audioBuffer.length,
    numberOfChannels: 2,
    sampleRate: audioBuffer.sampleRate,
  })
  const leftChannel = audioBuffer.getChannelData(0)
  const rightChannel =
    audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : audioBuffer.getChannelData(0)

  stereoBuffer.copyToChannel(leftChannel, 0)
  stereoBuffer.copyToChannel(rightChannel, 1)
  return stereoBuffer
}

const createAudioVariationSettings = () => ({
  playbackRate: 1.018,
  detune: -18,
  lowShelfGain: 2.2,
  highShelfGain: 1.8,
  compressorThreshold: -22,
  compressorRatio: 2.2,
  gain: 0.92,
})

const createRecordedVoiceMixSettings = () => ({
  backgroundGain: 0.09,
  inputGain: 1.28,
  outputGain: 1.72,
  highPassFrequency: 78,
  warmthFrequency: 165,
  warmthGain: 2.2,
  bodyFrequency: 235,
  bodyGain: 1.25,
  presenceFrequency: 2400,
  presenceGain: 2.6,
  airFrequency: 5200,
  airGain: 1.4,
  compressorThreshold: -26,
  compressorRatio: 3.6,
  compressorAttack: 0.003,
  compressorRelease: 0.18,
})

const createNarrationVoiceMixSettings = () => ({
  backgroundGain: 0.12,
  inputGain: 1.08,
  outputGain: 1.18,
  highPassFrequency: 88,
  bodyFrequency: 220,
  bodyGain: 0.9,
  presenceFrequency: 2600,
  presenceGain: 1.9,
  airFrequency: 5600,
  airGain: 1.15,
  compressorThreshold: -24,
  compressorRatio: 2.7,
  compressorAttack: 0.004,
  compressorRelease: 0.16,
})

const prepareAudioBufferForMode = async (sourceBuffer, modeId, durationMs) => {
  const durationSec = durationMs / 1000
  const frameLength = Math.max(1, Math.ceil(durationSec * AUDIO_SAMPLE_RATE))
  const offlineContext = new OfflineAudioContext(2, frameLength, AUDIO_SAMPLE_RATE)
  const source = offlineContext.createBufferSource()
  const workingBuffer =
    sourceBuffer.numberOfChannels === 2 ? sourceBuffer : ensureStereoAudioBuffer(sourceBuffer)

  source.buffer = workingBuffer

  let lastNode = source

  if (modeId === 'variation-beta') {
    const settings = createAudioVariationSettings()
    const lowShelf = offlineContext.createBiquadFilter()
    const highShelf = offlineContext.createBiquadFilter()
    const compressor = offlineContext.createDynamicsCompressor()
    const gain = offlineContext.createGain()

    source.playbackRate.value = settings.playbackRate
    source.detune.value = settings.detune

    lowShelf.type = 'lowshelf'
    lowShelf.frequency.value = 180
    lowShelf.gain.value = settings.lowShelfGain

    highShelf.type = 'highshelf'
    highShelf.frequency.value = 3400
    highShelf.gain.value = settings.highShelfGain

    compressor.threshold.value = settings.compressorThreshold
    compressor.ratio.value = settings.compressorRatio
    gain.gain.value = settings.gain

    lastNode.connect(lowShelf)
    lowShelf.connect(highShelf)
    highShelf.connect(compressor)
    compressor.connect(gain)
    lastNode = gain
  }

  lastNode.connect(offlineContext.destination)
  source.start(0)
  source.stop(durationSec)

  return offlineContext.startRendering()
}

const decodeBase64Audio = (base64Value) => {
  const binary = window.atob(base64Value)
  const bytes = new Uint8Array(binary.length)

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  return bytes.buffer
}

const createNarrationSignature = (lines, prompt) => JSON.stringify({ lines, prompt })

const formatLogTime = (timestamp) =>
  new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(timestamp)

const parseApiErrorMessage = async (response, fallbackMessage) => {
  try {
    const payload = await response.json()
    return payload?.error || fallbackMessage
  } catch {
    return fallbackMessage
  }
}

const fetchWithTimeout = async (url, options = {}, timeoutMs = 8000) => {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)

  try {
    return await window.fetch(url, {
      ...options,
      signal: controller.signal,
    })
  } finally {
    window.clearTimeout(timeoutId)
  }
}

const getSupportedRecordingMimeType = () => {
  if (typeof MediaRecorder === 'undefined') {
    return ''
  }

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ]

  return candidates.find((mimeType) => MediaRecorder.isTypeSupported(mimeType)) || ''
}

const audioBufferToAudioData = (audioBuffer, startFrame, numberOfFrames) => {
  const channelCount = audioBuffer.numberOfChannels
  const planar = new Float32Array(numberOfFrames * channelCount)

  for (let channel = 0; channel < channelCount; channel += 1) {
    const channelData = audioBuffer
      .getChannelData(channel)
      .subarray(startFrame, startFrame + numberOfFrames)

    planar.set(channelData, channel * numberOfFrames)
  }

  return new AudioData({
    format: 'f32-planar',
    sampleRate: audioBuffer.sampleRate,
    numberOfFrames,
    numberOfChannels: channelCount,
    timestamp: Math.round((startFrame / audioBuffer.sampleRate) * 1_000_000),
    data: planar,
  })
}

const getSceneTextAtTime = (scene, elapsedMs) => {
  if (!scene || scene.type === 'opening-title' || scene.type === 'ending-title') {
    const localTime = scene ? Math.max(elapsedMs - scene.startAt, 0) : 0

    return {
      text: scene?.text ?? '',
      opacity: 1,
      translateY: 0,
      scale: 1 + Math.sin(localTime / 430) * 0.006,
      showCaret: false,
      isCoverStyle: true,
    }
  }

  const localTime = Math.max(elapsedMs - scene.startAt, 0)
  const { text, timing } = scene
  const visibleCharacters = timing.revealMoments.filter((moment) => moment <= localTime).length
  const isTyping = localTime < timing.typingDuration
  const isOutro = localTime >= timing.outroAt
  const outroProgress = isOutro
    ? Math.min((localTime - timing.outroAt) / (timing.nextAt - timing.outroAt), 1)
    : 0
  const entryProgress = Math.min(localTime / 260, 1)

  return {
    text: isTyping ? text.slice(0, visibleCharacters) : text,
    opacity: 1 - outroProgress,
    translateY: 16 * (1 - entryProgress) - 28 * outroProgress,
    scale: 1.02 - entryProgress * 0.02 + outroProgress * 0.015,
    showCaret: isTyping,
    isCoverStyle: false,
  }
}

const breakLongWord = (ctx, word, maxWidth) => {
  const segments = []
  let current = ''

  word.split('').forEach((character) => {
    const next = current + character

    if (current && ctx.measureText(next).width > maxWidth) {
      segments.push(current)
      current = character
      return
    }

    current = next
  })

  if (current) {
    segments.push(current)
  }

  return segments
}

const wrapText = (ctx, text, maxWidth) => {
  const words = text.split(/\s+/).filter(Boolean)

  if (!words.length) {
    return ['']
  }

  const lines = []
  let currentLine = ''

  words.forEach((word) => {
    const candidate = currentLine ? `${currentLine} ${word}` : word

    if (ctx.measureText(candidate).width <= maxWidth) {
      currentLine = candidate
      return
    }

    if (currentLine) {
      lines.push(currentLine)
      currentLine = ''
    }

    if (ctx.measureText(word).width <= maxWidth) {
      currentLine = word
      return
    }

    const wordParts = breakLongWord(ctx, word, maxWidth)
    const lastIndex = wordParts.length - 1

    wordParts.forEach((part, index) => {
      if (index === lastIndex) {
        currentLine = part
        return
      }

      lines.push(part)
    })
  })

  if (currentLine) {
    lines.push(currentLine)
  }

  return lines
}

const hasOrphanShortLine = (lines) => {
  if (lines.length < 3) {
    return false
  }

  const shortWords = new Set(['a', 'al', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'o', 'u', 'un', 'una', 'y'])

  return lines.some((line, index) => {
    if (index === 0) {
      return false
    }

    const normalized = line.trim().toLowerCase()
    const words = normalized.split(/\s+/).filter(Boolean)

    return words.length === 1 && shortWords.has(words[0])
  })
}

const rebalanceShortLines = (ctx, lines, maxWidth) => {
  const shortWords = new Set(['a', 'al', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'o', 'u', 'un', 'una', 'y'])
  const nextLines = [...lines]

  for (let index = 1; index < nextLines.length; index += 1) {
    const current = nextLines[index]?.trim()

    if (!current) {
      continue
    }

    const words = current.split(/\s+/).filter(Boolean)

    if (words.length !== 1 || !shortWords.has(words[0].toLowerCase())) {
      continue
    }

    const previous = nextLines[index - 1]?.trim() || ''
    const following = nextLines[index + 1]?.trim() || ''

    if (following) {
      const mergedWithNext = `${current} ${following}`.trim()

      if (ctx.measureText(mergedWithNext).width <= maxWidth) {
        nextLines[index] = mergedWithNext
        nextLines.splice(index + 1, 1)
        continue
      }
    }

    if (previous) {
      const mergedWithPrevious = `${previous} ${current}`.trim()

      if (ctx.measureText(mergedWithPrevious).width <= maxWidth) {
        nextLines[index - 1] = mergedWithPrevious
        nextLines.splice(index, 1)
      }
    }
  }

  return nextLines
}

const fitTextLayout = (ctx, text, formatId, isCoverStyle, width, height) => {
  const widthRatioByFormat = {
    vertical: isCoverStyle ? 0.9 : 0.82,
    horizontal: 0.7,
    square: 0.76,
  }
  const maxWidth = width * (widthRatioByFormat[formatId] || 0.76)
  const maxHeight = height * (isCoverStyle ? 0.52 : 0.64)
  const maxSizeByFormat = {
    vertical: isCoverStyle ? 132 : 132,
    horizontal: isCoverStyle ? 132 : 124,
    square: isCoverStyle ? 140 : 128,
  }
  const minSizeByFormat = {
    vertical: isCoverStyle ? 42 : 58,
    horizontal: 56,
    square: 58,
  }
  const maxSize = maxSizeByFormat[formatId] || 140
  const minSize = minSizeByFormat[formatId] || 56

  for (let fontSize = maxSize; fontSize >= minSize; fontSize -= 2) {
    const lineHeight = fontSize * (text.length > 44 ? 1.04 : 0.98)
    ctx.font = `700 ${fontSize}px "Space Grotesk", sans-serif`
    const hasOverflowingWord = text
      .split(/\s+/)
      .filter(Boolean)
      .some((word) => ctx.measureText(word).width > maxWidth)

    if (hasOverflowingWord) {
      continue
    }

    const lines = rebalanceShortLines(ctx, wrapText(ctx, text, maxWidth), maxWidth)
    const tallest = lines.length * lineHeight
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width))

    if (hasOrphanShortLine(lines)) {
      continue
    }

    if (widest <= maxWidth && tallest <= maxHeight) {
      return {
        lines,
        fontSize,
        lineHeight,
      }
    }
  }

  const fallbackSize = minSize
  ctx.font = `700 ${fallbackSize}px "Space Grotesk", sans-serif`
  const fallbackLines = rebalanceShortLines(ctx, wrapText(ctx, text, maxWidth), maxWidth)

  return {
    lines: fallbackLines,
    fontSize: fallbackSize,
    lineHeight: fallbackSize * 1.05,
  }
}

const drawBackground = (ctx, width, height) => {
  ctx.fillStyle = '#040404'
  ctx.fillRect(0, 0, width, height)

  const topGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.16,
    0,
    width * 0.5,
    height * 0.16,
    Math.max(width, height) * 0.42,
  )
  topGlow.addColorStop(0, 'rgba(255,255,255,0.05)')
  topGlow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = topGlow
  ctx.fillRect(0, 0, width, height)

  const centerGlow = ctx.createRadialGradient(
    width / 2,
    height / 2,
    0,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.35,
  )
  centerGlow.addColorStop(0, 'rgba(255,255,255,0.075)')
  centerGlow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = centerGlow
  ctx.fillRect(0, 0, width, height)

  const bottomGlow = ctx.createRadialGradient(
    width / 2,
    height * 0.9,
    0,
    width / 2,
    height * 0.9,
    Math.max(width, height) * 0.22,
  )
  bottomGlow.addColorStop(0, 'rgba(109,164,255,0.05)')
  bottomGlow.addColorStop(1, 'rgba(109,164,255,0)')
  ctx.fillStyle = bottomGlow
  ctx.fillRect(0, 0, width, height)

  const sideGlow = ctx.createLinearGradient(0, 0, width, 0)
  sideGlow.addColorStop(0, 'rgba(255,255,255,0.015)')
  sideGlow.addColorStop(0.5, 'rgba(255,255,255,0)')
  sideGlow.addColorStop(1, 'rgba(255,255,255,0.015)')
  ctx.fillStyle = sideGlow
  ctx.fillRect(0, 0, width, height)

  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.15,
    width / 2,
    height / 2,
    Math.max(width, height) * 0.62,
  )
  vignette.addColorStop(0, 'rgba(0,0,0,0)')
  vignette.addColorStop(1, 'rgba(0,0,0,0.42)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
}

const drawTextFrame = (ctx, format, sceneState, layoutCache) => {
  const { width, height, id } = format
  drawBackground(ctx, width, height)

  const cacheKey = `${id}-${sceneState.isCoverStyle ? 'cover' : 'line'}-${sceneState.text}`
  let layout = layoutCache.get(cacheKey)

  if (!layout) {
    layout = fitTextLayout(ctx, sceneState.text || ' ', id, sceneState.isCoverStyle, width, height)
    layoutCache.set(cacheKey, layout)
  }

  const hasLogo = Boolean(sceneState.logoImage && sceneState.isCoverStyle)
  const logoHeight = hasLogo ? Math.max(height * 0.075, 102) : 0
  const logoWidth = hasLogo
    ? (sceneState.logoImage.width / Math.max(sceneState.logoImage.height, 1)) * logoHeight
    : 0

  if (hasLogo) {
    const logoY = height * 0.09

    ctx.save()
    ctx.globalAlpha = 0.95
    ctx.drawImage(sceneState.logoImage, width / 2 - logoWidth / 2, logoY, logoWidth, logoHeight)
    ctx.restore()
  }

  ctx.save()
  ctx.globalAlpha = Math.max(sceneState.opacity, 0)
  ctx.translate(width / 2, height / 2 + sceneState.translateY + (hasLogo ? height * 0.11 : 0))
  ctx.scale(sceneState.scale, sceneState.scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#f5f7fb'
  ctx.font = `700 ${layout.fontSize}px "Space Grotesk", sans-serif`
  ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
  ctx.shadowBlur = layout.fontSize * 0.2
  ctx.shadowOffsetY = layout.fontSize * 0.08

  const totalHeight = (layout.lines.length - 1) * layout.lineHeight
  layout.lines.forEach((line, index) => {
    const y = index * layout.lineHeight - totalHeight / 2
    ctx.fillText(line, 0, y)
  })

  if (sceneState.showCaret && layout.lines.length) {
    const lastLine = layout.lines[layout.lines.length - 1]
    const caretWidth = Math.max(10, layout.fontSize * 0.08)
    const caretHeight = layout.fontSize * 0.9
    const lastLineWidth = ctx.measureText(lastLine).width
    const lastLineY = (layout.lines.length - 1) * layout.lineHeight - totalHeight / 2
    const caretX = lastLineWidth / 2 + caretWidth * 1.8
    const caretY = lastLineY - caretHeight / 2 + layout.fontSize * 0.06

    ctx.fillRect(caretX, caretY, caretWidth, caretHeight)
  }

  ctx.restore()
}

const EditIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25Z" />
    <path d="M14.06 4.94 16.31 2.7a1.5 1.5 0 0 1 2.12 0l2.87 2.87a1.5 1.5 0 0 1 0 2.12l-2.25 2.25-5-5Z" />
  </svg>
)

function App() {
  const storedProjectRef = useRef(getStoredProject())
  const storedProject = storedProjectRef.current
  const storedLogoUrlsRef = useRef(getStoredLogoUrls())
  const storedLogoUrls = storedLogoUrlsRef.current
  const [lines, setLines] = useState(storedProject?.lines ?? defaultLines)
  const [coverTitle, setCoverTitle] = useState(storedProject?.coverTitle ?? defaultCoverTitle)
  const [editorValue, setEditorValue] = useState((storedProject?.lines ?? defaultLines).join('\n'))
  const [editorCoverTitle, setEditorCoverTitle] = useState(storedProject?.coverTitle ?? defaultCoverTitle)
  const [ttsPrompt, setTtsPrompt] = useState(storedProject?.ttsPrompt ?? DEFAULT_TTS_PROMPT)
  const [editorTtsPrompt, setEditorTtsPrompt] = useState(storedProject?.ttsPrompt ?? DEFAULT_TTS_PROMPT)
  const [logoUrls, setLogoUrls] = useState(storedLogoUrls)
  const [editorLogoValue, setEditorLogoValue] = useState(storedLogoUrls.join('\n'))
  const [editorSelectedLogoUrl, setEditorSelectedLogoUrl] = useState(storedLogoUrls[0] ?? defaultLogoUrl)
  const [editorCustomLogoUrl, setEditorCustomLogoUrl] = useState('')
  const [activeLogoSrc, setActiveLogoSrc] = useState(storedLogoUrls[0] ?? '')
  const [selectedFormatId, setSelectedFormatId] = useState(storedProject?.selectedFormatId ?? 'vertical')
  const [selectedAudioId, setSelectedAudioId] = useState(storedProject?.selectedAudioId ?? 'default')
  const [narrationMode, setNarrationMode] = useState(storedProject?.narrationMode ?? 'openai-sync')
  const [selectedMicId, setSelectedMicId] = useState(storedProject?.selectedMicId ?? 'default')
  const [microphoneDevices, setMicrophoneDevices] = useState([])
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [exportProgress, setExportProgress] = useState(0)
  const [exportStatusMessage, setExportStatusMessage] = useState('')
  const [narrationStatusMessage, setNarrationStatusMessage] = useState('')
  const [isPreparingNarration, setIsPreparingNarration] = useState(false)
  const [narrationDurationsMs, setNarrationDurationsMs] = useState([])
  const [isRecordingNarration, setIsRecordingNarration] = useState(false)
  const [recordedNarrationDurationMs, setRecordedNarrationDurationMs] = useState(0)
  const [lastSavedAt, setLastSavedAt] = useState(() => Date.now())
  const [activeScene, setActiveScene] = useState('cover')
  const [lineIndex, setLineIndex] = useState(0)
  const [visibleText, setVisibleText] = useState('')
  const [phase, setPhase] = useState('idle')
  const [cycle, setCycle] = useState(0)
  const [debugLogs, setDebugLogs] = useState([])
  const [isLogPanelOpen, setIsLogPanelOpen] = useState(false)
  const [micWaveform, setMicWaveform] = useState(() => Array.from({ length: 20 }, () => 0.12))
  const [previewLayout, setPreviewLayout] = useState({
    lines: [''],
    fontSize: 0,
    lineHeight: 0,
  })

  const timersRef = useRef([])
  const frameRef = useRef(null)
  const previewTextRef = useRef(null)
  const logoImageRef = useRef(null)
  const logoObjectUrlRef = useRef('')
  const previewAudioContextRef = useRef(null)
  const previewAudioSourceRef = useRef(null)
  const preparedAudioBuffersRef = useRef(new Map())
  const baseAudioBufferRef = useRef(null)
  const narrationCacheRef = useRef(new Map())
  const narrationClipBuffersRef = useRef([])
  const recordedNarrationBufferRef = useRef(null)
  const recordingMediaRecorderRef = useRef(null)
  const recordingStreamRef = useRef(null)
  const recordingChunksRef = useRef([])
  const recordingStartedAtRef = useRef(0)
  const recordingMethodRef = useRef('')
  const recordingProcessorRef = useRef(null)
  const recordingSourceNodeRef = useRef(null)
  const recordingMonitorGainRef = useRef(null)
  const recordingAnalyserRef = useRef(null)
  const recordingAnalyserDataRef = useRef(null)
  const recordingAnimationFrameRef = useRef(0)
  const recordingVisualGainRef = useRef(null)
  const recordingPcmChunksRef = useRef([])
  const recordingSampleRateRef = useRef(AUDIO_SAMPLE_RATE)
  const previousIsPlayingRef = useRef(false)
  const previousSelectedAudioIdRef = useRef(selectedAudioId)

  const currentLine = lines[lineIndex] ?? ''
  const activeLogoUrl = logoUrls[0] ?? ''
  const selectedFormat =
    formatOptions.find((option) => option.id === selectedFormatId) ?? formatOptions[0]
  const playbackPlan = useMemo(
    () => getPlaybackPlan(lines, coverTitle.trim() || defaultCoverTitle, narrationMode === 'openai-sync' ? narrationDurationsMs : []),
    [coverTitle, lines, narrationDurationsMs, narrationMode],
  )
  const selectedAudioOption =
    audioOptions.find((option) => option.id === selectedAudioId) ?? audioOptions[0]
  const selectedNarrationOption =
    narrationOptions.find((option) => option.id === narrationMode) ?? narrationOptions[0]
  const totalWords = useMemo(
    () => textToLines([coverTitle, ...lines].join('\n')).join(' ').split(/\s+/).filter(Boolean).length,
    [coverTitle, lines],
  )
  const estimatedDurationMs = playbackPlan.totalDurationMs
  const activeMicrophoneLabel =
    microphoneDevices.find((device) => device.deviceId === selectedMicId)?.label ||
    'Microfono predeterminado'
  const editorLogoOptions = useMemo(
    () =>
      mergeUniqueLogoUrls([
        ...presetLogoOptions.map((option) => option.url),
        ...parseLogoUrls(editorLogoValue),
        editorCustomLogoUrl.trim(),
      ]),
    [editorCustomLogoUrl, editorLogoValue],
  )

  const appendLog = (level, title, detail = '') => {
    setDebugLogs((current) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        level,
        title,
        detail,
        createdAt: Date.now(),
      },
      ...current,
    ].slice(0, 12))
  }

  const clearLogs = () => {
    setDebugLogs([])
  }

  const refreshMicrophoneDevices = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return
    }

    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const microphones = devices
        .filter((device) => device.kind === 'audioinput')
        .map((device, index) => ({
          deviceId: device.deviceId,
          label: device.label || `Microfono ${index + 1}`,
        }))

      setMicrophoneDevices(microphones)

      if (selectedMicId !== 'default' && !microphones.some((device) => device.deviceId === selectedMicId)) {
        setSelectedMicId('default')
      }
    } catch (error) {
      appendLog(
        'warning',
        'No se pudieron listar microfonos',
        error instanceof Error ? error.message : 'Error desconocido.',
      )
    }
  }

  const clearTimers = () => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer))
    timersRef.current = []
  }

  const stopPreviewAudio = () => {
    if (previewAudioSourceRef.current) {
      try {
        previewAudioSourceRef.current.stop()
      } catch {
        // no-op
      }
      previewAudioSourceRef.current.disconnect()
      previewAudioSourceRef.current = null
    }
  }

  const stopMicMonitoring = () => {
    if (recordingAnimationFrameRef.current) {
      window.cancelAnimationFrame(recordingAnimationFrameRef.current)
      recordingAnimationFrameRef.current = 0
    }

    if (recordingVisualGainRef.current) {
      try {
        recordingVisualGainRef.current.disconnect()
      } catch {
        // no-op
      }
      recordingVisualGainRef.current = null
    }

    if (recordingAnalyserRef.current) {
      try {
        recordingAnalyserRef.current.disconnect()
      } catch {
        // no-op
      }
      recordingAnalyserRef.current = null
    }

    recordingAnalyserDataRef.current = null
    setMicWaveform(Array.from({ length: 20 }, () => 0.12))
  }

  const startMicMonitoring = (audioContext, sourceNode) => {
    stopMicMonitoring()

    const analyser = audioContext.createAnalyser()
    const visualGain = audioContext.createGain()
    analyser.fftSize = 1024
    analyser.smoothingTimeConstant = 0.82
    visualGain.gain.value = 0

    sourceNode.connect(analyser)
    analyser.connect(visualGain)
    visualGain.connect(audioContext.destination)

    const data = new Uint8Array(analyser.frequencyBinCount)
    recordingAnalyserRef.current = analyser
    recordingAnalyserDataRef.current = data
    recordingVisualGainRef.current = visualGain

    const updateWaveform = () => {
      if (!recordingAnalyserRef.current || !recordingAnalyserDataRef.current) {
        return
      }

      recordingAnalyserRef.current.getByteFrequencyData(recordingAnalyserDataRef.current)
      const sliceSize = Math.max(1, Math.floor(recordingAnalyserDataRef.current.length / 20))
      const nextWaveform = Array.from({ length: 20 }, (_, index) => {
        const start = index * sliceSize
        const end = Math.min(start + sliceSize, recordingAnalyserDataRef.current.length)
        let sum = 0

        for (let cursor = start; cursor < end; cursor += 1) {
          sum += recordingAnalyserDataRef.current[cursor]
        }

        const average = sum / Math.max(end - start, 1)
        return Math.max(0.12, average / 255)
      })

      setMicWaveform(nextWaveform)
      recordingAnimationFrameRef.current = window.requestAnimationFrame(updateWaveform)
    }

    updateWaveform()
  }

  const cleanupRecordingResources = () => {
    stopMicMonitoring()

    if (recordingProcessorRef.current) {
      try {
        recordingProcessorRef.current.disconnect()
      } catch {
        // no-op
      }
      recordingProcessorRef.current.onaudioprocess = null
      recordingProcessorRef.current = null
    }

    if (recordingSourceNodeRef.current) {
      try {
        recordingSourceNodeRef.current.disconnect()
      } catch {
        // no-op
      }
      recordingSourceNodeRef.current = null
    }

    if (recordingMonitorGainRef.current) {
      try {
        recordingMonitorGainRef.current.disconnect()
      } catch {
        // no-op
      }
      recordingMonitorGainRef.current = null
    }

    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((track) => track.stop())
      recordingStreamRef.current = null
    }

    recordingMediaRecorderRef.current = null
    recordingChunksRef.current = []
    recordingPcmChunksRef.current = []
    recordingMethodRef.current = ''
  }

  const finalizePcmNarrationRecording = async () => {
    try {
      const audioContext = await ensureAudioContext()

      if (!audioContext) {
        throw new Error('No se pudo inicializar el contexto para procesar la toma.')
      }

      const chunks = recordingPcmChunksRef.current
      const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0)

      if (!totalLength) {
        throw new Error('No se capturo audio util desde el microfono.')
      }

      const processedBuffer = audioContext.createBuffer(2, totalLength, recordingSampleRateRef.current)
      const left = processedBuffer.getChannelData(0)
      const right = processedBuffer.getChannelData(1)
      let offset = 0

      chunks.forEach((chunk) => {
        left.set(chunk, offset)
        right.set(chunk, offset)
        offset += chunk.length
      })

      recordedNarrationBufferRef.current = processedBuffer
      setRecordedNarrationDurationMs(Math.round(processedBuffer.duration * 1000))
      preparedAudioBuffersRef.current.clear()
      setNarrationStatusMessage('Narracion grabada y lista para mezclar.')
      appendLog(
        'success',
        'Grabacion de voz lista',
        `Metodo PCM, ${processedBuffer.duration.toFixed(2)} s.`,
      )
    } catch (error) {
      recordedNarrationBufferRef.current = null
      setRecordedNarrationDurationMs(0)
      setNarrationStatusMessage(
        error instanceof Error ? error.message : 'No se pudo procesar la grabacion del microfono.',
      )
      appendLog(
        'error',
        'Fallo al procesar la toma de voz',
        error instanceof Error ? error.message : 'Error desconocido.',
      )
    } finally {
      cleanupRecordingResources()
      setIsRecordingNarration(false)
    }
  }

  const stopNarrationRecording = async () => {
    if (recordingMethodRef.current === 'pcm') {
      await finalizePcmNarrationRecording()
      return
    }

    const mediaRecorder = recordingMediaRecorderRef.current

    if (!mediaRecorder) {
      return
    }

    await new Promise((resolve) => {
      const handleStop = () => {
        mediaRecorder.removeEventListener('stop', handleStop)
        resolve()
      }

      mediaRecorder.addEventListener('stop', handleStop)

      if (mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop()
      } else {
        resolve()
      }
    })
  }

  const ensureAudioContext = async () => {
    if (typeof window === 'undefined') {
      return null
    }

    if (!previewAudioContextRef.current) {
      previewAudioContextRef.current = new window.AudioContext()
      appendLog(
        'info',
        'Contexto de audio listo',
        `Sample rate ${previewAudioContextRef.current.sampleRate} Hz.`,
      )
    }

    if (previewAudioContextRef.current.state === 'suspended') {
      await previewAudioContextRef.current.resume()
    }

    return previewAudioContextRef.current
  }

  const getPreparedAudioBuffer = async (modeId, durationMs) => {
    const narrationSignature = narrationMode === 'openai-sync'
      ? narrationDurationsMs.join(',')
      : narrationMode === 'record-sync'
        ? String(recordedNarrationDurationMs)
        : 'no-narration'
    const cacheKey = `${modeId}:${durationMs}:${narrationMode}:${narrationSignature}`

    if (preparedAudioBuffersRef.current.has(cacheKey)) {
      appendLog('info', 'Mezcla reutilizada', 'Se uso audio cacheado para esta reproduccion.')
      return preparedAudioBuffersRef.current.get(cacheKey)
    }

    const audioContext = await ensureAudioContext()

    if (!audioContext) {
      throw new Error('No se pudo inicializar el audio del navegador.')
    }

    if (!baseAudioBufferRef.current) {
      const response = await window.fetch(DEFAULT_AUDIO_URL)
      const arrayBuffer = await response.arrayBuffer()
      baseAudioBufferRef.current = await audioContext.decodeAudioData(arrayBuffer.slice(0))
      appendLog('info', 'Musica base cargada', DEFAULT_AUDIO_URL)
    }

    const preparedBuffer = await prepareAudioBufferForMode(
      baseAudioBufferRef.current,
      modeId,
      durationMs,
    )
    let finalBuffer = preparedBuffer

    if (narrationMode === 'openai-sync' && narrationClipBuffersRef.current.length) {
      const narrationMixSettings = createNarrationVoiceMixSettings()
      const offlineContext = new OfflineAudioContext(
        2,
        Math.max(1, Math.ceil((durationMs / 1000) * AUDIO_SAMPLE_RATE)),
        AUDIO_SAMPLE_RATE,
      )
      const backgroundSource = offlineContext.createBufferSource()
      const backgroundGain = offlineContext.createGain()
      const lineScenes = playbackPlan.scenes.filter((scene) => scene.type === 'line')

      backgroundSource.buffer = preparedBuffer
      backgroundGain.gain.value = narrationMixSettings.backgroundGain
      backgroundSource.connect(backgroundGain)
      backgroundGain.connect(offlineContext.destination)
      backgroundSource.start(0)
      backgroundSource.stop(durationMs / 1000)

      narrationClipBuffersRef.current.forEach((clipBuffer, index) => {
        const scene = lineScenes[index]

        if (!scene || !clipBuffer) {
          return
        }

        const source = offlineContext.createBufferSource()
        const inputGain = offlineContext.createGain()
        const highPass = offlineContext.createBiquadFilter()
        const body = offlineContext.createBiquadFilter()
        const presence = offlineContext.createBiquadFilter()
        const air = offlineContext.createBiquadFilter()
        const compressor = offlineContext.createDynamicsCompressor()
        const gain = offlineContext.createGain()

        source.buffer = clipBuffer
        inputGain.gain.value = narrationMixSettings.inputGain

        highPass.type = 'highpass'
        highPass.frequency.value = narrationMixSettings.highPassFrequency

        body.type = 'peaking'
        body.frequency.value = narrationMixSettings.bodyFrequency
        body.Q.value = 0.9
        body.gain.value = narrationMixSettings.bodyGain

        presence.type = 'peaking'
        presence.frequency.value = narrationMixSettings.presenceFrequency
        presence.Q.value = 1.05
        presence.gain.value = narrationMixSettings.presenceGain

        air.type = 'highshelf'
        air.frequency.value = narrationMixSettings.airFrequency
        air.gain.value = narrationMixSettings.airGain

        compressor.threshold.value = narrationMixSettings.compressorThreshold
        compressor.ratio.value = narrationMixSettings.compressorRatio
        compressor.attack.value = narrationMixSettings.compressorAttack
        compressor.release.value = narrationMixSettings.compressorRelease

        gain.gain.value = narrationMixSettings.outputGain

        source.connect(inputGain)
        inputGain.connect(highPass)
        highPass.connect(body)
        body.connect(presence)
        presence.connect(air)
        air.connect(compressor)
        compressor.connect(gain)
        gain.connect(offlineContext.destination)
        source.start(scene.startAt / 1000)
      })

      finalBuffer = await offlineContext.startRendering()
    }

    if (narrationMode === 'record-sync' && recordedNarrationBufferRef.current) {
      const voiceMixSettings = createRecordedVoiceMixSettings()
      const offlineContext = new OfflineAudioContext(
        2,
        Math.max(1, Math.ceil((durationMs / 1000) * AUDIO_SAMPLE_RATE)),
        AUDIO_SAMPLE_RATE,
      )
      const backgroundSource = offlineContext.createBufferSource()
      const backgroundGain = offlineContext.createGain()
      const narrationSource = offlineContext.createBufferSource()
      const narrationInputGain = offlineContext.createGain()
      const narrationHighPass = offlineContext.createBiquadFilter()
      const narrationWarmth = offlineContext.createBiquadFilter()
      const narrationBody = offlineContext.createBiquadFilter()
      const narrationPresence = offlineContext.createBiquadFilter()
      const narrationAir = offlineContext.createBiquadFilter()
      const narrationCompressor = offlineContext.createDynamicsCompressor()
      const narrationGain = offlineContext.createGain()

      backgroundSource.buffer = preparedBuffer
      backgroundGain.gain.value = voiceMixSettings.backgroundGain
      backgroundSource.connect(backgroundGain)
      backgroundGain.connect(offlineContext.destination)
      backgroundSource.start(0)
      backgroundSource.stop(durationMs / 1000)

      narrationSource.buffer = recordedNarrationBufferRef.current
      narrationInputGain.gain.value = voiceMixSettings.inputGain

      narrationHighPass.type = 'highpass'
      narrationHighPass.frequency.value = voiceMixSettings.highPassFrequency

      narrationWarmth.type = 'lowshelf'
      narrationWarmth.frequency.value = voiceMixSettings.warmthFrequency
      narrationWarmth.gain.value = voiceMixSettings.warmthGain

      narrationBody.type = 'peaking'
      narrationBody.frequency.value = voiceMixSettings.bodyFrequency
      narrationBody.Q.value = 0.95
      narrationBody.gain.value = voiceMixSettings.bodyGain

      narrationPresence.type = 'peaking'
      narrationPresence.frequency.value = voiceMixSettings.presenceFrequency
      narrationPresence.Q.value = 1.1
      narrationPresence.gain.value = voiceMixSettings.presenceGain

      narrationAir.type = 'highshelf'
      narrationAir.frequency.value = voiceMixSettings.airFrequency
      narrationAir.gain.value = voiceMixSettings.airGain

      narrationCompressor.threshold.value = voiceMixSettings.compressorThreshold
      narrationCompressor.ratio.value = voiceMixSettings.compressorRatio
      narrationCompressor.attack.value = voiceMixSettings.compressorAttack
      narrationCompressor.release.value = voiceMixSettings.compressorRelease

      narrationGain.gain.value = voiceMixSettings.outputGain

      narrationSource.connect(narrationInputGain)
      narrationInputGain.connect(narrationHighPass)
      narrationHighPass.connect(narrationWarmth)
      narrationWarmth.connect(narrationBody)
      narrationBody.connect(narrationPresence)
      narrationPresence.connect(narrationAir)
      narrationAir.connect(narrationCompressor)
      narrationCompressor.connect(narrationGain)
      narrationGain.connect(offlineContext.destination)
      narrationSource.start(0)

      finalBuffer = await offlineContext.startRendering()
    }

    preparedAudioBuffersRef.current.set(cacheKey, finalBuffer)
    appendLog(
      'success',
      'Mezcla de audio lista',
      `Modo ${narrationMode}, duracion ${Math.round(durationMs / 100) / 10}s.`,
    )
    return finalBuffer
  }

  const ensureNarrationPrepared = async () => {
    if (narrationMode !== 'openai-sync') {
      if (narrationMode !== 'record-sync') {
        narrationClipBuffersRef.current = []
        setNarrationDurationsMs([])
        setNarrationStatusMessage('')
      }
      return []
    }

    const signature = createNarrationSignature(lines, ttsPrompt)

    if (narrationCacheRef.current.has(signature)) {
      const cached = narrationCacheRef.current.get(signature)
      narrationClipBuffersRef.current = cached.buffers
      setNarrationDurationsMs(cached.durationsMs)
      setNarrationStatusMessage('Voz IA lista.')
      appendLog('info', 'Voz IA en cache', 'Se reutilizaron clips ya generados.')
      return cached.buffers
    }

    setIsPreparingNarration(true)
    setNarrationStatusMessage('Generando voz IA...')
    appendLog('info', 'Preparando voz IA', `Frases: ${lines.length}.`)

    try {
      const response = await fetchWithTimeout('/api/tts-lines', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          lines,
          voice: DEFAULT_TTS_VOICE,
          model: DEFAULT_TTS_MODEL,
          prompt: ttsPrompt,
        }),
      })

      if (!response.ok) {
        throw new Error(
          await parseApiErrorMessage(response, 'No se pudo generar la voz IA.'),
        )
      }

      const payload = await response.json()
      const audioContext = await ensureAudioContext()

      if (!audioContext) {
        throw new Error('No se pudo iniciar el contexto de audio.')
      }

      const decodedBuffers = []
      for (const clip of payload.clips ?? []) {
        const audioBuffer = decodeBase64Audio(clip.base64Audio)
        const decoded = await audioContext.decodeAudioData(audioBuffer.slice(0))
        decodedBuffers.push(decoded)
      }

      if (!decodedBuffers.length) {
        throw new Error('La voz IA no devolvio clips de audio.')
      }

      const durationsMs = decodedBuffers.map((buffer) => Math.round(buffer.duration * 1000))
      narrationClipBuffersRef.current = decodedBuffers
      narrationCacheRef.current.set(signature, {
        buffers: decodedBuffers,
        durationsMs,
      })
      setNarrationDurationsMs(durationsMs)
      setNarrationStatusMessage('Voz IA lista y sincronizada.')
      preparedAudioBuffersRef.current.clear()
      appendLog(
        'success',
        'Voz IA preparada',
        `${decodedBuffers.length} clips sincronizados.`,
      )
      return decodedBuffers
    } catch (error) {
      narrationClipBuffersRef.current = []
      setNarrationDurationsMs([])
      setNarrationStatusMessage(
        error instanceof DOMException && error.name === 'AbortError'
          ? 'La voz IA tardo demasiado. Reproduciendo sin narracion IA.'
          : error instanceof TypeError
            ? 'La API local de voz no esta disponible. Reproduciendo sin narracion IA.'
            : error instanceof Error
              ? error.message
              : 'No se pudo preparar la voz IA.',
      )
      appendLog(
        'error',
        'Fallo la voz IA',
        error instanceof Error ? error.message : 'Error desconocido.',
      )
      return null
    } finally {
      setIsPreparingNarration(false)
    }
  }

  const startNarrationRecording = async () => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNarrationStatusMessage('Tu navegador no permite grabar microfono aqui.')
      appendLog('error', 'Microfono no disponible', 'El navegador no soporta getUserMedia.')
      return false
    }

    try {
      appendLog('info', 'Solicitando acceso al microfono', 'Iniciando captura de voz.')
      const requestedAudioConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(selectedMicId !== 'default' ? { deviceId: { exact: selectedMicId } } : {}),
      }

      let stream

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: requestedAudioConstraints,
        })
      } catch (error) {
        if (selectedMicId !== 'default') {
          appendLog(
            'warning',
            'Microfono seleccionado no disponible',
            'Se intenta capturar con el microfono predeterminado.',
          )
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          })
          setSelectedMicId('default')
        } else {
          throw error
        }
      }
      recordingStreamRef.current = stream
      recordingStartedAtRef.current = performance.now()
      await refreshMicrophoneDevices()
      appendLog(
        'info',
        'Microfono activo',
        stream.getAudioTracks()[0]?.label || activeMicrophoneLabel,
      )

      const audioContext = await ensureAudioContext()

      if (!audioContext) {
        throw new Error('No se pudo iniciar el contexto de audio para grabar.')
      }

      if (typeof audioContext.createScriptProcessor === 'function') {
        const sourceNode = audioContext.createMediaStreamSource(stream)
        const processorNode = audioContext.createScriptProcessor(4096, 1, 1)
        const monitorGain = audioContext.createGain()

        monitorGain.gain.value = 0
        recordingPcmChunksRef.current = []
        recordingSampleRateRef.current = audioContext.sampleRate
        processorNode.onaudioprocess = (event) => {
          const channelData = event.inputBuffer.getChannelData(0)
          recordingPcmChunksRef.current.push(new Float32Array(channelData))
        }

        sourceNode.connect(processorNode)
        processorNode.connect(monitorGain)
        monitorGain.connect(audioContext.destination)
        startMicMonitoring(audioContext, sourceNode)

        recordingSourceNodeRef.current = sourceNode
        recordingProcessorRef.current = processorNode
        recordingMonitorGainRef.current = monitorGain
        recordingMethodRef.current = 'pcm'
        setIsRecordingNarration(true)
        setNarrationStatusMessage('Grabando narracion mientras reproduce...')
        appendLog('success', 'Captura de voz iniciada', 'Metodo PCM directo del microfono.')
        return true
      }

      const mimeType = getSupportedRecordingMimeType()
      const mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      const sourceNode = audioContext.createMediaStreamSource(stream)

      recordingChunksRef.current = []
      recordingMediaRecorderRef.current = mediaRecorder
      recordingMethodRef.current = 'media-recorder'
      recordingSourceNodeRef.current = sourceNode
      startMicMonitoring(audioContext, sourceNode)

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data)
        }
      }

      mediaRecorder.onstop = async () => {
        const audioContextForDecode = await ensureAudioContext()

        if (!audioContextForDecode) {
          cleanupRecordingResources()
          setIsRecordingNarration(false)
          setNarrationStatusMessage('No se pudo procesar la grabacion.')
          appendLog('error', 'Fallo al leer toma de voz', 'No hubo contexto de audio para decodificar.')
          return
        }

        const blob = new Blob(recordingChunksRef.current, {
          type: mediaRecorder.mimeType || 'audio/webm',
        })
        const arrayBuffer = await blob.arrayBuffer()

        try {
          const decoded = await audioContextForDecode.decodeAudioData(arrayBuffer.slice(0))
          recordedNarrationBufferRef.current =
            decoded.numberOfChannels === 2 ? decoded : ensureStereoAudioBuffer(decoded)
          setRecordedNarrationDurationMs(Math.round(decoded.duration * 1000))
          setNarrationStatusMessage('Narracion grabada y lista para mezclar.')
          preparedAudioBuffersRef.current.clear()
          appendLog(
            'success',
            'Grabacion de voz lista',
            `Metodo MediaRecorder ${mediaRecorder.mimeType || 'por defecto'}.`,
          )
        } catch (error) {
          recordedNarrationBufferRef.current = null
          setRecordedNarrationDurationMs(0)
          setNarrationStatusMessage('No se pudo leer la grabacion del microfono.')
          appendLog(
            'error',
            'Fallo al leer toma de voz',
            error instanceof Error ? error.message : 'El navegador no pudo decodificar el audio grabado.',
          )
        }

        cleanupRecordingResources()
        setIsRecordingNarration(false)
      }

      mediaRecorder.start()
      setIsRecordingNarration(true)
      setNarrationStatusMessage('Grabando narracion mientras reproduce...')
      appendLog(
        'success',
        'Captura de voz iniciada',
        `Metodo MediaRecorder ${mimeType || 'por defecto'}.`,
      )
      return true
    } catch (error) {
      cleanupRecordingResources()
      setNarrationStatusMessage(
        error instanceof Error ? error.message : 'No se concedio acceso al microfono.',
      )
      appendLog(
        'error',
        'No se pudo iniciar la grabacion',
        error instanceof Error ? error.message : 'Permiso denegado o dispositivo no disponible.',
      )
      return false
    }
  }

  const startPreviewAudioAt = async (offsetMs) => {
    if (
      narrationMode === 'record-sync' &&
      isRecordingNarration &&
      !recordedNarrationBufferRef.current
    ) {
      stopPreviewAudio()
      appendLog(
        'info',
        'Grabacion en seco',
        'La primera toma se reproduce sin musica para capturar solo la voz.',
      )
      return
    }

    const audioContext = await ensureAudioContext()

    if (!audioContext) {
      return
    }

    stopPreviewAudio()

    const preparedBuffer = await getPreparedAudioBuffer(selectedAudioId, playbackPlan.totalDurationMs)
    const source = audioContext.createBufferSource()
    const gain = audioContext.createGain()

    source.buffer = preparedBuffer
    gain.gain.value = 0.88
    source.connect(gain)
    gain.connect(audioContext.destination)

    const offsetSeconds = Math.min(offsetMs / 1000, Math.max(preparedBuffer.duration - 0.05, 0))

    source.start(0, offsetSeconds)
    previewAudioSourceRef.current = source

    source.onended = () => {
      if (previewAudioSourceRef.current === source) {
        previewAudioSourceRef.current = null
      }
    }
  }

  const metrics = useMemo(() => {
    const total = lines.length + 1
    const current =
      activeScene === 'cover' || activeScene === 'opening-title'
        ? 1
        : activeScene === 'line'
          ? Math.min(lineIndex + 2, total)
          : total
    const progress =
      phase === 'done'
        ? 1
        : activeScene === 'line'
          ? Math.min((lineIndex + 1 + (phase === 'outro' ? 1 : 0)) / total, 1)
          : activeScene === 'ending-title'
            ? 1
            : 0

    return {
      total,
      progress,
      current,
    }
  }, [activeScene, lineIndex, lines.length, phase])

  const narrationGuide = useMemo(() => {
    const firstLine = lines[0] ?? ''
    const nextLine = lines[lineIndex + 1] ?? ''

    if (activeScene === 'line') {
      return {
        current: currentLine || coverTitle,
        next: nextLine || coverTitle,
      }
    }

    if (activeScene === 'ending-title') {
      return {
        current: coverTitle,
        next: '',
      }
    }

    return {
      current: coverTitle,
      next: firstLine,
    }
  }, [activeScene, coverTitle, currentLine, lineIndex, lines])

  const currentSceneProgress = useMemo(() => {
    if (activeScene !== 'line') {
      return 0
    }

    const lineScenes = playbackPlan.scenes.filter((scene) => scene.type === 'line')
    const currentScene = lineScenes[lineIndex]

    if (!currentScene?.timing) {
      return 0
    }

    const playbackOffset = getApproxPlaybackOffsetMs({
      playbackPlan,
      activeScene,
      lineIndex,
      phase,
      visibleText,
      currentLine,
    })
    const elapsed = Math.max(0, playbackOffset - currentScene.startAt)

    return Math.min(elapsed / Math.max(currentScene.timing.nextAt, 1), 1)
  }, [activeScene, currentLine, lineIndex, phase, playbackPlan, visibleText])

  const restart = () => {
    clearTimers()
    setIsPlaying(false)
    setActiveScene('cover')
    setLineIndex(0)
    setVisibleText('')
    setPhase('idle')
    setCycle((value) => value + 1)
  }

  useEffect(() => {
    return () => clearTimers()
  }, [])

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && logoObjectUrlRef.current) {
        window.URL.revokeObjectURL(logoObjectUrlRef.current)
      }
    }
  }, [])

  useEffect(() => {
    return () => {
      stopPreviewAudio()
      cleanupRecordingResources()
      if (previewAudioContextRef.current) {
        previewAudioContextRef.current.close().catch(() => {})
      }
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const nextUrls = logoUrls.length ? logoUrls : [defaultLogoUrl]
    setCookieValue(LOGO_COOKIE_KEY, nextUrls.join('\n'))
    setLastSavedAt(Date.now())

    if (logoObjectUrlRef.current) {
      window.URL.revokeObjectURL(logoObjectUrlRef.current)
      logoObjectUrlRef.current = ''
    }

    if (!activeLogoUrl) {
      setActiveLogoSrc('')
      logoImageRef.current = null
      return undefined
    }

    let cancelled = false

    const loadFromImage = (src) =>
      new Promise((resolve, reject) => {
        const image = new window.Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => resolve(image)
        image.onerror = reject
        image.src = src
      })

    const loadLogo = async () => {
      try {
        const response = await window.fetch(activeLogoUrl, { mode: 'cors' })

        if (!response.ok) {
          throw new Error('No se pudo descargar el logo')
        }

        const blob = await response.blob()
        const objectUrl = window.URL.createObjectURL(blob)
        const image = await loadFromImage(objectUrl)

        if (cancelled) {
          window.URL.revokeObjectURL(objectUrl)
          return
        }

        logoObjectUrlRef.current = objectUrl
        logoImageRef.current = image
        setActiveLogoSrc(objectUrl)
      } catch {
        try {
          const image = await loadFromImage(activeLogoUrl)

          if (cancelled) {
            return
          }

          logoImageRef.current = image
          setActiveLogoSrc(activeLogoUrl)
        } catch {
          if (!cancelled) {
            logoImageRef.current = null
            setActiveLogoSrc('')
          }
        }
      }
    }

    loadLogo()

    return () => {
      cancelled = true
    }
  }, [activeLogoUrl, logoUrls])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices) {
      return undefined
    }

    refreshMicrophoneDevices().catch(() => {})

    const handleDeviceChange = () => {
      refreshMicrophoneDevices().catch(() => {})
    }

    navigator.mediaDevices.addEventListener?.('devicechange', handleDeviceChange)

    return () => {
      navigator.mediaDevices.removeEventListener?.('devicechange', handleDeviceChange)
    }
  }, [selectedMicId])

  useEffect(() => {
    if (typeof window === 'undefined') {
      return
    }

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        coverTitle,
        lines,
        selectedFormatId,
        selectedAudioId,
        narrationMode,
        selectedMicId,
        ttsPrompt,
      }),
    )
    setLastSavedAt(Date.now())
  }, [coverTitle, lines, narrationMode, selectedAudioId, selectedFormatId, selectedMicId, ttsPrompt])

  useEffect(() => {
    preparedAudioBuffersRef.current.clear()
  }, [coverTitle, lines, narrationDurationsMs, narrationMode, selectedAudioId, ttsPrompt])

  useEffect(() => {
    if (narrationMode !== 'openai-sync') {
      narrationClipBuffersRef.current = []
      setNarrationDurationsMs([])

      if (narrationMode === 'none') {
        recordedNarrationBufferRef.current = null
        setRecordedNarrationDurationMs(0)
        setNarrationStatusMessage('')
      }
    }
  }, [narrationMode])

  useEffect(() => {
    if (!isPlaying && isRecordingNarration) {
      appendLog('info', 'Cerrando captura de voz', 'Se detuvo la reproduccion y se finaliza la toma.')
      stopNarrationRecording().catch(() => {})
    }
  }, [isPlaying, isRecordingNarration])

  useEffect(() => {
    const handleKeydown = (event) => {
      if (isModalOpen || isExporting) {
        return
      }

      const target = event.target
      const isTypingField =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)

      if (isTypingField) {
        return
      }

      if (event.code === 'Space') {
        event.preventDefault()
        handlePlayPause().catch(() => {})
      }

      if (event.key.toLowerCase() === 'r') {
        event.preventDefault()
        clearTimers()
        setIsPlaying(false)
        setActiveScene('cover')
        setLineIndex(0)
        setVisibleText('')
        setPhase('idle')
        setCycle((value) => value + 1)
      }

      if (event.key.toLowerCase() === 'e') {
        event.preventDefault()
        setIsModalOpen(true)
        setEditorValue(lines.join('\n'))
        setEditorCoverTitle(coverTitle)
        setEditorLogoValue(logoUrls.join('\n'))
        setEditorTtsPrompt(ttsPrompt)
      }
    }

    window.addEventListener('keydown', handleKeydown)

    return () => {
      window.removeEventListener('keydown', handleKeydown)
    }
  }, [activeScene, coverTitle, isExporting, isModalOpen, lines, narrationMode, phase])

  useEffect(() => {
    const wasPlaying = previousIsPlayingRef.current
    const audioChanged = previousSelectedAudioIdRef.current !== selectedAudioId

    if ((isPlaying && !wasPlaying) || (isPlaying && audioChanged)) {
      const offsetMs = getApproxPlaybackOffsetMs({
        playbackPlan,
        activeScene,
        lineIndex,
        phase,
        visibleText,
        currentLine,
      })

      startPreviewAudioAt(offsetMs).catch(() => {})
    }

    if ((!isPlaying && wasPlaying) || (!isPlaying && audioChanged)) {
      stopPreviewAudio()
    }

    previousIsPlayingRef.current = isPlaying
    previousSelectedAudioIdRef.current = selectedAudioId
  }, [
    activeScene,
    currentLine,
    isPlaying,
    isRecordingNarration,
    lineIndex,
    narrationMode,
    phase,
    playbackPlan,
    selectedAudioId,
    visibleText,
  ])

  useEffect(() => {
    if (!isPlaying || activeScene !== 'line' || !currentLine) {
      return undefined
    }

    clearTimers()
    setVisibleText('')
    setPhase('typing')
    const lineScenes = playbackPlan.scenes.filter((scene) => scene.type === 'line')
    const timing =
      narrationMode === 'openai-sync'
        ? lineScenes[lineIndex]?.timing ?? getLineTiming(currentLine)
        : getLineTiming(currentLine)

    timing.revealMoments.forEach((moment, index) => {
      const timer = window.setTimeout(() => {
        setVisibleText(currentLine.slice(0, index + 1))
      }, moment)
      timersRef.current.push(timer)
    })

    const holdTimer = window.setTimeout(() => {
      setPhase('holding')
    }, timing.holdAt)
    timersRef.current.push(holdTimer)

    const outroTimer = window.setTimeout(() => {
      setPhase('outro')
    }, timing.outroAt)
    timersRef.current.push(outroTimer)

    const nextTimer = window.setTimeout(() => {
      if (lineIndex >= lines.length - 1) {
        setActiveScene('ending-title')
        setVisibleText('')
        setPhase('holding')
        return
      }

      setLineIndex((index) => index + 1)
      setCycle((value) => value + 1)
    }, timing.nextAt)
    timersRef.current.push(nextTimer)

    return () => clearTimers()
  }, [activeScene, currentLine, isPlaying, lineIndex, lines.length, cycle, narrationMode, playbackPlan])

  useEffect(() => {
    if (narrationMode !== 'openai-sync' || isModalOpen) {
      return undefined
    }

    const warmupTimer = window.setTimeout(() => {
      ensureNarrationPrepared().catch(() => {})
    }, 180)

    return () => {
      window.clearTimeout(warmupTimer)
    }
  }, [isModalOpen, lines, narrationMode, ttsPrompt])

  useEffect(() => {
    if (!isPlaying || activeScene !== 'opening-title') {
      return undefined
    }

    clearTimers()
    setVisibleText('')
    setPhase('holding')

    const openingTimer = window.setTimeout(() => {
      setActiveScene('line')
      setLineIndex(0)
      setCycle((value) => value + 1)
    }, START_TITLE_HOLD_MS)

    timersRef.current.push(openingTimer)

    return () => clearTimers()
  }, [activeScene, isPlaying])

  useEffect(() => {
    if (!isPlaying || activeScene !== 'ending-title') {
      return undefined
    }

    clearTimers()
    setVisibleText('')
    setPhase('holding')

    const endTimer = window.setTimeout(() => {
      setIsPlaying(false)
      setPhase('done')
    }, END_TITLE_HOLD_MS)

    timersRef.current.push(endTimer)

    return () => clearTimers()
  }, [activeScene, isPlaying])

  const handlePlayPause = async () => {
    if (!lines.length) {
      return
    }

    if (!isPlaying && narrationMode === 'openai-sync') {
      const narrationBuffers = await ensureNarrationPrepared()

      if (!narrationBuffers?.length) {
        setNarrationStatusMessage((currentMessage) =>
          currentMessage || 'No se pudo usar la voz IA. Reproduciendo sin narracion IA.',
        )
      }
    }

    if (!isPlaying && narrationMode === 'record-sync' && !recordedNarrationBufferRef.current && !isRecordingNarration) {
      const recordingStarted = await startNarrationRecording()

      if (!recordingStarted) {
        return
      }
    }

    if (phase === 'done') {
      setActiveScene('opening-title')
      setLineIndex(0)
      setVisibleText('')
      setPhase('idle')
      setCycle((value) => value + 1)
    }

    if (activeScene === 'cover') {
      setActiveScene('opening-title')
      setLineIndex(0)
      setVisibleText('')
      setPhase('idle')
      setCycle((value) => value + 1)
    }

    setIsPlaying((value) => !value)
  }

  const handleSave = () => {
    const nextLines = textToLines(editorValue)
    const nextLogoUrls = mergeUniqueLogoUrls([
      editorSelectedLogoUrl,
      editorCustomLogoUrl.trim(),
      ...parseLogoUrls(editorLogoValue),
      ...presetLogoOptions.map((option) => option.url),
    ])

    if (!nextLines.length) {
      return
    }

    clearTimers()
    stopPreviewAudio()
    setLines(nextLines)
    setCoverTitle(editorCoverTitle.trim() || defaultCoverTitle)
    setTtsPrompt(editorTtsPrompt.trim() || DEFAULT_TTS_PROMPT)
    setLogoUrls(nextLogoUrls.length ? nextLogoUrls : [defaultLogoUrl])
    setEditorSelectedLogoUrl(nextLogoUrls[0] ?? defaultLogoUrl)
    setEditorCustomLogoUrl('')
    setEditorValue(nextLines.join('\n'))
    setIsModalOpen(false)
    setActiveScene('cover')
    setLineIndex(0)
    setVisibleText('')
    setPhase('idle')
    setIsPlaying(false)
    setCycle((value) => value + 1)
  }

  const handleDownload = () => {
    const title = coverTitle.trim() || defaultCoverTitle
    const content = [`Titulo: ${title}`, '', 'Texto:', ...lines].join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const baseName = buildExportBaseName(title, selectedFormat)

    link.href = url
    link.download = `${baseName}.txt`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const exportWithMediaRecorder = async (title, playbackPlan, format) => {
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      throw new Error('Tu navegador no soporta exportacion WebM desde esta app.')
    }

    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })

    if (!context || typeof canvas.captureStream !== 'function') {
      throw new Error('No se pudo iniciar el render de exportacion en este navegador.')
    }

    const { width, height } = format
    canvas.width = width
    canvas.height = height

    const mimeType = getSupportedWebMMimeType()
    const videoStream = canvas.captureStream(EXPORT_FPS)
    const exportAudioContext = new window.AudioContext({
      sampleRate: AUDIO_SAMPLE_RATE,
    })
    const destination = exportAudioContext.createMediaStreamDestination()
    const preparedAudioBuffer = await getPreparedAudioBuffer(selectedAudioId, playbackPlan.totalDurationMs)
    const audioSource = exportAudioContext.createBufferSource()
    const audioGain = exportAudioContext.createGain()
    const combinedStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...destination.stream.getAudioTracks(),
    ])
    const mediaRecorder = new MediaRecorder(combinedStream, { mimeType })
    const chunks = []
    const layoutCache = new Map()

    await new Promise((resolve, reject) => {
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data)
        }
      }

      mediaRecorder.onerror = () => {
        reject(new Error('MediaRecorder no pudo exportar el video.'))
      }

      mediaRecorder.onstop = resolve
      mediaRecorder.start()

      audioSource.buffer = preparedAudioBuffer
      audioGain.gain.value = 0.9
      audioSource.connect(audioGain)
      audioGain.connect(destination)
      audioSource.start(0)
      audioSource.stop(playbackPlan.totalDurationMs / 1000)

      const startTime = performance.now()

      const render = () => {
        const elapsedMs = Math.min(performance.now() - startTime, playbackPlan.totalDurationMs)
      const currentScene = getCurrentScene(playbackPlan.scenes, elapsedMs)
      const sceneState = getSceneTextAtTime(currentScene, elapsedMs)

      sceneState.logoImage = logoImageRef.current
      drawTextFrame(context, format, sceneState, layoutCache)
      setExportProgress(Math.min(elapsedMs / playbackPlan.totalDurationMs, 1))

        if (elapsedMs >= playbackPlan.totalDurationMs) {
          window.setTimeout(() => {
            mediaRecorder.stop()
            audioSource.disconnect()
            destination.stream.getTracks().forEach((track) => track.stop())
            videoStream.getTracks().forEach((track) => track.stop())
            exportAudioContext.close().catch(() => {})
          }, 120)
          return
        }

        window.requestAnimationFrame(render)
      }

      render()
    })

    const blob = new Blob(chunks, { type: mimeType })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const baseName = buildExportBaseName(title, format)

    link.href = url
    link.download = `${baseName}.webm`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
    appendLog('success', 'Exportacion WebM lista', 'Se completo con modo compatible.')
  }

  const exportWithWebCodecs = async (title, playbackPlan, format) => {
    const encoderConfig = await resolveVideoEncoderConfig(format)
    const audioEncoderConfig = await resolveAudioEncoderConfig()

    if (!encoderConfig || !audioEncoderConfig) {
      throw new Error('WebCodecs no esta disponible.')
    }

    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { alpha: false })

    if (!context) {
      throw new Error('No se pudo crear el lienzo de exportacion.')
    }

    canvas.width = format.width
    canvas.height = format.height

    const target = new ArrayBufferTarget()
    const muxer = new Muxer({
      target,
      video: {
        codec: encoderConfig.muxerCodec,
        width: format.width,
        height: format.height,
        frameRate: EXPORT_FPS,
      },
      audio: {
        codec: 'A_OPUS',
        sampleRate: audioEncoderConfig.sampleRate,
        numberOfChannels: audioEncoderConfig.numberOfChannels,
      },
      firstTimestampBehavior: 'offset',
    })

    const layoutCache = new Map()
    const frameDurationMs = 1000 / EXPORT_FPS
    const totalFrames = Math.max(1, Math.ceil(playbackPlan.totalDurationMs / frameDurationMs))
    const preparedAudioBuffer = await getPreparedAudioBuffer(selectedAudioId, playbackPlan.totalDurationMs)

    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta)
      },
      error: () => {
        throw new Error('Fallo la codificacion del video.')
      },
    })
    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta)
      },
      error: () => {
        throw new Error('Fallo la codificacion del audio.')
      },
    })

    encoder.configure({
      codec: encoderConfig.encoderCodec,
      width: format.width,
      height: format.height,
      bitrate: encoderConfig.bitrate,
      framerate: EXPORT_FPS,
      latencyMode: encoderConfig.latencyMode,
    })
    audioEncoder.configure(audioEncoderConfig)

    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
      const elapsedMs = Math.min(frameIndex * frameDurationMs, playbackPlan.totalDurationMs)
      const currentScene = getCurrentScene(playbackPlan.scenes, elapsedMs)
      const sceneState = getSceneTextAtTime(currentScene, elapsedMs)

      sceneState.logoImage = logoImageRef.current
      drawTextFrame(context, format, sceneState, layoutCache)

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(elapsedMs * 1000),
        duration: Math.round(frameDurationMs * 1000),
      })

      encoder.encode(frame, { keyFrame: frameIndex % EXPORT_FPS === 0 })
      frame.close()

      if (frameIndex % 12 === 0 || frameIndex === totalFrames - 1) {
        setExportProgress((frameIndex + 1) / totalFrames)
        await new Promise((resolve) => window.setTimeout(resolve, 0))
      }
    }

    const audioChunkSize = 960
    for (let startFrame = 0; startFrame < preparedAudioBuffer.length; startFrame += audioChunkSize) {
      const numberOfFrames = Math.min(audioChunkSize, preparedAudioBuffer.length - startFrame)
      const audioData = audioBufferToAudioData(preparedAudioBuffer, startFrame, numberOfFrames)

      audioEncoder.encode(audioData)
      audioData.close()
    }

    await encoder.flush()
    await audioEncoder.flush()
    encoder.close()
    audioEncoder.close()
    muxer.finalize()

    const blob = new Blob([target.buffer], { type: 'video/webm' })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    const baseName = buildExportBaseName(title, format)

    link.href = url
    link.download = `${baseName}.webm`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
    appendLog('success', 'Exportacion WebM lista', 'Se completo con render rapido.')
  }

  const handleOpenEditor = () => {
    setEditorValue(lines.join('\n'))
    setEditorCoverTitle(coverTitle)
    setEditorLogoValue(logoUrls.join('\n'))
    setEditorSelectedLogoUrl(logoUrls[0] ?? defaultLogoUrl)
    setEditorCustomLogoUrl('')
    setEditorTtsPrompt(ttsPrompt)
    setIsModalOpen(true)
  }

  const handleClearRecordedNarration = () => {
    recordedNarrationBufferRef.current = null
    setRecordedNarrationDurationMs(0)
    preparedAudioBuffersRef.current.clear()
    setNarrationStatusMessage('Toma borrada. La siguiente reproduccion volvera a grabar.')
    appendLog('info', 'Toma de voz borrada', 'La siguiente reproduccion grabara una nueva toma.')
  }

  const handleExportVideo = async () => {
    if (isExporting || typeof window === 'undefined') {
      return
    }

    const title = coverTitle.trim() || defaultCoverTitle
    if (narrationMode === 'openai-sync') {
      const narrationBuffers = await ensureNarrationPrepared()

      if (!narrationBuffers?.length) {
        setExportStatusMessage('La voz IA fallo. Se exportara sin narracion IA.')
      }
    }

    const playbackPlan = getPlaybackPlan(
      lines,
      title,
      narrationMode === 'openai-sync' ? narrationDurationsMs : [],
    )

    if (document.fonts?.ready) {
      await document.fonts.ready
    }

    setIsExporting(true)
    setExportProgress(0)
    setExportStatusMessage('')
    appendLog('info', 'Iniciando exportacion', `${selectedFormat.dimensions}, modo ${narrationMode}.`)

    try {
      if (typeof VideoEncoder !== 'undefined') {
        await exportWithWebCodecs(title, playbackPlan, selectedFormat)
        setExportStatusMessage('Video exportado en WebM con render rapido.')
      } else {
        await exportWithMediaRecorder(title, playbackPlan, selectedFormat)
        setExportStatusMessage('Video exportado en WebM con modo compatible.')
      }
    } catch (error) {
      try {
        await exportWithMediaRecorder(title, playbackPlan, selectedFormat)
        setExportStatusMessage('Video exportado en WebM con modo compatible.')
        appendLog('warning', 'Fallback de exportacion usado', 'WebCodecs fallo y se uso MediaRecorder.')
      } catch (fallbackError) {
        const message =
          fallbackError instanceof Error
            ? fallbackError.message
            : error instanceof Error
              ? error.message
              : 'No se pudo exportar el video en este intento.'
        setExportStatusMessage(message)
        appendLog('error', 'Fallo la exportacion', message)
      }
    } finally {
      setIsExporting(false)
      setExportProgress(0)
    }
  }

  const buttonLabel = isPlaying ? 'Pausar' : phase === 'done' ? 'Reproducir de nuevo' : 'Play'
  const exportButtonLabel = isExporting
    ? `Exportando ${Math.round(exportProgress * 100)}%`
    : 'Exportar WebM'
  const interactionLocked = isExporting || isPreparingNarration
  const isCoverVisible = activeScene === 'cover' || activeScene === 'opening-title'
  const isEndingTitleVisible = activeScene === 'ending-title' || (phase === 'done' && activeScene === 'ending-title')
  const displayText = isCoverVisible || isEndingTitleVisible
    ? coverTitle
    : visibleText
  const shouldShowLogo = (isCoverVisible || isEndingTitleVisible) && activeLogoSrc
  const textLengthClass =
    displayText.length > 44
      ? 'message-text-xlong'
      : displayText.length > 28
        ? 'message-text-long'
        : ''

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined
    }

    const frameElement = frameRef.current

    if (!frameElement || !displayText) {
      setPreviewLayout({
        lines: [displayText || ''],
        fontSize: 0,
        lineHeight: 0,
      })
      return undefined
    }

    const updatePreviewLayout = () => {
      const width = frameElement.clientWidth
      const height = frameElement.clientHeight

      if (!width || !height) {
        return
      }

      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')

      if (!ctx) {
        return
      }

      const layout = fitTextLayout(
        ctx,
        displayText,
        selectedFormatId,
        isCoverVisible,
        width,
        height,
      )

      setPreviewLayout(layout)
    }

    updatePreviewLayout()

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            window.requestAnimationFrame(updatePreviewLayout)
          })
        : null

    resizeObserver?.observe(frameElement)

    const handleResize = () => {
      window.requestAnimationFrame(updatePreviewLayout)
    }

    window.addEventListener('resize', handleResize)

    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', handleResize)
    }
  }, [displayText, isCoverVisible, selectedFormatId])

  return (
    <div className="app-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />

      <main className="workspace">
        <section className="preview-column">
          <section
            ref={frameRef}
            className={`frame ${selectedFormat.frameClassName}`}
            style={{ aspectRatio: selectedFormat.aspectRatio }}
          >
            <div className="frame-noise" />
            <div className="frame-gradient" />

            <div className={`message-block phase-${phase}`}>
              {shouldShowLogo ? (
                <div className="scene-logo-wrap" aria-hidden="true">
                  <img className="scene-logo" src={activeLogoSrc} alt="" />
                </div>
              ) : null}
              <p
                ref={previewTextRef}
                className={`message-text ${selectedFormat.frameClassName} ${isCoverVisible ? 'message-text-cover' : ''} ${textLengthClass} ${shouldShowLogo ? 'message-text-with-logo' : ''}`}
                style={
                  previewLayout.fontSize
                    ? {
                        fontSize: `${previewLayout.fontSize}px`,
                        lineHeight: String(previewLayout.lineHeight / previewLayout.fontSize),
                        width: '100%',
                        maxWidth: 'none',
                      }
                    : undefined
                }
              >
                {(previewLayout.lines.length ? previewLayout.lines : [displayText]).map((line, index, array) => (
                  <span key={`${line}-${index}`} className="message-line">
                    {line}
                    {index === array.length - 1 ? (
                      <span className={`inline-caret ${phase === 'typing' ? 'visible' : ''}`} aria-hidden="true" />
                    ) : null}
                  </span>
                ))}
              </p>
            </div>
          </section>
        </section>

        <aside className="control-panel">
          <div className="panel-card">
            <div className="panel-header">
              <div>
                <p className="panel-kicker">Panel de control</p>
              </div>

              <button type="button" className="ghost-button icon-button" onClick={handleOpenEditor}>
                <span className="icon-wrap">
                  <EditIcon />
                </span>
                <span>Editar</span>
              </button>
            </div>

            <div className="project-stats">
              <div className="stat-chip">
                <span className="stat-value">{metrics.total}</span>
                <span className="stat-label">escenas</span>
              </div>
              <div className="stat-chip">
                <span className="stat-value">{totalWords}</span>
                <span className="stat-label">palabras</span>
              </div>
              <div className="stat-chip">
                <span className="stat-value">{formatSavedTime(lastSavedAt)}</span>
                <span className="stat-label">guardado</span>
              </div>
            </div>

            <div className="status-row">
              <div className="field-group">
                <label className="field-label" htmlFor="format-select">
                  Formato
                </label>
                <div className="select-wrap">
                  <select
                    id="format-select"
                    className="format-select"
                    value={selectedFormatId}
                    onChange={(event) => setSelectedFormatId(event.target.value)}
                  >
                    {formatOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label} - {option.dimensions}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="audio-select">
                  Audio
                </label>
                <div className="select-wrap">
                  <select
                    id="audio-select"
                    className="format-select"
                    value={selectedAudioId}
                    onChange={(event) => setSelectedAudioId(event.target.value)}
                  >
                    {audioOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="field-caption">{selectedAudioOption.description}</p>
              </div>

              <div className="field-group field-span-2">
                <label className="field-label" htmlFor="narration-select">
                  Narración
                </label>
                <div className="select-wrap">
                  <select
                    id="narration-select"
                    className="format-select"
                    value={narrationMode}
                    onChange={(event) => setNarrationMode(event.target.value)}
                  >
                    {narrationOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <p className="field-caption">{selectedNarrationOption.description}</p>
              </div>

              {narrationMode === 'openai-sync' ? (
                <div className="field-group field-span-2">
                  <span className="field-label">Prompt de voz</span>
                  <p className="field-caption field-caption-strong">{ttsPrompt}</p>
                </div>
              ) : null}

              {narrationMode === 'record-sync' ? (
                <div className="field-group field-span-2">
                  <label className="field-label" htmlFor="microphone-select">
                    Microfono
                  </label>
                  <div className="select-wrap">
                    <select
                      id="microphone-select"
                      className="format-select"
                      value={selectedMicId}
                      onChange={(event) => setSelectedMicId(event.target.value)}
                      disabled={isRecordingNarration}
                    >
                      <option value="default">Predeterminado del sistema</option>
                      {microphoneDevices.map((device) => (
                        <option key={device.deviceId} value={device.deviceId}>
                          {device.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="field-caption">
                    {isRecordingNarration
                      ? `Grabando con ${activeMicrophoneLabel}.`
                      : `Seleccionado: ${activeMicrophoneLabel}.`}
                  </p>
                </div>
              ) : null}

              {narrationMode === 'record-sync' ? (
                <div className="field-group field-span-2">
                  <span className="field-label">Microfono en vivo</span>
                  <div className={`mic-visualizer ${isRecordingNarration ? 'is-active' : ''}`}>
                    <div className="mic-visualizer-bars" aria-hidden="true">
                      {micWaveform.map((value, index) => (
                        <span
                          key={`mic-bar-${index}`}
                          className="mic-bar"
                          style={{ transform: `scaleY(${value})` }}
                        />
                      ))}
                    </div>
                    <p className="field-caption">
                      {isRecordingNarration
                        ? 'Microfono activo. Si ves movimiento, la toma esta entrando bien.'
                        : 'Se activa en cuanto das Play para grabar voz.'}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="field-group field-span-2">
                <span className="field-label">Guia para narrar</span>
                <div className="script-monitor">
                  <div className="script-card script-card-current script-card-wide">
                    <span className="script-card-label">Actual</span>
                    <p className="script-card-text script-card-text-current">
                      {narrationGuide.current || 'Portada lista para iniciar.'}
                    </p>
                    <div className="script-progress" aria-hidden="true">
                      <div
                        className="script-progress-fill"
                        style={{ width: `${currentSceneProgress * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="script-card script-card-next">
                    <span className="script-card-label">Siguiente</span>
                    <p className="script-card-text script-card-text-next">
                      {narrationGuide.next || 'No hay siguiente escena.'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">Duracion estimada</span>
                <p className="duration-value">{formatDuration(estimatedDurationMs)}</p>
              </div>

              <div className="field-group">
                <span className="field-label">Escena actual</span>
                <div className="counter">
                  <span>{String(metrics.current).padStart(2, '0')}</span>
                  <span className="counter-separator">/</span>
                  <span>{String(metrics.total).padStart(2, '0')}</span>
                </div>
              </div>

              <div className="field-group field-span-2">
                <span className="field-label">Progreso</span>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${metrics.progress * 100}%` }} />
                </div>
              </div>
            </div>

            <div className="action-grid">
              <button type="button" className="primary-button" onClick={() => handlePlayPause()} disabled={interactionLocked}>
                {isPreparingNarration ? 'Preparando voz...' : buttonLabel}
              </button>
              <button type="button" className="ghost-button" onClick={restart} disabled={interactionLocked}>
                Reiniciar
              </button>

              <button type="button" className="ghost-button" onClick={handleDownload} disabled={interactionLocked}>
                Descargar TXT
              </button>

              <button
                type="button"
                className="ghost-button"
                onClick={handleExportVideo}
                disabled={interactionLocked}
              >
                {exportButtonLabel}
              </button>

              {narrationMode === 'record-sync' && recordedNarrationDurationMs > 0 ? (
                <button
                  type="button"
                  className="ghost-button action-span-2"
                  onClick={handleClearRecordedNarration}
                  disabled={interactionLocked || isRecordingNarration}
                >
                  Borrar toma de voz
                </button>
              ) : null}
            </div>

            {exportStatusMessage || narrationStatusMessage ? (
              <div className="feedback-stack">
                {exportStatusMessage ? (
                  <p className="status-copy">{exportStatusMessage}</p>
                ) : null}

                {narrationStatusMessage ? (
                  <p className="status-copy">{narrationStatusMessage}</p>
                ) : null}
              </div>
            ) : null}

            {debugLogs.length ? (
              <div className="log-panel">
                <div className="log-panel-header">
                  <span className="field-label">Logs</span>
                  <div className="log-panel-actions">
                    <button
                      type="button"
                      className="ghost-button log-toggle-button"
                      onClick={() => setIsLogPanelOpen((value) => !value)}
                    >
                      {isLogPanelOpen ? 'Ocultar logs' : `Ver logs (${debugLogs.length})`}
                    </button>
                    {isLogPanelOpen ? (
                      <button type="button" className="ghost-button log-clear-button" onClick={clearLogs}>
                        Limpiar logs
                      </button>
                    ) : null}
                  </div>
                </div>

                {isLogPanelOpen ? (
                  <div className="log-list">
                    {debugLogs.map((entry) => (
                      <article key={entry.id} className={`log-entry log-entry-${entry.level}`}>
                        <div className="log-entry-meta">
                          <span className="log-entry-level">{entry.level}</span>
                          <span className="log-entry-time">{formatLogTime(entry.createdAt)}</span>
                        </div>
                        <p className="log-entry-title">{entry.title}</p>
                        {entry.detail ? (
                          <p className="log-entry-detail">{entry.detail}</p>
                        ) : null}
                      </article>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </aside>
      </main>

      {isModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setIsModalOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Editar oraciones" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <div>
                <p className="modal-kicker">Editor</p>
                <h2>Editar oraciones</h2>
              </div>
              <button type="button" className="modal-close" onClick={() => setIsModalOpen(false)}>
                Cerrar
              </button>
            </div>

            <label className="editor-label" htmlFor="cover-editor">
              Portada
            </label>
            <input
              id="cover-editor"
              className="editor-input"
              type="text"
              value={editorCoverTitle}
              onChange={(event) => setEditorCoverTitle(event.target.value)}
              placeholder="Título de portada"
            />

            <label className="editor-label" htmlFor="sentences-editor">
              Una frase por línea
            </label>
            <textarea
              id="sentences-editor"
              className="editor-textarea"
              value={editorValue}
              onChange={(event) => setEditorValue(event.target.value)}
              placeholder="Escribe una frase por línea"
            />

            <label className="editor-label" htmlFor="tts-prompt-editor">
              Prompt de voz IA
            </label>
            <textarea
              id="tts-prompt-editor"
              className="editor-textarea editor-textarea-compact"
              value={editorTtsPrompt}
              onChange={(event) => setEditorTtsPrompt(event.target.value)}
              placeholder="Describe como quieres que hable la voz"
            />

            <label className="editor-label" htmlFor="logo-editor">
              Logos
            </label>
            <div className="logo-picker" id="logo-editor">
              {editorLogoOptions.map((logoUrl) => (
                <button
                  key={logoUrl}
                  type="button"
                  className={`logo-option ${editorSelectedLogoUrl === logoUrl ? 'is-selected' : ''}`}
                  onClick={() => setEditorSelectedLogoUrl(logoUrl)}
                >
                  <span className="logo-option-preview">
                    <img src={logoUrl} alt="" />
                  </span>
                </button>
              ))}
            </div>

            <input
              className="editor-input"
              type="url"
              value={editorCustomLogoUrl}
              onChange={(event) => {
                const nextValue = event.target.value
                setEditorCustomLogoUrl(nextValue)

                if (nextValue.trim()) {
                  setEditorSelectedLogoUrl(nextValue.trim())
                }
              }}
              placeholder="Agregar logo por URL"
            />

            <p className="editor-helper">
              Una frase por linea. El prompt de voz controla tono, ritmo y estilo de la narracion IA. En logos ahora puedes elegir visualmente entre opciones guardadas o pegar una URL nueva para agregarla al preview. La seleccion activa se guarda en cookies.
            </p>

            <div className="modal-actions">
              <button type="button" className="ghost-button" onClick={() => setIsModalOpen(false)}>
                Cancelar
              </button>
              <button type="button" className="primary-button" onClick={handleSave}>
                Guardar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default App
