// src/dtos/noticia.dto.ts

/** Lo preparado para Instagram y X en la ficha (ver el modelo Noticia). */
export interface BorradoresDeRedesDto {
  igActiva?: boolean;
  igTexto?: string | null;   // null: el propuesto, que sigue al título y al extracto
  igHashtags?: string[];
  igRecorte?: 'vertical' | 'cuadrada' | 'apaisada' | null;
  igImagenUrl?: string | null; // El cartel; '' o null = la foto de la noticia
  xActiva?: boolean;
  xTexto?: string | null;
  xHashtags?: string[];
  xConImagen?: boolean;
}

export interface CrearNoticiaDto extends BorradoresDeRedesDto {
  titulo: string;
  extracto?: string;  // Resumen corto para listados
  contenido: string;  // HTML o Markdown del cuerpo
  imagenUrl?: string | null; // Ruta de la imagen destacada; '' o null = sin foto
  encuadreX?: number | null; // Punto de la foto que queda a la vista, de 0 a 100; null = centro
  encuadreY?: number | null;
  visible?: boolean;  // Borrador o Publicada
  fecha?: string;     // ISO String. Opcional (si no viene, es hoy)
  slug?: string;      // Opcional, por si el SEO quiere forzar uno
}

export interface ActualizarNoticiaDto extends BorradoresDeRedesDto {
  titulo?: string;
  extracto?: string;
  contenido?: string;
  imagenUrl?: string | null;
  encuadreX?: number | null;
  encuadreY?: number | null;
  visible?: boolean;
  fijada?: boolean;   // La destacada de la portada: una sola y publicada
  fecha?: string;
  slug?: string;
}

export interface FiltroNoticiasDto {
  page?: unknown;
  limit?: unknown;
  search?: string; // Para buscar por título en el archivo
}

export interface FiltroNoticiasCmsDto {
  page?: unknown;
  limit?: unknown;
  q?: string; // Palabras que buscar en el título y el extracto
  estado?: 'publicadas' | 'borradores' | 'incompletas';
}