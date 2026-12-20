import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { manageSchool } from '../api/functionsClient'
import { courseKey, getClassTime } from '../utils/classGroups'
import { getCanonicalSubjectName, isCrashCourseSubject } from '../utils/subjectMetadata'

const field = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900'
const primary = 'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50'
const secondary = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50'
const label = person => person.name || person.displayName || person.studentName || person.email
const teacherRoute = (t, id) => ({ tier: t.classTiers?.[id], examBoard: t.classBoards?.[id] })
const assigned = (t, course) => t.subjects?.includes(course.subjectId) &&
  courseKey(teacherRoute(t, course.subjectId)) === courseKey(course)
const courseId = c => c.subjectId + ':' + courseKey(c)
const courseTitle = c => [c.name || c.subjectId, c.examBoard, c.tier || 'All levels'].join(' · ')
const tutorNames = (teachers, c) => teachers === null ? 'Tutor list unavailable'
  : teachers.filter(t => assigned(t, c)).map(label).join(', ') || 'No tutor assigned'

function listClasses(subjects, teachers, students) {
  const classes = new Map()
  for (const subject of subjects) {
    const id = subject.id
    const add = route => {
      const key = courseKey(route)
      const [board, level] = key.split('-')
      if (!['aqa', 'edexcel'].includes(board) || !['higher', 'foundation', 'all'].includes(level)) return
      const course = {
        subjectId: id, name: getCanonicalSubjectName(subject),
        tier: level === 'all' ? null : level === 'higher' ? 'Higher' : 'Foundation',
        examBoard: board === 'aqa' ? 'AQA' : 'Edexcel',
        timetable: getClassTime(subject, route)
      }
      classes.set(courseId(course), course)
    }
    for (const key of Object.keys(subject.classTimes || {})) {
      const [examBoard, tier] = key.split('-')
      add({ examBoard, tier: tier === 'all' ? null : tier })
    }
    teachers.filter(t => t.subjects?.includes(id)).forEach(t => add(teacherRoute(t, id)))
    students.filter(s => s.subjects?.includes(id)).forEach(s => add(s.subjectSettings?.[id]))
  }
  return [...classes.values()].sort((a, b) => courseTitle(a).localeCompare(courseTitle(b)))
}

function Input({ title, value, change, ...props }) {
  return <label className="block text-sm font-medium text-slate-700">{title}
    <input className={field} maxLength={120} value={value || ''} onChange={e => change(e.target.value)} {...props} />
  </label>
}

function AccountFields({ draft, patch }) {
  return <div className="grid gap-3 sm:grid-cols-2">
    <Input title="Full name" required value={draft.name} change={name => patch({ name })} />
    <Input title="Login email" type="email" required autoComplete="off" maxLength={254} value={draft.email} change={email => patch({ email })} />
    {!draft.uid && <Input title="Initial password" type="password" autoComplete="new-password" required minLength={8}
      value={draft.password} change={password => patch({ password })} />}
    {draft.action === 'saveStudent' && <Input title="School year" placeholder="Year 11" maxLength={40}
      value={draft.schoolYear} change={schoolYear => patch({ schoolYear })} />}
  </div>
}

function Enrolments({ draft, patch, classes, teachers }) {
  const update = (index, changes) => patch({ classes: draft.classes.map((c, i) => i === index ? { ...c, ...changes } : c) })
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Classes and study details</h3>
      <button type="button" className={secondary} onClick={() => patch({ classes: [...draft.classes, {}] })}>+ Add subject</button>
    </div>
    {classes.length === 0 && <p>Create a class in Classes first.</p>}
    {draft.classes.map((item, index) => {
      const current = classes.find(c => courseId(c) === courseId(item))
      return <div key={index} className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-medium">Class · one per subject
            <select className={field} required value={current ? courseId(item) : ''} onChange={e => {
              const next = classes.find(c => courseId(c) === e.target.value)
              if (next) update(index, { ...(item.subjectId !== next.subjectId ? { grade: '', texts: '', poems: '', notes: '' } : {}), ...next })
            }}>
              <option value="" disabled>{item.subjectId ? item.subjectId + ' · choose a class' : 'Choose a class'}</option>
              {classes.map(c => <option key={courseId(c)} value={courseId(c)}
                disabled={draft.classes.some((other, i) => i !== index && other.subjectId === c.subjectId)}>{courseTitle(c)}</option>)}
            </select>
          </label>
          <button type="button" className={secondary} onClick={() => patch({ classes: draft.classes.filter((_, i) => i !== index) })}>Remove</button>
        </div>
        {current && <p className="text-sm text-indigo-800">{tutorNames(teachers, current)} · {current.timetable || 'Time to be set'}</p>}
        <Input title="Current working grade" maxLength={40} value={item.grade} change={grade => update(index, { grade })} />
        {item.subjectId?.startsWith('english_') && <>
          <Input title="English texts" maxLength={500} value={item.texts} change={texts => update(index, { texts })} />
          <Input title="Poems" maxLength={500} value={item.poems} change={poems => update(index, { poems })} />
        </>}
        <label className="block text-sm font-medium">Study notes for the tutor
          <textarea className={field} maxLength={1000} value={item.notes || ''} onChange={e => update(index, { notes: e.target.value })} />
        </label>
      </div>
    })}
  </>
}

function ClassFields({ draft, patch, subjects, teachers }) {
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Subject
        <select className={field} required disabled={draft.editing} value={draft.subjectId || ''} onChange={e => {
          const subjectId = e.target.value
          patch({ subjectId, tier: subjectId.startsWith('english_') ? null : 'Higher',
            examBoard: subjectId.startsWith('maths') ? 'Edexcel' : 'AQA', tutorIds: [] })
        }}>
          <option value="" disabled>Choose subject</option>
          {subjects.map(s => <option key={s.id} value={s.id}>{getCanonicalSubjectName(s)} ({s.id})</option>)}
        </select>
      </label>
      <label>Exam board
        <select className={field} disabled={draft.editing} value={draft.examBoard} onChange={e => patch({ examBoard: e.target.value, tutorIds: [] })}>
          <option>AQA</option><option>Edexcel</option>
        </select>
      </label>
      {draft.tier && <label>Tier
        <select className={field} disabled={draft.editing} value={draft.tier} onChange={e => patch({ tier: e.target.value, tutorIds: [] })}>
          <option>Foundation</option><option>Higher</option>
        </select>
      </label>}
    </div>
    <Input title="Weekly timetable (UK time)" placeholder="Mondays 17:00–18:00, Thursdays 18:00–19:00"
      maxLength={250} value={draft.timetable} change={timetable => patch({ timetable })} />
    <fieldset>
      <legend className="font-semibold">Assigned tutors</legend>
      <p className="mb-2 text-sm text-slate-500">Each tutor can teach one class per subject. Unassign them from their previous class before moving them.</p>
      {teachers.length === 0 && <p>Create a tutor account first.</p>}
      {teachers.map(t => {
        const route = teacherRoute(t, draft.subjectId)
        const busy = t.subjects?.includes(draft.subjectId) && route.examBoard && route.tier && !assigned(t, draft)
        return <label key={t.id} className="flex items-center gap-2 py-1.5">
          <input type="checkbox" disabled={Boolean(busy)} checked={draft.tutorIds.includes(t.id)}
            onChange={e => patch({ tutorIds: e.target.checked ? [...draft.tutorIds, t.id] : draft.tutorIds.filter(id => id !== t.id) })} />
          {label(t)} {busy && <span className="text-xs text-slate-500">Assigned to {route.examBoard} {route.tier}</span>}
        </label>
      })}
    </fieldset>
  </>
}

export default function SchoolAdmin() {
  const [data, setData] = useState({})
  const [tab, setTab] = useState('Students')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const unsub = ['students', 'teachers', 'subjects'].map(name => onSnapshot(collection(db, name), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return
      const rows = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))
      setData(old => ({ ...old, [name]: rows }))
    }, err => {
      if (name === 'teachers' && err.code === 'permission-denied') {
        setData(old => ({ ...old, teachers: null }))
        setTab('Students')
        setDraft(null)
      } else {
        setLoadError('Could not load ' + name + '. ' + err.message)
      }
    }))
    return () => unsub.forEach(stop => stop())
  }, [])

  const start = next => { setDraft(next); setError(''); setNotice('') }
  const patch = changes => setDraft(old => ({ ...old, ...changes }))
  const { students, teachers, subjects } = data
  if (loadError) return <p role="alert">{loadError}</p>
  if (!students || teachers === undefined || !subjects) return <p role="status">Loading accounts…</p>
  const readOnly = teachers === null
  const available = subjects.filter(s => !isCrashCourseSubject(s))
  const classes = listClasses(available, teachers || [], students)
  const matches = text => text.toLowerCase().includes(query.trim().toLowerCase())
  const rows = (tab === 'Classes' ? classes : tab === 'Tutors' ? teachers : students)
    .filter(row => matches(tab === 'Classes' ? courseTitle(row) + ' ' + tutorNames(teachers, row) : label(row) + ' ' + row.email))
    .sort((a, b) => String(label(a)).localeCompare(String(label(b))))
  const newTutor = (name = '') => start({ action: 'createTutor', name })
  const editStudent = student => start({
    action: 'saveStudent', uid: student?.id, name: student ? label(student) : '',
    email: student?.email, schoolYear: student?.schoolYear,
    classes: student ? (student.subjects || []).map(subjectId => ({ ...student.subjectSettings?.[subjectId], subjectId })) : [{}]
  })
  const editClass = c => start({ action: 'saveClass', editing: Boolean(c), examBoard: 'AQA', tier: 'Higher',
    ...c, tutorIds: c ? teachers.filter(t => assigned(t, c)).map(t => t.id) : [] })

  async function save(remove = false) {
    if (readOnly) return
    const student = draft.action === 'saveStudent'
    if (remove && !window.confirm(student
      ? 'Delete ' + draft.name + ' permanently? This removes the login, profile, class memberships, personal materials and submissions.'
      : 'Remove this class, timetable and tutor assignments?')) return
    setSaving(true)
    setError('')
    try {
      if (draft.action === 'saveClass' && !draft.editing && classes.some(c => courseId(c) === courseId(draft))) {
        throw new Error('This class already exists. Open it from the class list to edit it.')
      }
      await manageSchool(remove && student ? { action: 'deleteStudent', uid: draft.uid } : { ...draft, remove })
      setDraft(null)
      setNotice(remove ? 'Removed successfully.' : draft.action === 'createTutor' ? 'Tutor created. Assign their classes under Classes.' : 'Changes saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    {readOnly && <div role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
      <strong>Read-only access.</strong> This Firebase project restricts the tutor list. You can view students and classes, but editing and tutor assignments are unavailable.
      {import.meta.env.DEV && <> For local testing with sample accounts, run <code>npm run dev:school</code>.</>}
    </div>}
    <nav className="mb-5 flex flex-wrap gap-2" aria-label="School administration">
      {(readOnly ? ['Students', 'Classes'] : ['Students', 'Classes', 'Tutors']).map(name => <button key={name} disabled={saving} aria-pressed={name === tab}
        className={tab === name ? primary : secondary} onClick={() => { start(null); setTab(name); setQuery('') }}>{name}</button>)}
    </nav>
    {notice && <p className="mb-3 text-sm text-green-800" role="status">{notice}</p>}
    {draft ? <form className="space-y-4" onSubmit={e => { e.preventDefault(); save() }}>
      <h2 className="text-xl font-bold">{readOnly ? 'View' : draft.uid || draft.editing ? 'Edit' : 'New'} {tab === 'Students' ? 'student' : tab === 'Classes' ? 'class' : 'tutor account'}</h2>
      <fieldset disabled={saving || readOnly} className="space-y-4">
        {tab === 'Classes' ? <ClassFields {...{ draft, patch, subjects: available, teachers }} /> : <AccountFields {...{ draft, patch }} />}
        {tab === 'Students' && <Enrolments {...{ draft, patch, classes, teachers }} />}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {readOnly ? <button type="button" className={secondary} onClick={() => start(null)}>Back to students</button> : <div className="flex flex-wrap gap-2">
        <button className={primary} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className={secondary} disabled={saving} onClick={() => start(null)}>Cancel</button>
        {(draft.uid || draft.editing) && <button type="button" disabled={saving} onClick={() => save(true)}
          className="ml-auto text-sm font-semibold text-red-700">{draft.uid ? 'Delete student account' : 'Remove class'}</button>}
      </div>}
    </form> : <>
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1"><Input title={'Search ' + tab.toLowerCase()} value={query} change={setQuery} type="search" /></div>
        {!readOnly && tab === 'Students' && <button className={primary} onClick={() => editStudent()}>+ Student</button>}
        {!readOnly && tab === 'Classes' && <button className={primary} onClick={() => editClass()}>+ Class</button>}
        {tab === 'Tutors' && <button className={primary} onClick={() => newTutor()}>+ Tutor</button>}
      </div>
      {tab === 'Tutors' && <div className="mb-3 flex flex-wrap gap-2">
        {['Hamza', 'Isam'].filter(name => !teachers.some(t => label(t)?.split(' ')[0].toLowerCase() === name.toLowerCase())).map(name =>
          <button key={name} className={secondary} onClick={() => newTutor(name)}>Set up {name}’s account</button>)}
      </div>}
      {!rows.length && <p className="text-sm text-slate-500">No matching {tab.toLowerCase()}.</p>}
      <ul className="divide-y divide-slate-100">
        {rows.map(row => <li key={row.id || courseId(row)} className="flex items-center justify-between gap-3 py-3">
          <div className="min-w-0 break-words">
            <h3 className="font-semibold text-slate-900">{tab === 'Classes' ? courseTitle(row) : label(row)}</h3>
            <p className="text-sm text-slate-600">{tab === 'Classes'
              ? tutorNames(teachers, row) + ' · ' + (row.timetable || 'Time to be set') + ' · ' +
                students.filter(s => s.subjects?.includes(row.subjectId) && courseKey(s.subjectSettings?.[row.subjectId]) === courseKey(row)).length + ' students'
              : row.email + ' · ' + (row.subjects?.length || 0) + ' subjects'}</p>
          </div>
          {tab === 'Students' && <button className={secondary} onClick={() => editStudent(row)}>{readOnly ? 'View' : 'Edit'}</button>}
          {!readOnly && tab === 'Classes' && <button className={secondary} onClick={() => editClass(row)}>Edit</button>}
        </li>)}
      </ul>
    </>}
  </section>
}
