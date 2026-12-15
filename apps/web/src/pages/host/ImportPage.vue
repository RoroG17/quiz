<template>
  <section class="page">
    <div class="left">
      <span class="eyebrow">{{ replaceId ? 'Réimport — remplace le contenu du quiz' : 'Étape 1 / 2 — vérification' }}</span>
      <h1 class="display h-l">{{ replaceId ? 'Réimporter un quiz' : 'Importer un quiz' }}</h1>
      <p class="muted lead">
        Un fichier JSON : 2 à 4 choix par question, une ou plusieurs bonnes réponses. Rien n’est enregistré tant
        qu’il reste une erreur.
      </p>

      <label
        class="drop"
        :class="{ 'drop--over': over }"
        @dragover.prevent="over = true"
        @dragleave="over = false"
        @drop.prevent="onDrop"
      >
        <span class="drop__badge mono">JSON</span>
        <span class="drop__text">
          <strong>{{ fileName || 'Glisse ton fichier ici' }}</strong>
          <span class="mono muted">{{ fileName ? `${fileSize} · remplacer le fichier` : 'ou clique pour parcourir · 1 Mo max.' }}</span>
        </span>
        <input type="file" accept=".json,application/json" class="visually-hidden" @change="onPick" />
      </label>

      <div v-if="errors.length" class="alert" role="alert">
        <p class="alert__title">{{ errors.length }} erreur{{ errors.length > 1 ? 's' : '' }} à corriger</p>
        <ul>
          <li v-for="(e, i) in errors" :key="i"><code>{{ e.path }}</code> {{ e.message }}</li>
        </ul>
      </div>

      <button type="button" class="link" @click="downloadTemplate">Télécharger le modèle JSON</button>
    </div>

    <div class="preview card">
      <div class="preview__head">
        <div>
          <h2 class="h-m">{{ quiz?.title ?? 'Aperçu' }}</h2>
          <span class="mono muted small">{{ summary }}</span>
        </div>
        <button class="btn btn--primary" type="button" :disabled="!canSave || saving" @click="save">
          {{ saving ? 'Enregistrement…' : 'Enregistrer' }}
        </button>
      </div>
      <div class="preview__list">
        <p v-if="!quiz && !errors.length" class="placeholder muted">L’aperçu des questions s’affiche ici.</p>
        <article v-for="(q, i) in previewQuestions" :key="i" class="q" :class="{ 'q--error': q.error }">
          <div class="q__head">
            <span class="mono muted">{{ String(i + 1).padStart(2, '0') }}</span>
            <span class="q__text">{{ q.text }}</span>
            <span class="mono muted small">{{ q.meta }}</span>
          </div>
          <div class="q__choices">
            <ChoiceRow
              v-for="(c, ci) in q.choices"
              :key="ci"
              :letter="CHOICE_LETTERS[ci] ?? '?'"
              :label="String(c)"
              size="sm"
              :state="q.correct.includes(ci) ? 'correct' : 'idle'"
            />
          </div>
          <span v-if="q.error" class="q__error">→ {{ q.error }}</span>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { CHOICE_LETTERS, LIMITS, validateQuizText } from '@quiz/shared'
import { api, download } from '@/api/http.js'
import ChoiceRow from '@/components/ChoiceRow.vue'

const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const replaceId = computed(() => (typeof route.query.replace === 'string' ? route.query.replace : null))

const fileName = ref('')
const fileSize = ref('')
const raw = ref(null)
const quiz = ref(null)
const errors = ref([])
const over = ref(false)
const saving = ref(false)

const canSave = computed(() => quiz.value && !errors.value.length)

const summary = computed(() => {
  const qs = quiz.value?.questions ?? raw.value?.questions
  if (!Array.isArray(qs)) return 'Aucun fichier'
  const multi = qs.filter(q => Array.isArray(q.correct) && q.correct.length > 1).length
  const t = quiz.value?.defaultTimeLimit ?? raw.value?.defaultTimeLimit ?? LIMITS.TIME_LIMIT_DEFAULT
  return `${qs.length} question${qs.length > 1 ? 's' : ''} · ${t} s par défaut${multi ? ` · ${multi} à réponses multiples` : ''}`
})

/** Questions affichées, valides ou non, avec l'erreur de chacune. */
const previewQuestions = computed(() => {
  const source = quiz.value?.questions ?? (Array.isArray(raw.value?.questions) ? raw.value.questions : [])
  return source.map((q, i) => {
    const err = errors.value.find(e => e.path.startsWith(`questions[${i}]`))
    const correct = Array.isArray(q.correct) ? q.correct : []
    return {
      text: q.text ?? '(sans texte)',
      choices: Array.isArray(q.choices) ? q.choices : [],
      correct,
      meta: `${correct.length > 1 ? 'multiple · ' : ''}${q.timeLimit ?? raw.value?.defaultTimeLimit ?? 20} s · ${q.points ?? 1000}`,
      error: err ? `${err.path.replace(`questions[${i}]`, '').replace(/^\./, '') || 'question'} : ${err.message}` : null
    }
  })
})

function readFile(file) {
  if (!file) return
  fileName.value = file.name
  fileSize.value = file.size < 1024 ? `${file.size} o` : `${Math.round(file.size / 1024)} Ko`
  if (file.size > LIMITS.IMPORT_MAX_BYTES) {
    quiz.value = null
    raw.value = null
    errors.value = [{ path: '(fichier)', message: 'Fichier trop volumineux (1 Mo maximum).' }]
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const text = String(reader.result)
    try {
      raw.value = JSON.parse(text)
    } catch {
      raw.value = null
    }
    const result = validateQuizText(text)
    quiz.value = result.ok ? result.quiz : null
    errors.value = result.ok ? [] : result.errors
  }
  reader.readAsText(file)
}

const onPick = e => readFile(e.target.files?.[0])
function onDrop(e) {
  over.value = false
  readFile(e.dataTransfer.files?.[0])
}

async function save() {
  saving.value = true
  try {
    if (replaceId.value) {
      const res = await api(`/quizzes/${replaceId.value}`, { method: 'PUT', body: raw.value })
      $q.notify({
        message: res.copied
          ? 'Quiz déjà joué : une nouvelle version a été créée, l’ancienne est archivée.'
          : 'Quiz mis à jour.'
      })
    } else {
      await api('/quizzes/import', { method: 'POST', body: raw.value })
      $q.notify({ message: `« ${quiz.value.title} » enregistré.` })
    }
    router.push({ name: 'quizzes' })
  } catch (e) {
    if (e.details?.length) errors.value = e.details
    else $q.notify({ type: 'negative', message: e.message })
  } finally {
    saving.value = false
  }
}

function downloadTemplate() {
  download('/quizzes/template', 'modele-quiz.json').catch(e => $q.notify({ type: 'negative', message: e.message }))
}
</script>

<style lang="scss" scoped>
.page {
  display: grid;
  grid-template-columns: minmax(0, 380px) minmax(0, 1fr);
  gap: 48px;
  padding-top: 40px;
}
.left {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.lead {
  margin: 0;
  font-size: 15px;
  line-height: 1.55;
}
.drop {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px;
  border: 1.5px dashed var(--ink);
  background: var(--surface);
  cursor: pointer;
  &--over {
    border-color: var(--accent);
    background: #fbeae3;
  }
  &__badge {
    width: 44px;
    height: 44px;
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--ink);
    color: var(--paper);
    font-size: 12px;
  }
  &__text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    font-size: 14px;
    .mono {
      font-size: 12px;
    }
  }
}
.alert__title {
  margin: 0;
  font-weight: 600;
  font-size: 15px;
}
.alert ul {
  margin: 0;
  padding-left: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
  line-height: 1.45;
}
.link {
  align-self: flex-start;
}
.preview {
  display: flex;
  flex-direction: column;
  min-height: 480px;
  max-height: calc(100vh - 160px);
  &__head {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 18px 22px;
    border-bottom: 1.5px solid var(--ink);
    > div {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
  }
  &__list {
    flex: 1;
    overflow: auto;
  }
}
.small {
  font-size: 12px;
}
.placeholder {
  padding: 22px;
}
.q {
  padding: 16px 22px;
  border-bottom: 1px solid var(--rule);
  display: flex;
  flex-direction: column;
  gap: 10px;
  &--error {
    background: #fbeae3;
  }
  &__head {
    display: flex;
    gap: 14px;
    align-items: baseline;
  }
  &__text {
    flex: 1;
    font-weight: 600;
    font-size: 15px;
  }
  &__choices {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding-left: 30px;
  }
  &__error {
    padding-left: 30px;
    font-size: 13px;
    font-weight: 600;
    color: var(--accent-ink);
  }
}
@media (max-width: 900px) {
  .page {
    grid-template-columns: 1fr;
  }
  .preview {
    max-height: none;
  }
}
</style>
