import type { MediaItem } from "./types";

/**
 * Galería. Cinco imágenes conceptuales cuadradas (960 × 960, WebP) en /concepto: muestran cómo
 * podría verse el Centro y no son fotografías del espacio. Las conceptuales o renders deben
 * indicarlo en `caption`; al publicar fotos reales, quitar «Imagen conceptual».
 */
export const galleryItems: MediaItem[] = [
  {
    id: "g-01",
    caption: "Imagen conceptual · Laptop con identidad Iquiti",
    ratio: "1/1",
    image: {
      src: "/images/galeria/concepto/concepto-1.webp",
      width: 960,
      height: 960,
      alt: "Imagen conceptual: Laptop sobre una mesa de concreto con el logotipo de Iquiti y líneas verdes en pantalla",
    },
  },
  {
    id: "g-02",
    caption: "Imagen conceptual · Gradas con plantas",
    ratio: "1/1",
    image: {
      src: "/images/galeria/concepto/concepto-2.webp",
      width: 960,
      height: 960,
      alt: "Imagen conceptual: Gradas de madera con cojines y plantas frente a un muro oscuro con el símbolo de Iquiti",
    },
  },
  {
    id: "g-03",
    caption: "Imagen conceptual · Sesión en pizarrón",
    ratio: "1/1",
    image: {
      src: "/images/galeria/concepto/concepto-3.webp",
      width: 960,
      height: 960,
      alt: "Imagen conceptual: Cuatro personas planean un proyecto frente a un pizarrón con diagramas y notas adhesivas",
    },
  },
  {
    id: "g-04",
    caption: "Imagen conceptual · Mesa de trabajo",
    ratio: "1/1",
    image: {
      src: "/images/galeria/concepto/concepto-4.webp",
      width: 960,
      height: 960,
      alt: "Imagen conceptual: Equipo conversando alrededor de una mesa con laptops y notas, frente al símbolo de Iquiti",
    },
  },
  {
    id: "g-05",
    caption: "Imagen conceptual · Área de cowork",
    ratio: "1/1",
    image: {
      src: "/images/galeria/concepto/concepto-5.webp",
      width: 960,
      height: 960,
      alt: "Imagen conceptual: Personas trabajando en mesas compartidas de un espacio abierto con el logotipo de Iquiti en el muro",
    },
  },
];
