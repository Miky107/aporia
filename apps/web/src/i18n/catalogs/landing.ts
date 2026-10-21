// The signed-out home page. It describes what Aporia does; it never grades the learner or promises results.
// English defines the keys; Spanish mirrors them key for key.
export const landingEn = {
  "landing.nav.label": "Account",
  "landing.signIn": "Sign in",
  "landing.signUp": "Create an account",
  "landing.eyebrow": "A Socratic tutor",
  "landing.title": "Understand it well enough to explain it.",
  "landing.lead":
    "Aporia teaches through questions. Bring what you want to understand: the tutor asks, draws scenes you can step through, and keeps a map of what you can already explain and what is still open.",
  "landing.how.title": "How a conversation goes",
  "landing.how.0.title": "Start from your own question",
  "landing.how.0.body":
    "A topic, a doubt, a page you keep rereading. There is no syllabus to pick before you begin.",
  "landing.how.1.title": "Reason it through",
  "landing.how.1.body":
    "Instead of a finished answer, the tutor asks the next question and follows how you think.",
  "landing.how.2.title": "See it take shape",
  "landing.how.2.body":
    "Visual scenes appear inside the conversation. Step through them and ask from any figure.",
  "landing.how.3.title": "Watch the map fill in",
  "landing.how.3.body":
    "The comprehension map shows the ideas you have put in your own words and the ones still missing.",
  "landing.yours.title": "What you build stays yours",
  "landing.yours.body":
    "Your notebook and review prompts come from your own answers. You can export your data, choose what you consent to, and erase your account at any time.",
  "landing.closing.title": "Bring the question you keep circling.",
  "landing.closing.body": "An account is all it takes to start a conversation.",
} as const;

export const landingEs: Record<keyof typeof landingEn, string> = {
  "landing.nav.label": "Cuenta",
  "landing.signIn": "Iniciar sesión",
  "landing.signUp": "Crear una cuenta",
  "landing.eyebrow": "Un tutor socrático",
  "landing.title": "Entiéndelo lo bastante como para explicarlo.",
  "landing.lead":
    "Aporia enseña con preguntas. Trae lo que quieras entender: el tutor pregunta, dibuja escenas que puedes recorrer paso a paso y mantiene un mapa de lo que ya sabes explicar y de lo que sigue abierto.",
  "landing.how.title": "Cómo transcurre una conversación",
  "landing.how.0.title": "Empieza por tu propia pregunta",
  "landing.how.0.body":
    "Un tema, una duda, una página que relees una y otra vez. No hay temario que elegir antes de empezar.",
  "landing.how.1.title": "Razónalo",
  "landing.how.1.body":
    "En lugar de una respuesta cerrada, el tutor hace la siguiente pregunta y sigue cómo piensas.",
  "landing.how.2.title": "Míralo tomar forma",
  "landing.how.2.body":
    "Las escenas visuales aparecen dentro de la conversación. Recórrelas y pregunta desde cualquier figura.",
  "landing.how.3.title": "Mira cómo se completa el mapa",
  "landing.how.3.body":
    "El mapa de comprensión muestra las ideas que ya pusiste en tus palabras y las que aún faltan.",
  "landing.yours.title": "Lo que construyes es tuyo",
  "landing.yours.body":
    "Tu cuaderno y tus preguntas de repaso salen de tus propias respuestas. Puedes exportar tus datos, elegir qué consientes y borrar tu cuenta cuando quieras.",
  "landing.closing.title": "Trae la pregunta a la que le sigues dando vueltas.",
  "landing.closing.body": "Solo necesitas una cuenta para empezar una conversación.",
};
