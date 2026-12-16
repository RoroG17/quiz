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
  const limitMs = computed(() => (limitSeconds.value ?? 0) * 1000)
  // Avant `startsAt` (pop-up d'une question multiple), le temps restant dépasse la limite :
  // l'excédent est la durée de l'intro, et le minuteur reste plein.
  const introMs = computed(() => (limitMs.value ? Math.max(0, remainingMs.value - limitMs.value) : 0))
  const seconds = computed(() =>
    Math.ceil((limitMs.value ? Math.min(remainingMs.value, limitMs.value) : remainingMs.value) / 1000)
  )
  const ratio = computed(() => (limitMs.value ? Math.min(1, remainingMs.value / limitMs.value) : 0))
  return { seconds, ratio, remainingMs, introMs }
}
