const { test } = require('node:test')
const assert = require('node:assert/strict')
const { rosterEntry, studentFields, teacherAssignment, manageSchool } = require('./school')
const { assertTeacherClassMaterialAccess } = require('./teacher-material-access')

const id = 'english_lit_001'
const english = { subjectId: id, tier: null, examBoard: 'AQA', grade: '6', texts: 'Macbeth', poems: 'Ozymandias' }
const maths = { subjectId: 'maths_001', examBoard: 'Edexcel', tier: 'Higher', grade: '7' }
const teacher = teacherAssignment({}, id, english, true)
const student = { name: 'Test', email: 'private@example.org', ...studentFields({ schoolYear: 'Year 11', classes: [english, maths] }) }

test('only the assigned course and academic fields reach a tutor', () => {
  assert.deepEqual(rosterEntry('s', student, id, teacher), {
    id: 's', name: 'Test', schoolYear: 'Year 11', tier: '', examBoard: 'AQA',
    grade: '6', texts: 'Macbeth', poems: 'Ozymandias', notes: ''
  })
  assert.equal(rosterEntry('s', student, maths.subjectId, teacher), null)
  assert.equal(rosterEntry('s', student, id, { ...teacher, classBoards: { [id]: 'Edexcel' } }), null)
  assert.equal(rosterEntry('s', student, id, teacherAssignment(teacher, id, english, false)), null)
  assert.equal(rosterEntry('s', { ...student, subjects: [] }, id, teacher), null)
})

test('student edits replace enrolment and preserve other settings for retained subjects', () => {
  const updated = studentFields({ classes: [maths] }, { subjectSettings: { maths_001: { existing: true } } })
  assert.deepEqual(updated.subjects, [maths.subjectId])
  assert.equal(updated.subjectSettings.maths_001.existing, true)
  assert.equal(updated.subjectSettings[id], undefined)
  assert.throws(() => studentFields({ classes: [maths, maths] }))
  assert.throws(() => studentFields({ classes: [{ ...maths, tier: '' }] }))
})

test('new tutor permissions work for Higher and cannot cross tiers', () => {
  const higher = { ...teacherAssignment({}, maths.subjectId, maths, true), classTutor: true,
    permissions: ['upload_homework', 'upload_recordings', 'upload_resources'] }
  assert.equal(rosterEntry('s', student, maths.subjectId, higher).grade, '7')
  const foundation = { ...maths, tier: 'Foundation' }
  assert.throws(() => teacherAssignment(higher, maths.subjectId, foundation, true))
  assert.equal(rosterEntry('s', student, maths.subjectId, teacherAssignment({}, maths.subjectId, foundation, true)), null)
  for (const materialType of ['recording', 'resource', 'homework']) {
    assert.doesNotThrow(() => assertTeacherClassMaterialAccess(higher, { ...maths, materialType, action: 'upload' }))
    assert.throws(() => assertTeacherClassMaterialAccess(higher, { ...foundation, materialType, action: 'upload' }))
  }
})

test('staff accounts cannot be deleted through student management', async () => {
  const db = { collection: () => ({ doc: uid => uid }), getAll: async () => [{ exists: true }, { exists: false }, { exists: true }] }
  await assert.rejects(manageSchool(db, {}, { action: 'deleteStudent', uid: 'teacher' }), /Only student/)
})

test('failed profile creation rolls back the new login', async () => {
  let removed
  const auth = { createUser: async () => ({ uid: 'new' }), deleteUser: async uid => { removed = uid } }
  const db = { collection: () => ({ doc: uid => uid }), runTransaction: async () => { throw Error('write failed') } }
  await assert.rejects(manageSchool(db, auth, { action: 'createTutor', name: 'Tutor', email: 'test@example.org', password: 'test-only', classes: [maths] }), /write failed/)
  assert.equal(removed, 'new')
})

test('tutor creation requires distinct subjects and saves the chosen boards and tiers', async () => {
  const input = { action: 'createTutor', name: 'Tutor', email: 'test@example.org', password: 'test-only' }
  for (const [classes, message] of [[[], /at least one/], [[maths, maths], /one class/], [[{ ...maths, tier: null }], /tier/]]) {
    await assert.rejects(manageSchool({}, {}, { ...input, classes }), message)
  }
  let saved
  const db = {
    collection: name => ({ doc: id => name + '/' + id }),
    runTransaction: fn => fn({
      getAll: async (...refs) => refs.map(() => ({ exists: true })),
      create: (ref, data) => { assert.equal(ref, 'teachers/new'); saved = data }
    })
  }
  const auth = { createUser: async () => ({ uid: 'new' }) }
  await manageSchool(db, auth, { ...input, classes: [maths, english] })
  assert.deepEqual(saved.subjects, [maths.subjectId, id])
  assert.deepEqual(saved.classIds, ['maths_001:edexcel-higher', 'english_lit_001:aqa-all-levels'])
  assert.equal(rosterEntry('s', student, id, saved).grade, '6')
  assert.equal(rosterEntry('s', student, maths.subjectId, saved).grade, '7')
  assert.equal(rosterEntry('s', student, 'physics_001', saved), null)
})

test('named classes separate years and parallel groups even on the same route', () => {
  const group = { ...maths, classGroup: 'y10-a' }
  const tutor = teacherAssignment({}, maths.subjectId, group, true)
  const profile = studentFields({ schoolYear: 'Year 10', classes: [group] })
  const read = student => rosterEntry('s', student, maths.subjectId, tutor)
  assert.equal(read(profile).grade, '7')
  assert.equal(read({ ...profile, schoolYear: 'Year 11' }), null)
  assert.equal(read(studentFields({ schoolYear: '10', classes: [{ ...group, classGroup: 'y10-b' }] })), null)
  assert.throws(() => studentFields({ schoolYear: 'Year 11', classes: [group] }), /School year/)
})
