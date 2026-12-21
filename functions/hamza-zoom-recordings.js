const crypto = require('node:crypto')
const {
  HeadObjectCommand, CreateMultipartUploadCommand, UploadPartCommand,
  CompleteMultipartUploadCommand, AbortMultipartUploadCommand
} = require('@aws-sdk/client-s3')
const { FieldValue, Timestamp } = require('firebase-admin/firestore')
const { courseKey, teacherCourse } = require('./course.cjs')
const { assertTeacherClassMaterialAccess } = require('./teacher-material-access')

// Verified against Hamza's MySchola tutor account and existing class links.
const TUTOR_UID = 'FIAOPLD3aNbNC9AdJvGFQmzWl0p1'
const MEETINGS = {
  '85353031553': 'biology_001',
  '82539769232': 'chemistry_001',
  '89245151127': 'physics_001'
}
const JOBS = 'hamzaZoomRecordingJobs'
const PART_SIZE = 32 * 1024 * 1024
const MAX_ATTEMPTS = 5
const LEASE_MS = 10 * 60 * 1000
const LAYOUTS = [
  'shared_screen_with_speaker_view', 'shared_screen_with_gallery_view',
  'shared_screen', 'active_speaker', 'gallery_view'
]

const digest = value => crypto.createHash('sha256').update(value).digest('hex')
const hmac = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('hex')

function expectedCourse(meetingId) {
  if (!Object.hasOwn(MEETINGS, meetingId)) return null
  return { subjectId: MEETINGS[meetingId], examBoard: 'AQA', tier: 'Higher', classGroup: '' }
}

function assignedCourse(teacher, meetingId) {
  const course = expectedCourse(meetingId)
  if (!course || !teacher || teacher.active === false || teacher.disabled === true) return null
  if (courseKey(teacherCourse(teacher, course.subjectId)) !== courseKey(course)) return null
  try {
    assertTeacherClassMaterialAccess(teacher, { ...course, materialType: 'recording', action: 'upload' })
    return course
  } catch {
    return null
  }
}

function validSignature(req, secret, now = Date.now()) {
  const timestamp = req.get('x-zm-request-timestamp') || ''
  const signature = req.get('x-zm-signature') || ''
  if (!/^\d{10}$/.test(timestamp) || !/^v0=[a-f0-9]{64}$/.test(signature) || !Buffer.isBuffer(req.rawBody)) return false
  if (Math.abs(now - Number(timestamp) * 1000) > 5 * 60 * 1000) return false
  const expected = 'v0=' + hmac(secret, `v0:${timestamp}:${req.rawBody.toString('utf8')}`)
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
}

function matchingEvent(body, config) {
  const meeting = body?.payload?.object
  const meetingId = String(meeting?.id || '')
  if (body?.event !== 'recording.completed' || !config.accountId || !config.hostId ||
      body.payload.account_id !== config.accountId || meeting?.host_id !== config.hostId ||
      !Array.isArray(config.verifiedMeetingIds) || !config.verifiedMeetingIds.includes(meetingId) ||
      !expectedCourse(meetingId) || typeof meeting.uuid !== 'string' || !meeting.uuid.trim() || meeting.uuid.length > 200) return null
  return { meetingId, occurrenceId: meeting.uuid, accountId: config.accountId, hostId: config.hostId }
}

function createWebhook({ getDb, getConfig }) {
  return async (req, res) => {
    if (req.method !== 'POST') return res.sendStatus(405)
    const config = getConfig()
    if (!config.webhookSecret) return res.sendStatus(503)
    if (req.body?.event === 'endpoint.url_validation') {
      const plainToken = req.body.payload?.plainToken
      if (typeof plainToken !== 'string' || !plainToken || plainToken.length > 256) return res.sendStatus(400)
      return res.json({ plainToken, encryptedToken: hmac(config.webhookSecret, plainToken) })
    }
    if (!validSignature(req, config.webhookSecret)) return res.sendStatus(401)
    const event = matchingEvent(req.body, config)
    if (!event) return res.sendStatus(204)
    const job = getDb().collection(JOBS).doc(digest(event.occurrenceId))
    try {
      await job.create({ ...event, status: 'queued', attempts: 0, createdAt: FieldValue.serverTimestamp() })
    } catch (error) {
      // Zoom retries events. A completed or rejected recording must never be republished by a retry.
      if (error.code !== 6 && error.code !== 'already-exists') {
        console.error('Unable to queue Hamza Zoom recording', error.code)
        return res.sendStatus(503)
      }
    }
    return res.sendStatus(204)
  }
}

async function getZoomAccessToken(config) {
  if (!config.clientId || !config.clientSecret) throw new Error('Zoom OAuth configuration is missing')
  const tokenResponse = await fetch('https://zoom.us/oauth/token', {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ grant_type: 'account_credentials', account_id: config.accountId }),
    signal: AbortSignal.timeout(20000)
  })
  if (!tokenResponse.ok) throw new Error(`Zoom authentication returned ${tokenResponse.status}`)
  const { access_token: token } = await tokenResponse.json()
  if (!token) throw new Error('Zoom did not provide an access token')
  return token
}

async function zoomRecordings(config, occurrenceId) {
  const token = await getZoomAccessToken(config)
  let id = encodeURIComponent(occurrenceId)
  if (occurrenceId.startsWith('/') || occurrenceId.includes('//')) id = encodeURIComponent(id)
  const response = await fetch(`https://api.zoom.us/v2/meetings/${id}/recordings`, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw new Error(`Zoom recordings API returned ${response.status}`)
  return { meeting: await response.json(), token }
}

function selectVideos(files) {
  const videos = (files || []).filter(file => file.file_type === 'MP4' && file.status === 'completed' &&
    typeof file.id === 'string' && file.id && Number.isSafeInteger(file.file_size) && file.file_size > 0)
  const layout = LAYOUTS.find(type => videos.some(file => file.recording_type === type)) || videos[0]?.recording_type
  return videos.filter(file => file.recording_type === layout)
    .sort((a, b) => String(a.recording_start).localeCompare(String(b.recording_start)))
}

async function uploadVideo(client, bucket, key, file, token) {
  try {
    const existing = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }))
    if (existing.ContentLength !== file.file_size || existing.ContentType !== 'video/mp4') {
      throw new Error('Existing R2 recording has unexpected size or type')
    }
    return
  } catch (error) {
    if (error.$metadata?.httpStatusCode !== 404) throw error
  }

  const url = new URL(file.download_url)
  if (url.protocol !== 'https:' || !(url.hostname === 'zoom.us' || url.hostname.endsWith('.zoom.us'))) {
    throw new Error('Invalid Zoom recording download URL')
  }
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8 * 60 * 1000)
  })
  if (!response.ok || !response.body || !/^(video\/mp4|application\/octet-stream|binary\/octet-stream)/i.test(response.headers.get('content-type') || '')) {
    throw new Error(`Zoom video download returned ${response.status} or an invalid content type`)
  }

  const { UploadId } = await client.send(new CreateMultipartUploadCommand({
    Bucket: bucket, Key: key, ContentType: 'video/mp4', ContentDisposition: 'inline'
  }))
  const parts = []
  const buffer = Buffer.allocUnsafe(PART_SIZE)
  let filled = 0
  let total = 0
  const uploadPart = async () => {
    const partNumber = parts.length + 1
    const { ETag } = await client.send(new UploadPartCommand({
      Bucket: bucket, Key: key, UploadId, PartNumber: partNumber,
      Body: buffer.subarray(0, filled), ContentLength: filled
    }))
    parts.push({ PartNumber: partNumber, ETag })
    filled = 0
  }
  try {
    for await (const chunk of response.body) {
      let offset = 0
      total += chunk.length
      if (total > file.file_size) throw new Error('Zoom video exceeds the expected file size')
      while (offset < chunk.length) {
        const length = Math.min(PART_SIZE - filled, chunk.length - offset)
        buffer.set(chunk.subarray(offset, offset + length), filled)
        offset += length
        filled += length
        if (filled === PART_SIZE) await uploadPart()
      }
    }
    if (total !== file.file_size) throw new Error('Incomplete Zoom video download')
    if (filled) await uploadPart()
    await client.send(new CompleteMultipartUploadCommand({
      Bucket: bucket, Key: key, UploadId, MultipartUpload: { Parts: parts }
    }))
  } catch (error) {
    await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: key, UploadId })).catch(() => {})
    throw error
  }
}

function createProcessor({ getDb, getAuth, getConfig, getR2Client, getR2Configuration, resolveR2AcademicRoute, uploadOwner }) {
  return async snapshot => {
    const db = getDb()
    const jobRef = snapshot.ref
    const job = await db.runTransaction(async tx => {
      const current = (await tx.get(jobRef)).data()
      if (!current || ['completed', 'skipped', 'failed'].includes(current.status)) return null
      if (current.status === 'processing' && current.leaseUntil?.toMillis() > Date.now()) throw new Error('Zoom recording upload is already processing')
      const attempts = current.attempts + 1
      if (attempts > MAX_ATTEMPTS) {
        tx.update(jobRef, { status: 'failed', finishedAt: FieldValue.serverTimestamp() })
        return null
      }
      tx.update(jobRef, { status: 'processing', attempts, leaseUntil: Timestamp.fromMillis(Date.now() + LEASE_MS) })
      return { ...current, attempts }
    })
    if (!job) return

    const skip = reason => jobRef.update({ status: 'skipped', reason, finishedAt: FieldValue.serverTimestamp() })
    const config = getConfig()
    const tutorRef = db.doc(`teachers/${TUTOR_UID}`)
    try {
      if (job.accountId !== config.accountId || job.hostId !== config.hostId || !config.verifiedMeetingIds?.includes(job.meetingId)) {
        return await skip('Zoom account, host or verified meetings changed')
      }
      const teacher = (await tutorRef.get()).data()
      const user = await getAuth().getUser(TUTOR_UID).catch(error => {
        if (error.code === 'auth/user-not-found') return null
        throw error
      })
      const course = assignedCourse(teacher, job.meetingId)
      if (!course || !user || user.disabled) return await skip('Hamza is no longer assigned to this class')
      const { meeting, token } = await zoomRecordings(config, job.occurrenceId)
      if (meeting.host_id !== config.hostId || String(meeting.id) !== job.meetingId || meeting.uuid !== job.occurrenceId) {
        return await skip('Zoom recording did not match the selected class meeting')
      }
      const files = selectVideos(meeting.recording_files)
      if (!files.length) return await skip('No completed MP4 recording')

      const storage = getR2Configuration()
      const route = resolveR2AcademicRoute(course)
      const recordings = []
      for (const [index, file] of files.entries()) {
        const id = 'zoom-' + digest(JSON.stringify([job.occurrenceId, file.id]))
        const r2Key = [storage.prefix, 'admin-materials', route.subject, route.board, route.tier, 'videos',
          `${uploadOwner(TUTOR_UID, course.classGroup)}-${id}.mp4`].join('/')
        await uploadVideo(getR2Client(), storage.bucket, r2Key, file, token)
        const date = new Date(file.recording_start || meeting.start_time)
        const title = String(meeting.topic || `${route.subject} lesson`).trim().slice(0, 200) || `${route.subject} lesson`
        recordings.push({ id, data: {
          ...course, title: title + (files.length > 1 ? ` (Part ${index + 1})` : ''),
          approvalStatus: config.autoApprove ? 'approved' : 'pending',
          approvedAt: config.autoApprove ? FieldValue.serverTimestamp() : null,
          visibility: 'subject', studentId: null, videoUrl: null,
          date: Number.isFinite(date.getTime()) ? Timestamp.fromDate(date) : FieldValue.serverTimestamp(),
          createdAt: FieldValue.serverTimestamp(), createdBy: TUTOR_UID, createdByRole: 'teacher',
          storageProvider: 'r2', r2Key, source: 'zoom', zoomMeetingId: job.meetingId
        } })
      }
      await db.runTransaction(async tx => {
        const [current, currentTutor] = await Promise.all([tx.get(jobRef), tx.get(tutorRef)])
        if (current.data()?.status !== 'processing' || current.data()?.attempts !== job.attempts) return
        if (!assignedCourse(currentTutor.data(), job.meetingId)) {
          tx.update(jobRef, { status: 'skipped', reason: 'Class assignment changed during upload', finishedAt: FieldValue.serverTimestamp() })
          return
        }
        recordings.forEach(recording => tx.create(db.collection('recordings').doc(recording.id), recording.data))
        tx.update(jobRef, { status: 'completed', recordingCount: recordings.length, finishedAt: FieldValue.serverTimestamp() })
      })
    } catch (error) {
      // Keep tokens, download links, and student data out of logs and the job document.
      console.error('Hamza Zoom upload failed', { jobId: jobRef.id, attempt: job.attempts, code: error.code || error.name })
      const lastAttempt = job.attempts >= MAX_ATTEMPTS
      await jobRef.update({ status: lastAttempt ? 'failed' : 'queued', updatedAt: FieldValue.serverTimestamp() })
      if (!lastAttempt) throw new Error('Hamza Zoom recording upload failed; retrying')
    }
  }
}

module.exports = { JOBS, TUTOR_UID, MEETINGS, getZoomAccessToken, assignedCourse, validSignature, matchingEvent, selectVideos, createWebhook, createProcessor }
