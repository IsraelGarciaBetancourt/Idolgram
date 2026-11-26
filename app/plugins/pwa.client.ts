export default defineNuxtPlugin(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return

  const base = useRuntimeConfig().app.baseURL
  const register = () => {
    navigator.serviceWorker.register(`${base}service-worker.js`, { scope: base }).catch((error) => {
      console.error('No se pudo activar el modo sin conexión', error)
    })
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
})
