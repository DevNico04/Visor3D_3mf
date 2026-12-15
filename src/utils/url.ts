/** Une la base de Vite (p.ej. "/Visor3D_3mf/") con una ruta relativa codificada. */
export function joinUrl(baseUrl: string, relative: string): string {
  const encoded = relative
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  return `${baseUrl}${encoded}`;
}
