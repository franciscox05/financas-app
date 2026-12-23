import { FileSpreadsheet, ListFilter, Repeat, Tags, Target, Upload, Wallet, Wand2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import Group, { Row } from '../components/ui/Group'
import PageHeader from '../components/ui/PageHeader'
import { t } from '../i18n'

const MAIN = [
  { area: 'contas', titleKey: 'mg.accounts', hintKey: 'mg.accountsHint', Icon: Wallet },
  { area: 'categorias', titleKey: 'mg.categories', hintKey: 'mg.categoriesHint', Icon: Tags },
  { area: 'orcamentos', titleKey: 'bud.title', hintKey: 'mg.budgetsHint', Icon: Target },
  { area: 'recorrentes', titleKey: 'rec.title', hintKey: 'mg.recurringHint', Icon: Repeat },
]
const TOOLS = [
  { area: 'extrato', titleKey: 'bank.title', hintKey: 'mg.bankHint', Icon: FileSpreadsheet },
  { area: 'historico', titleKey: 'imp.title', hintKey: 'mg.importHint', Icon: Upload },
  { area: 'regras', titleKey: 'rules.title', hintKey: 'mg.rulesHint', Icon: ListFilter },
  { area: 'corrigir', titleKey: 'rc.title', hintKey: 'mg.fixHint', Icon: Wand2 },
]

// Cada área abre no seu ecrã (ManageArea.jsx).
export default function Manage() {
  return (
    <div className="space-y-8">
      <PageHeader title={t('nav.manage')} />
      <AreaList areas={MAIN} />
      <AreaList areas={TOOLS} header={t('mg.tools')} />
    </div>
  )
}

function AreaList({ areas, header }) {
  return (
    <Group list inset="3.25rem" header={header}>
      {areas.map(({ area, titleKey, hintKey, Icon }) => (
        <Row
          key={area}
          as={Link}
          to={`/gestao/${area}`}
          leading={<Icon size={20} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-accent" />}
          title={t(titleKey)}
          subtitle={t(hintKey)}
          chevron
        />
      ))}
    </Group>
  )
}
