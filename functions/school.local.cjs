// From the repo root, use firebase emulators:exec --config firebase.school-test.json
// --project demo-school-local --only auth,firestore "node functions/school.local.cjs"
const assert = require('node:assert/strict')
const path = require('node:path')
const { once } = require('node:events')
const projectId = 'demo-school-local'
const { FIREBASE_AUTH_EMULATOR_HOST: authHost, FIRESTORE_EMULATOR_HOST: dbHost } = process.env
assert.equal(authHost, '127.0.0.1:19099')
assert.equal(dbHost, '127.0.0.1:18080')
assert.equal(process.env.GCLOUD_PROJECT, projectId)
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId })
delete process.env.GOOGLE_APPLICATION_CREDENTIALS

const handlers = require('./index')
const admin = require('firebase-admin')
const express = require('express')
const { initializeApp } = require('firebase/app')
const { getAuth, connectAuthEmulator, signInWithEmailAndPassword } = require('firebase/auth')
const { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, setLogLevel } = require('firebase/firestore')
const db = admin.firestore()
const auth = admin.auth()
const password = 'Local-only-1234'
const english = { subjectId: 'english_lit_001', tier: null, examBoard: 'AQA', grade: '6', texts: 'Macbeth', poems: 'Ozymandias' }
const maths = { subjectId: 'maths_001', tier: 'Higher', examBoard: 'Edexcel', grade: '7', notes: 'Practise factorising quadratics' }
const failures = []
let baseUrl

async function check(number, label, run) {
  try {
    await run()
    console.log('PASS', number, label)
  } catch (error) {
    failures.push(number)
    console.log('FAIL', number, label, '-', error.message.split('\n').slice(0, 4).join(' ').slice(0, 270))
  }
}

async function client(email) {
  const app = initializeApp({ projectId, apiKey: 'demo-key' }, email || 'anonymous')
  const localAuth = getAuth(app)
  connectAuthEmulator(localAuth, 'http://' + authHost, { disableWarnings: true })
  const store = getFirestore(app)
  connectFirestoreEmulator(store, '127.0.0.1', 18080)
  const user = email && (await signInWithEmailAndPassword(localAuth, email, password)).user
  return { auth: localAuth, db: store, uid: user?.uid, token: await user?.getIdToken() }
}

async function api(actor, endpoint, body) {
  const response = await fetch(baseUrl + '/' + endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json',
      ...(actor?.token ? { Authorization: 'Bearer ' + actor.token } : {}) },
    body: JSON.stringify(body)
  })
  return { status: response.status, body: await response.json() }
}
async function success(actor, endpoint, body) {
  const result = await api(actor, endpoint, body)
  assert.equal(result.status, 200, JSON.stringify(result.body))
  return result.body
}
const denied = promise => assert.rejects(promise, { code: 'permission-denied' })
const roster = async actor => (await success(actor, 'getTeacherClassRoster', { subjectId: maths.subjectId })).students

// Compile only the panel for jsdom. Use the real connected Firebase SDK in place
// of the production configuration and route functionsClient to loopback.
async function renderPanel(account, directory = false) {
  const { JSDOM } = require('jsdom')
  const dom = new JSDOM('<!doctype html><body></body>', { url: baseUrl + '/admin' })
  global.window = dom.window
  global.document = dom.window.document
  global.HTMLElement = dom.window.HTMLElement
  global.Node = dom.window.Node
  global.localSchoolFirebase = account
  const { outputFiles } = await require('esbuild').build({
    entryPoints: [path.resolve(directory ? 'src/components/SchoolAdmin.jsx' : 'src/pages/Admin.jsx')], bundle: true, write: false,
    packages: 'external', platform: 'node', format: 'cjs', jsx: 'automatic',
    define: { 'import.meta.env': JSON.stringify({ VITE_FUNCTIONS_BASE_URL: baseUrl }) },
    plugins: [{ name: 'local-firebase', setup(builder) {
      builder.onLoad({ filter: /[\\/]src[\\/]firebase\.js$/ }, () => ({
        contents: 'export const { auth, db } = globalThis.localSchoolFirebase'
      }))
    } }]
  })
  const module = { exports: {} }
  new Function('module', 'exports', 'require', outputFiles[0].text)(module, module.exports, require)
  const React = require('react')
  const { MemoryRouter } = require('react-router-dom')
  const { render, fireEvent, waitFor } = require('@testing-library/react')
  const view = render(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
    React.createElement(module.exports.default)))
  const until = predicate => waitFor(() => {
    if (!predicate()) throw Error('Panel did not reach expected state')
  }, { timeout: 6000 })
  await until(() => view.queryByText(directory ? 'Tutors' : 'Teacher Panel'))
  return { ...view, until, fireEvent }
}

async function run() {
  setLogLevel('silent')
  const app = express()
  app.use(express.json())
  for (const name of ['manageSchool', 'getTeacherClassRoster', 'getClassMaterials', 'createRecording', 'getR2DownloadUrl', 'createR2AdminUpload']) app.post('/' + name, handlers[name])
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  baseUrl = 'http://127.0.0.1:' + server.address().port
  const root = await auth.createUser({ email: 'admin@example.test', password })
  await db.doc('admins/' + root.uid).set({ role: 'admin' })
  const administrator = await client(root.email)
  const manage = async body => (await success(administrator, 'manageSchool', body)).uid
  const createTutor = async (name, course, subjectName) => {
    await db.doc('subjects/' + course.subjectId).set({ name: subjectName })
    const email = name.toLowerCase() + '@example.test'
    await manage({ action: 'createTutor', email, name, password, classes: [course] })
    return client(email)
  }
  const tutor = await createTutor('TutorOne', maths, 'Maths')
  const other = await createTutor('TutorTwo', english, 'English Literature')
  const anon = await client()
  const input = { action: 'saveStudent', name: 'Local Student', email: 'student@example.test', password,
    schoolYear: 'Year 11', classes: [maths, english] }
  let uid, student, panel, profileId
  await check(1, 'multiple subjects and login', async () => {
    uid = await manage(input)
    student = await client(input.email)
    assert.equal(student.uid, uid)
    const saved = (await getDoc(doc(student.db, 'students', uid))).data()
    assert.deepEqual(saved.subjects, [maths.subjectId, english.subjectId])
    assert.equal(saved.subjectSettings[english.subjectId].texts, 'Macbeth')
    assert.equal(saved.password, undefined)
  })
  if (process.argv.includes('--tutors')) {
    for (const action of ['createTutor', 'updateTutor', 'deleteTutor']) {
      assert.equal((await api(tutor, 'manageSchool', { action, uid: other.uid })).status, 403)
    }
    for (const target of [administrator, student]) {
      await assert.rejects(manage({ action: 'deleteTutor', uid: target.uid }), /dedicated tutor/)
      assert.ok(await auth.getUser(target.uid))
    }
    console.log('PASS admin-only actions and protected account types')
    const view = await renderPanel(administrator, true)
    const click = label => view.fireEvent.click(view.getByText(label))
    const fill = (label, value) => view.fireEvent.change(view.getByLabelText(label), { target: { value } })
    click('Tutors')
    click('Add tutor')
    fill('Full name', 'New Tutor')
    fill('Login email', 'new@example.test')
    fill('Initial password', password)
    view.fireEvent.click(view.getByLabelText('Maths'))
    click('Create tutor')
    await view.until(() => view.queryByLabelText('Edit New Tutor'))
    const created = await auth.getUserByEmail('new@example.test')
    const ref = db.doc('teachers/' + created.uid)
    await ref.update({ permissions: ['view_recordings'], classTutor: false })
    await db.doc('classes/local').set({ tutorIds: [created.uid, tutor.uid], subjectId: maths.subjectId })
    await db.doc('resources/archive').set({ createdBy: created.uid, title: 'Keep' })
    view.fireEvent.click(view.getByLabelText('Edit New Tutor'))
    assert.equal(view.queryByLabelText('Initial password'), null)
    fill('Full name', 'Edited Tutor')
    fill('Login email', 'edited@example.test')
    fill('Maths tier', 'Foundation')
    click('Save changes')
    await view.until(() => view.queryByLabelText('Edit Edited Tutor'))
    const updated = (await ref.get()).data()
    assert.equal((await auth.getUserByEmail('edited@example.test')).uid, created.uid)
    assert.equal(updated.classTiers[maths.subjectId], 'Foundation')
    assert.deepEqual(updated.permissions, ['view_recordings'])
    assert.equal(updated.classTutor, false)
    assert.deepEqual((await db.doc('classes/local').get()).data().tutorIds, [tutor.uid])
    console.log('PASS admin form create, edit, class reassignment and permissions')
    view.fireEvent.click(view.getByLabelText('Edit Edited Tutor'))
    window.confirm = () => false
    click('Delete tutor account')
    assert.ok((await ref.get()).exists)
    window.confirm = () => true
    click('Delete tutor account')
    await view.until(() => view.queryByText('Tutor account deleted.'))
    assert.ok(!(await ref.get()).exists)
    await assert.rejects(auth.getUser(created.uid), { code: 'auth/user-not-found' })
    assert.ok((await db.doc('resources/archive').get()).exists)
    assert.ok((await db.doc('students/' + uid).get()).exists)
    const audit = await db.collection('auditLogs').where('tutorId', '==', created.uid).get()
    assert.equal(audit.size, 3)
    assert.ok(audit.docs.every(item => item.data().actor === administrator.uid))
    console.log('PASS cancellation, deletion, content retention and audit records')
    view.unmount()
    server.close()
    return failures.length ? 1 : 0
  }
  if (process.argv.includes('--materials')) {
    // The SDK only signs URLs here. Never upload or fetch a real object.
    Object.assign(process.env, { R2_ACCOUNT_ID: 'local', R2_ACCESS_KEY_ID: 'test',
      R2_SECRET_ACCESS_KEY: 'demo-only', R2_BUCKET_NAME: 'local' })
    const list = actor => success(actor, 'getClassMaterials', { subjectId: maths.subjectId, types: ['recording', 'homework', 'resource'] })
    const review = (actor, id, status) => updateDoc(doc(actor.db, 'recordings', id), {
      approvalStatus: status, reviewedAt: serverTimestamp(), reviewedBy: actor.uid
    })
    const upload = await success(tutor, 'createR2AdminUpload', { ...maths,
      uploadType: 'recording', fileName: 'test.mp4', contentType: 'video/mp4' })
    assert.match(upload.uploadUrl, /if-none-match/i)
    const { id } = await success(tutor, 'createRecording', { ...maths,
      r2Key: upload.r2Key, title: 'Lesson', approvalStatus: 'approved' })
    const download = () => api(student, 'getR2DownloadUrl', { collection: 'recordings', documentId: id })
    assert.equal((await list(tutor)).recording[0].approvalStatus, 'pending')
    assert.equal((await list(student)).recording.length, 0)
    assert.equal((await download()).status, 403)
    await denied(review(tutor, id, 'approved'))
    await denied(review(student, id, 'approved'))
    await review(administrator, id, 'approved')
    assert.equal((await list(student)).recording[0].id, id)
    assert.equal((await download()).status, 200)
    await review(administrator, id, 'rejected')
    assert.equal((await download()).status, 403)
    console.log('PASS recording creation, approval, withdrawal and download authorization')
    for (const source of ['recordings', 'homeworks', 'resources', 'studentRecordings', 'studentHomeworks', 'studentResources']) {
      const target = source.startsWith('student') ? { studentId: uid } : {}
      await db.doc(source + '/wrong').set({ ...maths, ...target, tier: 'Foundation', approvalStatus: 'approved' })
      await db.doc(source + '/wrongBoard').set({ ...maths, ...target, examBoard: 'AQA', approvalStatus: 'approved' })
      await denied(getDoc(doc(student.db, source, 'wrong')))
      await denied(getDoc(doc(tutor.db, source, 'wrongBoard')))
    }
    await db.doc('recordings/legacy').set({ ...maths })
    await db.doc('studentRecordings/mine').set({ ...maths, studentId: uid, approvalStatus: 'approved', r2Key: 'local' })
    assert.deepEqual((await list(student)).recording.map(r => r.id), ['mine'])
    assert.deepEqual((await list(student)).homework, [])
    assert.deepEqual((await list(student)).resource, [])
    console.log('PASS direct reads blocked, cross-board and cross-tier materials excluded')
    const group = { ...maths, classGroup: 'y11-a' }
    await manage({ ...group, action: 'saveClass', tutorIds: [], timetable: 'Monday' })
    await manage({ ...input, uid, classes: [group] })
    assert.deepEqual(await roster(tutor), [])
    assert.deepEqual((await list(student)).recording, [])
    assert.equal((await api(student, 'getR2DownloadUrl', { collection: 'studentRecordings', documentId: 'mine' })).status, 403)
    await manage({ ...maths, action: 'saveClass', tutorIds: [], editing: true })
    await manage({ ...group, action: 'saveClass', tutorIds: [tutor.uid], editing: true })
    assert.equal((await roster(tutor))[0].id, uid)
    await db.doc('homeworks/assigned').set({ ...group, createdBy: tutor.uid })
    assert.equal((await list(student)).homework[0].id, 'assigned')
    await deleteDoc(doc(tutor.db, 'homeworks', 'assigned'))
    console.log('PASS group transfer, personal file revocation, tutor register and ownership')
    server.close()
    return failures.length ? 1 : 0
  }
  await check(2, 'student without login', async () => {
    const before = (await auth.listUsers()).users.length
    const profile = { action: 'saveStudent', name: 'Profile Only', classes: [english] }
    const result = await api(administrator, 'manageSchool', profile)
    if (result.status === 200) profileId = result.body.uid
    else {
      console.log('  Without email:', result.body.error)
      profileId = await manage({ ...profile, email: 'contact@example.test' })
    }
    assert.equal((await auth.listUsers()).users.length, before)
    assert.ok((await db.doc('students/' + profileId).get()).exists)
  })
  await check(3, 'link an existing login to a profile', async () => {
    // If case 2 failed, seed a profile to exercise linking independently.
    if (!profileId) {
      profileId = 'local-profile'
      await db.doc('students/' + profileId).set({ name: 'Profile Only', subjects: [english.subjectId],
        subjectSettings: { [english.subjectId]: english } })
    }
    const account = await auth.createUser({ email: 'existing@example.test', password })
    await manage({ action: 'saveStudent', name: 'Profile Only', uid: profileId, email: account.email, classes: [english] })
    const linked = await client(account.email)
    assert.equal(linked.uid, account.uid)
    assert.equal((await getDoc(doc(linked.db, 'students', account.uid))).data().name, 'Profile Only')
  })
  const outside = await manage({ ...input, name: 'Other Student', email: 'outside@example.test',
    classes: [{ ...maths, tier: 'Foundation' }] })
  await check(4, 'automatic class placement and tutor panel', async () => {
    assert.deepEqual((await roster(tutor)).map(s => s.id), [uid])
    const second = await success(other, 'getTeacherClassRoster', { subjectId: english.subjectId })
    assert.ok(second.students.some(s => s.id === uid && s.poems === english.poems))
    panel = await renderPanel(tutor)
    await panel.until(() => panel.queryByLabelText('View profile for ' + input.name))
  })
  await check(5, 'read-only academic profile', async () => {
    const [profile] = await roster(tutor)
    assert.equal(profile.grade, '7')
    assert.equal(profile.email, undefined)
    assert.equal(profile.subjectSettings, undefined)
    await denied(updateDoc(doc(tutor.db, 'students', uid), { name: 'Edited' }))
    panel.fireEvent.click(panel.getByLabelText('View profile for ' + input.name))
    await panel.until(() => panel.queryByText('7', { selector: 'dd' }))
    assert.ok(panel.getByText(maths.notes))
    assert.ok(!panel.container.textContent.includes(english.poems))
    assert.ok(!panel.container.textContent.includes(input.email))
  })
  await check(6, 'unassigned profile denied', async () => {
    assert.ok(!(await roster(tutor)).some(s => s.id === outside))
    await denied(getDoc(doc(tutor.db, 'students', outside)))
    assert.equal((await api(tutor, 'getTeacherClassRoster', { subjectId: english.subjectId })).status, 403)
    assert.ok(!panel.queryByText('Other Student'))
  })
  await check(7, 'grade refresh without reload', async () => {
    await manage({ ...input, uid, classes: [{ ...maths, grade: '9' }, english] })
    assert.equal((await roster(tutor))[0].grade, '9')
    await panel.until(() => panel.queryByText('9', { selector: 'dd' }))
  })
  const materials = ['homeworks', 'resources']
  for (const collection of [...materials, 'recordings']) {
    for (const [id, author] of [['own', tutor], ['foreign', other]]) {
      await db.doc(collection + '/' + id).set({ ...maths, createdBy: author.uid, title: 'Local ' + id,
        date: new Date(), createdAt: new Date(), approvalStatus: 'approved' })
    }
  }
  await check(8, 'delete own homework and resources', async () => {
    for (const name of materials) {
      await deleteDoc(doc(tutor.db, name, 'own'))
      assert.ok(!(await db.doc(name + '/own').get()).exists)
    }
  })
  await check(9, 'other tutor uploads protected', async () => {
    for (const name of materials) {
      await denied(updateDoc(doc(tutor.db, name, 'foreign'), { createdBy: tutor.uid }))
      await denied(deleteDoc(doc(tutor.db, name, 'foreign')))
      assert.ok((await db.doc(name + '/foreign').get()).exists)
    }
  })
  await check(10, 'recording approval and deletion denied', async () => {
    await denied(updateDoc(doc(tutor.db, 'recordings', 'own'), { approvalStatus: 'approved' }))
    await denied(deleteDoc(doc(tutor.db, 'recordings', 'foreign')))
    console.log('  Approval and foreign recording deletion denied')
    await deleteDoc(doc(tutor.db, 'recordings', 'own')).catch(err => {
      if (err.code !== 'permission-denied') throw err
    })
    assert.ok((await db.doc('recordings/own').get()).exists, 'Tutor deleted their own recording')
  })
  await check(11, 'admin access and management', async () => {
    for (const name of [...materials, 'recordings']) {
      const ref = doc(administrator.db, name, 'foreign')
      assert.ok((await getDoc(ref)).exists())
      await updateDoc(ref, { title: 'Admin edit' })
      await deleteDoc(ref)
    }
    await manage({ action: 'deleteStudent', uid: outside })
    assert.ok(!(await db.doc('students/' + outside).get()).exists)
    await assert.rejects(auth.getUser(outside), { code: 'auth/user-not-found' })
  })
  await check(12, 'removal revokes tutor and student access', async () => {
    await manage({ ...input, uid, classes: [english] })
    assert.deepEqual(await roster(tutor), [])
    await denied(getDoc(doc(student.db, 'subjects', maths.subjectId)))
    assert.ok((await getDoc(doc(student.db, 'subjects', english.subjectId))).exists())
    await panel.until(() => !panel.queryByText(input.name) && panel.queryByText(/0 enrolled/))
  })
  await check(13, 'legacy account, settings and recording', async () => {
    const legacy = await auth.createUser({ email: 'legacy@example.test', password })
    const ref = db.doc('students/' + legacy.uid)
    await ref.set({ displayName: 'Legacy', hiddenRecordingIds: ['hidden'], subjects: [maths.subjectId],
      subjectSettings: { [maths.subjectId]: { tier: 'Higher', examBoard: 'Edexcel', legacyValue: 42 } } })
    await db.doc('recordings/old').set({ subjectId: maths.subjectId, title: 'Old recording' })
    const old = await client(legacy.email)
    await denied(getDoc(doc(old.db, 'recordings', 'old')))
    assert.ok((await db.doc('recordings/old').get()).exists())
    assert.ok((await roster(tutor)).some(s => s.name === 'Legacy'))
    await manage({ ...input, name: 'Legacy Edited', uid: legacy.uid, email: legacy.email, classes: [maths] })
    await panel.until(() => panel.queryByLabelText('View profile for Legacy Edited'))
    const current = (await ref.get()).data()
    assert.equal(current.subjectSettings[maths.subjectId].legacyValue, 42)
    assert.deepEqual(current.hiddenRecordingIds, ['hidden'])
    assert.equal((await signInWithEmailAndPassword(old.auth, legacy.email, password)).user.uid, legacy.uid)
  })
  // Disconnect the panel before attempting forbidden writes on the same client.
  // Otherwise latency compensation displays uncommitted edits until rules reject them.
  panel?.unmount()
  await check(14, 'unauthorised Firestore and HTTP requests', async () => {
    for (const actor of [anon, student, tutor]) {
      await denied(setDoc(doc(actor.db, 'admins', actor.uid || 'anonymous'), { role: 'admin' }))
      await denied(setDoc(doc(actor.db, 'teachers', actor.uid || 'anonymous'), { subjects: [english.subjectId] }))
      await denied(setDoc(doc(actor.db, 'students', 'new-profile'), { name: 'Forbidden' }))
      const result = await api(actor, 'manageSchool', { action: 'deleteStudent', uid, role: 'admin' })
      assert.equal(result.status, actor.uid ? 403 : 401)
    }
    for (const actor of [anon, student]) {
      await denied(getDoc(doc(actor.db, 'students', 'local-profile')))
      assert.equal((await api(actor, 'getTeacherClassRoster', { subjectId: maths.subjectId })).status, 403)
    }
    assert.ok((await db.doc('students/' + uid).get()).exists)
  })
  server.close()
  console.log('Local checks:', 14 - failures.length, 'passed. Failed:', failures.join(', ') || 'none')
  return failures.length ? 1 : 0
}

run().then(code => process.exit(code), error => { console.error(error); process.exit(2) })
