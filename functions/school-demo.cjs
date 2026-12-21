// Run the dashboard and its two school endpoints against disposable local data.
const assert = require('node:assert/strict')
const { execSync } = require('node:child_process')
const { existsSync } = require('node:fs')
const path = require('node:path')
const projectId = 'demo-school-local'

const password = 'Local-only-1234'

async function seed() {
  const { manageSchool } = require('./school')
  const admin = require('firebase-admin')
  const db = admin.firestore()
  const auth = admin.auth()
  const owner = await auth.createUser({ email: 'admin@example.test', password })
  await db.doc('admins/' + owner.uid).set({ role: 'admin' })
  const classes = [
    { subjectId: 'maths_001', name: 'Maths', examBoard: 'Edexcel', tier: 'Foundation', grade: '4' },
    { subjectId: 'english_lit_001', name: 'English Literature', examBoard: 'AQA', tier: null, grade: '6', texts: 'Macbeth' }
  ]
  for (const course of classes) {
    await db.doc('subjects/' + course.subjectId).set({ name: course.name })
  }
  await manageSchool(db, auth, {
    action: 'createTutor', name: 'Demo Tutor', email: 'tutor@example.test', password, classes
  })
  await manageSchool(db, auth, {
    action: 'saveStudent', name: 'Demo Student', schoolYear: 'Year 11',
    email: 'student@example.test', password, classes
  })

}

async function serve() {
  assert.equal(process.env.GCLOUD_PROJECT, projectId)
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:19099')
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:18080')
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId })
  delete process.env.GOOGLE_APPLICATION_CREDENTIALS
  const handlers = require('./index')
  const reuse = process.argv.includes('--reuse')
  if (!reuse) await seed()
  const port = reuse ? 5175 : 5174
  const express = require('express')
  const api = express()
  api.use(express.json())
  for (const endpoint of ['manageSchool', 'getTeacherClassRoster', 'getClassMaterials']) {
    api.post('/' + endpoint, handlers[endpoint])
  }
  api.use((req, res) => res.status(404).json({ error: 'This feature is unavailable in the local school demo.' }))

  process.env.VITE_FIREBASE_PROJECT_ID = projectId
  process.env.VITE_FIREBASE_API_KEY = 'demo-key'
  process.env.VITE_FUNCTIONS_BASE_URL = '/school-api'
  const { createServer } = await import('vite')
  const vite = await createServer({
    cacheDir: 'node_modules/.vite-school-' + port,
    server: { host: '127.0.0.1', port, strictPort: true },
    plugins: [{
      name: 'local-school-api',
      configureServer(server) {
        server.middlewares.use('/school-api', api)
      }
    }]
  })
  await vite.listen()
  console.log('Local school demo at http://127.0.0.1:' + port + '/login')
  console.log('Use admin@example.test or tutor@example.test with password ' + password)
  console.log('Sample data resets when the emulators stop.')
}

if (process.argv.includes('--serve')) {
  serve().catch(error => { console.error(error); process.exit(1) })
} else {
  const cache = path.resolve('node_modules/.cache')
  if (existsSync(path.join(cache, 'cloud-firestore-emulator-v1.20.2.jar'))) {
    process.env.FIREBASE_EMULATORS_PATH = cache
  }
  process.env.GCLOUD_PROJECT = projectId
  execSync('firebase emulators:exec --project demo-school-local --config firebase.school-test.json --only auth,firestore "node functions/school-demo.cjs --serve"', { stdio: 'inherit' })
}
