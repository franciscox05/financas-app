// O tipo de letra que os PDF já trazem só desenha o alfabeto da Europa ocidental: o resto saía trocado
// ("🍕 Pizza" virava "Ø<ßU Pizza"). Aqui o texto fica com o equivalente mais próximo.
const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'
const EQUIVALENT = { Ł: 'L', ł: 'l', Đ: 'D', đ: 'd', ı: 'i', '→': '->', '←': '<-', '−': '-', '≥': '>=', '≤': '<=' }

// O espaço que não quebra (\xA0, nos valores) passa a espaço normal: o jsPDF mede-o mal e desalinhava a coluna.
const drawable = (ch) => /^[\x20-\x7E\xA1-\xFF]$/.test(ch) || EXTRA.includes(ch)

export function pdfText(text) {
  let out = ''
  for (const ch of String(text ?? '').normalize('NFC')) {
    const base = ch.normalize('NFD').replace(/\p{M}/gu, '')
    if (drawable(ch)) out += ch
    else if (EQUIVALENT[ch]) out += EQUIVALENT[ch]
    else if (base && [...base].every(drawable)) out += base
    else if (/[\p{L}\p{N}]/u.test(ch)) out += '?'
    else if (/\s/.test(ch)) out += ' '
    // Emojis e outros símbolos: caem.
  }
  return out.replace(/ {2,}/g, ' ').trim()
}
