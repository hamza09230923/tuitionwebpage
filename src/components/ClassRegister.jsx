import { useRef, useState } from 'react'
import {
  ArrowLeft, BookOpen, Check, ChevronRight, ClipboardList, FileText,
  GraduationCap, NotebookPen, RotateCcw, Search, StickyNote, Users
} from 'lucide-react'

function Initials({ name, large = false }) {
  const letters = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()
  const tones = ['bg-sky-100 text-sky-800', 'bg-violet-100 text-violet-800', 'bg-teal-100 text-teal-800', 'bg-rose-100 text-rose-800']
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full font-bold ${tones[name.charCodeAt(0) % tones.length]} ${large ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm'}`}>
    {letters}
  </span>
}

function StudentProfile({ student, course, present, onBack }) {
  const english = course.id.startsWith('english_')
  const fields = [
    ['School year', student.schoolYear],
    ['Working grade', student.grade],
    ['Exam board', student.examBoard || course.examBoard],
    ['Tier', student.tier || course.tier || 'All levels']
  ]

  return <article aria-label="Student profile" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="border-b border-slate-100 bg-gradient-to-br from-blue-50 via-white to-indigo-50 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold text-blue-700 md:hidden">
          <ArrowLeft size={16} />Register
        </button>
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-blue-800">
          <GraduationCap size={18} />Student profile
        </p>
        <span className="text-xs font-medium text-slate-500">Read only</span>
      </div>
      <div className="flex items-center gap-4">
        <Initials name={student.name} large />
        <div className="min-w-0 break-words">
          <h3 className="text-xl font-bold tracking-tight text-slate-950 sm:text-2xl">{student.name}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
            {course.name}
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${present ? 'text-emerald-700' : 'text-amber-800'}`}>
              <span className={`h-2 w-2 rounded-full ${present ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              {present ? 'Present' : 'Not marked present'}
            </span>
          </p>
        </div>
      </div>
      <dl className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-4">
        {fields.map(([key, value]) => <div key={key} className="min-w-0">
          <dt className="text-xs font-medium text-slate-500">{key}</dt>
          <dd className={`mt-1 break-words font-bold ${key === 'Working grade' ? 'text-blue-700' : 'text-slate-900'}`}>
            {value || <span className="text-sm font-normal text-slate-500">Not set</span>}
          </dd>
        </div>)}
      </dl>
    </div>
    <div className="space-y-5 p-5 sm:p-6">
      <section className="rounded-xl border border-amber-200 bg-amber-50/80 p-4">
        <h4 className="flex items-center gap-2 font-bold text-amber-950">
          <StickyNote size={18} className="text-amber-700" />Study notes
        </h4>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-800">
          {student.notes || 'No study notes have been added for this subject.'}
        </p>
      </section>
      {(english || student.texts || student.poems) && <div className="grid gap-5 sm:grid-cols-2">
        {[[BookOpen, 'Texts', student.texts], [NotebookPen, 'Poems', student.poems]].map(([Icon, title, content]) =>
          <section key={title} className="min-w-0">
            <h4 className="flex items-center gap-2 font-semibold text-slate-900">
              <Icon size={18} className="text-indigo-600" />{title}
            </h4>
            <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-slate-600">{content || 'None listed'}</p>
          </section>
        )}
      </div>}
    </div>
  </article>
}

export default function ClassRegister({ course, roster, loading, present, setPresent, retry }) {
  const [search, setSearch] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  const profileRef = useRef(null)
  const opener = useRef(null)

  function openProfile(event, id) {
    opener.current = event.currentTarget
    setSelectedId(id)
    setProfileOpen(true)
    if (window.matchMedia?.('(max-width: 767px)').matches) {
      requestAnimationFrame(() => {
        profileRef.current?.focus({ preventScroll: true })
        profileRef.current?.scrollIntoView({ block: 'start' })
      })
    }
  }

  if (loading) return <p className="rounded-2xl bg-white p-6 text-slate-600" role="status">Loading register…</p>
  if (!roster || roster.error) return <div role="alert" className="rounded-2xl border border-red-100 bg-white p-6 text-sm text-red-800">
    Could not load the register for {course.name}.
    <button onClick={retry} className="ml-2 font-semibold underline">Try again</button>
  </div>

  const students = roster.students
  const missing = students.filter(s => !present.includes(s.id))
  const count = students.length - missing.length
  const query = search.trim().toLowerCase()
  const visible = (onlyMissing ? missing : students).filter(s => s.name.toLowerCase().includes(query))
  const selected = visible.find(s => s.id === selectedId) || visible[0]
  const showProfile = profileOpen && selected?.id === selectedId
  const allHere = students.length > 0 && missing.length === 0

  return <div className="grid items-start gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
    <section aria-label="Class register" className={`min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${showProfile ? 'hidden md:block' : ''}`}>
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-950">
            <ClipboardList size={20} className="text-blue-700" />Class register
          </h2>
          {count > 0 && <button onClick={() => { setPresent([]); setOnlyMissing(false) }}
            className="inline-flex items-center gap-1.5 py-1 text-xs font-semibold text-slate-600 hover:text-blue-700">
            <RotateCcw size={14} />Reset
          </button>}
        </div>
        <div>
          <div className="mb-2 flex flex-wrap justify-between gap-1 text-sm font-medium" aria-live="polite">
            <span className="text-slate-600">{students.length} enrolled</span>
            <span className="font-semibold text-emerald-700">{allHere ? 'Everyone is here' : count + ' present'}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: (count / (students.length || 1)) * 100 + '%' }} />
          </div>
        </div>
        {students.length > 0 && <>
          <label className="relative block">
            <Search size={17} className="absolute left-3 top-3 text-slate-400" />
            <input aria-label="Search students" type="search" placeholder="Search students" value={search}
              onChange={e => { setSearch(e.target.value); setProfileOpen(false) }}
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-500" />
          </label>
          <div className="flex gap-1 rounded-xl bg-slate-100 p-1">
            {[['All students', false], ['Missing', true]].map(([title, filter]) =>
              <button key={title} aria-pressed={onlyMissing === filter} onClick={() => { setOnlyMissing(filter); setProfileOpen(false) }}
                className={`flex-1 rounded-lg py-2 text-sm font-semibold ${onlyMissing === filter ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600'}`}>
                {title} <span className="ml-1 tabular-nums">{filter ? missing.length : students.length}</span>
              </button>
            )}
          </div>
        </>}
      </div>
      {visible.length ? <ul className="divide-y divide-slate-100 border-t border-slate-100 md:max-h-[50vh] md:overflow-y-auto">
        {visible.map(s => {
          const checked = present.includes(s.id)
          return <li key={s.id} className={`flex items-center border-l-[3px] ${selected.id === s.id ? 'border-transparent md:border-blue-600 md:bg-blue-50' : 'border-transparent hover:bg-slate-50'}`}>
            <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center self-stretch sm:w-12">
              <input type="checkbox" aria-label={'Mark ' + s.name + ' present'} checked={checked}
                onChange={() => setPresent(checked ? present.filter(id => id !== s.id) : [...present, s.id])}
                className="h-[18px] w-[18px] cursor-pointer accent-emerald-600" />
            </label>
            <button aria-label={'View profile for ' + s.name} onClick={event => openProfile(event, s.id)}
              className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pr-3 text-left">
              <Initials name={s.name} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold text-slate-900">{s.name}</span>
                <span className="mt-0.5 block break-words text-xs text-slate-600">
                  {[s.schoolYear, s.grade && 'Grade ' + s.grade].filter(Boolean).join(' · ') || 'View profile'}
                </span>
              </span>
              {s.notes && <span title="Study notes available" className="text-amber-700"><FileText size={16} /><span className="sr-only">Study notes available</span></span>}
              <ChevronRight size={16} className="shrink-0 text-slate-400" />
            </button>
          </li>
        })}
      </ul> : <p className="px-5 pb-5 text-sm text-slate-600">
        {!students.length ? 'No students are enrolled in this class.' : onlyMissing && allHere ? 'Everyone is here.' : 'No students match your search.'}
      </p>}
      {students.length > 0 && <p className="border-t border-slate-100 px-5 py-3 text-xs leading-5 text-slate-500">
        Tick arrivals and select a name to see the profile. Refreshing the page clears attendance.
      </p>}
    </section>
    {selected ? <div ref={profileRef} tabIndex={-1} className={`min-w-0 scroll-mt-4 md:sticky md:top-5 ${showProfile ? '' : 'hidden md:block'}`}>
      <StudentProfile student={selected} course={course} present={present.includes(selected.id)} onBack={() => {
        setProfileOpen(false)
        requestAnimationFrame(() => opener.current?.focus())
      }} />
    </div> : <div className="hidden min-h-64 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500 md:flex">
      <Users size={32} className="text-blue-400" />{onlyMissing && allHere ? 'All students are marked present.' : 'No student selected.'}
    </div>}
  </div>
}
