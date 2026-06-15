import type { DeviationCategory } from '../types';

export type TemplateSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface DeviationTemplate {
  id: string;
  label: string;
  icon: string;
  category: DeviationCategory;
  severity: TemplateSeverity;
  description: string;
}

// One-tap templates for the most common field deviations in waste collection.
// Tapping one pre-fills category + severity + description (all editable).
export const DEVIATION_TEMPLATES: DeviationTemplate[] = [
  {
    id: 'blocked_access',
    label: 'Blockerad infart',
    icon: 'slash',
    category: 'blocked_access',
    severity: 'medium',
    description: 'Infarten var blockerad och kärlet kunde inte nås.',
  },
  {
    id: 'overfilled',
    label: 'Överfullt kärl',
    icon: 'trash-2',
    category: 'overfilled',
    severity: 'medium',
    description: 'Kärlet var överfullt och locket gick inte att stänga.',
  },
  {
    id: 'wrong_waste',
    label: 'Felsorterat',
    icon: 'alert-triangle',
    category: 'wrong_waste',
    severity: 'medium',
    description: 'Avfallet var felsorterat och kunde inte hämtas enligt plan.',
  },
  {
    id: 'missing_container',
    label: 'Saknat kärl',
    icon: 'help-circle',
    category: 'missing_container',
    severity: 'medium',
    description: 'Inget kärl fanns på hämtplatsen.',
  },
  {
    id: 'broken_container',
    label: 'Trasigt kärl',
    icon: 'tool',
    category: 'broken_container',
    severity: 'high',
    description: 'Kärlet var trasigt och behöver bytas ut.',
  },
  {
    id: 'wrong_address',
    label: 'Fel adress',
    icon: 'map-pin',
    category: 'wrong_address',
    severity: 'low',
    description: 'Adressen stämmer inte med uppdraget.',
  },
];

// One-tap quantity presets for the material log.
export const QUANTITY_PRESETS = [1, 2, 5, 10];
