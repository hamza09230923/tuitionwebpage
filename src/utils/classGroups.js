import { groupLessons } from './groupLessons.js'
import { courseKey, courseId, groupLabel, yearMatches } from '../../functions/course.mjs'
export { courseKey }
import { getCanonicalSubjectName, isCrashCourseSubject } from './subjectMetadata.js'

export const FOUNDATION_TIER_ZOOM_LINKS = {
  biology: 'https://us06web.zoom.us/j/81397109206',
  chemistry: 'https://us06web.zoom.us/j/89820960530',
  physics: 'https://us06web.zoom.us/j/89250640537',
  maths: 'https://us06web.zoom.us/j/88584874798',
  english_lang: 'https://us06web.zoom.us/j/89020463558',
  english_lit: 'https://us06web.zoom.us/j/83496181405'
}

export const HIGHER_TIER_ZOOM_LINKS = {
  biology: 'https://us06web.zoom.us/j/85353031553',
  chemistry: 'https://us06web.zoom.us/j/82539769232',
  physics: 'https://us06web.zoom.us/j/89245151127',
  maths: 'https://us06web.zoom.us/j/84989135376',
  english_lang: 'https://us06web.zoom.us/j/89020463558',
  english_lit: 'https://us06web.zoom.us/j/83496181405'
}

const TIERED_PREFIXES = ['maths_', 'biology_', 'chemistry_', 'physics_']

export const getStudentDisplayName = (student) => (
  student?.displayName || student?.name || student?.studentName || student?.email || student?.id || 'Unknown student'
)

export const getStudentExamBoard = (settings = {}) => (
  String(settings.studentExamBoard || settings.examBoard || '').trim() || null
)

export const isEnglishSubjectId = (subjectId) => String(subjectId || '').startsWith('english_')

export const isTieredSubjectId = (subjectId) => (
  TIERED_PREFIXES.some((prefix) => String(subjectId || '').startsWith(prefix))
)

export const getZoomSubjectKey = (subjectOrId) => {
  const id = String(
    typeof subjectOrId === 'string' ? subjectOrId : (subjectOrId?.id || '')
  ).toLowerCase()
  const name = String(
    typeof subjectOrId === 'string' ? '' : (subjectOrId?.name || '')
  ).toLowerCase()

  if (id.startsWith('biology_') || id === 'biology' || name.includes('biology')) return 'biology'
  if (id.startsWith('chemistry_') || id === 'chemistry' || name.includes('chemistry')) return 'chemistry'
  if (id.startsWith('physics_') || id === 'physics' || name.includes('physics')) return 'physics'
  if (id.startsWith('maths_') || id === 'maths' || name.includes('math')) return 'maths'
  if (id.startsWith('english_lang') || (name.includes('english') && name.includes('language'))) return 'english_lang'
  if (id.startsWith('english_lit') || (name.includes('english') && name.includes('literature'))) return 'english_lit'
  return null
}

export const normalizeTierLabel = (subjectId, tier) => {
  if (isEnglishSubjectId(subjectId)) return null
  const value = String(tier || '').trim().toLowerCase()
  if (value === 'foundation') return 'Foundation'
  if (value === 'higher') return 'Higher'
  return isTieredSubjectId(subjectId) ? 'Unassigned' : null
}

export const resolveClassZoomLink = (subject, subjectId, tierLabel) => {
  const key = getZoomSubjectKey(subjectId) || getZoomSubjectKey(subject)
  if (isEnglishSubjectId(subjectId) || key === 'english_lang' || key === 'english_lit' || !tierLabel || tierLabel === 'All') {
    return FOUNDATION_TIER_ZOOM_LINKS[key]
      || String(subject?.zoomLink || '').trim()
      || null
  }
  if (tierLabel === 'Foundation') {
    return FOUNDATION_TIER_ZOOM_LINKS[key]
      || String(subject?.foundationZoomLink || '').trim()
      || null
  }
  if (tierLabel === 'Higher') {
    return HIGHER_TIER_ZOOM_LINKS[key]
      || String(subject?.zoomLink || '').trim()
      || null
  }
  return null
}

export const resolveStudentZoomLink = (subject, student) => {
  const key = getZoomSubjectKey(subject)
  const subjectId = subject?.id
  const tier = String(student?.subjectSettings?.[subjectId]?.tier || '').trim().toLowerCase()
  const foundationLink = FOUNDATION_TIER_ZOOM_LINKS[key]
    || String(subject?.foundationZoomLink || '').trim()
    || ''
  const higherLink = HIGHER_TIER_ZOOM_LINKS[key]
    || String(subject?.zoomLink || '').trim()
    || ''

  if (key === 'english_lang' || key === 'english_lit' || isEnglishSubjectId(subjectId)) {
    return {
      link: foundationLink || higherLink,
      tierLabel: '',
      needsTier: false
    }
  }

  if (tier === 'foundation') {
    return {
      link: foundationLink,
      tierLabel: 'Foundation Tier',
      needsTier: false
    }
  }

  if (tier === 'higher') {
    return {
      link: higherLink,
      tierLabel: 'Higher Tier',
      needsTier: false
    }
  }

  if (key && (foundationLink || higherLink)) {
    return { link: '', tierLabel: '', needsTier: true }
  }

  return {
    link: higherLink || foundationLink,
    tierLabel: '',
    needsTier: false
  }
}

export const buildClassGroupRecords = (students, subjects) => {
  const subjectById = new Map((subjects || []).map((subject) => [subject.id, subject]))
  const groups = new Map()

  for (const student of students || []) {
    const enrolled = Array.isArray(student.subjects) ? student.subjects : []
    const settings = student.subjectSettings || {}

    for (const subjectId of enrolled) {
      const subject = subjectById.get(subjectId)
      if (!subject || isCrashCourseSubject(subject) || isCrashCourseSubject(subjectId)) continue

      const setting = settings[subjectId] || {}
      const tierLabel = normalizeTierLabel(subjectId, setting.tier) || (isEnglishSubjectId(subjectId) ? 'All' : 'Unassigned')
      const examBoard = String(setting.examBoard || '').trim() || null
      const studentExamBoard = getStudentExamBoard(setting)
      if (!yearMatches(setting.classGroup, student.schoolYear)) continue
      const groupId = courseId(subjectId, setting)
      const existing = groups.get(groupId) || {
        id: groupId,
        subjectId,
        subjectName: getCanonicalSubjectName(subject) + ' · ' + groupLabel(setting.classGroup),
        tier: tierLabel === 'All' ? null : tierLabel,
        examBoard: examBoard,
        zoomLink: resolveClassZoomLink(subject, subjectId, tierLabel),
        students: []
      }

      if (!existing.examBoard && examBoard) existing.examBoard = examBoard
      existing.students.push({
        id: student.id,
        name: getStudentDisplayName(student),
        email: student.email || '',
        examBoard: studentExamBoard,
        tier: tierLabel === 'All' ? null : tierLabel
      })
      groups.set(groupId, existing)
    }
  }

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      students: group.students.sort((a, b) => a.name.localeCompare(b.name)),
      studentCount: group.students.length
    }))
    .sort((a, b) => {
      const subjectSort = a.subjectName.localeCompare(b.subjectName)
      if (subjectSort) return subjectSort
      const tierOrder = { Foundation: 0, Higher: 1, Unassigned: 2 }
      return (tierOrder[a.tier] ?? 3) - (tierOrder[b.tier] ?? 3)
    })
}

export const buildStudentClassLists = (students, subjects) => {
  const groups = buildClassGroupRecords(students, subjects)
  const byStudent = new Map()

  for (const group of groups) {
    for (const student of group.students) {
      const current = byStudent.get(student.id) || {
        id: student.id,
        name: student.name,
        email: student.email,
        classes: []
      }
      current.classes.push({
        groupId: group.id,
        subjectId: group.subjectId,
        subjectName: group.subjectName,
        examBoard: student.examBoard || group.examBoard,
        tier: group.tier,
        zoomLink: group.zoomLink
      })
      byStudent.set(student.id, current)
    }
  }

  return Array.from(byStudent.values())
    .map((student) => ({
      ...student,
      classes: student.classes.sort((a, b) => a.subjectName.localeCompare(b.subjectName)),
      classCount: student.classes.length
    }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function getClassTime(subject, settings) {
  const override = subject.classTimes?.[courseKey(settings)]?.trim()
  if (override) return override
  if (isCrashCourseSubject(subject)) return ''

  const name = getCanonicalSubjectName(subject).trim().toLowerCase()
  const subjectName = name === 'maths' ? 'mathematics' : name
  const tier = normalizeTierLabel(subject.id, settings?.tier)
  const tierKnown = tier === 'Foundation' || tier === 'Higher'
  // Group lessons share a slot across exam boards and year groups.
  const lessons = groupLessons.filter(lesson =>
    lesson.status === 'active' && lesson.subject.toLowerCase() === subjectName &&
    (!tierKnown || lesson.level.includes(tier))
  )
  return lessons.map(lesson => {
    const label = !tierKnown && lessons.length > 1 ? lesson.level + ': ' : ''
    return label + lesson.day + ' ' + lesson.time + ' (UK)'
  }).join(' / ')
}
