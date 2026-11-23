import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

const files = [
  'app/(tabs)/manual-trade.tsx',
  'app/(tabs)/positions.tsx',
  'components/open-positions.tsx',
  'app/(menu)/chart.tsx',
  'app/(tabs)/auto-trade.tsx',
  'app/(menu)/accounts.tsx',
  'app/(menu)/reports.tsx',
  'components/BrokerTradeHistory.tsx',
  'components/BrandedBootScreen.tsx',
  'components/PlanUsageBanner.tsx',
  'components/ManualTradeLedger.tsx',
  'components/ModifyOrderModal.tsx',
  'app/login.tsx',
  'components/ui.tsx',
  'app/(tabs)/strategies.tsx',
  'components/ClosePositionModal.tsx',
  'app/(menu)/plan.tsx',
  'components/MiniBarChart.tsx',
  'components/ManualPaymentModal.tsx',
  'components/NexusAnimatedLogo.tsx',
  'components/GlobalApiLoader.tsx',
  'app/(menu)/backtest.tsx',
];

function addHookAfterBrace(content, hookLine) {
  const match = content.match(/export default function \w+\([^)]*\)\s*\{/);
  if (match) {
    const idx = match.index + match[0].length;
    return `${content.slice(0, idx)}\n  ${hookLine}\n${content.slice(idx)}`;
  }
  const match2 = content.match(/export function \w+\([^)]*\)\s*\{/);
  if (match2) {
    const idx = match2.index + match2[0].length;
    return `${content.slice(0, idx)}\n  ${hookLine}\n${content.slice(idx)}`;
  }
  return content;
}

for (const rel of files) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) {
    console.warn('skip missing', rel);
    continue;
  }
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes("import { theme } from '@/constants/theme'")) {
    console.log('skip already migrated', rel);
    continue;
  }
  content = content.replace(
    /import \{ theme \} from '@\/constants\/theme';?\n?/,
    "import type { ThemeColors } from '@/constants/theme';\nimport { useThemedStyles } from '@/hooks/useThemedStyles';\n",
  );
  content = content.replace(
    /\nconst styles = StyleSheet\.create\(\{/,
    '\nfunction createStyles(theme: ThemeColors) {\n  return StyleSheet.create({',
  );
  content = content.replace(/\n\}\);\n\s*$/m, '\n  });\n}\n');
  const hookTargets = ['Screen', 'Modal', 'Login', 'Chart', 'Loader', 'Logo', 'Banner', 'Ledger', 'History', 'PaymentModal', 'PositionModal', 'BarChart', 'BootScreen', 'Positions', 'AutoTrade', 'ManualTrade', 'Strategies', 'Accounts', 'Reports', 'Plan', 'Backtest'];
  let patched = false;
  for (const name of hookTargets) {
    const re = new RegExp(`export default function ${name}\\([^)]*\\)\\s*\\{`);
    if (re.test(content)) {
      content = content.replace(re, (m) => `${m}\n  const styles = useThemedStyles(createStyles);`);
      patched = true;
      break;
    }
  }
  if (!patched) {
    for (const name of hookTargets) {
      const re = new RegExp(`export function ${name}\\([^)]*\\)\\s*\\{`);
      if (re.test(content)) {
        content = content.replace(re, (m) => `${m}\n  const styles = useThemedStyles(createStyles);`);
        patched = true;
        break;
      }
      }
    }
  if (!patched) {
    content = addHookAfterBrace(content, 'const styles = useThemedStyles(createStyles);');
  }
  content = content.replace(/backgroundColor: '#141a17'/g, 'backgroundColor: theme.panel');
  content = content.replace(/backgroundColor: '#101413'/g, 'backgroundColor: theme.bg');
  fs.writeFileSync(file, content);
  console.log('migrated', rel);
}