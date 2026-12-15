import { z } from 'zod'
import { LIMITS } from './constants.js'

/**
 * Format d'import JSON d'un quiz (spec technique, section 5).
 * Le même schéma valide le fichier côté navigateur (retour immédiat)
 * et côté serveur (source de vérité).
 */

const timeLimit = z
  .number({ invalid_type_error: 'doit être un nombre de secondes' })
  .int('doit être un nombre entier')
  .min(LIMITS.TIME_LIMIT_MIN, `${LIMITS.TIME_LIMIT_MIN} s minimum`)
  .max(LIMITS.TIME_LIMIT_MAX, `${LIMITS.TIME_LIMIT_MAX} s maximum`)

export const questionSchema = z
  .object({
    text: z
      .string({ required_error: 'texte de la question manquant' })
      .trim()
      .min(1, 'texte de la question vide')
      .max(LIMITS.QUESTION_TEXT_MAX, `${LIMITS.QUESTION_TEXT_MAX} caractères maximum`),
    timeLimit: timeLimit.optional(),
    points: z
      .number({ invalid_type_error: 'doit être un nombre' })
      .int('doit être un nombre entier')
      .min(LIMITS.POINTS_MIN, `${LIMITS.POINTS_MIN} minimum`)
      .max(LIMITS.POINTS_MAX, `${LIMITS.POINTS_MAX} maximum`)
      .default(LIMITS.POINTS_DEFAULT),
    choices: z
      .array(
        z
          .string({ invalid_type_error: 'chaque choix doit être un texte' })
          .trim()
          .min(1, 'choix vide')
          .max(LIMITS.CHOICE_LABEL_MAX, `${LIMITS.CHOICE_LABEL_MAX} caractères maximum`),
        { required_error: 'liste des choix manquante' }
      )
      .superRefine((choices, ctx) => {
        if (choices.length < LIMITS.CHOICES_MIN) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${choices.length} choix fourni(s), ${LIMITS.CHOICES_MIN} minimum`
          })
        }
        if (choices.length > LIMITS.CHOICES_MAX) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${choices.length} choix fournis, ${LIMITS.CHOICES_MAX} maximum`
          })
        }
        const seen = new Set()
        for (const c of choices) {
          const key = c.toLowerCase()
          if (seen.has(key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `choix en double : « ${c} »`
            })
          }
          seen.add(key)
        }
      }),
    correct: z
      .array(z.number().int('indice entier attendu').min(0, 'indice négatif'), {
        required_error: 'bonnes réponses manquantes (correct)'
      })
      .min(1, 'au moins une bonne réponse')
  })
  .superRefine((q, ctx) => {
    for (const i of q.correct) {
      if (i >= q.choices.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correct'],
          message: `l'indice ${i} n'existe pas`
        })
      }
    }
    if (new Set(q.correct).size !== q.correct.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['correct'],
        message: 'indice de bonne réponse en double'
      })
    }
  })

export const quizImportSchema = z.object({
  version: z.literal(1).default(1),
  title: z
    .string({ required_error: 'titre manquant' })
    .trim()
    .min(1, 'titre vide')
    .max(LIMITS.TITLE_MAX, `${LIMITS.TITLE_MAX} caractères maximum`),
  description: z
    .string()
    .trim()
    .max(LIMITS.DESCRIPTION_MAX, `${LIMITS.DESCRIPTION_MAX} caractères maximum`)
    .optional(),
  defaultTimeLimit: timeLimit.default(LIMITS.TIME_LIMIT_DEFAULT),
  questions: z
    .array(questionSchema, { required_error: 'liste des questions manquante' })
    .min(LIMITS.QUESTIONS_MIN, 'au moins une question')
    .max(LIMITS.QUESTIONS_MAX, `${LIMITS.QUESTIONS_MAX} questions maximum`)
})

/** Chemin Zod → « questions[3].choices ». */
export function formatPath(path) {
  return path.reduce((acc, part) => {
    if (typeof part === 'number') return `${acc}[${part}]`
    return acc ? `${acc}.${part}` : String(part)
  }, '')
}

/** Erreurs Zod → [{ path, message }] lisibles. */
export function formatZodIssues(error) {
  return error.issues.map(issue => ({
    path: formatPath(issue.path) || '(racine)',
    message: issue.message
  }))
}

/**
 * Valide un objet déjà parsé. Renvoie { ok: true, quiz } normalisé
 * (temps par défaut appliqué, champ `multiple` calculé) ou { ok: false, errors }.
 */
export function validateQuiz(input) {
  const result = quizImportSchema.safeParse(input)
  if (!result.success) {
    return { ok: false, errors: formatZodIssues(result.error) }
  }
  const data = result.data
  return {
    ok: true,
    quiz: {
      title: data.title,
      description: data.description ?? null,
      defaultTimeLimit: data.defaultTimeLimit,
      questions: data.questions.map(q => ({
        text: q.text,
        timeLimit: q.timeLimit ?? data.defaultTimeLimit,
        points: q.points,
        choices: q.choices,
        correct: [...q.correct].sort((a, b) => a - b),
        multiple: q.correct.length > 1
      }))
    }
  }
}

/** Valide un texte JSON brut (fichier importé). */
export function validateQuizText(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (e) {
    return {
      ok: false,
      errors: [{ path: '(fichier)', message: `JSON illisible : ${e.message}` }]
    }
  }
  return validateQuiz(parsed)
}

/** Modèle téléchargeable (GET /quizzes/template). */
export const QUIZ_TEMPLATE = Object.freeze({
  version: 1,
  title: 'Mon premier quiz',
  description: 'Deux questions pour tester le format',
  defaultTimeLimit: 20,
  questions: [
    {
      text: "Quelle est la capitale de l'Australie ?",
      timeLimit: 15,
      points: 1000,
      choices: ['Sydney', 'Canberra', 'Melbourne', 'Perth'],
      correct: [1]
    },
    {
      text: 'Lesquels de ces animaux sont des mammifères ?',
      choices: ['Dauphin', 'Requin', 'Chauve-souris', 'Manchot'],
      correct: [0, 2]
    }
  ]
})
