const { courseKey: classKey, courseId, teacherCourse: tutorCourse, yearMatches, classGroup } = require('./course.cjs')
const { FieldValue } = require('firebase-admin/firestore')

const clean = (value, limit = 120) => {
  if (value == null) return ''
  if (typeof value !== 'string' || value.trim().length > limit) throw new Error('Invalid field or text too long')
  return value.trim()
}

function validId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) throw new Error('Invalid account or subject ID')
  return value
}

function course(subjectId, settings) {
  validId(subjectId)
  const { examBoard, tier } = settings
  const group = classGroup(settings.classGroup)
  if (!['AQA', 'Edexcel'].includes(examBoard)) throw new Error('Select an exam board')
  if (subjectId.startsWith('english_')) {
    if (examBoard !== 'AQA') throw new Error('English classes must use AQA')
    return { examBoard, tier: null, classGroup: group }
  }
  if (!['Higher', 'Foundation'].includes(tier)) throw new Error('Select a tier')
  return { examBoard, tier, classGroup: group }
}

function studentExamBoard(value, fallback) {
  const board = clean(value || fallback, 20)
  if (!['AQA', 'Edexcel'].includes(board)) throw new Error('Select a student exam board')
  return board
}

function rosterEntry(id, student, subjectId, teacher) {
  const setting = student.subjectSettings?.[subjectId]
  const assigned = tutorCourse(teacher, subjectId)
  if (!teacher.subjects?.includes(subjectId) || !student.subjects?.includes(subjectId) ||
      !assigned.examBoard || !assigned.tier || !setting || !yearMatches(setting.classGroup, student.schoolYear) || classKey(assigned) !== classKey(setting)) return null
  // Only the academic fields for this class cross the tutor boundary.
  return {
    id, name: student.name || student.displayName || student.studentName || 'Student',
    schoolYear: student.schoolYear || '', examBoard: setting.studentExamBoard || setting.examBoard,
    tier: setting.tier || '', grade: setting.grade || '', texts: setting.texts || '',
    poems: setting.poems || '', notes: setting.notes || ''
  }
}

function studentFields(input, existing = {}) {
  const subjectSettings = {}
  if (!Array.isArray(input.classes) || !input.classes.length) throw new Error('Assign at least one class')
  for (const item of input.classes) {
    const id = validId(item.subjectId)
    if (Object.hasOwn(subjectSettings, id)) throw new Error('Select one class per subject')
    if (!yearMatches(item.classGroup, input.schoolYear)) throw new Error('School year must match the assigned class')
    const classSettings = course(id, item)
    subjectSettings[id] = {
      ...existing.subjectSettings?.[id], ...classSettings,
      studentExamBoard: studentExamBoard(item.studentExamBoard, classSettings.examBoard),
      grade: clean(item.grade, 40), texts: clean(item.texts, 500),
      poems: clean(item.poems, 500), notes: clean(item.notes, 1000)
    }
  }
  const schoolYear = clean(input.schoolYear, 40)
  return {
    schoolYear, subjects: Object.keys(subjectSettings), subjectSettings,
    hideMaterialsBeforeRegistration: true,
    ...(schoolYear !== existing.schoolYear ? { schoolYearSetAt: FieldValue.serverTimestamp() } : {})
  }
}

function teacherAssignment(teacher, subjectId, route, selected) {
  const subjects = new Set(teacher.subjects || [])
  const classGroups = { ...teacher.classGroups }
  const classBoards = { ...teacher.classBoards }
  const classTiers = { ...teacher.classTiers }
  const currentlyAssigned = subjects.has(subjectId)
  const sameClass = currentlyAssigned && classKey(tutorCourse(teacher, subjectId)) === classKey(route)
  if (sameClass === selected) return null
  if (selected) {
    if (currentlyAssigned && classBoards[subjectId] && classTiers[subjectId]) {
      throw new Error('Unassign this tutor from their other class for this subject first')
    }
    subjects.add(subjectId)
    classGroups[subjectId] = route.classGroup || ''
    classBoards[subjectId] = route.examBoard
    classTiers[subjectId] = route.tier || 'all-levels'
  } else {
    subjects.delete(subjectId)
    delete classGroups[subjectId]
    delete classBoards[subjectId]
    delete classTiers[subjectId]
  }
  const assignments = { classBoards, classTiers, classGroups }
  return { subjects: [...subjects], ...assignments,
    classIds: [...subjects].map(id => courseId(id, tutorCourse(assignments, id))),
    classes: [...subjects].map(id => ({ subjectId: id, tier: classTiers[id] || null,
      examBoard: classBoards[id] || null, classGroup: classGroups[id] || '' })) }
}

function tutorFields(classes, existing, retained = []) {
  if (!Array.isArray(classes) || (!existing && !classes.length)) throw new Error('Choose at least one subject for this tutor')
  let profile = { subjects: [], classIds: [], classBoards: {}, classTiers: {}, classGroups: {}, classes: [] }
  // Keep historical assignments that are no longer offered in the editor.
  for (const id of existing?.subjects || []) {
    if (retained.includes(id)) profile = teacherAssignment(profile, id, tutorCourse(existing, id), true)
  }
  for (const item of classes) {
    const id = validId(item?.subjectId)
    if (profile.subjects.includes(id)) throw new Error('Choose one class per subject')
    if (id.includes('crash') || id === '__proto__') throw new Error('Invalid tutor subject')
    profile = teacherAssignment(profile, id, course(id, item), true)
  }
  if (existing) return profile
  return {
    ...profile, classTutor: true, role: 'teacher',
    permissions: ['view_recordings', 'upload_recordings', 'view_homework', 'upload_homework', 'view_resources', 'upload_resources']
  }
}

async function saveClass(db, input) {
  const id = validId(input.subjectId)
  const route = course(id, input)
  const key = classKey(route)
  const tutorIds = new Set(input.remove ? [] : input.tutorIds.map(validId))
  await db.runTransaction(async tx => {
    const subject = await tx.get(db.collection('subjects').doc(id))
    if (!subject.exists) throw new Error('Unknown subject')
    const teachers = await tx.get(db.collection('teachers'))
    if (input.remove) {
      const students = await tx.get(db.collection('students').where('subjects', 'array-contains', id))
      if (students.docs.some(s => classKey(s.data().subjectSettings?.[id] || {}) === key)) {
        throw new Error('Move enrolled students before removing this class')
      }
    }
    const classTimes = { ...subject.data().classTimes }
    if (!input.editing && !input.remove && Object.hasOwn(classTimes, key)) throw new Error('Class already exists')
    if (input.remove) delete classTimes[key]
    else classTimes[key] = clean(input.timetable, 250)
    tx.update(subject.ref, { classTimes })
    for (const tutor of teachers.docs) {
      const changes = teacherAssignment(tutor.data(), id, route, tutorIds.delete(tutor.id))
      if (changes) tx.update(tutor.ref, changes)
      else if (tutor.data().subjects?.includes(id)) tx.update(tutor.ref, { rosterUpdatedAt: FieldValue.serverTimestamp() })
    }
    if (tutorIds.size) throw new Error('Unknown tutor')
  })
}

function refreshRosters(tx, teachers, ids) {
  for (const tutor of teachers.docs) {
    if (tutor.data().subjects?.some(id => ids.includes(id))) {
      tx.update(tutor.ref, { rosterUpdatedAt: FieldValue.serverTimestamp() })
    }
  }
}

// Directory documents are optional snapshots, rebuilt from students by the class directory.
async function invalidateDirectory(tx, db, uid) {
  const groups = await tx.get(db.collection('classGroups'))
  for (const group of groups.docs) {
    const students = group.data().students || []
    const remaining = students.filter(s => s.id !== uid)
    if (remaining.length === students.length) continue
    if (remaining.length) tx.update(group.ref, { students: remaining, studentCount: remaining.length })
    else tx.delete(group.ref)
  }
  tx.delete(db.collection('studentClassLists').doc(uid))
}

async function ensureStudent(db, uid) {
  const [student, admin, tutor] = await db.getAll(...['students', 'admins', 'teachers'].map(c => db.collection(c).doc(uid)))
  if (!student.exists || admin.exists || tutor.exists) throw new Error('Only student accounts can be changed here')
  return student
}

async function ensureTutor(db, uid, reader = db) {
  const [teacher, admin, student] = await reader.getAll(
    ...['teachers', 'admins', 'students'].map(name => db.collection(name).doc(uid))
  )
  if (!teacher.exists || admin.exists || student.exists) throw new Error('Only dedicated tutor accounts can be changed here')
  return teacher
}

function logTutorAction(tx, db, actor, action, uid) {
  if (actor) tx.create(db.collection('auditLogs').doc(), {
    actor, action, tutorId: uid, createdAt: FieldValue.serverTimestamp()
  })
}

async function saveAccount(db, auth, input, tutor = false, actor) {
  const displayName = clean(input.name)
  const email = clean(input.email, 254).toLowerCase()
  if (!displayName || !email) throw new Error('Name and email are required')
  const editing = tutor ? input.action === 'updateTutor' : Boolean(input.uid)
  const existing = editing ? await (tutor ? ensureTutor : ensureStudent)(db, validId(input.uid)) : null
  const profile = tutor ? tutorFields(input.classes, existing?.data(), input.retainedSubjects) : studentFields(input, existing?.data())
  const previous = editing ? await auth.getUser(input.uid) : null
  if (!editing && (typeof input.password !== 'string' || input.password.length < 8)) throw new Error('Use at least eight characters for the password')
  const user = editing
    ? await auth.updateUser(input.uid, { email, displayName })
    : await auth.createUser({ email, displayName, password: input.password })
  try {
    const ref = db.collection(tutor ? 'teachers' : 'students').doc(user.uid)
    await db.runTransaction(async tx => {
      const data = { ...profile, name: displayName, displayName, email, updatedAt: FieldValue.serverTimestamp() }
      const ids = tutor ? input.classes.map(item => item.subjectId) : profile.subjects
      const subjects = ids.length ? await tx.getAll(...ids.map(id => db.collection('subjects').doc(id))) : []
      if (subjects.some(s => !s.exists)) throw new Error('Unknown subject')
      subjects.forEach((subject, index) => {
        const id = ids[index]
        const route = tutor ? tutorCourse(profile, id) : profile.subjectSettings[id]
        if (route.classGroup && !Object.hasOwn(subject.data().classTimes || {}, classKey(route))) {
          throw new Error('This class no longer exists. Choose an available class.')
        }
      })
      if (tutor) {
        if (editing) {
          const current = await ensureTutor(db, user.uid, tx)
          if (!current.updateTime.isEqual(existing.updateTime)) throw new Error('Tutor changed. Reload and try again.')
          await reconcileTutorClasses(tx, db, current, profile)
        }
        logTutorAction(tx, db, actor, input.action, user.uid)
      } else {
        const teachers = await tx.get(db.collection('teachers'))
        if (editing) {
          const current = await tx.get(ref)
          if (!current.exists || !current.updateTime.isEqual(existing.updateTime)) throw new Error('Student changed. Reload and try again.')
          await invalidateDirectory(tx, db, user.uid)
        }
        refreshRosters(tx, teachers, [...profile.subjects, ...(existing?.data().subjects || [])])
      }
      if (editing) tx.update(ref, data)
      else tx.create(ref, { ...data, createdAt: FieldValue.serverTimestamp() })
    })
  } catch (error) {
    if (editing) await auth.updateUser(user.uid, { email: previous.email, emailVerified: previous.emailVerified, displayName: previous.displayName || null })
    else await auth.deleteUser(user.uid)
    throw error
  }
  return user.uid
}

async function removeStudent(db, auth, input) {
  const uid = validId(input.uid)
  const student = await ensureStudent(db, uid)
  // Auth deletion is retryable if the database operation fails.
  await auth.deleteUser(uid).catch(error => {
    if (error.code !== 'auth/user-not-found') throw error
  })
  await db.runTransaction(async tx => {
    const teachers = await tx.get(db.collection('teachers'))
    const classes = await tx.get(db.collection('classes').where('studentIds', 'array-contains', uid))
    const personal = await Promise.all(['studentHomeworks', 'studentRecordings', 'studentResources', 'submissions', 'classSubmissions']
      .map(name => tx.get(db.collection(name).where('studentId', '==', uid))))
    await invalidateDirectory(tx, db, uid)
    for (const group of classes.docs) {
      tx.update(group.ref, { studentIds: FieldValue.arrayRemove(uid) })
      tx.delete(group.ref.collection('students').doc(uid))
    }
    for (const teacher of teachers.docs) tx.delete(teacher.ref.collection('students').doc(uid))
    for (const result of personal) for (const item of result.docs) tx.delete(item.ref)
    refreshRosters(tx, teachers, student.data().subjects || [])
    tx.delete(student.ref)
  })
}

async function reconcileTutorClasses(tx, db, teacher, next) {
  const previous = teacher.data()
  const memberships = await tx.get(db.collection('classes').where('tutorIds', 'array-contains', teacher.id))
  const removed = (previous.subjects || []).filter(id =>
    !next?.subjects.includes(id) || classKey(tutorCourse(previous, id)) !== classKey(tutorCourse(next, id)))
  // Some older classes are inferred solely from a tutor. Keep the timetable entry
  // when their last tutor leaves, without creating a new class collection.
  const subjects = removed.length ? await tx.getAll(...removed.map(id => db.collection('subjects').doc(id))) : []
  for (const subject of subjects) {
    const route = tutorCourse(previous, subject.id)
    if (!subject.exists || !route.examBoard || !route.tier) continue
    const times = subject.data().classTimes || {}
    const key = classKey(route)
    if (!Object.hasOwn(times, key)) tx.update(subject.ref, { classTimes: { ...times, [key]: '' } })
  }
  for (const group of memberships.docs) {
    const id = group.data().subjectId
    if (!next || removed.includes(id) || removed.some(subjectId =>
      group.id === courseId(subjectId, tutorCourse(previous, subjectId)) ||
      group.id === subjectId + '_' + (previous.classTiers?.[subjectId] === 'all-levels' ? 'all' : previous.classTiers?.[subjectId]?.toLowerCase())
    )) tx.update(group.ref, { tutorIds: FieldValue.arrayRemove(teacher.id) })
  }
}

async function removeTutor(db, auth, input, actor) {
  const uid = validId(input.uid)
  await ensureTutor(db, uid)
  // Keep the profile available for a retry if Firebase Auth or the transaction fails.
  await auth.deleteUser(uid).catch(error => {
    if (error.code !== 'auth/user-not-found') throw error
  })
  await db.runTransaction(async tx => {
    const teacher = await ensureTutor(db, uid, tx)
    await reconcileTutorClasses(tx, db, teacher, null)
    tx.delete(teacher.ref)
    logTutorAction(tx, db, actor, input.action, uid)
  })
}

async function manageSchool(db, auth, input, actor) {
  switch (input.action) {
    case 'saveClass': return saveClass(db, input)
    case 'saveStudent': return saveAccount(db, auth, input)
    case 'createTutor':
    case 'updateTutor': return saveAccount(db, auth, input, true, actor)
    case 'deleteTutor': return removeTutor(db, auth, input, actor)
    case 'deleteStudent': return removeStudent(db, auth, input)
    default: throw new Error('Unknown action')
  }
}

module.exports = { manageSchool, rosterEntry, studentFields, teacherAssignment }
