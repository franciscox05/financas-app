// Guarda um ficheiro feito na app. O endereço temporário só se liberta passado um minuto: no iPhone o
// ficheiro ainda está a ser lido quando o toque acaba.
export function downloadFile(filename, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
