import { computed, onBeforeUnmount, ref, watch } from 'vue'

/**
 * Temps restant calculé à partir de `endsAt` (horloge serveur) et du décalage
 * d'horloge de l'appareil : jamais un compte à rebours local qui dérive.
 */
export function useCountdown(endsAt, limitSeconds, offset) {
  const now = ref(Date.now())
  let raf = null
  const loop = () => {
    now.value = Date.now()
    raf = requestAnimationFrame(loop)
  }
  watch(
    endsAt,
    v => {
      cancelAnimationFrame(raf)
      if (v) loop()
    },
    { immediate: true }
  )
  onBeforeUnmount(() => cancelAnimationFrame(raf))

  const remainingMs = computed(() =>
    endsAt.value ? Math.max(0, endsAt.value - (now.value + (offset.value ?? 0))) : 0
  )
  const seconds = computed(() => Math.ceil(remainingMs.value / 1000))
  const ratio = computed(() =>
    limitSeconds.value ? Math.min(1, remainingMs.value / (limitSeconds.value * 1000)) : 0
  )
  return { seconds, ratio, remainingMs }
}
