export const demoRecovery = import.meta.env.DEV && import.meta.env.VITE_DEMO_RECOVERY === 'true'

export async function authRequest(path, body, method) {
  let response

  try {
    response = await fetch(`/api/auth/${path}`, {
      method: method || (body === undefined ? 'GET' : 'POST'),
      credentials: 'same-origin',
      ...(body === undefined ? {} : {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new Error('Unable to reach the server. Please try again.')
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null)

  if (!response.ok || (response.status !== 204 && !data)) {
    const error = new Error(data?.error || 'Something went wrong. Please try again.')
    error.status = response.status
    throw error
  }

  return data
}

export async function uploadProfileImage(file) {
  const formData = new FormData()
  formData.append('image', file)

  let response

  try {
    response = await fetch('/api/auth/profile-image', {
      method: 'PUT',
      credentials: 'same-origin',
      body: formData,
    })
  } catch {
    throw new Error('Unable to reach the server. Please try again.')
  }

  const data = await response.json().catch(() => null)

  if (!response.ok || !data) {
    const error = new Error(
      data?.error || 'Something went wrong. Please try again.'
    )
    error.status = response.status
    throw error
  }

  return data
}
