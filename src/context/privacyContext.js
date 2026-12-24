import { createContext, useContext } from 'react'
import { currencySymbol, eur } from '../lib/format'

export const PrivacyContext = createContext({ hidden: false, toggle: () => {} })

// Devolve { hidden, toggle }. Quando `hidden` é true, os montantes aparecem
// tapados (ver <Money />). Sem provider, nada é escondido.
export function usePrivacy() {
  return useContext(PrivacyContext)
}

export const hiddenMoney = () => `••••\u00A0${currencySymbol()}`

// Para valores dentro de frases ("Avó deve-te 6,20 €"): devolve a função que os escreve, tapados em
// modo privado. Regra em toda a app: o que está guardado tapa-se; num formulário aberto para escrever um
// valor (nova despesa, devolução, partes) os valores ficam à vista, porque são precisos para decidir.
export function useMoneyText() {
  return usePrivacy().hidden ? hiddenMoney : eur
}
