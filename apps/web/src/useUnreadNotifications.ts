import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from './api'
import type { Session } from './api'

export function useUnreadNotifications(session: Session, onExpired: () => void) {
  const [count, setCount] = useState(0)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const timer = setInterval(check, 15000)
    window.addEventListener('focus', check)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [refresh])
  useEffect(() => {
    const controller = new AbortController()
    api<{ noLeidas: number }>('/portal/notifications?pagina=1&limite=1', {
      token: session.token, signal: controller.signal,
    }).then(data => {
      if (!controller.signal.aborted) setCount(data.noLeidas ?? 0)
    }).catch(cause => {
      if (!controller.signal.aborted && cause instanceof ApiError && cause.status === 401) onExpired()
    })
    return () => controller.abort()
  }, [session.token, onExpired, revision])
  return { count, refresh }
}
