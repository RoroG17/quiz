/**
 * Règles de jeu pures (spec technique, section 8). Aucune dépendance au réseau
 * ni à la base : elles sont testées seules avant d'être branchées au moteur.
 */

/**
 * Points d'une réponse : entre 50 % et 100 % de `basePoints` selon la rapidité,
 * 0 si la réponse est fausse.
 * points = round(P × (1 − t / 2T))
 */
export function computePoints(isCorrect, responseMs, limitMs, basePoints) {
  if (!isCorrect) return 0
  if (!(limitMs > 0)) return basePoints
  const t = Math.min(Math.max(responseMs, 0), limitMs)
  return Math.round(basePoints * (1 - t / (2 * limitMs)))
}

/** Égalité d'ensembles d'indices (ordre et doublons ignorés). */
export function sameSet(a, b) {
  const sa = new Set(a)
  const sb = new Set(b)
  if (sa.size !== sb.size) return false
  for (const x of sa) if (!sb.has(x)) return false
  return true
}

/**
 * Normalise et valide les indices envoyés par un joueur.
 * Renvoie la liste triée sans doublon, ou null si la réponse est invalide.
 */
export function normalizeAnswer(choiceIndexes, choiceCount, multiple) {
  if (!Array.isArray(choiceIndexes)) return null
  if (!choiceIndexes.every(i => Number.isInteger(i))) return null
  const picked = [...new Set(choiceIndexes)].sort((a, b) => a - b)
  if (picked.length === 0) return null
  if (picked.some(i => i < 0 || i >= choiceCount)) return null
  if (!multiple && picked.length > 1) return null
  return picked
}

/** Une réponse est juste si la sélection est exactement l'ensemble des bonnes réponses. */
export function isAnswerCorrect(picked, correctIndexes) {
  return picked.length > 0 && sameSet(picked, correctIndexes)
}

/**
 * Classement : score décroissant, puis temps cumulé des bonnes réponses
 * (le plus rapide devant), puis heure d'arrivée. Les joueurs exclus sont retirés.
 * Entrée : [{ id, nickname, score, correctMs, joinedAt, kicked }]
 * Sortie : même objets + { rank } (ex aequo = même rang).
 */
export function rankPlayers(players) {
  const list = players
    .filter(p => !p.kicked)
    .map(p => ({ ...p, correctMs: p.correctMs ?? 0 }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      if (a.correctMs !== b.correctMs) return a.correctMs - b.correctMs
      return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime()
    })
  let rank = 0
  let prev = null
  return list.map((p, i) => {
    if (!prev || prev.score !== p.score || prev.correctMs !== p.correctMs) {
      rank = i + 1
    }
    prev = p
    return { ...p, rank }
  })
}
