const normal = value => String(value || '').trim().toLowerCase()

// An empty group identifies the existing mixed-year class for this board and tier.
export function classGroup(value) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string' || !/^y(?:[1-9]|1[0-3])-[a-z0-9]{1,12}$/.test(value)) {
    throw new Error('Choose a year and a group of up to 12 letters or numbers')
  }
  return value
}

export function groupLabel(group) {
  if (!group) return 'Mixed years'
  const [year, name] = group.split('-')
  return 'Year ' + year.slice(1) + ' · Group ' + name.toUpperCase()
}

export function yearMatches(group, schoolYear) {
  if (!group) return true
  const year = normal(schoolYear).match(/^(?:year|yr|y)?\s*(\d{1,2})$/)?.[1]
  return Boolean(year && group.startsWith('y' + year + '-'))
}

export function courseKey(settings) {
  const board = normal(settings?.examBoard)
  const tier = normal(settings?.tier) || 'all-levels'
  return board + '-' + tier + (settings?.classGroup ? ':' + settings.classGroup : '')
}

export function courseId(subjectId, settings) {
  return subjectId + ':' + courseKey(settings)
}

export function teacherCourse(teacher, subjectId) {
  return {
    tier: teacher.classTiers?.[subjectId],
    examBoard: teacher.classBoards?.[subjectId],
    classGroup: teacher.classGroups?.[subjectId] || ''
  }
}

export function courseFromKey(key) {
  const [route, group = ''] = key.split(':')
  const [board, level] = route.split('-')
  if (!['aqa', 'edexcel'].includes(board) || !['higher', 'foundation', 'all'].includes(level)) return null
  return { examBoard: board === 'aqa' ? 'AQA' : 'Edexcel',
    tier: level === 'all' ? null : level === 'higher' ? 'Higher' : 'Foundation', classGroup: group }
}
