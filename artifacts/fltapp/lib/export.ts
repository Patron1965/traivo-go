import { Platform, Alert } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

/**
 * Document export helpers (PDF via expo-print, CSV via expo-file-system) shared
 * by the report screens. All exports are handed to the system share sheet via
 * expo-sharing; web falls back to the browser print dialog / blob download.
 */

export function sanitizeFileName(name: string): string {
  const cleaned = name
    .replace(/[^a-z0-9åäöÅÄÖ\-_. ]+/gi, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned || 'export';
}

/** Render HTML to a PDF and present the system share sheet. */
export async function sharePdfFromHtml(html: string, baseName: string): Promise<void> {
  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return;
  }

  const fileName = sanitizeFileName(baseName.endsWith('.pdf') ? baseName : `${baseName}.pdf`);
  const { uri } = await Print.printToFileAsync({ html });

  // expo-print emits a random filename; move it to a human-readable one so the
  // shared/saved file is named meaningfully.
  let target = uri;
  const dir = FileSystem.cacheDirectory;
  if (dir) {
    try {
      const dest = dir + fileName;
      const existing = await FileSystem.getInfoAsync(dest);
      if (existing.exists) await FileSystem.deleteAsync(dest, { idempotent: true });
      await FileSystem.moveAsync({ from: uri, to: dest });
      target = dest;
    } catch {
      target = uri; // fall back to the generated path
    }
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(target, {
      mimeType: 'application/pdf',
      dialogTitle: baseName,
      UTI: 'com.adobe.pdf',
    });
  } else {
    Alert.alert('Delning ej tillgänglig', `PDF sparad: ${target}`);
  }
}

/** Write CSV text to a file and present the system share sheet. */
export async function shareCsv(csv: string, baseName: string): Promise<void> {
  const fileName = sanitizeFileName(baseName.endsWith('.csv') ? baseName : `${baseName}.csv`);
  // UTF-8 BOM so Excel renders Swedish characters (å ä ö) correctly.
  const content = '\uFEFF' + csv;

  if (Platform.OS === 'web') {
    const g = globalThis as any;
    if (g.Blob && g.URL && g.document) {
      const blob = new g.Blob([content], { type: 'text/csv;charset=utf-8;' });
      const url = g.URL.createObjectURL(blob);
      const link = g.document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      g.URL.revokeObjectURL(url);
    }
    return;
  }

  const dir = FileSystem.cacheDirectory;
  if (!dir) throw new Error('Ingen cachekatalog tillgänglig');
  const target = dir + fileName;
  await FileSystem.writeAsStringAsync(target, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(target, {
      mimeType: 'text/csv',
      dialogTitle: baseName,
      UTI: 'public.comma-separated-values-text',
    });
  } else {
    Alert.alert('Delning ej tillgänglig', `CSV sparad: ${target}`);
  }
}

/** Build a CSV string (`;`-delimited for Swedish Excel) from a header + rows. */
export function toCsv(
  headers: string[],
  rows: (string | number | null | undefined)[][],
): string {
  const escapeCell = (value: string | number | null | undefined): string => {
    if (value == null) return '';
    // Numbers are never injection vectors and must keep their literal value.
    if (typeof value === 'number') return String(value);
    let s = String(value);
    // Neutralize spreadsheet formula injection (CSV injection): a cell whose
    // first (or first non-space) character is a formula trigger can execute
    // when opened in Excel/Sheets. Prefix it with an apostrophe so it stays text.
    if (/^[\t\r]/.test(s) || /^[ \t\r]*[=+\-@]/.test(s)) {
      s = "'" + s;
    }
    if (/[";\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  };
  const lines = [
    headers.map(escapeCell).join(';'),
    ...rows.map((row) => row.map(escapeCell).join(';')),
  ];
  return lines.join('\r\n');
}

export interface ExportOption {
  label: string;
  onPress: () => void;
}

/** Present a simple action menu for choosing an export format. */
export function showExportSheet(title: string, options: ExportOption[]): void {
  const buttons = options.map((o) => ({ text: o.label, onPress: o.onPress }));
  buttons.push({ text: 'Avbryt', onPress: () => {} });
  Alert.alert(title, undefined, buttons);
}
