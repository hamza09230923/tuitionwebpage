import { groupLabel } from '../../functions/course.mjs'
import { useState } from 'react'
import { CalendarDays, Check, ClipboardCopy, Video } from 'lucide-react'
import ClassRegister from './ClassRegister'

function LessonHeader({ course }) {
  const [copyState, setCopyState] = useState('')
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(course.zoomLink)
      setCopyState('copied')
    } catch {
      setCopyState('manual')
    }
  }

  return <section aria-label="Current class" className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:px-6">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">{course.name}</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold text-blue-800">
          {[course.examBoard, course.tier || 'All levels', groupLabel(course.classGroup)].filter(Boolean).map(label => (
            <span key={label} className="rounded-md bg-blue-50 px-2 py-1">{label}</span>
          ))}
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <CalendarDays size={16} className="shrink-0" />
          {course.timetable || <a className="text-blue-700 underline" href="/timetable/" target="_blank" rel="noopener noreferrer">View group timetable</a>}
        </p>
      </div>
      {course.zoomLink ? <div className="flex shrink-0 flex-wrap items-center gap-2">
        <a href={course.zoomLink} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
          <Video size={18} />Join Zoom
        </a>
        <button onClick={copyLink} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">
          {copyState === 'copied' ? <Check size={17} /> : <ClipboardCopy size={17} />}
          {copyState === 'copied' ? 'Copied' : 'Copy link'}
        </button>
      </div> : <span className="text-sm text-slate-500">No Zoom link assigned</span>}
    </div>
    {copyState === 'manual' && <input aria-label="Zoom meeting link" readOnly value={course.zoomLink}
      onFocus={e => e.target.select()} className="mt-3 w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-900" />}
  </section>
}

export default function TutorPanel({
  classes, rosters, loading, retry, selectedSubject, chooseClass, tab, busy
}) {
  const [attendance, setAttendance] = useState({})
  const course = classes.find(c => c.id === selectedSubject)
  const classKey = course && [course.id, course.tier, course.examBoard, course.classGroup].join(':')
  return <>
    {classes.length === 0 ? <p role="status" className="rounded-2xl bg-white p-6 text-slate-600">
      {loading ? 'Loading your classes…' : 'No classes are assigned to your account.'}
    </p> : <>
      <label className="mb-5 block rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-700 shadow-sm sm:px-6">
        My class
        <select
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-normal text-slate-900 focus:ring-2 focus:ring-blue-500"
          disabled={busy}
          value={selectedSubject}
          onChange={event => chooseClass(event.target.value)}
        >
          {!course && <option value="">Select a class</option>}
          {classes.map(item => {
            const roster = rosters[item.id]
            const count = !loading && !roster?.error ? roster?.students?.length : undefined
            return <option key={item.id} value={item.id}>
              {[item.name, item.examBoard, item.tier, groupLabel(item.classGroup),
                count != null && count + (count === 1 ? ' student' : ' students')].filter(Boolean).join(' · ')}
            </option>
          })}
        </select>
      </label>
      {course && <>
        <LessonHeader key={classKey} course={course} />
        <div hidden={tab !== 'students'}>
          <ClassRegister key={classKey} course={course} roster={rosters[course.id]} loading={loading} retry={retry}
            present={attendance[classKey] || []}
            setPresent={ids => setAttendance(previous => ({ ...previous, [classKey]: ids }))} />
        </div>
      </>}
    </>}
  </>
}
