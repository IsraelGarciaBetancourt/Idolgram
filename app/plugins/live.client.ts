import type { LivePostUpdate } from '#shared/types/live'

type Listener = { update: (event: LivePostUpdate) => void, reconnect: () => void }

export default defineNuxtPlugin(() => {
  const listeners = new Set<Listener>()
  let socket: WebSocket | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let attempts = 0
  const base = useRuntimeConfig().app.baseURL

  function connect() {
    if (!listeners.size || socket || document.hidden) return
    const url = new URL(`${base}live`, window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    const connection = new WebSocket(url)
    socket = connection
    connection.addEventListener('open', () => {
      attempts = 0
      for (const listener of listeners) listener.reconnect()
    })
    connection.addEventListener('message', (message) => {
      try {
        const update = JSON.parse(message.data) as LivePostUpdate
        for (const listener of listeners) listener.update(update)
      } catch {
        // Se descartan mensajes que no sean eventos válidos.
      }
    })
    connection.addEventListener('error', () => connection.close())
    connection.addEventListener('close', () => {
      if (socket !== connection) return
      socket = undefined
      if (listeners.size && !document.hidden) {
        retry = setTimeout(connect, Math.min(1000 * 2 ** attempts++, 30000))
      }
    })
  }

  function visibilityChanged() {
    if (document.hidden) {
      clearTimeout(retry)
      socket?.close()
    } else {
      connect()
    }
  }
  document.addEventListener('visibilitychange', visibilityChanged)

  return {
    provide: {
      liveUpdates(listener: Listener) {
        listeners.add(listener)
        if (socket?.readyState === WebSocket.OPEN) listener.reconnect()
        else connect()
        return () => {
          listeners.delete(listener)
          if (!listeners.size) {
            clearTimeout(retry)
            socket?.close()
          }
        }
      },
    },
  }
})
