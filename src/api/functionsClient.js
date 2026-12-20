import { auth } from '../firebase'

const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID
const fallbackBase = projectId
  ? `https://us-central1-${projectId}.cloudfunctions.net`
  : ''

const FUNCTIONS_BASE_URL = import.meta.env.VITE_FUNCTIONS_BASE_URL || fallbackBase

const getIdToken = async () => {
  const user = auth.currentUser
  if (!user) {
    throw new Error('User is not authenticated')
  }
  return user.getIdToken()
}

const callFunction = async (path, payload) => {
  if (!FUNCTIONS_BASE_URL) {
    throw new Error('Functions base URL is not configured')
  }

  const token = await getIdToken()
  const response = await fetch(`${FUNCTIONS_BASE_URL}/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload || {})
  })

  if (!response.ok) {
    const text = await response.text()
    const message = text.startsWith('{') ? JSON.parse(text).error : text
    throw new Error(message || `Request failed (${response.status})`)
  }

  return response.json()
}

const callPublicFunction = async (path, payload) => {
  if (!FUNCTIONS_BASE_URL) {
    throw new Error('Functions base URL is not configured')
  }

  const response = await fetch(`${FUNCTIONS_BASE_URL}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload || {})
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || `Request failed (${response.status})`)
  }

  return response.json()
}

export const createR2AdminUpload = (payload) =>
  callFunction('createR2AdminUpload', payload)

export const manageSchool = (payload) => callFunction('manageSchool', payload)

export const getTeacherClassRoster = (payload) =>
  callFunction('getTeacherClassRoster', payload)

export const getR2DownloadUrl = (payload) =>
  callFunction('getR2DownloadUrl', payload)

export const migrateLegacyMaterialsToR2 = (payload) =>
  callFunction('migrateRecentLegacyMaterialsToR2', payload)

export const createRecording = (payload) =>
  callFunction('createRecording', payload)

export const createHomework = (payload) =>
  callFunction('createHomework', payload)

export const createResource = (payload) =>
  callFunction('createResource', payload)

export const registerWebinar = (payload) =>
  callPublicFunction('registerWebinar', payload)

export const getClassMaterials = (subjectId, ...types) =>
  callFunction('getClassMaterials', { subjectId, types })
