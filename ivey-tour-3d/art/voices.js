// Offline only. Run explicitly with ELEVENLABS_API_KEY to record missing takes.
// The browser receives only the mastered clips and the dialogue script.
import { scenes, quips, takeId } from '../src/script.js'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const voices = ['onwK4e9ZLuTAKqWW03F9', 'SOYHLrjzK2X1ezoPC6cr']
const raw = 'screens/booth'
mkdirSync(raw, { recursive: true })
mkdirSync('public/voices', { recursive: true })
const takes = {
  ...quips,
  ...Object.fromEntries(
    Object.entries(scenes).map(([id, [, lines]]) => [id, lines]),
  ),
}
const work = []
for (const [group, lines] of Object.entries(takes))
  lines.forEach(([who, direction, line], i) =>
    work.push({ who, direction, line, id: takeId(group, i) }),
  )

function master(source, target, who) {
  const pcm = execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    source,
    '-ar',
    '44100',
    '-ac',
    '1',
    '-f',
    's16le',
    '-',
  ])
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length / 2)
  // Trim the booth before and after the performance and leave a short
  // breath between words if the model held an unusually long pause.
  const frames = []
  let quiet = 0,
    first = -1,
    last = -1
  for (let i = 0; i < samples.length; i += 441) {
    const chunk = samples.subarray(i, i + 441)
    const rms = Math.sqrt(
      chunk.reduce((sum, x) => sum + x * x, 0) / chunk.length,
    )
    quiet = rms > 130 ? 0 : quiet + 1
    if (quiet > 43) continue
    if (rms > 250) {
      if (first < 0) first = frames.length
      last = frames.length
    }
    frames.push(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength))
  }
  if (first < 0) throw new Error('Empty take ' + target)
  const input = Buffer.concat(frames.slice(Math.max(0, first - 6), last + 15))
  const pitch = who ? 1.105 : 1
  const filter =
    'highpass=f=80,asetrate=' +
    Math.round(pitch * 44100) +
    ',aresample=44100,atempo=' +
    (who ? 0.974 : 1.046) +
    ',loudnorm=I=-17:TP=-1.5:LRA=9'
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-v',
      'error',
      '-f',
      's16le',
      '-ar',
      '44100',
      '-ac',
      '1',
      '-i',
      '-',
      '-af',
      filter,
      '-ar',
      '32000',
      '-ac',
      '1',
      '-b:a',
      '80k',
      '-map_metadata',
      '-1',
      target,
    ],
    { input },
  )
}
async function worker() {
  while (work.length) {
    const { id, line, who, direction } = work.shift()
    if (process.argv.length > 2 && !process.argv.slice(2).includes(id)) continue
    const dest = 'public/voices/' + id + '.mp3'
    if (existsSync(dest)) continue
    const voice = voices[who]
    const req = {
      model_id: 'eleven_v3',
      text: '[' + direction + '] ' + line,
      voice_settings: {
        stability: 0.5,
        similarity_boost: 0.76,
        speed: who ? 1.04 : 1.1,
      },
    }
    const body = JSON.stringify(req)
    const path =
      raw +
      '/' +
      id +
      '-' +
      createHash('sha256')
        .update(voice + body)
        .digest('hex')
        .slice(0, 10) +
      '.mp3'
    if (!existsSync(path)) {
      if (!process.env.ELEVENLABS_API_KEY)
        throw new Error('Set the offline API key to record ' + id)
      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await fetch(
          'https://api.elevenlabs.io/v1/text-to-speech/' +
            voice +
            '?output_format=mp3_44100_128',
          {
            method: 'POST',
            headers: {
              'xi-api-key': process.env.ELEVENLABS_API_KEY,
              'content-type': 'application/json',
            },
            body,
            redirect: 'error',
          },
        )
        if (res.ok) {
          writeFileSync(path, new Uint8Array(await res.arrayBuffer()))
          console.log(id, Number(res.headers.get('character-cost')))
          break
        }
        if (res.status !== 429 || attempt === 3)
          throw new Error('Recording failed ' + id + ' HTTP ' + res.status)
        await wait(2500 * (attempt + 1))
      }
    }
    master(path, dest, who)
  }
}
await Promise.all([worker(), worker()])
