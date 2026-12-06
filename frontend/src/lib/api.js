const TOKEN_KEY = 'newhr_token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

export async function api(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {}
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
  if (auth) {
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  })

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.message || 'Something went wrong')
    error.status = response.status
    throw error
  }
  return data
}

/** Open an authenticated leave attachment in a new browser tab (view, not download). */
export async function openAuthenticatedFile(url) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  // Open immediately so popup blockers allow the tab after the async fetch
  const tab = window.open('about:blank', '_blank')

  try {
    const response = await fetch(url, { headers })
    if (!response.ok) {
      const data = await response.json().catch(() => ({}))
      if (tab) tab.close()
      throw new Error(data.message || 'Could not open file')
    }
    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    if (tab) {
      tab.location.href = objectUrl
      tab.opener = null
    } else {
      window.open(objectUrl, '_blank', 'noopener')
    }
    // Keep the blob URL alive long enough for the new tab to load
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
  } catch (err) {
    if (tab && !tab.closed) tab.close()
    throw err
  }
}

/** @deprecated use openAuthenticatedFile — kept so older imports keep working */
export async function downloadAuthenticatedFile(url) {
  return openAuthenticatedFile(url)
}
