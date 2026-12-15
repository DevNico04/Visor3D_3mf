export const MODEL_EXTENSION = '.3mf';

export function is3mfFile(file: File): boolean {
  return file.name.toLowerCase().endsWith(MODEL_EXTENSION);
}

export interface DragDropOptions {
  element: HTMLElement;
  onFile: (file: File) => void;
  onInvalid: (file: File) => void;
}

export function setupDragDrop({ element, onFile, onInvalid }: DragDropOptions): () => void {
  let depth = 0;

  const hasFiles = (event: DragEvent) =>
    Array.from(event.dataTransfer?.types ?? []).includes('Files');

  const onDragEnter = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    depth++;
    element.classList.add('is-dragover');
  };

  const onDragOver = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const onDragLeave = (event: DragEvent) => {
    if (!hasFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) element.classList.remove('is-dragover');
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    depth = 0;
    element.classList.remove('is-dragover');
    const file = event.dataTransfer?.files?.[0];
    if (!file) return;
    if (is3mfFile(file)) onFile(file);
    else onInvalid(file);
  };

  element.addEventListener('dragenter', onDragEnter);
  element.addEventListener('dragover', onDragOver);
  element.addEventListener('dragleave', onDragLeave);
  element.addEventListener('drop', onDrop);

  return () => {
    element.removeEventListener('dragenter', onDragEnter);
    element.removeEventListener('dragover', onDragOver);
    element.removeEventListener('dragleave', onDragLeave);
    element.removeEventListener('drop', onDrop);
  };
}

export interface FilePickerOptions {
  onFile: (file: File) => void;
  onInvalid: (file: File) => void;
}

/** Abre el diálogo de selección con un <input type="file" accept=".3mf"> temporal. */
export function openModelPicker({ onFile, onInvalid }: FilePickerOptions): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = MODEL_EXTENSION;
  input.style.display = 'none';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    if (is3mfFile(file)) onFile(file);
    else onInvalid(file);
  });
  document.body.appendChild(input);
  input.click();
}
