import { readFileSync, writeFileSync } from 'node:fs'
import zoom from '../functions/hamza-zoom-recordings.js'

const configPath = new URL('../functions/hamza-zoom-config.local', import.meta.url)

async function prepare() {
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  for (const name of ['accountId', 'clientId', 'clientSecret', 'webhookSecret']) {
    if (typeof config[name] !== 'string' || !config[name].trim()) {
      throw new Error(`Fill in ${name} in functions/hamza-zoom-config.local first`)
    }
  }
  const token = await zoom.getZoomAccessToken(config)
  const hostIds = new Set()
  const verifiedMeetingIds = []
  for (const [meetingId, subject] of Object.entries(zoom.MEETINGS)) {
    const response = await fetch(`https://api.zoom.us/v2/meetings/${meetingId}`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000)
    })
    if (response.status === 404 && process.argv.includes('--allow-partial')) {
      console.log(`${subject}: meeting no longer exists in Zoom; imports disabled for this meeting`)
      continue
    }
    if (!response.ok) throw new Error(`${subject} meeting verification returned HTTP ${response.status}`)
    const meeting = await response.json()
    if (!meeting.host_id || String(meeting.id) !== meetingId) throw new Error(`Could not verify ${subject} meeting`)
    hostIds.add(meeting.host_id)
    verifiedMeetingIds.push(meetingId)
    console.log(`${subject}: verified; automatic recording is ${meeting.settings?.auto_recording || 'unknown'}`)
  }
  if (hostIds.size !== 1) throw new Error('The three class meetings have different Zoom hosts. Check the meeting assignments before activation.')
  const [hostId] = hostIds
  if (config.hostId && config.hostId !== hostId) throw new Error('The verified Zoom host differs from the configured host')
  writeFileSync(configPath, JSON.stringify({ ...config, hostId, verifiedMeetingIds }, null, 2) + '\n')
  console.log(`Verified ${verifiedMeetingIds.length} class meetings. The private configuration is ready for Firebase Secret Manager.`)
}

prepare().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
