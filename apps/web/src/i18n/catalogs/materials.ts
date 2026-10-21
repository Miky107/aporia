// Materials library strings. English defines the keys; Spanish mirrors them key for key.
export const materialsEn = {
  "materials.title": "Library",
  "materials.lead":
    "Your notes, papers and pages. The tutor reads them when it explains, and tells you where each idea comes from.",

  "materials.add.heading": "Add material",
  "materials.add.drop": "Drop a file here",
  "materials.add.or": "or",
  "materials.add.pick": "Choose a file",
  "materials.add.hint": "PDF, HTML, Markdown, plain text or code, up to 25 MB.",
  "materials.add.dropping": "Release to add it",
  "materials.add.uploading": "Uploading {name}… {percent}%",
  "materials.add.uploadingNoSize": "Uploading {name}…",
  "materials.add.cancel": "Cancel upload",
  "materials.add.cancelled": "Upload cancelled.",
  "materials.add.wait": "Wait for the current upload to finish.",
  "materials.add.created": "{name} was added. It will be ready to use in a moment.",
  "materials.add.duplicate": "{name} is already in your library, so nothing new was added.",

  "materials.import.heading": "Import from a link",
  "materials.import.kind": "Source",
  "materials.import.kindUrl": "Web page",
  "materials.import.kindGit": "Git repository",
  "materials.import.url": "Page address",
  "materials.import.gitUrl": "Repository address",
  "materials.import.ref": "Branch, tag or commit (optional)",
  "materials.import.submit": "Import",
  "materials.import.busy": "Importing…",

  "materials.reject.tooLarge": "That file is larger than 25 MB. Try a smaller file or split it.",
  "materials.reject.unsupportedType":
    "That kind of file cannot be read yet. Use PDF, HTML, Markdown, plain text or code.",
  "materials.reject.empty": "That file is empty.",
  "materials.reject.urlInvalid":
    "That address does not look like a web page. Check it and try again.",
  "materials.reject.urlBlocked": "That address cannot be fetched from here. Use a public page.",
  "materials.reject.fetchFailed": "The page could not be fetched. Check the address or try later.",
  "materials.reject.gitNotAllowed": "Only public repositories on supported hosts can be imported.",
  "materials.reject.gitFailed":
    "The repository could not be fetched. Check the address and the branch.",
  "materials.reject.rateLimited": "Too many imports at once. Wait a moment and try again.",
  "materials.reject.rateLimitedSeconds":
    "Too many imports at once. Try again in {seconds} seconds.",
  "materials.reject.generic": "That could not be added. Try again.",

  "materials.list.heading": "Your materials",
  "materials.list.empty":
    "Your library is empty. Add a file or a link, and the tutor can draw on it.",
  "materials.list.error": "Your materials could not be loaded.",
  "materials.status.queued": "Waiting to be read",
  "materials.status.processing": "Reading…",
  "materials.status.ready": "Ready",
  "materials.status.failed": "Could not be read",
  "materials.meta.passages": "{n} passages",
  "materials.meta.added": "Added {date}",
  "materials.kind.pdf": "PDF",
  "materials.kind.html": "Web page",
  "materials.kind.markdown": "Markdown",
  "materials.kind.text": "Text",
  "materials.kind.code": "Code",
  "materials.delete": "Remove",
  "materials.deleteNamed": "Remove {title}",
  "materials.delete.title": "Remove {title}?",
  "materials.delete.body":
    "The tutor will stop using it, and its passages leave your library. This cannot be undone.",
  "materials.delete.confirm": "Remove",
  "materials.delete.cancel": "Keep it",
  "materials.delete.done": "{title} was removed.",
  "materials.delete.failed": "{title} could not be removed. Try again.",
  "materials.settled.ready": "{title} is ready.",
  "materials.settled.failed": "{title} could not be read.",

  "materials.failure.emptyDocument": "There was no readable text in it.",
  "materials.failure.blobMissing": "The uploaded file went missing. Add it again.",
  "materials.failure.tooLarge": "It is larger than the 25 MB limit.",
  "materials.failure.unreadable": "The file could not be opened. It may be damaged or protected.",
  "materials.failure.notText": "It does not contain text that can be read.",
  "materials.failure.notUtf8":
    "Its text encoding is not supported. Save it as UTF-8 and add it again.",
  "materials.failure.parseFailed": "Its structure could not be read.",
  "materials.failure.tooManyPages":
    "It has more pages than can be read at once. Try a shorter part.",
  "materials.failure.embeddingUnavailable":
    "Reading is paused for now. Remove it and add it again later.",
  "materials.failure.erasurePending": "Your account is being erased, so nothing new is read.",
  "materials.failure.generic": "Something went wrong while reading it. Remove it and add it again.",

  "materials.search.heading": "Search your materials",
  "materials.search.label": "What are you looking for?",
  "materials.search.lead":
    "Finds the passages in your ready materials that speak to a question, and shows where each one comes from.",
  "materials.search.submit": "Search",
  "materials.search.busy": "Searching…",
  "materials.search.none": "Nothing in your materials matches “{q}”.",
  "materials.search.results": "{n} passages for “{q}”",
  "materials.search.page": "page {n}",
  "materials.search.error": "The search did not finish. Try again.",
} as const;

export const materialsEs: Record<keyof typeof materialsEn, string> = {
  "materials.title": "Biblioteca",
  "materials.lead":
    "Tus apuntes, artículos y páginas. El tutor los lee cuando explica y te dice de dónde sale cada idea.",

  "materials.add.heading": "Añadir material",
  "materials.add.drop": "Suelta un archivo aquí",
  "materials.add.or": "o",
  "materials.add.pick": "Elegir un archivo",
  "materials.add.hint": "PDF, HTML, Markdown, texto o código, hasta 25 MB.",
  "materials.add.dropping": "Suelta para añadirlo",
  "materials.add.uploading": "Subiendo {name}… {percent}%",
  "materials.add.uploadingNoSize": "Subiendo {name}…",
  "materials.add.cancel": "Cancelar la subida",
  "materials.add.cancelled": "Subida cancelada.",
  "materials.add.wait": "Espera a que termine la subida en curso.",
  "materials.add.created": "Se añadió {name}. Estará listo en un momento.",
  "materials.add.duplicate": "{name} ya está en tu biblioteca, así que no se añadió nada nuevo.",

  "materials.import.heading": "Importar desde un enlace",
  "materials.import.kind": "Origen",
  "materials.import.kindUrl": "Página web",
  "materials.import.kindGit": "Repositorio git",
  "materials.import.url": "Dirección de la página",
  "materials.import.gitUrl": "Dirección del repositorio",
  "materials.import.ref": "Rama, etiqueta o commit (opcional)",
  "materials.import.submit": "Importar",
  "materials.import.busy": "Importando…",

  "materials.reject.tooLarge":
    "Ese archivo pesa más de 25 MB. Prueba con uno más pequeño o divídelo.",
  "materials.reject.unsupportedType":
    "Ese tipo de archivo todavía no se puede leer. Usa PDF, HTML, Markdown, texto o código.",
  "materials.reject.empty": "Ese archivo está vacío.",
  "materials.reject.urlInvalid":
    "Esa dirección no parece una página web. Revísala e inténtalo de nuevo.",
  "materials.reject.urlBlocked":
    "Esa dirección no se puede consultar desde aquí. Usa una página pública.",
  "materials.reject.fetchFailed":
    "No se pudo descargar la página. Revisa la dirección o inténtalo más tarde.",
  "materials.reject.gitNotAllowed":
    "Solo se pueden importar repositorios públicos de servicios admitidos.",
  "materials.reject.gitFailed":
    "No se pudo descargar el repositorio. Revisa la dirección y la rama.",
  "materials.reject.rateLimited":
    "Demasiadas importaciones a la vez. Espera un momento e inténtalo de nuevo.",
  "materials.reject.rateLimitedSeconds":
    "Demasiadas importaciones a la vez. Inténtalo de nuevo en {seconds} segundos.",
  "materials.reject.generic": "No se pudo añadir. Inténtalo de nuevo.",

  "materials.list.heading": "Tus materiales",
  "materials.list.empty":
    "Tu biblioteca está vacía. Añade un archivo o un enlace y el tutor podrá apoyarse en él.",
  "materials.list.error": "No se pudieron cargar tus materiales.",
  "materials.status.queued": "Esperando para leerse",
  "materials.status.processing": "Leyendo…",
  "materials.status.ready": "Listo",
  "materials.status.failed": "No se pudo leer",
  "materials.meta.passages": "{n} pasajes",
  "materials.meta.added": "Añadido el {date}",
  "materials.kind.pdf": "PDF",
  "materials.kind.html": "Página web",
  "materials.kind.markdown": "Markdown",
  "materials.kind.text": "Texto",
  "materials.kind.code": "Código",
  "materials.delete": "Quitar",
  "materials.deleteNamed": "Quitar {title}",
  "materials.delete.title": "¿Quitar {title}?",
  "materials.delete.body":
    "El tutor dejará de usarlo y sus pasajes saldrán de tu biblioteca. No se puede deshacer.",
  "materials.delete.confirm": "Quitar",
  "materials.delete.cancel": "Conservarlo",
  "materials.delete.done": "Se quitó {title}.",
  "materials.delete.failed": "No se pudo quitar {title}. Inténtalo de nuevo.",
  "materials.settled.ready": "{title} está listo.",
  "materials.settled.failed": "No se pudo leer {title}.",

  "materials.failure.emptyDocument": "No tenía texto legible.",
  "materials.failure.blobMissing": "El archivo subido se perdió. Añádelo de nuevo.",
  "materials.failure.tooLarge": "Supera el límite de 25 MB.",
  "materials.failure.unreadable": "No se pudo abrir el archivo. Puede estar dañado o protegido.",
  "materials.failure.notText": "No contiene texto que se pueda leer.",
  "materials.failure.notUtf8":
    "Su codificación de texto no es compatible. Guárdalo como UTF-8 y añádelo de nuevo.",
  "materials.failure.parseFailed": "No se pudo leer su estructura.",
  "materials.failure.tooManyPages":
    "Tiene más páginas de las que se pueden leer de una vez. Prueba con una parte más corta.",
  "materials.failure.embeddingUnavailable":
    "La lectura está en pausa por ahora. Quítalo y añádelo de nuevo más tarde.",
  "materials.failure.erasurePending": "Tu cuenta se está borrando, así que no se lee nada nuevo.",
  "materials.failure.generic": "Algo falló al leerlo. Quítalo y añádelo de nuevo.",

  "materials.search.heading": "Buscar en tus materiales",
  "materials.search.label": "¿Qué buscas?",
  "materials.search.lead":
    "Encuentra en tus materiales listos los pasajes que responden a una pregunta y muestra de dónde sale cada uno.",
  "materials.search.submit": "Buscar",
  "materials.search.busy": "Buscando…",
  "materials.search.none": "Nada en tus materiales coincide con «{q}».",
  "materials.search.results": "{n} pasajes para «{q}»",
  "materials.search.page": "página {n}",
  "materials.search.error": "La búsqueda no terminó. Inténtalo de nuevo.",
};
