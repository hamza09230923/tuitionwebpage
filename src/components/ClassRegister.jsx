import { useState } from 'react'

export default function ClassRegister({ roster, loading }) {
  const [present, setPresent] = useState([])
  if (loading) return <p className="mt-3 text-sm" role="status">Loading students…</p>
  if (!roster || roster.error) return <p className="mt-3 text-sm text-red-700">Could not load this class roster.</p>
  const { students } = roster
  const missing = students.filter(student => !present.includes(student.id))
  return <section className="mt-4 border-t border-slate-200 pt-3 text-sm">
    <div className="flex items-center justify-between gap-2">
      <h4 className="font-semibold">{students.length} enrolled · {students.length - missing.length} present</h4>
      {present.length > 0 && <button type="button" className="text-indigo-700" onClick={() => setPresent([])}>Reset</button>}
    </div>
    {students.length > 0 && <>
      <p className="mt-1 text-xs text-slate-500">Tick arrivals for this session. Reloading clears ticks.</p>
      <p className="my-2 rounded-md bg-indigo-50 p-2 text-indigo-900" aria-live="polite">
        {missing.length ? 'Missing (' + missing.length + ') · ' + missing.map(s => s.name).join(', ') : 'Everyone is here'}
      </p>
      <ul className="divide-y divide-slate-100">
        {students.map(student => <li key={student.id} className="flex items-start gap-3 py-2">
          <input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" aria-label={'Mark ' + student.name + ' present'}
            checked={present.includes(student.id)} onChange={e => setPresent(e.target.checked
              ? [...present, student.id] : present.filter(id => id !== student.id))} />
          <details className="min-w-0 flex-1 break-words">
            <summary className="cursor-pointer font-medium text-indigo-800">{student.name}</summary>
            <dl className="mt-2 space-y-1">
              {Object.entries({ 'School year': student.schoolYear, 'Exam board': student.examBoard, Tier: student.tier,
                'Working grade': student.grade, Texts: student.texts, Poems: student.poems, 'Study notes': student.notes })
                .filter(([, value]) => value).map(([key, value]) => <div key={key}>
                  <dt className="font-semibold text-slate-700">{key}</dt>
                  <dd className="whitespace-pre-wrap text-slate-600">{value}</dd>
                </div>)}
            </dl>
          </details>
        </li>)}
      </ul>
    </>}
  </section>
}
