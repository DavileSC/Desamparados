-- Enseres e insignias (09-12-2026): los tres estandartes que faltaban, con el
-- texto tal cual lo pasó el usuario. Sin foto todavía (el catálogo la permite)
-- y con su cartela sacada de ese mismo texto, como las piezas que ya están.
--
-- Van al final del carrusel en «catálogo» de Patrimonio, solo si no están ya
-- y caben (tope de 20 piezas). El bloque se busca por su disposición con
-- JSON_SEARCH, no como texto (nota 9 de docs/notas-del-proyecto.md).
SET @ruta = (SELECT REPLACE(JSON_UNQUOTE(JSON_SEARCH(`datos`, 'one', 'catalogo', NULL, '$.bloques[*].presentacion.disposicion')), '.presentacion.disposicion', '')
  FROM `ContenidoPagina` WHERE `slug` = 'patrimonio');

SET @sinFoto = JSON_OBJECT('url', '', 'alt', '', 'pie', '');

UPDATE `ContenidoPagina`
SET `datos` = JSON_ARRAY_APPEND(JSON_ARRAY_APPEND(JSON_ARRAY_APPEND(`datos`,
  CONCAT(@ruta, '.piezas'), JSON_OBJECT('familia', '', 'titulo', 'Estandartes del Vía Crucis',
    'texto', 'Catorce estandartes representan las catorce estaciones del Vía Crucis y acompañan al fiel en el recorrido por el camino del Calvario. Cada escena está trabajada en metal cincelado y plateado, sobre terciopelo negro que realza su brillo, y los estandartes se sostienen en astas de madera de caoba. Cada estación invita a recorrer con Jesús el camino hacia el Calvario, uniendo nuestro dolor y nuestra esperanza a los suyos, hasta la victoria de la Resurrección. Fueron realizados en 2021 por los Talleres de Juan Angulo, de Lucena (Córdoba).',
    'foto', JSON_EXTRACT(@sinFoto, '$'),
    'datos', JSON_ARRAY(
      JSON_OBJECT('etiqueta', 'Taller', 'valor', 'Talleres de Juan Angulo, Lucena (Córdoba)'),
      JSON_OBJECT('etiqueta', 'Año', 'valor', '2021'),
      JSON_OBJECT('etiqueta', 'Material', 'valor', 'Metal cincelado y plateado sobre terciopelo negro; astas de caoba')))),
  CONCAT(@ruta, '.piezas'), JSON_OBJECT('familia', '', 'titulo', 'Estandarte de la Sagrada Titular',
    'texto', 'Este estandarte, de hechura clásica y elegante, presenta un óleo de Raúl Berzosa como pieza central. El óleo está enmarcado en tejido granate con bordados en hilo de oro, que siguen líneas rectas y se complementan con motivos de hojarasca, trabajados con técnicas artesanales de bordado. Reúne bajo la imagen de nuestro Titular a toda la hermandad, que lo reconoce como centro de su fe y de su vida, y lo proclama con el oro de sus bordados como Rey que reina desde la cruz. Es un diseño y ejecución de Joaquín Salcedo Canca, de Málaga, realizado en 2018.',
    'foto', JSON_EXTRACT(@sinFoto, '$'),
    'datos', JSON_ARRAY(
      JSON_OBJECT('etiqueta', 'Diseño y ejecución', 'valor', 'Joaquín Salcedo Canca, Málaga'),
      JSON_OBJECT('etiqueta', 'Óleo', 'valor', 'Raúl Berzosa'),
      JSON_OBJECT('etiqueta', 'Año', 'valor', '2018'),
      JSON_OBJECT('etiqueta', 'Material', 'valor', 'Tejido granate bordado en hilo de oro')))),
  CONCAT(@ruta, '.piezas'), JSON_OBJECT('familia', '', 'titulo', 'Estandarte Sine Labe Concepta',
    'texto', 'Dedicado a la Inmaculada Concepción, este estandarte está ejecutado en terciopelo azul marino, color tradicionalmente mariano, con bordados en hilo de oro del bordador Joaquín Salcedo. Proclama la fe de la cofradía en la Inmaculada Concepción de María, concebida sin mancha, y expresa su confianza en la Madre que acompaña a su Hijo al pie de la cruz. El asta y el remate son obra de orfebrería en plata de los Talleres de Juan Angulo, de Lucena. Fue realizado en 2020.',
    'foto', JSON_EXTRACT(@sinFoto, '$'),
    'datos', JSON_ARRAY(
      JSON_OBJECT('etiqueta', 'Bordado', 'valor', 'Joaquín Salcedo'),
      JSON_OBJECT('etiqueta', 'Orfebrería', 'valor', 'Talleres de Juan Angulo, Lucena'),
      JSON_OBJECT('etiqueta', 'Año', 'valor', '2020'),
      JSON_OBJECT('etiqueta', 'Material', 'valor', 'Terciopelo azul marino, bordado en oro; asta y remate de plata'))))
WHERE `slug` = 'patrimonio'
  AND @ruta IS NOT NULL
  AND JSON_LENGTH(`datos`, CONCAT(@ruta, '.piezas')) <= 17
  AND JSON_SEARCH(`datos`, 'one', 'Estandartes del Vía Crucis', NULL, CONCAT(@ruta, '.piezas[*].titulo')) IS NULL;
