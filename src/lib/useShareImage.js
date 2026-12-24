import { useEffect, useState } from 'react'
import { downloadFile } from './download'

// Uma imagem feita no aparelho, para partilhar ou guardar. `make` devolve a promessa de um File; tem de ser
// estável (useCallback), porque cada `make` novo refaz a imagem. `image`: null | { url, file } | { failed }.
export function useShareImage(make) {
  const [image, setImage] = useState(null)

  // Feita logo ao abrir: o iPhone só deixa partilhar um ficheiro que já exista quando se toca no botão.
  useEffect(() => {
    let url = null
    let gone = false
    make()
      .then((file) => {
        if (gone) return
        url = URL.createObjectURL(file)
        setImage({ url, file })
      })
      .catch(() => !gone && setImage({ failed: true }))
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [make])

  const file = image?.file
  // Enquanto a imagem não está feita, o botão já diz o que o aparelho deve deixar fazer.
  const canShare = file ? Boolean(navigator.canShare?.({ files: [file] })) : Boolean(navigator.canShare)
  async function send() {
    if (!canShare) return downloadFile(file.name, file, file.type)
    try {
      await navigator.share({ files: [file] })
    } catch (err) {
      // Fechar a folha de partilha não é um erro.
      if (err.name !== 'AbortError') downloadFile(file.name, file, file.type)
    }
  }
  return { image, canShare, send }
}
