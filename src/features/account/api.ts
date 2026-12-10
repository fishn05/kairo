import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  AuthClient,
  AuthUser,
  PendingResumeAction,
  RequestResetInput,
  ResetPasswordInput,
  SessionStatus,
  SignInCredentials,
  SignUpInput,
} from './types'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function deriveUser(email: string): AuthUser {
  const normalized = normalizeEmail(email)
  const localPart = normalized.split('@')[0] || 'user'
  return {
    id: `stub-${normalized}`,
    email: normalized,
    name: localPart,
  }
}

export function createStubAuthClient(): AuthClient {
  let currentUser: AuthUser | null = null

  return {
    async getSession() {
      return currentUser
    },

    async signIn({ email, password }) {
      const normalized = normalizeEmail(email)
      if (!EMAIL_PATTERN.test(normalized)) {
        throw new Error('Enter a valid email address.')
      }
      if (!password) {
        throw new Error('Enter your password.')
      }
      if (normalized === 'rejected@kairo.dev' || password === 'wrong') {
        throw new Error('Invalid email or password.')
      }
      currentUser = deriveUser(normalized)
      return currentUser
    },

    async signUp({ email, password }) {
      const normalized = normalizeEmail(email)
      if (!EMAIL_PATTERN.test(normalized)) {
        throw new Error('Enter a valid email address.')
      }
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters.')
      }
      if (normalized === 'taken@kairo.dev') {
        throw new Error('An account with this email already exists.')
      }
      currentUser = deriveUser(normalized)
      return currentUser
    },

    async signOut() {
      currentUser = null
    },

    async requestPasswordReset({ email }) {
      const normalized = normalizeEmail(email)
      if (!EMAIL_PATTERN.test(normalized)) {
        throw new Error('Enter a valid email address.')
      }
    },

    async resetPassword({ password }) {
      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters.')
      }
    },
  }
}

export const defaultAuthClient: AuthClient = createStubAuthClient()

export interface AuthContextValue {
  status: SessionStatus
  user: AuthUser | null
  error: string | null
  pendingAction: PendingResumeAction | null
  setPendingAction: (action: PendingResumeAction | null) => void
  consumePendingAction: () => PendingResumeAction | null
  clearError: () => void
  signIn: (credentials: SignInCredentials) => Promise<AuthUser>
  signUp: (input: SignUpInput) => Promise<AuthUser | null>
  signOut: () => Promise<void>
  requestPasswordReset: (input: RequestResetInput) => Promise<void>
  resetPassword: (input: ResetPasswordInput) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export interface AuthProviderProps {
  children: ReactNode
  client?: AuthClient
  initialUser?: AuthUser | null
}

export function AuthProvider({ children, client = defaultAuthClient, initialUser = null }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(initialUser)
  const [status, setStatus] = useState<SessionStatus>(initialUser ? 'signed-in' : 'guest')
  const [error, setError] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<PendingResumeAction | null>(null)

  useEffect(() => {
    if (initialUser !== null) return
    setStatus('pending')
    const applySession = (sessionUser: AuthUser | null) => {
      setUser(sessionUser)
      setStatus(sessionUser ? 'signed-in' : 'guest')
    }
    if (client.subscribeToSession) return client.subscribeToSession(applySession)

    let active = true
    client
      .getSession()
      .then((sessionUser) => {
        if (active) applySession(sessionUser)
      })
      .catch(() => {
        if (active) applySession(null)
      })
    return () => {
      active = false
    }
  }, [client, initialUser])

  const clearError = useCallback(() => setError(null), [])

  const consumePendingAction = useCallback(() => {
    const action = pendingAction
    setPendingAction(null)
    return action
  }, [pendingAction])

  const signIn = useCallback(
    async (credentials: SignInCredentials) => {
      setError(null)
      setStatus('pending')
      try {
        const signedInUser = await client.signIn(credentials)
        setUser(signedInUser)
        setStatus('signed-in')
        return signedInUser
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to sign in.'
        setUser(null)
        setStatus('guest')
        setError(message)
        throw err
      }
    },
    [client],
  )

  const signUp = useCallback(
    async (input: SignUpInput) => {
      setError(null)
      setStatus('pending')
      try {
        const createdUser = await client.signUp(input)
        setUser(createdUser)
        setStatus(createdUser ? 'signed-in' : 'guest')
        return createdUser
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to create account.'
        setUser(null)
        setStatus('guest')
        setError(message)
        throw err
      }
    },
    [client],
  )

  const signOut = useCallback(async () => {
    setError(null)
    setStatus('pending')
    try {
      await client.signOut()
      setUser(null)
      setPendingAction(null)
      setStatus('guest')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sign out.'
      setError(message)
      setStatus(user ? 'signed-in' : 'guest')
      throw err
    }
  }, [client, user])

  const requestPasswordReset = useCallback(
    async (input: RequestResetInput) => {
      setError(null)
      try {
        await client.requestPasswordReset(input)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to send reset link.'
        setError(message)
        throw err
      }
    },
    [client],
  )

  const resetPassword = useCallback(
    async (input: ResetPasswordInput) => {
      setError(null)
      try {
        await client.resetPassword(input)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reset password.'
        setError(message)
        throw err
      }
    },
    [client],
  )

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      error,
      pendingAction,
      setPendingAction,
      consumePendingAction,
      clearError,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      resetPassword,
    }),
    [
      status,
      user,
      error,
      pendingAction,
      consumePendingAction,
      clearError,
      signIn,
      signUp,
      signOut,
      requestPasswordReset,
      resetPassword,
    ],
  )

  return createElement(AuthContext.Provider, { value }, children)
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
