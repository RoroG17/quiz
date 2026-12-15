<template>
  <img v-if="src" class="qr" :src="src" :alt="`QR code vers ${value}`" width="512" height="512" />
</template>

<script setup>
import QRCode from 'qrcode'
import { ref, watchEffect } from 'vue'

const props = defineProps({
  value: { type: String, required: true },
  dark: { type: String, default: '#16150F' },
  light: { type: String, default: '#F3F0E8' }
})

const src = ref('')
watchEffect(async () => {
  src.value = await QRCode.toDataURL(props.value, {
    margin: 0,
    width: 512,
    errorCorrectionLevel: 'M',
    color: { dark: props.dark, light: props.light }
  })
})
</script>

<style scoped>
.qr {
  display: block;
  width: 100%;
  height: auto;
  image-rendering: pixelated;
}
</style>
