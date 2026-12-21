const { courseKey, yearMatches, teacherCourse } = require('./course.cjs')
const { assertTeacherClassMaterialAccess, canManageClassMaterials } = require('./teacher-material-access')

const collections = {
  recording: ['recordings', 'studentRecordings'],
  homework: ['homeworks', 'studentHomeworks'],
  resource: ['resources', 'studentResources']
}

const materialDate = (material, type) => {
  const values = type === 'homework'
    ? [material.dueDate, material.date, material.createdAt, material.uploadedAt]
    : [material.date, material.createdAt, material.uploadedAt]
  for (const value of values) {
    if (!value) continue
    const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value)
    if (!Number.isNaN(date.getTime())) return new Date(date.getFullYear(), date.getMonth(), date.getDate())
  }
  return null
}

const isPreRegistrationMaterial = (material, type, profile) => {
  if (type !== 'homework' && type !== 'recording') return false
  if (!profile?.hideMaterialsBeforeRegistration || !profile.createdAt) return false
  const registration = typeof profile.createdAt.toDate === 'function' ? profile.createdAt.toDate() : new Date(profile.createdAt)
  if (Number.isNaN(registration.getTime())) return false
  const registrationDate = new Date(registration.getFullYear(), registration.getMonth(), registration.getDate())
  const itemDate = materialDate(material, type)
  return Boolean(itemDate && itemDate < registrationDate)
}

function matchesCourse(settings, material) {
  if (!settings?.examBoard || !material.examBoard) return false
  const english = material.subjectId.startsWith('english_')
  const tier = String(material.tier || '').trim().toLowerCase()
  if (english ? tier && tier !== 'all-levels' : !['higher', 'foundation'].includes(tier)) return false
  return courseKey(settings) === courseKey(material)
}

// Both list responses and signed file URLs use the same current membership check.
function mayReadMaterial({ profile, uid, teacher }, type, collection, id, material) {
  const subject = material.subjectId
  if (!Object.hasOwn(collections, type) || !collections[type].includes(collection) ||
      !profile || profile.active === false || profile.disabled === true ||
      typeof subject !== 'string' || !profile.subjects?.includes(subject)) return false
  const personal = collection === collections[type][1]
  if (personal ? teacher || material.studentId !== uid : material.studentId || material.visibility === 'student') return false
  if (teacher) {
    if (!matchesCourse(teacherCourse(profile, subject), material)) return false
    if (type === 'homework' && !canManageClassMaterials(profile)) return false
    try {
      assertTeacherClassMaterialAccess(profile, { ...material, materialType: type, action: 'view' })
      return true
    } catch { return false }
  }
  if (type === 'recording' && material.approvalStatus !== 'approved') return false
  if (type === 'resource' && 'approvalStatus' in material && material.approvalStatus !== 'approved') return false
  const settings = profile.subjectSettings?.[subject]
  if (!matchesCourse(settings, material) || !yearMatches(settings.classGroup, profile.schoolYear)) return false
  const prefix = 'hidden' + type[0].toUpperCase() + type.slice(1)
  if (profile[prefix + 'Ids']?.map(String).includes(id)) return false
  const title = String(material.title || '').toLowerCase()
  return !profile[prefix + 'TitleKeywords']?.some(word => {
    const keyword = String(word || '').trim().toLowerCase()
    return keyword && title.includes(keyword)
  })
}

async function listMaterials(db, viewer, subjectId, types) {
  if (typeof subjectId !== 'string' || !viewer.profile?.subjects?.includes(subjectId) ||
      !Array.isArray(types) || types.length > 3 || types.some(type => !Object.hasOwn(collections, type))) {
    throw new Error('Invalid course or material request')
  }
  const result = {}
  await Promise.all([...new Set(types)].map(async type => {
    const sources = viewer.teacher ? collections[type].slice(0, 1) : collections[type]
    const lists = await Promise.all(sources.map(async (source, index) => {
      let query = db.collection(source).where('subjectId', '==', subjectId)
      if (index) query = query.where('studentId', '==', viewer.uid)
      const snapshot = await query.get()
      return snapshot.docs.flatMap(doc => {
        const item = doc.data()
        if (!mayReadMaterial(viewer, type, source, doc.id, item)) return []
        if (isPreRegistrationMaterial(item, type, viewer.profile)) return []
        const row = { ...item, id: doc.id, sourceCollection: source }
        for (const key of ['date', 'createdAt', 'dueDate', 'approvedAt', 'updatedAt']) {
          if (row[key]?.toDate) row[key] = row[key].toDate().toISOString()
        }
        delete row.studentEmail
        delete row.studentName
        if (row.r2Key) row.r2Key = true
        return [row]
      })
    }))
    result[type] = lists.flat()
  }))
  return result
}

module.exports = { mayReadMaterial, listMaterials }
