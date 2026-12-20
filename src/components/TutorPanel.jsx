import { groupLabel } from '../../functions/course.mjs'
import { useState } from 'react'
import {
  ArrowLeft, Atom, BookOpen, Calculator, CalendarDays, Check, ClipboardCopy,
  FileText, FlaskConical, GraduationCap, Leaf, LibraryBig, LogOut, Plus,
  Users, Video
} from 'lucide-react'
import BrandMark from './BrandMark'
import ClassRegister from './ClassRegister'

const icons = { maths: Calculator, physics: Atom, chemistry: FlaskConical, biology: Leaf, english: BookOpen }
const classIcon = id => icons[id.split('_')[0]] || GraduationCap
const tabs = [
  { id: 'students', label: 'Students', icon: Users },
  { id: 'manage', label: 'Recordings', icon: Video, upload: 'recording', action: 'Add recording' },
  { id: 'manage-homework', label: 'Homework', icon: FileText, upload: 'homework', action: 'Add homework' },
  { id: 'view-resources', label: 'Resources', icon: LibraryBig, upload: 'resource', action: 'Add resource' }
]

function LessonHeader({ course }) {
  const [copyState, setCopyState] = useState('')
  const Icon = classIcon(course.id)
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(course.zoomLink)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  return <section aria-label="Current class" className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-blue-950 to-blue-800 px-5 py-4 text-white sm:px-8 sm:py-7">
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-[20%] -z-10 hidden w-72 rotate-[-12deg] md:block">
      <div className="absolute -top-24 h-96 w-96 rounded-full border border-white/10 bg-blue-400/5" />
      <div className="absolute -top-12 left-12 h-72 w-72 rounded-full border border-white/10" />
      <Icon className="absolute -top-3 left-24 text-blue-300/20" size={176} strokeWidth={1.2} />
    </div>
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:gap-5">
      <div>
        <div className="flex items-center gap-2 text-xs font-bold text-blue-100">
          {course.examBoard && <span className="rounded-md bg-white/15 px-2.5 py-1">{course.examBoard}</span>}
          <span className="rounded-md bg-sky-100 px-2.5 py-1 text-sky-950">{course.tier || 'All levels'}</span>
          <span>{groupLabel(course.classGroup)}</span>
        </div>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{course.name}</h2>
        <p className="mt-2 flex items-center gap-2 text-sm text-blue-100">
          <CalendarDays size={16} className="shrink-0" />{course.timetable || 'Time to be confirmed'}
        </p>
      </div>
      {course.zoomLink ? <div className="flex shrink-0 flex-wrap items-center gap-2">
        <a href={course.zoomLink} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-blue-950 shadow-sm transition hover:bg-blue-50">
          <Video size={18} />Join Zoom
        </a>
        <button onClick={copyLink} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 px-3 py-3 text-sm font-semibold hover:bg-white/20">
          {copyState === 'copied' ? <Check size={17} /> : <ClipboardCopy size={17} />}
          {copyState === 'copied' ? 'Copied' : 'Copy link'}
        </button>
      </div> : <span className="text-sm text-blue-100">No Zoom link assigned</span>}
    </div>
    {copyState === 'manual' && <input aria-label="Zoom meeting link" readOnly value={course.zoomLink}
      onFocus={e => e.target.select()} className="mt-3 w-full rounded-lg p-2 text-sm text-slate-900" />}
  </section>
}

export default function TutorPanel({
  name, classes, rosters, loading, retry, selectedSubject, chooseClass, tab, changeTab,
  canUpload, canViewHomework, canViewResources, busy, openHandbook, signOut
}) {
  const [attendance, setAttendance] = useState({})
  const course = classes.find(c => c.id === selectedSubject)
  const classKey = course && [course.id, course.tier, course.examBoard, course.classGroup].join(':')
  const visibleTabs = tabs.filter(item => {
    if (item.id === 'manage-homework') return canViewHomework
    if (item.id === 'view-resources') return canViewResources
    return true
  })
  const section = visibleTabs.find(item => item.id === tab || item.upload === tab)
  const uploading = section?.upload === tab
  return <>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <BrandMark className="h-10 w-10 rounded-xl object-cover" />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-950">Teacher Panel</h1>
          <p className="text-sm text-slate-600">{name || 'MySchola'}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <button onClick={openHandbook} aria-haspopup="dialog" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-slate-700 hover:border-blue-300 hover:text-blue-700">
          <BookOpen size={16} /><span className="sr-only sm:not-sr-only">Handbook</span>
        </button>
        <button onClick={signOut} className="inline-flex items-center gap-2 rounded-xl px-2 py-2.5 text-slate-600 hover:bg-slate-100">
          <LogOut size={16} /><span className="sr-only sm:not-sr-only">Sign out</span>
        </button>
      </div>
    </header>
    {classes.length === 0 ? <p role="status" className="rounded-2xl bg-white p-6 text-slate-600">
      {loading ? 'Loading your classes…' : 'No classes are assigned to your account.'}
    </p> : <>
      <nav aria-label="My classes" className="mb-4 flex flex-wrap gap-2">
        {classes.map(item => {
          const Icon = classIcon(item.id)
          const current = item.id === selectedSubject
          const roster = rosters[item.id]
          return <button key={item.id} disabled={busy} aria-pressed={current} onClick={() => !current && chooseClass(item.id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition disabled:opacity-60 ${current ? 'border-blue-600 bg-blue-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}>
            <Icon size={17} />{item.name}
            {!loading && roster && !roster.error && <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${current ? 'bg-white/20' : 'bg-slate-100'}`}>
              {roster.students.length}<span className="sr-only"> students</span>
            </span>}
          </button>
        })}
      </nav>
      {course && <>
        <LessonHeader key={classKey} course={course} />
        <div className="mb-5 mt-4 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Class sections" className="flex w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-1 sm:w-auto">
            {visibleTabs.map(item => {
              const Icon = item.icon
              return <button key={item.id} disabled={busy} aria-pressed={item.id === section?.id} onClick={() => changeTab(item.id)}
                className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold sm:flex-none sm:flex-row sm:gap-2 sm:px-4 sm:text-sm ${item.id === section?.id ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-50'}`}>
                <Icon size={17} className="shrink-0" />{item.label}
              </button>
            })}
          </nav>
          {section?.upload && canUpload(section.upload) && <button disabled={busy}
            onClick={() => changeTab(uploading ? section.id : section.upload)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {uploading ? <><ArrowLeft size={16} />Back to {section.label.toLowerCase()}</> : <><Plus size={16} />{section.action}</>}
          </button>}
        </div>
        <div hidden={tab !== 'students'}>
          <ClassRegister key={classKey} course={course} roster={rosters[course.id]} loading={loading} retry={retry}
            present={attendance[classKey] || []}
            setPresent={ids => setAttendance(previous => ({ ...previous, [classKey]: ids }))} />
        </div>
      </>}
    </>}
  </>
}
