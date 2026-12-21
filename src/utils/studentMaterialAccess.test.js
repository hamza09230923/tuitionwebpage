import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchesStudentMaterialRoute } from './studentMaterialAccess.js'

const subjectId = 'maths_001'
const studentOnRoute = (tier, examBoard = 'Edexcel') => ({
  subjectSettings: { [subjectId]: { tier, examBoard } }
})

for (const r2Key of [null, 'maths/edexcel/foundation/file']) {
  test(`Foundation and Higher stay separate for ${r2Key ? 'private' : 'legacy/inline'} materials`, () => {
    for (const tier of ['Foundation', 'Higher']) {
      const material = { subjectId, examBoard: 'Edexcel', tier, r2Key }
      assert.equal(matchesStudentMaterialRoute(material, studentOnRoute(tier)), true)
      assert.equal(matchesStudentMaterialRoute(material, studentOnRoute(tier === 'Foundation' ? 'Higher' : 'Foundation')), false)
      assert.equal(matchesStudentMaterialRoute(material, studentOnRoute(undefined)), false)
      assert.equal(matchesStudentMaterialRoute(material, {}), false)
      assert.equal(matchesStudentMaterialRoute(material, studentOnRoute(tier, 'AQA')), false)
      assert.equal(matchesStudentMaterialRoute(material, studentOnRoute(tier, '')), false)
    }
  })
}

test('route matching tolerates capitalization and surrounding whitespace', () => {
  assert.equal(matchesStudentMaterialRoute(
    { subjectId, examBoard: ' edexcel ', tier: ' foundation ', r2Key: 'file' },
    studentOnRoute(' FOUNDATION ', ' EDEXCEL ')
  ), true)
})

test('a student tier from another subject cannot grant access', () => {
  assert.equal(matchesStudentMaterialRoute(
    { subjectId, tier: 'Foundation' },
    { subjectSettings: { biology_001: { tier: 'Foundation' } } }
  ), false)
})

test('private tiered materials with an incomplete route stay hidden', () => {
  for (const tier of [null, '', 'all-levels', 'Other']) {
    assert.equal(matchesStudentMaterialRoute(
      { subjectId, examBoard: 'Edexcel', tier, r2Key: 'file' },
      studentOnRoute('Higher')
    ), false)
  }
  assert.equal(matchesStudentMaterialRoute(
    { subjectId, tier: 'Higher', r2Key: 'file' },
    studentOnRoute('Higher')
  ), false)
})

test('English remains available without Foundation/Higher tiers on the matching board', () => {
  for (const englishId of ['english_lang_001', 'english_lit_001', 'english-language', 'english-literature']) {
    for (const tier of [null, 'all-levels']) {
      const material = { subjectId: englishId, examBoard: 'AQA', tier, r2Key: 'file' }
      assert.equal(matchesStudentMaterialRoute(material, {
        subjectSettings: { [englishId]: { examBoard: 'AQA' } }
      }), true)
      assert.equal(matchesStudentMaterialRoute(material, {
        subjectSettings: { [englishId]: { examBoard: 'Edexcel' } }
      }), false)
    }
  }
})

test('unrestricted older materials remain shared', () => {
  assert.equal(matchesStudentMaterialRoute({ subjectId }, {}), true)
  assert.equal(matchesStudentMaterialRoute({ subjectId, tier: 'all-levels' }, studentOnRoute('Higher')), true)
})

test('directory and timetables keep boards and named classes separate', async () => {
  const { buildClassGroupRecords, getClassTime, getStudentExamBoard } = await import('./classGroups.js')
  const subject = { id: subjectId, name: 'Maths', classTimes: { 'aqa-higher:y10-b': 'Tuesday' } }
  const students = [['AQA', 'y10-a'], ['AQA', 'y10-b'], ['Edexcel', 'y10-a']].map(([examBoard, classGroup], id) => ({
    id: String(id), schoolYear: 'Year 10', subjects: [subjectId],
    subjectSettings: { [subjectId]: { examBoard, tier: 'Higher', classGroup } }
  }))
  const groups = buildClassGroupRecords(students, [subject])
  assert.equal(groups.length, 3)
  assert.equal(getClassTime(subject, students[1].subjectSettings[subjectId]), 'Tuesday')
  assert.equal(getClassTime(subject, students[0].subjectSettings[subjectId]), 'Saturday 10:00 AM - 11:00 AM (UK)')
  assert.equal(matchesStudentMaterialRoute({ subjectId, ...students[0].subjectSettings[subjectId] }, students[1]), false)
  assert.equal(getStudentExamBoard({ examBoard: ' AQA ' }), 'AQA')
  assert.equal(getStudentExamBoard({ examBoard: 'AQA', studentExamBoard: ' OCR ' }), 'OCR')
})

test('class groups retain each student exam-board choice', async () => {
  const { buildClassGroupRecords } = await import('./classGroups.js')
  const subject = { id: subjectId, name: 'Maths' }
  const students = [
    { id: 'one', name: 'One', schoolYear: 'Year 10', subjects: [subjectId], subjectSettings: { [subjectId]: { examBoard: 'Edexcel', studentExamBoard: 'AQA', tier: 'Higher', classGroup: 'y10-a' } } },
    { id: 'two', name: 'Two', schoolYear: 'Year 10', subjects: [subjectId], subjectSettings: { [subjectId]: { examBoard: 'Edexcel', studentExamBoard: 'OCR', tier: 'Higher', classGroup: 'y10-a' } } }
  ]
  const [group] = buildClassGroupRecords(students, [subject])
  assert.deepEqual(group.students.map(student => student.examBoard), ['AQA', 'OCR'])
})

test('group lessons follow the public timetable for every board and tier', async () => {
  const { getClassTime } = await import('./classGroups.js')
  const { groupLessons } = await import('./groupLessons.js')
  const ids = { Mathematics: 'maths', 'English Language': 'english_lang', 'English Literature': 'english_lit' }
  for (const lesson of groupLessons.filter(item => item.status === 'active')) {
    const id = (ids[lesson.subject] || lesson.subject.toLowerCase()) + '_001'
    const tier = id.startsWith('english_') ? 'all-levels' : lesson.level.split(' ')[0].toLowerCase()
    for (const examBoard of ['AQA', 'Edexcel', 'OCR']) {
      assert.equal(getClassTime({ id }, { tier, examBoard, classGroup: 'y11-a' }),
        lesson.day + ' ' + lesson.time + ' (UK)')
    }
  }
  const both = getClassTime({ id: 'maths_001' }, {})
  assert.match(both, /Foundation Tier: Monday/)
  assert.match(both, /Higher Tier: Saturday/)
  assert.equal(getClassTime({ id: 'maths_crash' }, { tier: 'higher' }), '')
})
