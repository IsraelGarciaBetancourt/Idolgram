<script setup lang="ts">
const pending = ref(true)
const enabled = ref(false)
const canEnable = ref(false)
const hint = ref('')
const message = ref('')
const error = ref('')
const permissionHint = 'Permite las notificaciones de Idolgram en la configuración del navegador y vuelve a esta página.'
let manager: PushManager | undefined
let applicationServerKey: Uint8Array<ArrayBuffer> | undefined

async function loadSettings() {
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    hint.value = 'Este navegador no admite notificaciones push. En iPhone o iPad, abre Idolgram desde la pantalla de inicio.'
    pending.value = false
    return
  }

  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const [{ publicKey, endpoint }, registration] = await Promise.all([
      $fetch<{ publicKey: string | null, endpoint: string | null }>('/api/account/push', { signal: controller.signal }),
      Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) => controller.signal.addEventListener('abort', reject, { once: true })),
      ]),
    ])
    manager = registration.pushManager
    const subscription = await manager.getSubscription()
    enabled.value = Boolean(endpoint && subscription?.endpoint === endpoint)

    if (!publicKey) {
      hint.value = 'Las notificaciones aún no están disponibles.'
      return
    }
    const serverKey = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0))
    applicationServerKey = serverKey
    if (subscription?.options.applicationServerKey) {
      const key = new Uint8Array(subscription.options.applicationServerKey)
      if (key.length !== serverKey.length || key.some((byte, index) => byte !== serverKey[index])) {
        await subscription.unsubscribe()
        enabled.value = false
      }
    }
    canEnable.value = Notification.permission !== 'denied'
    if (!canEnable.value) hint.value = permissionHint
  } catch {
    error.value = 'No se pudieron cargar las notificaciones. Vuelve a abrir esta página para intentarlo de nuevo.'
  } finally {
    window.clearTimeout(timeout)
    pending.value = false
  }
}

onMounted(loadSettings)

async function toggleNotifications() {
  if (!manager || pending.value || (!enabled.value && !applicationServerKey)) return
  const active = enabled.value
  error.value = ''
  message.value = ''
  pending.value = true
  try {
    if (active) {
      await $fetch('/api/account/push', { method: 'DELETE', headers: accountHeaders })
      enabled.value = false
      message.value = 'Notificaciones desactivadas en este dispositivo.'
    } else {
      const subscription = await manager.subscribe({ userVisibleOnly: true, applicationServerKey })
      await $fetch('/api/account/push', { method: 'PUT', headers: accountHeaders, body: subscription.toJSON() })
      enabled.value = true
      message.value = 'Notificaciones activadas en este dispositivo.'
    }
  } catch (cause) {
    if (!active && Notification.permission === 'denied') {
      canEnable.value = false
      hint.value = permissionHint
    } else {
      error.value = accountErrorMessage(cause, active ? 'No se pudieron desactivar las notificaciones.' : 'No se pudieron activar las notificaciones.')
    }
  } finally {
    pending.value = false
  }
}
</script>

<template>
  <section class="push-settings" aria-labelledby="push-settings-title">
    <h2 id="push-settings-title">Notificaciones push</h2>
    <p>Recibe un aviso en este dispositivo cuando alguien a quien sigues publique una foto.</p>
    <button v-if="enabled || canEnable" class="share-button" type="button" :disabled="pending" @click="toggleNotifications">
      {{ enabled ? 'Desactivar notificaciones' : 'Activar notificaciones' }}
    </button>
    <p role="status">{{ message || hint }}</p>
    <p class="account-error" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.push-settings {
  padding-top: 24px;
  border-top: 1px solid var(--line);
  margin-top: 24px;
}

.push-settings h2 {
  margin: 0 0 6px;
  font: 700 1.15rem/1.25 var(--display);
}

.push-settings p {
  margin: 0 0 12px;
  font-size: .875rem;
}

.push-settings p:empty {
  margin: 0;
}

.push-settings :is([role="status"], [role="alert"]):not(:empty) {
  margin-top: 10px;
}
</style>
