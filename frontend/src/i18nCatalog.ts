export function catalogKeyDifferences(catalogs: Record<string, Record<string, string>>): string[] {
  const locales = Object.keys(catalogs).sort();
  const allKeys = new Set(locales.flatMap((locale) => Object.keys(catalogs[locale] ?? {})));
  const differences: string[] = [];
  for (const locale of locales) {
    const keys = catalogs[locale] ?? {};
    for (const key of [...allKeys].sort()) {
      if (!(key in keys)) differences.push(`${locale}: ${key}`);
    }
  }
  return differences;
}
