const { test } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { TUTOR_UID, assignedCourse, validSignature, matchingEvent, selectVideos, createWebhook, createProcessor } = require('./hamza-zoom-recordings')
const { mayReadMaterial } = require('./material-access')

const config = { accountId: 'account', hostId: 'host', webhookSecret: 'test-secret', verifiedMeetingIds: ['85353031553'] }
const event = {
  event: 'recording.completed',
  payload: { account_id: config.accountId, object: { id: 85353031553, uuid: '/occurrence', host_id: config.hostId } }
}
const teacher = {
  subjects: ['biology_001'], classTiers: { biology_001: 'Higher' },
  classBoards: { biology_001: 'AQA' }, permissions: ['upload_recordings']
}

function signedRequest(body, timestamp = String(Math.floor(Date.now() / 1000))) {
  const rawBody = Buffer.from(JSON.stringify(body))
  const signature = 'v0=' + crypto.createHmac('sha256', config.webhookSecret)
    .update(`v0:${timestamp}:${rawBody}`).digest('hex')
  return { method: 'POST', body, rawBody, get: name => ({ 'x-zm-request-timestamp': timestamp, 'x-zm-signature': signature })[name] }
}

test('only the configured Zoom account, host and class meetings qualify', () => {
  assert.equal(matchingEvent(event, config).meetingId, '85353031553')
  assert.equal(matchingEvent(event, { ...config, hostId: 'other-host' }), null)
  assert.equal(matchingEvent(event, { ...config, accountId: 'other-account' }), null)
  assert.equal(matchingEvent(event, { ...config, hostId: '' }), null)
  assert.equal(matchingEvent(event, { ...config, verifiedMeetingIds: [] }), null)
  const unrelated = structuredClone(event)
  unrelated.payload.object.id = 89250640537
  assert.equal(matchingEvent(unrelated, config), null)
  unrelated.payload.object.id = 89121648473
  assert.equal(matchingEvent(unrelated, config), null)
  assert.equal(matchingEvent({ ...event, event: 'meeting.ended' }, config), null)
})

test('the webhook requires a fresh signature and queues one job per occurrence', async () => {
  const req = signedRequest(event)
  assert.equal(validSignature(req, config.webhookSecret), true)
  assert.equal(validSignature(req, 'incorrect'), false)
  assert.equal(validSignature(signedRequest(event, '1000000000'), config.webhookSecret), false)
  const jobs = new Map()
  const db = { collection: () => ({ doc: id => ({ create: async data => {
    if (jobs.has(id)) throw Object.assign(new Error('duplicate'), { code: 6 })
    jobs.set(id, data)
  } }) }) }
  const webhook = createWebhook({ getDb: () => db, getConfig: () => config })
  const res = { sendStatus: code => code }
  assert.equal(await webhook(req, res), 204)
  assert.equal(await webhook(req, res), 204)
  assert.equal(jobs.size, 1)
  assert.equal(await webhook(signedRequest(event, '1000000000'), res), 401)
  assert.equal(await webhook(signedRequest({ event: 'meeting.ended' }), res), 204)
  assert.equal(jobs.size, 1)
})

test('class changes disable the mapping and recording access uses enrolled class membership', () => {
  const course = assignedCourse(teacher, '85353031553')
  assert.equal(course.subjectId, 'biology_001')
  assert.equal(assignedCourse({ ...teacher, classGroups: { biology_001: 'y11-a' } }, '85353031553'), null)
  assert.equal(assignedCourse({ ...teacher, classTiers: { biology_001: 'Foundation' } }, '85353031553'), null)
  assert.equal(assignedCourse({ ...teacher, disabled: true }, '85353031553'), null)
  assert.equal(assignedCourse({ ...teacher, permissions: [] }, '85353031553'), null)
  const material = { ...course, approvalStatus: 'approved', visibility: 'subject' }
  const student = { subjects: ['biology_001'], subjectSettings: { biology_001: course } }
  const read = profile => mayReadMaterial({ profile, uid: 'student' }, 'recording', 'recordings', 'video', material)
  assert.equal(read(student), true)
  assert.equal(read({ ...student, subjectSettings: { biology_001: { ...course, tier: 'Foundation' } } }), false)
  assert.equal(read({ ...student, subjectSettings: { biology_001: { ...course, examBoard: 'Edexcel' } } }), false)
  assert.equal(read({ ...student, subjects: [] }), false)
})

test('only completed MP4s from the preferred layout are imported, retaining split parts', () => {
  const video = (id, layout, start) => ({ id, file_type: 'MP4', status: 'completed', file_size: 20, recording_type: layout, recording_start: start })
  const files = [video('gallery', 'gallery_view', '1'), video('screen-2', 'shared_screen_with_speaker_view', '2'),
    video('screen-1', 'shared_screen_with_speaker_view', '1'), { ...video('audio', 'shared_screen_with_speaker_view', '1'), file_type: 'M4A' }]
  assert.deepEqual(selectVideos(files).map(file => file.id), ['screen-1', 'screen-2'])
})

test('the processor uploads the whole video before publishing the class recording, and handles duplicate delivery', async t => {
  const jobPath = 'hamzaZoomRecordingJobs/job'
  const records = new Map([
    [jobPath, { ...matchingEvent(event, config), status: 'queued', attempts: 0 }],
    [`teachers/${TUTOR_UID}`, teacher]
  ])
  const doc = path => ({
    path, id: path.split('/').at(-1), get: async () => ({ data: () => records.get(path) }),
    update: async changes => records.set(path, { ...records.get(path), ...changes })
  })
  const db = {
    doc, collection: name => ({ doc: id => doc(`${name}/${id}`) }),
    runTransaction: async fn => fn({ get: ref => ref.get(), update: (ref, data) => ref.update(data), create: (ref, data) => {
      assert.equal(records.has(ref.path), false)
      records.set(ref.path, data)
    } })
  }
  const bytes = Buffer.from('test recording')
  const file = { id: 'mp4', file_type: 'MP4', status: 'completed', file_size: bytes.length,
    recording_type: 'shared_screen', download_url: 'https://zoom.us/recording/test', recording_start: '2026-12-20T18:00:00Z' }
  t.mock.method(globalThis, 'fetch', async url => {
    const address = String(url)
    if (address === 'https://zoom.us/oauth/token') return Response.json({ access_token: 'test-token' })
    if (address.startsWith('https://api.zoom.us/')) return Response.json({
      ...event.payload.object, topic: 'Biology lesson', recording_files: [file]
    })
    assert.equal(address, file.download_url)
    return new Response(bytes, { headers: { 'content-type': 'video/mp4' } })
  })
  const commands = []
  const r2 = { send: async command => {
    commands.push(command.constructor.name)
    switch (command.constructor.name) {
      case 'HeadObjectCommand': throw Object.assign(new Error('missing'), { $metadata: { httpStatusCode: 404 } })
      case 'CreateMultipartUploadCommand': return { UploadId: 'upload' }
      case 'UploadPartCommand': assert.deepEqual(command.input.Body, bytes); return { ETag: 'part' }
      case 'CompleteMultipartUploadCommand':
        assert.equal([...records.keys()].some(key => key.startsWith('recordings/')), false)
        return {}
      default: throw new Error('Unexpected R2 command')
    }
  } }
  const processor = createProcessor({
    getDb: () => db, getAuth: () => ({ getUser: async () => ({ disabled: false }) }),
    getConfig: () => ({ ...config, clientId: 'app', clientSecret: 'secret', autoApprove: true }),
    getR2Client: () => r2, getR2Configuration: () => ({ bucket: 'private', prefix: 'materials' }),
    resolveR2AcademicRoute: () => ({ subject: 'biology', board: 'aqa', tier: 'higher' }), uploadOwner: () => 'owner'
  })
  await processor({ ref: doc(jobPath) })
  const published = [...records.entries()].filter(([key]) => key.startsWith('recordings/'))
  assert.equal(published.length, 1)
  assert.equal(published[0][1].approvalStatus, 'approved')
  assert.equal(published[0][1].createdBy, TUTOR_UID)
  assert.equal(records.get(jobPath).status, 'completed')
  await processor({ ref: doc(jobPath) })
  assert.equal(commands.length, 4)
})
