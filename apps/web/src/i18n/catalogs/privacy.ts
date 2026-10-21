// privacy strings. English defines the keys; Spanish mirrors them key for key.
export const privacyEn = {
  "privacy.title": "Privacy and account",
  "privacy.lead":
    "Your data and your choices: take a copy, decide what may be used, or close your account.",
  "privacy.signedOut": "You are signed out. Sign in again to see or change this.",
  "privacy.signIn": "Sign in",

  "privacy.export.title": "A copy of your data",
  "privacy.export.lead":
    "One ZIP file with your threads, notebook and choices, in an open, readable format.",
  "privacy.export.request": "Prepare my copy",
  "privacy.export.requesting": "Starting…",
  "privacy.export.queued":
    "Your copy is waiting to be prepared. You can leave this page; it keeps going.",
  "privacy.export.running": "Preparing your copy… {percent}%",
  "privacy.export.runningPlain": "Preparing your copy…",
  "privacy.export.progress": "Preparation progress",
  "privacy.export.ready": "Your copy is ready.",
  "privacy.export.readyMeta": "{size} · available until {date}",
  "privacy.export.readyUntil": "Available until {date}",
  "privacy.export.download": "Download",
  "privacy.export.downloading": "Downloading…",
  "privacy.export.downloaded":
    "Downloaded. The link works once; prepare a new copy whenever you need one.",
  "privacy.export.again": "Prepare a new copy",
  "privacy.export.failed": "Your copy could not be prepared.",
  "privacy.export.retry": "Try again",
  "privacy.export.expired": "That copy is no longer available.",
  "privacy.export.error": "That did not work. Try again in a moment.",
  "privacy.export.checkFailed": "Checking the progress failed; trying again shortly.",
  "privacy.export.history": "Earlier copies",
  "privacy.export.historyItem": "Requested {date} · {status}",
  "privacy.export.status.queued": "Waiting",
  "privacy.export.status.running": "Being prepared",
  "privacy.export.status.ready": "Ready",
  "privacy.export.status.failed": "Could not be prepared",
  "privacy.export.status.expired": "No longer available",

  "privacy.consents.title": "What may be used",
  "privacy.consents.lead":
    "Each choice applies from the moment you change it, and you can change it at any time.",
  "privacy.consents.loading": "Loading your choices…",
  "privacy.consents.loadFailed": "Your choices could not be loaded.",
  "privacy.consents.on": "On",
  "privacy.consents.off": "Off",
  "privacy.consents.recorded": "Policy version {version} · changed {date}",
  "privacy.consents.notChosen": "Not chosen yet",
  "privacy.consents.saveFailed": "This change was not saved. Try again.",
  "privacy.consent.trace_content.title": "Keep conversation content in diagnostics",
  "privacy.consent.trace_content.body":
    "Lets the content of your turns appear in the traces used to fix problems. Without it, only timings and counts are kept.",
  "privacy.consent.training_eval_use.title": "Use my conversations to improve the tutor",
  "privacy.consent.training_eval_use.body":
    "Lets excerpts of your conversations be used to evaluate and improve how the tutor responds.",
  "privacy.consent.product_email.title": "Product emails",
  "privacy.consent.product_email.body":
    "Occasional emails about new features. Account emails are always sent.",
  "privacy.consent.voice_audio_retention.title": "Keep voice recordings",
  "privacy.consent.voice_audio_retention.body":
    "Keeps the audio of what you say aloud. Without it, audio is discarded once it is written down.",

  "privacy.account.title": "Signed-in devices",
  "privacy.account.lead":
    "See where you are signed in, sign out of a device, or manage access tokens.",
  "privacy.account.manage": "Manage sessions and tokens",

  "privacy.erase.title": "Delete your account",
  "privacy.erase.lead":
    "Everything you made here is deleted after a grace period. Until then you can change your mind.",
  "privacy.erase.start": "Delete my account…",
  "privacy.erase.confirmTitle": "Delete your account?",
  "privacy.erase.confirmSignOut":
    "You are signed out on every device and every access token stops working right away.",
  "privacy.erase.confirmGrace":
    "Your threads, notebook and materials are deleted when the grace period ends. Signing in again does not stop it; only cancelling does.",
  "privacy.erase.confirmCopy": "If you want to keep anything, take a copy of your data first.",
  "privacy.erase.phraseLabel": "Type {phrase} to confirm",
  "privacy.erase.phrase": "delete",
  "privacy.erase.confirm": "Delete account",
  "privacy.erase.cancelConfirm": "Keep my account",
  "privacy.erase.pending": "Your account is scheduled for deletion on {date}.",
  "privacy.erase.pendingSignedOut":
    "You have been signed out everywhere. To keep your account, sign in again and cancel here before that date.",
  "privacy.erase.cancel": "Cancel the deletion",
  "privacy.erase.cancelling": "Cancelling…",
  "privacy.erase.cancelled": "The deletion was cancelled. Your account stays as it is.",
  "privacy.erase.completed": "Your account has been deleted.",
  "privacy.erase.tooLate":
    "The grace period has ended, so the deletion can no longer be cancelled.",
  "privacy.erase.error": "That did not work. Try again in a moment.",
  "privacy.erase.cancelSignedOut": "Sign in again to cancel the deletion.",
  "privacy.erase.history": "Earlier deletion requests",
  "privacy.erase.historyItem": "{scope} · requested {date} · {status}",
  "privacy.erase.scope.account": "Account",
  "privacy.erase.scope.thread": "One thread",
  "privacy.erase.status.pending": "Scheduled",
  "privacy.erase.status.completed": "Completed",
  "privacy.erase.status.cancelled": "Cancelled",

  "privacy.history.more": "Show earlier",
  "privacy.history.loadFailed": "Earlier requests could not be loaded.",
} as const;

export const privacyEs: Record<keyof typeof privacyEn, string> = {
  "privacy.title": "Privacidad y cuenta",
  "privacy.lead":
    "Tus datos y tus decisiones: llévate una copia, decide qué se puede usar o cierra tu cuenta.",
  "privacy.signedOut": "Cerraste sesión. Vuelve a iniciarla para ver o cambiar esto.",
  "privacy.signIn": "Iniciar sesión",

  "privacy.export.title": "Una copia de tus datos",
  "privacy.export.lead":
    "Un archivo ZIP con tus hilos, tu cuaderno y tus decisiones, en un formato abierto y legible.",
  "privacy.export.request": "Preparar mi copia",
  "privacy.export.requesting": "Iniciando…",
  "privacy.export.queued": "Tu copia está en espera. Puedes salir de esta página; sigue en marcha.",
  "privacy.export.running": "Preparando tu copia… {percent}%",
  "privacy.export.runningPlain": "Preparando tu copia…",
  "privacy.export.progress": "Progreso de la preparación",
  "privacy.export.ready": "Tu copia está lista.",
  "privacy.export.readyMeta": "{size} · disponible hasta el {date}",
  "privacy.export.readyUntil": "Disponible hasta el {date}",
  "privacy.export.download": "Descargar",
  "privacy.export.downloading": "Descargando…",
  "privacy.export.downloaded":
    "Descargada. El enlace sirve una vez; prepara otra copia cuando la necesites.",
  "privacy.export.again": "Preparar otra copia",
  "privacy.export.failed": "No se pudo preparar tu copia.",
  "privacy.export.retry": "Intentar de nuevo",
  "privacy.export.expired": "Esa copia ya no está disponible.",
  "privacy.export.error": "No funcionó. Inténtalo de nuevo en un momento.",
  "privacy.export.checkFailed": "No se pudo consultar el progreso; se volverá a intentar en breve.",
  "privacy.export.history": "Copias anteriores",
  "privacy.export.historyItem": "Solicitada el {date} · {status}",
  "privacy.export.status.queued": "En espera",
  "privacy.export.status.running": "En preparación",
  "privacy.export.status.ready": "Lista",
  "privacy.export.status.failed": "No se pudo preparar",
  "privacy.export.status.expired": "Ya no disponible",

  "privacy.consents.title": "Qué se puede usar",
  "privacy.consents.lead":
    "Cada decisión se aplica desde el momento en que la cambias, y puedes cambiarla cuando quieras.",
  "privacy.consents.loading": "Cargando tus decisiones…",
  "privacy.consents.loadFailed": "No se pudieron cargar tus decisiones.",
  "privacy.consents.on": "Sí",
  "privacy.consents.off": "No",
  "privacy.consents.recorded": "Versión de la política {version} · cambiado el {date}",
  "privacy.consents.notChosen": "Aún sin elegir",
  "privacy.consents.saveFailed": "Este cambio no se guardó. Inténtalo de nuevo.",
  "privacy.consent.trace_content.title": "Conservar el contenido en los diagnósticos",
  "privacy.consent.trace_content.body":
    "Permite que el contenido de tus turnos aparezca en las trazas usadas para corregir problemas. Sin esto, solo se guardan tiempos y conteos.",
  "privacy.consent.training_eval_use.title": "Usar mis conversaciones para mejorar el tutor",
  "privacy.consent.training_eval_use.body":
    "Permite usar fragmentos de tus conversaciones para evaluar y mejorar cómo responde el tutor.",
  "privacy.consent.product_email.title": "Correos del producto",
  "privacy.consent.product_email.body":
    "Correos ocasionales sobre novedades. Los correos de la cuenta se envían siempre.",
  "privacy.consent.voice_audio_retention.title": "Conservar las grabaciones de voz",
  "privacy.consent.voice_audio_retention.body":
    "Conserva el audio de lo que dices en voz alta. Sin esto, el audio se descarta una vez transcrito.",

  "privacy.account.title": "Dispositivos con sesión iniciada",
  "privacy.account.lead":
    "Mira dónde tienes la sesión iniciada, ciérrala en un dispositivo o gestiona tus tokens de acceso.",
  "privacy.account.manage": "Gestionar sesiones y tokens",

  "privacy.erase.title": "Eliminar tu cuenta",
  "privacy.erase.lead":
    "Todo lo que creaste aquí se elimina tras un periodo de gracia. Hasta entonces puedes cambiar de idea.",
  "privacy.erase.start": "Eliminar mi cuenta…",
  "privacy.erase.confirmTitle": "¿Eliminar tu cuenta?",
  "privacy.erase.confirmSignOut":
    "Se cierra tu sesión en todos los dispositivos y todos los tokens de acceso dejan de funcionar al instante.",
  "privacy.erase.confirmGrace":
    "Tus hilos, tu cuaderno y tus materiales se eliminan cuando termina el periodo de gracia. Volver a iniciar sesión no lo detiene; solo cancelarlo.",
  "privacy.erase.confirmCopy": "Si quieres conservar algo, llévate antes una copia de tus datos.",
  "privacy.erase.phraseLabel": "Escribe {phrase} para confirmar",
  "privacy.erase.phrase": "eliminar",
  "privacy.erase.confirm": "Eliminar la cuenta",
  "privacy.erase.cancelConfirm": "Conservar mi cuenta",
  "privacy.erase.pending": "Tu cuenta se eliminará el {date}.",
  "privacy.erase.pendingSignedOut":
    "Se cerró tu sesión en todas partes. Para conservar tu cuenta, vuelve a iniciar sesión y cancela aquí antes de esa fecha.",
  "privacy.erase.cancel": "Cancelar la eliminación",
  "privacy.erase.cancelling": "Cancelando…",
  "privacy.erase.cancelled": "Se canceló la eliminación. Tu cuenta sigue igual.",
  "privacy.erase.completed": "Tu cuenta se eliminó.",
  "privacy.erase.tooLate":
    "El periodo de gracia terminó, así que la eliminación ya no se puede cancelar.",
  "privacy.erase.error": "No funcionó. Inténtalo de nuevo en un momento.",
  "privacy.erase.cancelSignedOut": "Vuelve a iniciar sesión para cancelar la eliminación.",
  "privacy.erase.history": "Solicitudes de eliminación anteriores",
  "privacy.erase.historyItem": "{scope} · solicitada el {date} · {status}",
  "privacy.erase.scope.account": "Cuenta",
  "privacy.erase.scope.thread": "Un hilo",
  "privacy.erase.status.pending": "Programada",
  "privacy.erase.status.completed": "Completada",
  "privacy.erase.status.cancelled": "Cancelada",

  "privacy.history.more": "Ver anteriores",
  "privacy.history.loadFailed": "No se pudieron cargar las solicitudes anteriores.",
};
