import { teacherCourse as teacherRoute, courseFromKey, groupLabel, yearMatches } from '../../functions/course.mjs'
import { useEffect, useState } from 'react'
import {
  ArrowLeft, Atom, BookOpen, Calculator, CalendarDays, Check, ChevronRight, Clock3,
  Eye, EyeOff, FlaskConical, GraduationCap, Leaf, LibraryBig, Pencil, Plus, RefreshCw, Search, UserRound, Users
} from 'lucide-react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { manageSchool } from '../api/functionsClient'
import { courseKey, getClassTime } from '../utils/classGroups'
import { getCanonicalSubjectName, isCrashCourseSubject } from '../utils/subjectMetadata'

const control = 'block min-w-0 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
const field = 'mt-1.5 ' + control
const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50'
const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700'
const label = person => person.name || person.displayName || person.studentName || person.email || 'Unnamed'
const assigned = (t, course) => t.subjects?.includes(course.subjectId) &&
  courseKey(teacherRoute(t, course.subjectId)) === courseKey(course)
const courseId = c => c.subjectId + ':' + courseKey(c)
const courseTitle = c => [c.name || c.subjectId, c.examBoard, c.tier || 'All levels', groupLabel(c.classGroup)].join(' · ')
const tutorNames = (teachers, c) => teachers === null ? 'Tutor list unavailable'
  : teachers.filter(t => assigned(t, c)).map(label).join(', ') || 'No tutor assigned'

function listClasses(subjects, teachers, students) {
  const classes = new Map()
  for (const subject of subjects) {
    const id = subject.id
    const add = route => {
      const settings = courseFromKey(courseKey(route))
      if (!settings) return
      const course = { ...settings, subjectId: id, name: getCanonicalSubjectName(subject),
        timetable: getClassTime(subject, settings) }
      classes.set(courseId(course), course)
    }
    for (const key of Object.keys(subject.classTimes || {})) add(courseFromKey(key))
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

const securePasswordCharacters = [
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  'abcdefghijkmnopqrstuvwxyz',
  '23456789',
  '!@#$%^&*+-=?'
]

function secureRandomIndex(max) {
  const values = new Uint32Array(1)
  const limit = Math.floor(0x100000000 / max) * max
  do {
    crypto.getRandomValues(values)
  } while (values[0] >= limit)
  return values[0] % max
}

function generateSecurePassword(length = 16) {
  const characters = securePasswordCharacters.map(chars => chars[secureRandomIndex(chars.length)])
  const allCharacters = securePasswordCharacters.join('')
  while (characters.length < length) characters.push(allCharacters[secureRandomIndex(allCharacters.length)])
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = secureRandomIndex(index + 1)
    ;[characters[index], characters[swapIndex]] = [characters[swapIndex], characters[index]]
  }
  return characters.join('')
}

function AccountFields({ draft, patch }) {
  const [showInitialPassword, setShowInitialPassword] = useState(false)
  const registrationDate = draft.createdAt?.toDate ? draft.createdAt.toDate() : (draft.createdAt ? new Date(draft.createdAt) : null)
  const canUseRegistrationDate = registrationDate && !Number.isNaN(registrationDate.getTime())
  return <div className={`grid gap-4 sm:grid-cols-2 ${draft.action === 'createTutor' ? 'lg:grid-cols-3' : ''}`}>
    <Input title="Full name" required autoComplete="off" value={draft.name} change={name => patch({ name })} />
    <Input title="Login email" type="email" required autoComplete="off" maxLength={254} value={draft.email} change={email => patch({ email })} />
    {!draft.uid && <label className="block text-sm font-medium text-slate-700">Initial password
      <div className="relative mt-1.5">
        <input
          className={`${control} pr-11`}
          maxLength={120}
          type={showInitialPassword ? 'text' : 'password'}
          autoComplete="new-password"
          required
          minLength={8}
          value={draft.password || ''}
          onChange={e => patch({ password: e.target.value })}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-slate-500 hover:text-blue-700"
          onClick={() => setShowInitialPassword(visible => !visible)}
          aria-label={showInitialPassword ? 'Hide initial password' : 'Show initial password'}
          title={showInitialPassword ? 'Hide password' : 'Show password'}
        >
          {showInitialPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      <button
        type="button"
        className={`${secondary} mt-2 w-full sm:w-auto`}
        onClick={() => {
          patch({ password: generateSecurePassword() })
          setShowInitialPassword(true)
        }}
      >
        <RefreshCw size={16} /> Generate safe password
      </button>
    </label>}
    {draft.action === 'saveStudent' && <label className="block text-sm font-medium text-slate-700">School year
      <select
        className={field}
        required
        value={draft.schoolYear || ''}
        onChange={e => patch({ schoolYear: e.target.value })}
      >
        <option value="" disabled>Select school year</option>
        <option value="Year 7">Year 7</option>
        <option value="Year 8">Year 8</option>
        <option value="Year 9">Year 9</option>
        <option value="Year 10">Year 10</option>
        <option value="Year 11">Year 11</option>
      </select>
    </label>}
    {draft.action === 'saveStudent' && <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-amber-950">Homework and recording visibility</p>
      <p className="mt-1 text-sm text-amber-900">
        {canUseRegistrationDate
          ? `Homework and recordings dated before ${registrationDate.toLocaleDateString('en-GB')} are hidden automatically.`
          : 'Previous homework and recordings will be hidden automatically after this account is created.'}
      </p>
    </div>}
  </div>
}

function Enrolments({ draft, patch, classes, teachers }) {
  const update = (index, changes) => patch({ classes: draft.classes.map((c, i) => i === index ? { ...c, ...changes } : c) })
  return <>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-semibold">Classes and study details</h3>
      <button type="button" className={secondary} onClick={() => patch({ classes: [...draft.classes, {}] })}>+ Add subject</button>
    </div>
    <p className="text-sm text-slate-600">Enter the school year above to include year-specific groups.</p>
    {classes.length === 0 && <p>Create a class in Classes first.</p>}
    {draft.classes.map((item, index) => {
      const compatible = classes.filter(c => yearMatches(c.classGroup, draft.schoolYear))
      const current = compatible.find(c => courseId(c) === courseId(item))
      return <div key={index} className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
        <div className="flex items-end gap-2">
          <label className="min-w-0 flex-1 text-sm font-medium">Class · one per subject
            <select className={field} required value={current ? courseId(item) : ''} onChange={e => {
              const next = classes.find(c => courseId(c) === e.target.value)
              if (next) update(index, { ...(item.subjectId !== next.subjectId ? { grade: '', texts: '', poems: '', notes: '' } : {}), ...next })
            }}>
              <option value="" disabled>{item.subjectId ? item.subjectId + ' · choose a class' : 'Choose a class'}</option>
              {compatible.map(c => <option key={courseId(c)} value={courseId(c)}
                disabled={draft.classes.some((other, i) => i !== index && other.subjectId === c.subjectId)}>{courseTitle(c)}</option>)}
            </select>
          </label>
          <button type="button" className={secondary} onClick={() => patch({ classes: draft.classes.filter((_, i) => i !== index) })}>Remove</button>
        </div>
        {current && <p className="text-sm text-indigo-800">{tutorNames(teachers, current)} · {current.timetable || 'Time to be set'}</p>}
        <Input title="Current working grade" maxLength={40} value={item.grade} change={grade => update(index, { grade })} />
        <label className="block text-sm font-medium">Student exam board
          <select className={field} value={item.studentExamBoard || ''}
            onChange={e => update(index, { studentExamBoard: e.target.value })}>
            <option value="">Not set</option>
            <option>AQA</option>
            <option>Edexcel</option>
            <option>OCR</option>
          </select>
        </label>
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
  const setGroup = (year, name) => patch({ groupYear: year, groupName: name,
    classGroup: year ? 'y' + year + '-' + name.toLowerCase() : '', tutorIds: [] })
  return <>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Subject
        <select className={field} required disabled={draft.editing} value={draft.subjectId || ''} onChange={e => {
          const subjectId = e.target.value
          patch({ subjectId, tier: subjectId.startsWith('english_') ? null : 'Higher',
            examBoard: subjectId.startsWith('maths') ? 'Edexcel' : 'AQA', tutorIds: [] })
        }}>
          <option value="" disabled>Choose subject</option>
          {subjects.map(s => <option key={s.id} value={s.id}>{getCanonicalSubjectName(s)}</option>)}
        </select>
      </label>
      <label>Exam board
        <select className={field} disabled={draft.editing} value={draft.examBoard} onChange={e => patch({ examBoard: e.target.value, tutorIds: [] })}>
          <option>AQA</option>{!draft.subjectId?.startsWith('english_') && <option>Edexcel</option>}
        </select>
      </label>
      {draft.tier && <label>Tier
        <select className={field} disabled={draft.editing} value={draft.tier} onChange={e => patch({ tier: e.target.value, tutorIds: [] })}>
          <option>Foundation</option><option>Higher</option>
        </select>
      </label>}
    </div>
    {draft.editing ? <p className="font-medium">{groupLabel(draft.classGroup)}</p> :
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Year group
          <select className={field} value={draft.groupYear || ''} onChange={e => setGroup(e.target.value, draft.groupName || 'A')}>
            <option value="">Mixed years</option>
            {Array.from({ length: 13 }, (_, i) => i + 1).map(year => <option key={year} value={year}>Year {year}</option>)}
          </select>
        </label>
        {draft.groupYear && <label>Group
          <input className={field} required maxLength={12} pattern="[A-Za-z0-9]+" placeholder="A"
            value={draft.groupName} onChange={e => setGroup(draft.groupYear, e.target.value)} />
        </label>}
      </div>}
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

const subjectStyles = {
  maths: [Calculator, 'bg-sky-100 text-sky-800'],
  english: [BookOpen, 'bg-rose-100 text-rose-800'],
  physics: [Atom, 'bg-violet-100 text-violet-800'],
  biology: [Leaf, 'bg-emerald-100 text-emerald-800'],
  chemistry: [FlaskConical, 'bg-amber-100 text-amber-900']
}

function SubjectMark({ id, compact }) {
  const [Icon, colour] = subjectStyles[id.split('_')[0]] || [LibraryBig, 'bg-blue-100 text-blue-800']
  return <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center ${colour} ${compact ? 'h-6 w-6 rounded-md' : 'h-10 w-10 rounded-xl'}`}>
    <Icon size={compact ? 14 : 21} />
  </span>
}

const sections = {
  Students: { icon: GraduationCap, singular: 'student', hint: 'Search by name, email or subject' },
  Classes: { icon: CalendarDays, singular: 'class', hint: 'Search by subject, tutor or tier' },
  Tutors: { icon: Users, singular: 'tutor', hint: 'Search by name, email or subject' }
}

function TutorSubjects({ draft, patch, subjects, classes }) {
  const update = (id, change) => patch({
    classes: draft.classes.map(c => c.subjectId === id ? { ...c, ...change } : c)
  })
  return <fieldset className="min-w-0 border-t border-slate-200 pt-5">
    <legend className="sr-only">Teaching subjects</legend>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-bold text-slate-900">Teaching subjects</h3>
      <span aria-live="polite" className="rounded-full bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800">
        {draft.classes.length} selected
      </span>
    </div>
    <p className="mb-4 mt-1 text-sm text-slate-600">
      {draft.uid ? 'Untick a subject to remove access to that class.' : 'Select at least one subject.'} Choose the exam board, tier and group for each class.
    </p>
    {!subjects.length && <p role="alert">No subjects are available. Add subjects before creating a tutor.</p>}
    <div className="grid items-start gap-3 md:grid-cols-2">
      {subjects.map(subject => {
        const id = subject.id
        const name = getCanonicalSubjectName(subject)
        const english = id.startsWith('english_')
        const selected = draft.classes.find(c => c.subjectId === id)
        const options = classes.filter(c => c.subjectId === id)
        const current = selected && options.find(c => courseKey(c) === courseKey(selected))
        const toggle = () => {
          if (selected) return patch({ classes: draft.classes.filter(c => c.subjectId !== id) })
          const single = options.length === 1 ? options[0] : null
          patch({ classes: [...draft.classes, {
            subjectId: id, examBoard: single?.examBoard || (id.startsWith('maths') ? 'Edexcel' : 'AQA'),
            classGroup: single?.classGroup || '', tier: english ? null : (single?.tier || '')
          }] })
        }
        return <div key={id} className={`rounded-2xl border transition ${selected ? 'border-blue-500 bg-blue-50/60 ring-1 ring-blue-500' : 'border-slate-200 hover:border-blue-300'}`}>
          <label className="flex cursor-pointer items-center gap-3 p-3.5">
            <SubjectMark id={id} />
            <span className="flex-1 font-semibold text-slate-900">{name}</span>
            <input type="checkbox" className="h-5 w-5 accent-blue-600" checked={Boolean(selected)} onChange={toggle} />
          </label>
          {selected && <div className="px-3.5 pb-4">
            <div className="grid grid-cols-2 gap-2 text-sm font-medium text-slate-700">
              <label>Exam board
                <select aria-label={name + ' exam board'} required className={field} value={selected.examBoard}
                  onChange={e => update(id, { examBoard: e.target.value, classGroup: '' })}>
                  <option value="" disabled>Choose board</option>
                  <option>AQA</option>{!english && <option>Edexcel</option>}
                </select>
              </label>
              {english ? <div>Tier<p className="mt-1.5 py-2.5">All levels</p></div> : <label>Tier
                <select aria-label={name + ' tier'} required className={field} value={selected.tier}
                  onChange={e => update(id, { tier: e.target.value, classGroup: '' })}>
                  <option value="" disabled>Choose tier</option><option>Foundation</option><option>Higher</option>
                </select>
              </label>}
            </div>
            <label className="mt-3 block text-sm font-medium">Class group
              <select className={field} value={selected.classGroup || ''} onChange={e => update(id, { classGroup: e.target.value })}>
                <option value="">Mixed years</option>
                {options.filter(c => c.classGroup && c.examBoard === selected.examBoard && c.tier === selected.tier)
                  .map(c => <option key={c.classGroup} value={c.classGroup}>{groupLabel(c.classGroup)}</option>)}
              </select>
            </label>
            {(english || selected.tier) && <p className="mt-3 flex items-center gap-2 text-xs font-medium text-blue-800">
              <CalendarDays size={15} />{current ? current.timetable || 'Existing class · time to be set' : 'New class · set the time later in Classes'}
            </p>}
          </div>}
        </div>
      })}
    </div>
  </fieldset>
}

function ClassCard({ course, teachers, count, edit }) {
  const hasTutor = teachers?.some(t => assigned(t, course))
  return <li className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div className="flex items-center gap-3">
      <SubjectMark id={course.subjectId} />
      <div>
        <h3 className="font-bold text-slate-900">{course.name}</h3>
        <p className="text-sm text-slate-600">{course.examBoard} · {course.tier || 'All levels'} · {groupLabel(course.classGroup)}</p>
      </div>
    </div>
    <div className="my-4 flex-1 space-y-2 text-sm text-slate-700">
      <p className={`flex items-center gap-2 ${teachers && !hasTutor ? 'font-medium text-amber-800' : ''}`}>
        <UserRound size={16} className="shrink-0" />{tutorNames(teachers, course)}
      </p>
      <p className="flex items-center gap-2"><Clock3 size={16} className="shrink-0" />{course.timetable || 'Time to be set'}</p>
    </div>
    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-sm font-semibold">
      <span className="text-slate-700">{count} {count === 1 ? 'student' : 'students'}</span>
      {teachers && <button className="inline-flex items-center gap-2 py-1 text-blue-700 hover:underline"
        aria-label={'Edit ' + courseTitle(course)} onClick={() => edit(course)}><Pencil size={14} />Edit class</button>}
    </div>
  </li>
}

function PersonRow({ person, isTutor, subjectName, readOnly, edit }) {
  const initials = label(person).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
  return <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 hover:bg-slate-50 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_5rem]">
    <div className="flex min-w-0 items-center gap-3">
      <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-bold ${isTutor ? 'bg-teal-100 text-teal-800' : 'bg-blue-100 text-blue-800'}`}>{initials}</span>
      <div className="min-w-0 break-words">
        <h3 className="font-semibold text-slate-900">{label(person)}</h3>
        <p className="text-sm text-slate-500">{person.email}</p>
      </div>
    </div>
    <div className="col-span-2 row-start-2 flex flex-wrap items-center gap-1.5 md:col-span-1 md:col-start-2 md:row-start-1">
      {!isTutor && person.schoolYear && <span className="mr-1 text-xs font-bold text-slate-600">{person.schoolYear}</span>}
      {!person.subjects?.length && <span className="text-sm text-amber-800">No subjects assigned</span>}
      {person.subjects?.map(id => {
        const route = isTutor ? teacherRoute(person, id) : person.subjectSettings?.[id]
        const tier = route?.tier === 'all-levels' ? '' : route?.tier
        const board = isTutor ? route?.examBoard : (route?.studentExamBoard || route?.examBoard)
        return <span key={id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white py-0.5 pl-0.5 pr-2 text-xs font-medium text-slate-700">
          <SubjectMark id={id} compact />{[subjectName(id), board, tier, route?.classGroup && groupLabel(route.classGroup)].filter(Boolean).join(' · ')}
        </span>
      })}
    </div>
    <button className={secondary + ' col-start-2 row-start-1 justify-self-end md:col-start-3'}
      onClick={() => edit(person)} aria-label={(readOnly ? 'View ' : 'Edit ') + label(person)}>
      {readOnly ? 'View' : 'Edit'}<ChevronRight size={14} />
    </button>
  </li>
}

export default function SchoolAdmin() {
  const [data, setData] = useState({})
  const [tab, setTab] = useState('Students')
  const [query, setQuery] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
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
  const patch = changes => {
    setError('')
    setDraft(old => ({ ...old, ...changes }))
  }
  const { students, teachers, subjects } = data
  if (loadError) return <p role="alert">{loadError}</p>
  if (!students || teachers === undefined || !subjects) return <p role="status">Loading accounts…</p>
  const readOnly = teachers === null
  const available = subjects.filter(s => !isCrashCourseSubject(s))
    .sort((a, b) => getCanonicalSubjectName(a).localeCompare(getCanonicalSubjectName(b)))
  const classes = listClasses(available, teachers || [], students)
  const names = new Map(available.map(subject => [subject.id, getCanonicalSubjectName(subject)]))
  const subjectName = id => names.get(id) || id
  const matches = text => text.toLowerCase().includes(query.trim().toLowerCase())
  const rows = (tab === 'Classes' ? classes : tab === 'Tutors' ? teachers : students)
    .filter(row => tab !== 'Students' || !classFilter || row.subjects?.some(id => {
      const settings = row.subjectSettings?.[id]
      return id + ':' + courseKey(settings) === classFilter && yearMatches(settings?.classGroup, row.schoolYear)
    }))
    .filter(row => !subjectFilter || (tab === 'Classes' ? row.subjectId === subjectFilter : row.subjects?.includes(subjectFilter)))
    .filter(row => matches(tab === 'Classes' ? courseTitle(row) + ' ' + tutorNames(teachers, row)
      : [label(row), row.email, row.schoolYear, ...(row.subjects || []).map(subjectName)].join(' ')))
    .sort((a, b) => String(label(a)).localeCompare(String(label(b))))
  const newTutor = (name = '') => start({ action: 'createTutor', name, classes: [] })
  const editTutor = tutor => start({
    action: 'updateTutor', uid: tutor.id, name: label(tutor), email: tutor.email,
    retainedSubjects: (tutor.subjects || []).filter(id => !names.has(id)),
    classes: (tutor.subjects || []).filter(id => names.has(id)).map(subjectId => {
      const route = teacherRoute(tutor, subjectId)
      return { subjectId, ...route, examBoard: route.examBoard || '',
        tier: subjectId.startsWith('english_') ? null : route.tier || '' }
    })
  })
  const editStudent = student => start({
    action: 'saveStudent', uid: student?.id, name: student ? label(student) : '',
    email: student?.email, schoolYear: student?.schoolYear,
    createdAt: student?.createdAt || null,
    classes: student ? (student.subjects || []).map(subjectId => ({ ...student.subjectSettings?.[subjectId], subjectId,
      studentExamBoard: student.subjectSettings?.[subjectId]?.studentExamBoard || '' })) : [{}]
  })
  const editClass = c => start({ action: 'saveClass', editing: Boolean(c), examBoard: 'AQA', tier: 'Higher',
    ...c, tutorIds: c ? teachers.filter(t => assigned(t, c)).map(t => t.id) : [] })

  async function save(remove = false) {
    if (readOnly) return
    const tutor = draft.action === 'updateTutor'
    if (remove) {
      let message = 'Remove this class, timetable and tutor assignments?'
      if (tutor) {
        const account = teachers.find(person => person.id === draft.uid)
        if (!account) return setError('This tutor account no longer exists.')
        message = 'Permanently delete the tutor account for ' + label(account) + ' (' + (account.email || account.id) +
          ')? This removes their login and teaching assignments. Classes, students and uploaded materials will be kept.'
      }
      if (draft.action === 'saveStudent') message = 'Delete ' + draft.name +
        ' permanently? This removes the login, profile, class memberships, personal materials and submissions.'
      if (!window.confirm(message)) return
    }
    setSaving(true)
    setError('')
    try {
      if (draft.action === 'createTutor' && !draft.classes.length) {
        throw new Error('Choose at least one teaching subject.')
      }
      if (draft.action === 'saveClass' && !draft.editing && classes.some(c => courseId(c) === courseId(draft))) {
        throw new Error('This class already exists. Open it from the class list to edit it.')
      }
      await manageSchool(remove && draft.uid
        ? { action: tutor ? 'deleteTutor' : 'deleteStudent', uid: draft.uid }
        : { ...draft, remove })
      setDraft(null)
      setQuery('')
      setSubjectFilter(''); setClassFilter('')
      setNotice(remove ? (tutor ? 'Tutor account deleted.' : 'Removed successfully.') : draft.action === 'createTutor'
        ? draft.name + ' can now teach ' + draft.classes.map(c => subjectName(c.subjectId)).join(', ') + '.'
        : 'Changes saved.')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const adding = { Students: () => editStudent(), Classes: () => editClass(), Tutors: () => newTutor() }
  const title = sections[tab].singular
  const counts = { Students: students.length, Classes: classes.length, Tutors: teachers?.length }
  const totals = new Map()
  for (const student of students) {
    for (const id of student.subjects || []) {
      if (!yearMatches(student.subjectSettings?.[id]?.classGroup, student.schoolYear)) continue
      const key = id + ':' + courseKey(student.subjectSettings?.[id])
      totals.set(key, (totals.get(key) || 0) + 1)
    }
  }
  const editing = draft?.uid || draft?.editing
  const formTitle = (readOnly ? 'View ' : editing ? 'Edit ' : 'New ') + title + (tab === 'Tutors' ? ' account' : '')

  return <section aria-label="Students and classes" className="overflow-hidden rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-sm">
    <header className="relative isolate overflow-hidden bg-gradient-to-r from-slate-950 via-blue-950 to-blue-800 px-5 py-6 text-white sm:px-8 sm:py-8">
      <div aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 hidden w-64 sm:block">
        <div className="absolute -right-6 -top-16 h-60 w-60 rounded-full border border-blue-300/20 bg-blue-400/10" />
        <div className="absolute right-9 top-5 rotate-12 rounded-2xl border border-blue-200/40 bg-blue-400/30 p-5 shadow-lg"><BookOpen size={58} strokeWidth={1.5} /></div>
        <div className="absolute right-32 top-12 -rotate-12 rounded-2xl bg-amber-300 p-3 text-blue-950 shadow-lg"><GraduationCap size={36} /></div>
      </div>
      <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-200">
        <LibraryBig size={16} />School directory
      </p>
      <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Students &amp; Classes</h2>
    </header>
    <nav className="grid grid-cols-3 border-b border-slate-200" aria-label="School administration">
      {Object.entries(sections).map(([name, { icon: Icon }]) => {
        const active = tab === name
        return <button key={name} disabled={saving || counts[name] == null} aria-pressed={active}
          className={`flex flex-wrap items-center justify-center gap-1.5 border-b-[3px] px-1 py-4 text-sm font-semibold transition sm:gap-3 sm:text-base ${active ? 'border-blue-600 bg-blue-50 text-blue-800' : 'border-transparent text-slate-600 hover:bg-slate-50 disabled:opacity-50'}`}
          onClick={() => { start(null); setTab(name); setQuery(''); setSubjectFilter(''); setClassFilter('') }}>
          <Icon size={20} className="hidden sm:block" />{name}
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{counts[name] ?? '–'}</span>
        </button>
      })}
    </nav>
    <div className="space-y-5 p-4 sm:p-6">
      {readOnly && <div role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
        <strong>Read-only access.</strong> This Firebase project restricts the tutor list. You can view students and classes, but editing and tutor assignments are unavailable.
        {import.meta.env.DEV && <> For local testing with sample accounts, run <code>npm run dev:school</code>.</>}
      </div>}
      {notice && <p className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900" role="status">
        <Check size={18} />{notice}
      </p>}
      {draft ? <form className="mx-auto max-w-4xl space-y-6" onSubmit={e => { e.preventDefault(); save() }}>
        <div>
          <button type="button" disabled={saving} onClick={() => start(null)}
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:underline">
            <ArrowLeft size={16} />Back to {tab.toLowerCase()}
          </button>
          <h3 className="text-2xl font-bold tracking-tight">{formTitle}</h3>
        </div>
        <fieldset disabled={saving || readOnly} className="min-w-0 space-y-5">
          {tab === 'Classes' ? <ClassFields {...{ draft, patch, subjects: available, teachers }} /> : <AccountFields {...{ draft, patch }} />}
          {tab === 'Students' && <Enrolments {...{ draft, patch, classes, teachers }} />}
          {tab === 'Tutors' && <TutorSubjects {...{ draft, patch, subjects: available, classes }} />}
        </fieldset>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!readOnly && <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-5">
          <button className={primary} disabled={saving}>
            <Check size={17} />{saving ? 'Saving…' : editing ? 'Save changes' : 'Create ' + title}
          </button>
          <button type="button" className={secondary} disabled={saving} onClick={() => start(null)}>Cancel</button>
          {editing && <button type="button" disabled={saving} onClick={() => save(true)}
            className="ml-auto py-2 text-sm font-semibold text-red-700">{draft.uid ? 'Delete ' + title + ' account' : 'Remove class'}</button>}
        </div>}
      </form> : <>
        <div className="flex flex-wrap items-center gap-3">
          <label className="relative min-w-0 basis-full sm:flex-1">
            <Search size={18} className="pointer-events-none absolute left-3 top-3 text-slate-400" />
            <input aria-label={'Search ' + tab.toLowerCase()} placeholder={sections[tab].hint} type="search"
              className={control + ' pl-10'} value={query} onChange={e => setQuery(e.target.value)} />
          </label>
          <select aria-label="Filter by subject" className={control + ' flex-1 sm:max-w-52'}
            value={subjectFilter} onChange={e => { setSubjectFilter(e.target.value); setClassFilter('') }}>
            <option value="">All subjects</option>
            {available.map(s => <option key={s.id} value={s.id}>{subjectName(s.id)}</option>)}
          </select>
          {tab === 'Students' && <select aria-label="Filter by class" className={control + ' sm:max-w-xs'}
            value={classFilter} onChange={e => setClassFilter(e.target.value)}>
            <option value="">All classes</option>
            {classes.filter(c => !subjectFilter || c.subjectId === subjectFilter)
              .map(c => <option key={courseId(c)} value={courseId(c)}>{courseTitle(c)}</option>)}
          </select>}
          {!readOnly && <button className={primary} onClick={adding[tab]}><Plus size={17} />Add {title}</button>}
        </div>
        {tab === 'Tutors' && <div className="flex flex-wrap gap-2 empty:hidden">
          {['Hamza', 'Isam'].filter(name => !teachers.some(t => label(t).split(' ')[0].toLowerCase() === name.toLowerCase())).map(name =>
            <button key={name} className={secondary} onClick={() => newTutor(name)}>Set up {name}’s account</button>)}
        </div>}
        {tab === 'Tutors' && <p className="text-sm text-slate-600">Choose Edit to change a tutor’s details, manage classes or delete their account.</p>}
        {!rows.length ? <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 py-10 text-center">
          <Search className="mx-auto mb-2 text-slate-400" size={26} />
          <p className="font-semibold">{query || subjectFilter || classFilter ? 'No matching ' + tab.toLowerCase() : 'No ' + tab.toLowerCase() + ' yet'}</p>
          {(query || subjectFilter || classFilter) && <button className="mt-2 text-sm font-semibold text-blue-700"
            onClick={() => { setQuery(''); setSubjectFilter(''); setClassFilter('') }}>Clear filters</button>}
        </div> : tab === 'Classes' ? <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map(c => <ClassCard key={courseId(c)} course={c} teachers={teachers} count={totals.get(courseId(c)) || 0} edit={editClass} />)}
        </ul> : <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_5rem] gap-3 bg-slate-50 px-6 py-3 text-xs font-bold uppercase tracking-wider text-slate-500 md:grid">
            <span>{title}</span><span>{tab === 'Tutors' ? 'Teaching assignments' : 'Year & subjects'}</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {rows.map(row => <PersonRow key={row.id} person={row} isTutor={tab === 'Tutors'} subjectName={subjectName}
              readOnly={readOnly} edit={tab === 'Tutors' ? editTutor : editStudent} />)}
          </ul>
        </div>}
      </>}
    </div>
  </section>
}
