import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules' && entry.name !== 'scripts') walk(p, out);
    else if (entry.isFile() && p.endsWith('.tsx')) out.push(p);
  }
  return out;
}

const jsxThemePattern = /(placeholderTextColor|dropdownIconColor|thumbColor|ActivityIndicator color)=\{theme\./;

for (const file of walk(root)) {
  let content = fs.readFileSync(file, 'utf8');
  if (!content.includes('useThemedStyles') && !content.includes('useAppTheme')) continue;

  const needsColorsInJsx =
    jsxThemePattern.test(content) ||
    content.includes('trackColor={{ false: theme.') ||
    content.includes('color={theme.');

  if (needsColorsInJsx) {
    if (!content.includes("from '@/context/AppThemeContext'")) {
      content = content.replace(
        "import { useThemedStyles } from '@/hooks/useThemedStyles';\n",
        "import { useThemedStyles } from '@/hooks/useThemedStyles';\nimport { useAppTheme } from '@/context/AppThemeContext';\n",
      );
    }
    if (!content.match(/const \{ colors \} = useAppTheme\(\)/)) {
      content = content.replace(
        /const styles = useThemedStyles\(createStyles\);\n/,
        "const styles = useThemedStyles(createStyles);\n  const { colors } = useAppTheme();\n",
      );
    }
    content = content.replace(/placeholderTextColor=\{theme\./g, 'placeholderTextColor={colors.');
    content = content.replace(/dropdownIconColor=\{theme\./g, 'dropdownIconColor={colors.');
    content = content.replace(/color=\{theme\./g, 'color={colors.');
    content = content.replace(/trackColor=\{\{ false: theme\./g, 'trackColor={{ false: colors.');
    content = content.replace(/, true: theme\./g, ', true: colors.');
    content = content.replace(/thumbColor=\{([^}]*?)theme\./g, 'thumbColor={$1colors.');
  }

  if (content.includes('function createStyles(theme: ThemeColors)')) {
    content = content.replace(
      /function createStyles\(theme: ThemeColors\) \{\n  return StyleSheet\.create\(\{([^]*?)\n\}\);(\n)?$/,
      (full, body, tail) => {
        if (full.trimEnd().endsWith('}\n')) return full;
        return `function createStyles(theme: ThemeColors) {\n  return StyleSheet.create({${body}\n  });\n}\n`;
      },
    );
  }

  fs.writeFileSync(file, content);
}