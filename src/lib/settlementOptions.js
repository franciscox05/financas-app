import { t } from '../i18n/index.js'

// "Como foi pago?" numa devolução, do ponto de vista de quem a regista ou aceita.
export function settlementOptions(kind) {
  return [
    {
      value: 'bank',
      title: t(kind === 'repaid_to_them' ? 'sheet.outOfYourAccount' : 'sheet.intoYourAccount'),
      hint: t('sheet.accountHint'),
    },
    { value: 'offset', title: t('sheet.offset'), hint: t('sheet.offsetHint') },
  ]
}
