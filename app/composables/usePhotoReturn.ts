import type { Ref } from 'vue'

interface PhotoReturn<T> {
  path: string
  data: T
  scrollY: number
  photoId: string
  accountId: string | null
}

export function usePhotoReturn<T>(data: Ref<T | null | undefined>) {
  const route = useRoute()
  const { data: session } = useAccount()
  const saved = useState<PhotoReturn<T> | null>('photo-return', () => null)

  onBeforeRouteLeave((to) => {
    if (!to.path.startsWith('/p/') || !data.value) return
    saved.value = {
      path: route.fullPath,
      data: structuredClone(toRaw(data.value)) as T,
      scrollY: window.scrollY,
      photoId: String(to.params.id),
      accountId: session.value?.account?.id ?? null,
    }
  })

  async function restore() {
    const snapshot = saved.value
    if (!snapshot || snapshot.path !== route.fullPath || snapshot.accountId !== (session.value?.account?.id ?? null)) return false
    if (!String(window.history.state?.forward ?? '').startsWith('/p/')) return false
    data.value = snapshot.data
    await nextTick()
    window.scrollTo(0, snapshot.scrollY)
    const links = document.querySelectorAll<HTMLAnchorElement>('a[href]')
    const link = Array.from(links).find(item => new URL(item.href).pathname === `/p/${snapshot.photoId}`)
    link?.focus({ preventScroll: true })
    saved.value = null
    return true
  }

  return { restore }
}
