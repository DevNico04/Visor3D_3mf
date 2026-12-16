export type PresetValue = number | string | boolean;
export type PresetValues = Record<string, PresetValue>;

/** Preset tal cual viene del JSON (con values posiblemente anidados). */
export interface Preset {
  id: string;
  name: string;
  inherits: string | null;
  values: Record<string, unknown>;
}

/** Preset resuelto: objeto plano con claves punteadas ("analysis.safeAngleDeg"). */
export type ResolvedPreset = Record<string, PresetValue>;

export type PresetFieldType = 'number' | 'range' | 'select' | 'checkbox';

export interface PresetFieldOption {
  value: string;
  label: string;
}

export interface PresetField {
  id: string;
  labelEs: string;
  /** Explicación breve en español que se muestra en el tooltip del campo. */
  descriptionEs: string;
  technicalKey: string;
  type: PresetFieldType;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: PresetFieldOption[];
  affectsAnalysis: boolean;
}

export interface PresetSection {
  id: string;
  labelEs: string;
  fields: PresetField[];
}

export const PRESET_IDS = ['base', 'a1mini', 'pla_basic', 'petg_basic'] as const;
export const DEFAULT_PRESET_ID = 'pla_basic';

export const PRESET_SECTIONS: PresetSection[] = [
  {
    id: 'quality',
    labelEs: 'Calidad',
    fields: [
      {
        id: 'layer_height',
        labelEs: 'Altura de capa',
        descriptionEs: 'Grosor de cada capa. 0.2 mm es el equilibrio calidad/tiempo.',
        technicalKey: 'layer_height',
        type: 'number',
        min: 0.04,
        max: 0.4,
        step: 0.02,
        unit: 'mm',
        affectsAnalysis: true,
      },
      {
        id: 'first_layer_height',
        labelEs: 'Altura de primera capa',
        descriptionEs: 'Grosor de la primera capa; más alta mejora la adhesión a la cama.',
        technicalKey: 'first_layer_height',
        type: 'number',
        min: 0.04,
        max: 0.4,
        step: 0.02,
        unit: 'mm',
        affectsAnalysis: false,
      },
      {
        id: 'line_width',
        labelEs: 'Anchura de línea',
        descriptionEs: 'Ancho del filamento extruido en cada línea.',
        technicalKey: 'line_width',
        type: 'number',
        min: 0.2,
        max: 1,
        step: 0.01,
        unit: 'mm',
        affectsAnalysis: false,
      },
      {
        id: 'nozzle_diameter',
        labelEs: 'Diámetro de boquilla',
        descriptionEs: 'Diámetro de la boquilla instalada.',
        technicalKey: 'nozzle_diameter',
        type: 'number',
        min: 0.2,
        max: 0.8,
        step: 0.1,
        unit: 'mm',
        affectsAnalysis: true,
      },
    ],
  },
  {
    id: 'strength',
    labelEs: 'Resistencia',
    fields: [
      {
        id: 'wall_loops',
        labelEs: 'Bucles de pared',
        descriptionEs: 'Número de paredes alrededor del relleno; más paredes dan más resistencia.',
        technicalKey: 'wall_loops',
        type: 'number',
        min: 1,
        max: 10,
        step: 1,
        affectsAnalysis: false,
      },
      {
        id: 'top_shell_layers',
        labelEs: 'Capas superiores',
        descriptionEs: 'Capas sólidas en la parte superior de la pieza.',
        technicalKey: 'top_shell_layers',
        type: 'number',
        min: 1,
        max: 15,
        step: 1,
        affectsAnalysis: false,
      },
      {
        id: 'bottom_shell_layers',
        labelEs: 'Capas inferiores',
        descriptionEs: 'Capas sólidas en la parte inferior de la pieza.',
        technicalKey: 'bottom_shell_layers',
        type: 'number',
        min: 1,
        max: 15,
        step: 1,
        affectsAnalysis: false,
      },
      {
        id: 'sparse_infill_density',
        labelEs: 'Densidad de relleno',
        descriptionEs: 'Porcentaje de relleno interior. No afecta al análisis.',
        technicalKey: 'sparse_infill_density',
        type: 'number',
        min: 0,
        max: 100,
        step: 1,
        unit: '%',
        affectsAnalysis: false,
      },
      {
        id: 'sparse_infill_pattern',
        labelEs: 'Patrón de relleno',
        descriptionEs: 'Patrón geométrico del relleno interior.',
        technicalKey: 'sparse_infill_pattern',
        type: 'select',
        options: [
          { value: 'grid', label: 'Rejilla (grid)' },
          { value: 'lines', label: 'Líneas (lines)' },
          { value: 'triangles', label: 'Triángulos (triangles)' },
          { value: 'gyroid', label: 'Giroide (gyroid)' },
          { value: 'honeycomb', label: 'Panal (honeycomb)' },
          { value: 'cubic', label: 'Cúbico (cubic)' },
        ],
        affectsAnalysis: false,
      },
    ],
  },
  {
    id: 'speed',
    labelEs: 'Velocidad',
    fields: [
      {
        id: 'print_speed',
        labelEs: 'Velocidad de impresión',
        descriptionEs: 'Velocidad general de impresión.',
        technicalKey: 'print_speed',
        type: 'number',
        min: 10,
        max: 600,
        step: 5,
        unit: 'mm/s',
        affectsAnalysis: false,
      },
      {
        id: 'outer_wall_speed',
        labelEs: 'Velocidad de pared exterior',
        descriptionEs: 'Velocidad de la pared exterior; más lenta mejora el acabado.',
        technicalKey: 'outer_wall_speed',
        type: 'number',
        min: 10,
        max: 600,
        step: 5,
        unit: 'mm/s',
        affectsAnalysis: false,
      },
      {
        id: 'inner_wall_speed',
        labelEs: 'Velocidad de pared interior',
        descriptionEs: 'Velocidad de las paredes interiores.',
        technicalKey: 'inner_wall_speed',
        type: 'number',
        min: 10,
        max: 600,
        step: 5,
        unit: 'mm/s',
        affectsAnalysis: false,
      },
      {
        id: 'travel_speed',
        labelEs: 'Velocidad de desplazamiento',
        descriptionEs: 'Velocidad de los movimientos sin extrusión.',
        technicalKey: 'travel_speed',
        type: 'number',
        min: 10,
        max: 1000,
        step: 10,
        unit: 'mm/s',
        affectsAnalysis: false,
      },
      {
        id: 'max_volumetric_speed',
        labelEs: 'Velocidad volumétrica máxima',
        descriptionEs: 'Caudal máximo de filamento que la boquilla puede fundir.',
        technicalKey: 'max_volumetric_speed',
        type: 'number',
        min: 1,
        max: 40,
        step: 0.5,
        unit: 'mm³/s',
        affectsAnalysis: false,
      },
    ],
  },
  {
    id: 'support',
    labelEs: 'Soporte',
    fields: [
      {
        id: 'enable_support',
        labelEs: 'Activar soportes',
        descriptionEs: 'Genera soportes en zonas con voladizos pronunciados.',
        technicalKey: 'enable_support',
        type: 'checkbox',
        affectsAnalysis: true,
      },
      {
        id: 'support_type',
        labelEs: 'Tipo de soporte',
        descriptionEs: 'Forma de los soportes: normal o árbol.',
        technicalKey: 'support_type',
        type: 'select',
        options: [
          { value: 'normal(auto)', label: 'Normal (automático)' },
          { value: 'tree(auto)', label: 'Árbol (automático)' },
          { value: 'normal(manual)', label: 'Normal (manual)' },
          { value: 'tree(manual)', label: 'Árbol (manual)' },
        ],
        affectsAnalysis: true,
      },
      {
        id: 'support_threshold_angle',
        labelEs: 'Ángulo umbral de soporte',
        descriptionEs: 'Ángulo de voladizo a partir del cual se añaden soportes.',
        technicalKey: 'support_threshold_angle',
        type: 'number',
        min: 0,
        max: 90,
        step: 1,
        unit: '°',
        affectsAnalysis: true,
      },
    ],
  },
  {
    id: 'filament',
    labelEs: 'Filamento',
    fields: [
      {
        id: 'filament_type',
        labelEs: 'Tipo de filamento',
        descriptionEs: 'Material del filamento; ajusta temperaturas recomendadas.',
        technicalKey: 'filament_type',
        type: 'select',
        options: [
          { value: 'PLA', label: 'PLA' },
          { value: 'PLA+', label: 'PLA+' },
          { value: 'PETG', label: 'PETG' },
        ],
        affectsAnalysis: false,
      },
      {
        id: 'nozzle_temperature',
        labelEs: 'Temperatura de boquilla',
        descriptionEs: 'Temperatura de la boquilla durante la impresión.',
        technicalKey: 'nozzle_temperature',
        type: 'number',
        min: 150,
        max: 320,
        step: 5,
        unit: '°C',
        affectsAnalysis: false,
      },
      {
        id: 'bed_temperature',
        labelEs: 'Temperatura de cama',
        descriptionEs: 'Temperatura de la cama caliente.',
        technicalKey: 'bed_temperature',
        type: 'number',
        min: 0,
        max: 120,
        step: 5,
        unit: '°C',
        affectsAnalysis: false,
      },
    ],
  },
  {
    id: 'analysis',
    labelEs: 'Análisis',
    fields: [
      {
        id: 'analysis.safeAngleDeg',
        labelEs: 'Ángulo seguro',
        descriptionEs: 'Ángulo de voladizo hasta el que una cara se considera segura.',
        technicalKey: 'analysis.safeAngleDeg',
        type: 'range',
        min: 30,
        max: 60,
        step: 1,
        unit: '°',
        affectsAnalysis: true,
      },
      {
        id: 'analysis.warnAngleDeg',
        labelEs: 'Ángulo de aviso',
        descriptionEs: 'Ángulo de voladizo hasta el que una cara se considera aviso.',
        technicalKey: 'analysis.warnAngleDeg',
        type: 'range',
        min: 40,
        max: 70,
        step: 1,
        unit: '°',
        affectsAnalysis: true,
      },
    ],
  },
];

/** Sección abierta por defecto (el resto empiezan cerradas). */
export const DEFAULT_OPEN_SECTION = 'quality';

export const ALL_FIELDS: PresetField[] = PRESET_SECTIONS.flatMap((section) => section.fields);

export function findField(id: string): PresetField | undefined {
  return ALL_FIELDS.find((field) => field.id === id);
}
