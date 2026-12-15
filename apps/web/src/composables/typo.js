/** Typographie française : espace insécable avant ? ! : ; » et après «. */
export function frTypo(text) {
  return String(text ?? '')
    .replace(/ ([?!:;»])/g, ' $1')
    .replace(/« /g, '« ')
}
