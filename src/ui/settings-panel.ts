import {
  DEFAULT_OPEN_SECTION,
  PRESET_SECTIONS,
  type PresetField,
  type PresetValue,
  type ResolvedPreset,
} from '../presets/schema';

export interface SettingsPanelOptions {
  container: HTMLElement;
  onChange: (field: PresetField, value: PresetValue) => void;
  onReset: () => void;
}

/** Réplica del panel de settings de Bambu Studio con acordeones y campos. */
export class SettingsPanel {
  private readonly container: HTMLElement;
  private readonly onChange: (field: PresetField, value: PresetValue) => void;
  private readonly openSections: Set<string>;
  private readonly controls = new Map<string, HTMLInputElement | HTMLSelectElement>();

  constructor({ container, onChange, onReset }: SettingsPanelOptions) {
    this.container = container;
    this.onChange = onChange;
    this.openSections = new Set([DEFAULT_OPEN_SECTION]);
    this.render(onReset);
  }

  /** Actualiza los controles con los valores del preset resuelto. */
  setValues(resolved: ResolvedPreset): void {
    for (const field of PRESET_SECTIONS.flatMap((section) => section.fields)) {
      const control = this.controls.get(field.id);
      if (!control) continue;
      const value = resolved[field.id];
      if (field.type === 'checkbox') {
        (control as HTMLInputElement).checked = Boolean(value);
      } else {
        control.value = value === undefined ? '' : String(value);
        this.updateRangeOutput(field);
      }
    }
  }

  /** Muestra un aviso cuando no hay presets disponibles. */
  showUnavailable(message: string): void {
    this.container.replaceChildren();
    const p = document.createElement('p');
    p.className = 'settings-empty';
    p.textContent = message;
    this.container.appendChild(p);
  }

  private render(onReset: () => void): void {
    this.container.replaceChildren();
    this.controls.clear();

    const title = document.createElement('h2');
    title.className = 'settings-pane__title';
    title.textContent = 'Configuración de impresión';
    this.container.appendChild(title);

    for (const section of PRESET_SECTIONS) {
      this.container.appendChild(this.buildAccordion(section.id, section.labelEs, section.fields));
    }

    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.className = 'btn settings-reset';
    resetButton.id = 'reset-preset';
    resetButton.textContent = 'Restablecer preset';
    resetButton.addEventListener('click', onReset);
    this.container.appendChild(resetButton);
  }

  private buildAccordion(
    sectionId: string,
    label: string,
    fields: PresetField[],
  ): HTMLElement {
    const section = document.createElement('section');
    section.className = 'accordion';
    section.dataset.section = sectionId;

    const isOpen = this.openSections.has(sectionId);
    section.classList.toggle('is-open', isOpen);
    const bodyId = `accordion-body-${sectionId}`;

    const header = document.createElement('button');
    header.type = 'button';
    header.className = 'accordion__header';
    header.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    header.setAttribute('aria-controls', bodyId);
    header.innerHTML = `<span>${label}</span><span class="accordion__chevron" aria-hidden="true">▾</span>`;

    // Panel animado con grid-template-rows; inert evita el foco en secciones cerradas.
    const panel = document.createElement('div');
    panel.className = 'accordion__panel';
    panel.id = bodyId;
    panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    panel.toggleAttribute('inert', !isOpen);

    const body = document.createElement('div');
    body.className = 'accordion__body';
    const content = document.createElement('div');
    content.className = 'accordion__content';
    for (const field of fields) {
      content.appendChild(this.buildField(field));
    }
    body.appendChild(content);
    panel.appendChild(body);

    header.addEventListener('click', () => {
      const open = !section.classList.contains('is-open');
      section.classList.toggle('is-open', open);
      header.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.setAttribute('aria-hidden', open ? 'false' : 'true');
      panel.toggleAttribute('inert', !open);
      if (open) this.openSections.add(sectionId);
      else this.openSections.delete(sectionId);
    });

    section.append(header, panel);
    return section;
  }

  private buildField(field: PresetField): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = `field field--${field.type}`;
    wrapper.dataset.field = field.id;

    const controlId = `field-${field.id.replace(/\./g, '-')}`;
    const tipId = `tip-${field.id.replace(/\./g, '-')}`;
    const label = document.createElement('label');
    label.className = 'field__label';
    label.htmlFor = controlId;
    label.textContent = field.labelEs;

    const key = document.createElement('span');
    key.className = 'field__key';
    key.textContent = `(${field.technicalKey})`;

    const control = this.buildControl(field, controlId);
    control.title = field.descriptionEs;
    this.controls.set(field.id, control);
    const emit = () => {
      const value = this.readControl(field, control);
      this.onChange(field, value);
    };
    const eventName = field.type === 'number' || field.type === 'range' ? 'input' : 'change';
    control.addEventListener(eventName, () => {
      if (field.type === 'range') this.updateRangeOutput(field);
      emit();
    });

    // Icono "?" con tooltip accesible (hover y foco de teclado).
    const help = document.createElement('span');
    help.className = 'field__help';
    help.tabIndex = 0;
    help.textContent = '?';
    help.dataset.tip = field.descriptionEs;
    help.setAttribute('aria-label', `Más información sobre ${field.labelEs}`);
    help.setAttribute('aria-describedby', tipId);
    const tip = document.createElement('span');
    tip.className = 'field__tip';
    tip.id = tipId;
    tip.setAttribute('role', 'tooltip');
    tip.textContent = field.descriptionEs;

    if (field.type === 'checkbox') {
      const row = document.createElement('div');
      row.className = 'field__check';
      const text = document.createElement('span');
      text.className = 'field__text';
      text.append(label, key, help, tip);
      row.append(control, text);
      wrapper.appendChild(row);
      return wrapper;
    }

    const head = document.createElement('div');
    head.className = 'field__head';
    head.append(label, key, help, tip, ...(field.type === 'range' ? [this.buildRangeOutput(field)] : []));

    const controlWrap = document.createElement('div');
    controlWrap.className = 'field__control';
    controlWrap.appendChild(control);
    if (field.unit) {
      const unit = document.createElement('span');
      unit.className = 'field__unit';
      unit.textContent = field.unit;
      controlWrap.appendChild(unit);
    }

    wrapper.append(head, controlWrap);
    return wrapper;
  }

  private buildControl(
    field: PresetField,
    controlId: string,
  ): HTMLInputElement | HTMLSelectElement {
    if (field.type === 'select' && field.options) {
      const select = document.createElement('select');
      select.id = controlId;
      select.className = 'field__select';
      for (const option of field.options) {
        const opt = document.createElement('option');
        opt.value = option.value;
        opt.textContent = option.label;
        select.appendChild(opt);
      }
      return select;
    }

    const input = document.createElement('input');
    input.id = controlId;
    if (field.type === 'checkbox') {
      input.type = 'checkbox';
      input.className = 'field__checkbox';
      return input;
    }
    input.type = field.type === 'range' ? 'range' : 'number';
    input.className = field.type === 'range' ? 'field__range' : 'field__number';
    if (field.min !== undefined) input.min = String(field.min);
    if (field.max !== undefined) input.max = String(field.max);
    if (field.step !== undefined) input.step = String(field.step);
    return input;
  }

  private readControl(
    field: PresetField,
    control: HTMLInputElement | HTMLSelectElement,
  ): PresetValue {
    if (field.type === 'checkbox') return (control as HTMLInputElement).checked;
    if (field.type === 'select') return control.value;
    const parsed = Number(control.value);
    if (!Number.isFinite(parsed)) {
      return field.min !== undefined ? field.min : 0;
    }
    return parsed;
  }

  private buildRangeOutput(field: PresetField): HTMLElement {
    const output = document.createElement('span');
    output.className = 'field__range-value';
    output.dataset.rangeOutput = field.id;
    output.textContent = '—';
    return output;
  }

  private updateRangeOutput(field: PresetField): void {
    const output = this.container.querySelector<HTMLElement>(
      `[data-range-output="${CSS.escape(field.id)}"]`,
    );
    const control = this.controls.get(field.id);
    if (!output || !control) return;
    output.textContent = `${control.value}${field.unit ?? ''}`;
  }
}
