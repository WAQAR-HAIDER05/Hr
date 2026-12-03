import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { api, getToken, setToken } from './api'
import { homeFor, navigate } from './nav'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const token = getToken()
    if (!token) {
      setReady(true)
      return undefined
    }

    let active = true
    api('/api/auth/me')
      .then((data) => {
        if (active) setUser(data.user)
      })
      .catch(() => {
        setToken(null)
      })
      .finally(() => {
        if (active) setReady(true)
      })

    return () => {
      active = false
    }
  }, [])

  const value = useMemo(() => ({
    user,
    ready,
    async login(email, password) {
      const data = await api('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      })
      setToken(data.token)
      setUser(data.user)
      navigate(homeFor(data.user.role))
      return data.user
    },
    logout() {
      setToken(null)
      setUser(null)
      navigate('/login')
    },
  }), [user, ready])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider')
  return context
}
