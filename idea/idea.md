# Aporia: una IA que te enseña a descubrir, no a recibir respuestas

## 1. Creo que hay una idea más importante detrás de lo que estás proponiendo

Tu propuesta no es simplemente construir un tutor socrático. Es cambiar el papel de la inteligencia artificial durante el aprendizaje, la investigación y la resolución de problemas.

La mayoría de las herramientas de IA están optimizadas para ayudar al usuario a llegar rápidamente a un resultado. Tú propones algo diferente:

**Que la IA no maximice cuánto trabajo intelectual puede hacer por una persona, sino cuánto puede ayudarla a pensar y descubrir por sí misma.**

Esa diferencia es fundamental.

Piensa en estas tres interacciones:

| IA convencional                     | Tutor socrático                                | Tu propuesta                                                                                                                       |
| ----------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Explica qué es una integral.        | Pregunta qué sabes sobre las integrales.       | Te presenta un problema donde necesitas inventar una manera de calcular áreas.                                                     |
| Resume _Attention Is All You Need_. | Divide el paper en secciones y hace preguntas. | Te deja intentar resolver las dificultades que motivaron el Transformer, hasta que puedas reconstruir y cuestionar sus decisiones. |
| Resuelve un ticket de programación. | Te guía mediante preguntas sobre el código.    | Te ayuda a diseñar hipótesis, experimentos y soluciones que tú debes justificar.                                                   |
| Explica un artículo científico.     | Comprueba si entendiste el artículo.           | Te permite intentar formular la idea del artículo antes de descubrir cómo la abordaron sus autores.                                |

La última columna es la que merece convertirse en producto.

No quieres solamente que una persona comprenda el conocimiento existente. Quieres que experimente parte del proceso intelectual que permitió construirlo.

### Una observación importante de la investigación

Tu preocupación tiene respaldo empírico.

Un estudio de Hamsa Bastani y colaboradores, publicado en _PNAS_ en 2025, encontró que estudiantes que utilizaban un asistente de IA sin restricciones podían mejorar su rendimiento durante las prácticas, pero posteriormente rendir peor al trabajar sin él. Las consecuencias negativas se mitigaban considerablemente cuando el tutor incorporaba salvaguardas pedagógicas. [PNAS](https://www.pnas.org/doi/10.1073/pnas.2422633122?utm_source=chatgpt.com)

Eso no demuestra que cualquier sistema socrático sea superior, pero sí confirma que **ayudar a completar una tarea y ayudar a aprender a completarla son objetivos distintos**.

Y hay una segunda advertencia: un estudio experimental de septiembre de 2026 sobre asistentes para aprender programación encontró que una modalidad socrática excesivamente restrictiva podía generar frustración y llevar a los estudiantes a buscar ayuda fuera del sistema. Los resultados exploratorios sobre comprensión no fueron estadísticamente concluyentes. [arXiv](https://arxiv.org/abs/2609.29995?utm_source=chatgpt.com)

Por tanto, no diseñaría una IA que simplemente se niega a contestar.

Diseñaría una IA capaz de identificar **cuándo preguntar, cuándo ofrecer una pista, cuándo mostrar un experimento, cuándo explicar algo directamente y cuándo dejar que el usuario explore solo**.

Esa decisión pedagógica puede convertirse en el componente más interesante de tu proyecto.

---

## 2. El descubrimiento más relevante: Platón ya describió algo extraordinariamente parecido

Hay una referencia histórica que conecta directamente tu idea de los círculos matemáticos rusos, las explicaciones visuales y el descubrimiento guiado.

Es el diálogo **Menón, de Platón**, específicamente el experimento geométrico de Sócrates.

### El problema de duplicar un cuadrado

Sócrates dibuja un cuadrado cuyos lados miden dos unidades.

Su área es cuatro unidades cuadradas.

Después plantea un problema a un joven sin formación geométrica:

**¿Cómo construirías un cuadrado que tuviera el doble de área?**

La respuesta inicial es intuitiva: duplicar la longitud de los lados.

Pero al hacerlo, el nuevo cuadrado tiene un área de dieciséis unidades cuadradas, no de ocho.

El estudiante descubre una contradicción entre su intuición y lo que realmente sucede.

Sócrates continúa utilizando preguntas y diagramas hasta conducirlo hacia la construcción de un cuadrado de área ocho mediante diagonales.

Lo verdaderamente interesante no es el resultado geométrico, sino la secuencia:

**Intuición → hipótesis → experimento visual → contradicción → nueva hipótesis → comprensión.**

Este episodio ha sido estudiado explícitamente como un antecedente del aprendizaje mediante preguntas y diagramas. Un artículo académico de 2025 analiza incluso las limitaciones de la intervención de Sócrates: el profesor no desaparece del proceso y parte del descubrimiento sigue estando dirigida. [Springer](https://link.springer.com/article/10.1007/s10780-025-09545-2?utm_source=chatgpt.com)

Es prácticamente el tipo de interacción que quieres recrear, con una diferencia decisiva: **tu sistema puede convertir las figuras en entornos interactivos donde el estudiante manipula objetos y observa las consecuencias de sus propias hipótesis.**

No depende únicamente de imaginar lo que Sócrates está describiendo.

### El nombre filosófico que más me interesa: _Aporía_

En la filosofía griega, _aporía_ se refiere a una dificultad, perplejidad o situación intelectual sin una salida evidente.

No es necesariamente un fracaso. Puede convertirse en el punto donde comienza una investigación más profunda.

Si intentas resolver un problema utilizando tus conocimientos anteriores y descubres que no son suficientes, aparece la oportunidad de construir una explicación mejor.

Tu aplicación podría convertir esa experiencia en un método explícito:

> **Aporia — Don't just learn the answer. Discover why it must be true.**

Me parece una identidad más potente que presentarlo simplemente como _Socratic AI Tutor_.

No implica que el nombre esté disponible comercialmente ni que sea único. Lo propongo como dirección conceptual.

## 3. La combinación filosófica y pedagógica que utilizaría

No limitaría el sistema a un único método.

De hecho, la mayéutica socrática es solo una de las piezas. Encontré enfoques que permiten diseñar interacciones considerablemente más ricas.

| Método                     | Origen                         | Cómo lo utilizaría                                                                                                  |
| -------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| **Mayéutica**              | Sócrates, descrita por Platón  | Ayudar al usuario a formular sus propias ideas en lugar de proporcionarle una conclusión.                           |
| **Élenchos**               | Método socrático de refutación | Examinar una afirmación buscando contradicciones con otras creencias del usuario.                                   |
| **Aporía**                 | Tradición filosófica griega    | Crear un problema que revele los límites de la intuición actual y motive una nueva investigación.                   |
| **Anamnesis**              | Platón, _Menón_                | Inspirarse en la reconstrucción guiada de ideas, sin adoptar literalmente la teoría metafísica de la reminiscencia. |
| **Diaporía**               | Aristóteles                    | Explorar sistemáticamente las dificultades y los argumentos contrapuestos antes de aceptar una conclusión.          |
| **Abducción**              | Charles S. Peirce              | Inventar hipótesis que podrían explicar un fenómeno sorprendente.                                                   |
| **Proofs and Refutations** | Imre Lakatos                   | Construir conjeturas, buscar contraejemplos y corregir la teoría.                                                   |
| **Resolución heurística**  | George Pólya                   | Aprender a entender problemas, diseñar estrategias, ejecutarlas y reconsiderar el resultado.                        |
| **Productive Failure**     | Manu Kapur                     | Intentar resolver un problema antes de recibir la instrucción formal, con apoyo adaptativo.                         |

Las fuentes filosóficas más útiles son la [Stanford Encyclopedia of Philosophy sobre la mayéutica](https://plato.stanford.edu/entries/plato-theaetetus/), su artículo sobre el [élenchos socrático](https://plato.stanford.edu/entries/plato-ethics-shorter/) y la descripción del método de investigación de [Aristóteles](https://plato.stanford.edu/entries/aristotle/). Para la investigación científica destacan [Peirce](https://plato.stanford.edu/entries/abduction/peirce.html) y [Lakatos](https://www.rep.routledge.com/articles/biographical/lakatos-imre-1922-74/v-1/sections/proofs-and-refutations-contributions-to-philosophy-of-mathematics). [Stanford Encyclopedia of Philosophy](https://plato.stanford.edu/entries/plato-theaetetus/?utm_source=chatgpt.com)

### Cómo combinaría estos métodos

No programaría un agente con la instrucción «actúa como Sócrates».

Construiría un **motor de descubrimiento** que selecciona distintas estrategias intelectuales según lo que el usuario necesita.

Por ejemplo, cuando alguien aprende un concepto matemático:

**Mayéutica:** «¿Cómo intentarías resolver este problema usando lo que ya sabes?»

**Aporía:** introduce un caso donde la solución intuitiva no funciona.

**Élenchos:** «Tu primera idea supone que duplicar una longitud duplica el área. ¿Qué sucede realmente?»

**Experimentación:** ofrece una figura que el usuario puede modificar.

**Pólya:** «¿Podemos resolver primero una versión más sencilla?»

**Lakatos:** «¿Puedes encontrar un caso donde tu nueva regla falle?»

**Consolidación:** solicita formular una explicación general y aplicarla a un problema nuevo.

Ese proceso es mucho más rico que una sucesión de preguntas.

Hay otra distinción importante: la **abducción** de Peirce encaja especialmente bien con tu objetivo científico. Permite formular una posible explicación para algo que todavía no entendemos, deducir consecuencias y después buscar evidencia. Es precisamente una actividad que una IA convencional puede arrebatarle al usuario cuando propone todas las hipótesis por él. [Stanford Encyclopedia of Philosophy](https://plato.stanford.edu/entries/peirce/index.html?utm_source=chatgpt.com)

En los círculos matemáticos rusos también encontramos una tradición de problemas ingeniosos que favorecen la exploración, los patrones, las conjeturas y las demostraciones. La obra [_Mathematical Circles (Russian Experience)_](https://books.google.com.co/books?id=8bXkoKSbN9YC), de Fomin y Genkin, es una referencia apropiada. Pero no asumiría que todos los círculos históricos empleaban un único método pedagógico. [Google Books](https://books.google.com.co/books?hl=es&id=8bXkoKSbN9YC&utm_source=chatgpt.com)

### Una restricción que considero esencial

El _Productive Failure_ no significa dejar al estudiante fracasar indefinidamente.

La investigación de Kapur y colaboradores reconoce la importancia de los conocimientos previos y de adaptar el apoyo. Los usuarios con poco conocimiento pueden necesitar más orientación que aquellos que ya dominan el tema. [DOI](https://doi.org/10.1016%2Fj.learninstruc.2024.102052?utm_source=chatgpt.com)

Por tanto, el objetivo de Aporia no sería maximizar la dificultad, sino mantener al usuario en una zona donde tenga que pensar **y disponga de recursos suficientes para avanzar**.

---

## 4. El problema competitivo: algunas partes de tu idea ya existen

Aquí encontré algo que cambia considerablemente cómo la presentaría a Meta.

Los grandes proveedores ya han avanzado hacia la educación guiada:

| Producto                         | Capacidades existentes                                                                                 | Qué no deberíamos vender como novedoso            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| **ChatGPT Study Mode**           | Preguntas socráticas, explicaciones graduales, evaluación y archivos del usuario.                      | «Una IA que pregunta en vez de responder».        |
| **ChatGPT Interactive Learning** | Desde marzo de 2026, módulos visuales interactivos para más de 70 conceptos de matemáticas y ciencias. | «Un tutor con gráficos que puedes manipular».     |
| **Gemini Guided Learning**       | Aprendizaje guiado, recursos visuales, adaptación y preguntas.                                         | «Explicaciones paso a paso según el nivel».       |
| **Claude for Education**         | Un modo de aprendizaje que promueve razonamiento y descubrimiento mediante preguntas.                  | «Un tutor socrático para múltiples disciplinas».  |
| **Khanmigo**                     | Orientación mediante pistas, preguntas y explicaciones.                                                | «Una IA que no resuelve inmediatamente la tarea». |
| **Socratiq**                     | Tutor en desarrollo que sigue el razonamiento y mantiene un mapa de conceptos y dificultades.          | «Un mapa persistente de lo que el alumno sabe».   |

Esto está documentado en los anuncios de [OpenAI, marzo de 2026](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt/), [Google](https://blog.google/products-and-platforms/products/gemini/new-gemini-tools-students-august-2025/), [Anthropic](https://www.anthropic.com/education) y el proyecto [Socratiq](https://socratiq.org/). [OpenAI](https://openai.com/index/new-ways-to-learn-math-and-science-in-chatgpt/?utm_source=chatgpt.com)

Incluso encontré un proyecto abierto llamado [AI Tutor](https://github.com/NavyashreeNS/ai-tutor) que combina un grafo de prerrequisitos, seguimiento bayesiano del conocimiento, identificación de errores conceptuales y reglas para impedir que el modelo revele la respuesta.

Eso significa que una arquitectura con un grafo de conocimientos y preguntas socráticas **tampoco basta, por sí sola, para reclamar originalidad**.

### Entonces, ¿qué construiría que sea realmente distinto?

Haría que el producto no estuviera centrado en el _tutor_, sino en el **proceso de descubrimiento**.

La diferencia principal sería que el usuario no solo responde preguntas. También puede construir modelos, manipularlos, formular predicciones, intentar refutarlas y producir una explicación propia.

Y que esas acciones no sean decorativas: **deben modificar lo que el sistema cree que el usuario comprende y cuál será su siguiente intervención**.

Por ejemplo, si el usuario afirma que duplicar el lado de un cuadrado duplica su superficie, no queremos únicamente que la IA detecte un error y genere otra pregunta.

Queremos que el sistema ofrezca un cuadrado interactivo, permita duplicar el lado, observe qué hace el usuario y utilice esa observación para elegir el siguiente paso.

El conocimiento del estudiante debería evaluarse mediante **acciones y razonamiento**, no únicamente por la similitud textual de su respuesta con una explicación esperada.

Esta combinación es mi candidata para diferenciar el proyecto. No puedo afirmar que nadie la haya implementado antes, pero es una hipótesis de producto mucho más específica y defendible que «Socratic AI tutor».

---

# 5. Cómo debería funcionar realmente Aporia

Mi propuesta es desarrollar **una plataforma de descubrimiento guiado**, no una aplicación de chat con instrucciones pedagógicas.

El flujo principal sería:

**Objetivo → Diagnóstico → Desafío → Hipótesis → Experimento → Reflexión → Generalización → Transferencia.**

El usuario no debería sentirse interrogado. Debería sentir que está participando en una exploración donde sus decisiones importan.

## Ejemplo A: descubrir las integrales sin conocer las integrales

Imagina que alguien abre la plataforma y escribe:

> Quiero aprender a integrar. No sé nada de cálculo.

### Primera interacción: averiguar qué conoce

No comenzaría preguntando diez cosas.

Presentaría una figura sencilla de un terreno rectangular y preguntaría:

**¿Cómo averiguarías cuánto espacio ocupa este terreno?**

El usuario podría escribir, hablar o interactuar con la figura.

Si responde «multiplicando la base por la altura», ya tenemos evidencia de que conoce un procedimiento para calcular áreas rectangulares.

No necesitamos explicárselo nuevamente.

### Segunda interacción: crear una dificultad interesante

Ahora mostramos un terreno con un borde curvo.

**¿Cómo calcularías su superficie si ya no tiene forma rectangular?**

Aquí empieza el descubrimiento.

Supongamos que el usuario responde:

> Podría dividirlo en rectángulos pequeños y sumar sus áreas.

Esa es una idea excelente, pero no queremos contestar «¡Correcto! Acabas de descubrir las sumas de Riemann».

Eso revelaría demasiado pronto el concepto.

La IA podría responder:

> ¿Crees que obtendrías el mismo resultado utilizando cuatro rectángulos o utilizando cien?

El usuario interactúa con el gráfico.

La plataforma le permite modificar el número de rectángulos y visualizar inmediatamente cómo cambia la aproximación.

No necesita entender todavía qué es un límite, una suma de Riemann o una integral definida.

### Tercera interacción: permitir que construya una generalización

Después de experimentar, el usuario descubre que los rectángulos más estrechos pueden aproximar mejor una región curva.

Ahora planteamos:

> Si pudieras utilizar rectángulos cada vez más estrechos, ¿qué crees que sucedería con la diferencia entre nuestra estimación y el área real?

La IA puede detectar si el usuario está construyendo la intuición correcta.

Si aparece una dificultad, ofrece una pista o representa una gráfica adicional.

Solo después introducimos la notación matemática correspondiente y explicamos de forma breve cómo formaliza la idea que el usuario desarrolló.

### Cuarta interacción: comprobar si comprendió

Presentamos una curva completamente diferente.

Esta vez el usuario debe diseñar por sí mismo un procedimiento para estimar el área.

Después preguntamos:

**¿Tu método funcionaría también si una parte de la gráfica estuviera por debajo del eje horizontal?**

Esto introduce una distinción importante entre área geométrica e integral con signo.

El sistema descubre si el usuario puede transferir la idea y reconocer los límites de su procedimiento.

**Esa última pregunta aporta más evidencia de comprensión que pedirle calcular cinco integrales utilizando una fórmula.**

Y es precisamente el tipo de aprendizaje que quieres promover.

---

# 6. Ejemplo B: aprender _Attention Is All You Need_ mediante redescubrimiento

Este sería uno de los mejores escenarios de demostración para el hackathon porque conecta el proyecto con IA y con tu trayectoria académica.

El usuario escribe:

> I want to understand _Attention Is All You Need_.

La plataforma no presenta inmediatamente una explicación del Transformer.

Tampoco debería obligar a un investigador experimentado a comenzar por álgebra elemental.

Primero identifica qué conceptos domina: representaciones vectoriales, modelos de secuencias, operaciones matriciales y aprendizaje automático.

Después propone una exploración adaptada a su nivel.

### Etapa 1: un problema que motive la arquitectura

Mostramos una oración con varias palabras.

**Si quisieras que una máquina interpretara esta oración, ¿crees que todas las palabras deberían influir de la misma manera en la representación de cada palabra?**

El usuario propone una respuesta.

Aparece una visualización con conexiones entre los tokens.

El usuario puede modificar la importancia asignada a distintas conexiones.

El sistema no necesita explicar todavía qué son _queries_, _keys_ o _values_.

### Etapa 2: el usuario diseña un mecanismo

La siguiente pregunta podría ser:

> Si cada palabra necesitara decidir cuáles otras son relevantes, ¿cómo representarías esa decisión mediante números?

Un usuario que conoce álgebra lineal podría proponer similitudes entre vectores.

Otro podría sugerir puntuaciones asignadas a cada palabra.

Ambas son posibilidades útiles para continuar.

La IA debería investigar la lógica de cada propuesta, no imponer inmediatamente una respuesta específica.

### Etapa 3: aparece una limitación

Supongamos que el usuario propone simplemente comparar vectores.

Ahora podemos plantear:

> ¿Qué sucedería si una misma palabra necesitara atender a otras por motivos diferentes?

Esto puede motivar la exploración de distintas representaciones y mecanismos de atención.

Más adelante se introducen los conceptos de _queries_, _keys_, _values_, atención multicabeza y codificación posicional.

El orden exacto dependería de las hipótesis que el usuario formule.

### Etapa 4: comprensión avanzada

Cuando el usuario entiende el mecanismo básico, presentamos una pregunta diferente:

**¿Qué información se perdería si elimináramos por completo la información sobre las posiciones de los tokens?**

Esta pregunta es especialmente útil porque exige relacionar la arquitectura con sus propiedades matemáticas.

El usuario podría explorar una representación sin codificaciones posicionales y observar su comportamiento al permutar los tokens.

Aquí el objetivo ya no es memorizar cómo funciona un Transformer.

Es **entender qué problema resuelve cada parte de la arquitectura y qué sucede cuando la modificamos**.

Esa es una forma considerablemente más profunda de estudiar un artículo científico.

---

# 7. Ejemplo C: convertir un paper avanzado en una investigación guiada

Me interesa especialmente tu ejemplo:

_Photonic Band Structure of Dispersive Metamaterials Formulated as a Hermitian Eigenvalue Problem_, de Aaswath Raman y Shanhui Fan.

Verifiqué que es un artículo real, publicado en _Physical Review Letters_ el **26 de febrero de 2010**.

Su contribución central consiste en formular el cálculo de estructuras de bandas fotónicas de ciertos sistemas dispersivos sin pérdidas como un problema hermítico de autovalores. También establece propiedades de los modos que permiten estudiar sistemas dispersivos con pérdidas. ([Physical Review Letters](https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.104.087401))

Este caso revela por qué tu idea debe ir más allá de un tutor convencional.

Un investigador no quiere necesariamente una introducción a toda la física. Puede entender electromagnetismo y álgebra lineal, pero desconocer una técnica matemática específica.

### ¿Qué haría la plataforma?

Primero construiría un mapa de los conocimientos relevantes para comprender la contribución:

| Concepto                                  | Qué necesitamos comprobar                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------- |
| Ecuaciones de Maxwell                     | ¿Comprende su formulación y las condiciones del problema?                    |
| Propiedades electromagnéticas dispersivas | ¿Entiende qué significa que una respuesta material dependa de la frecuencia? |
| Problemas de autovalores                  | ¿Conoce su interpretación matemática y física?                               |
| Operadores hermíticos                     | ¿Entiende por qué sus propiedades son útiles?                                |
| Modos electromagnéticos                   | ¿Comprende cómo representan soluciones del sistema?                          |
| Cristales fotónicos                       | ¿Conoce el papel de la periodicidad?                                         |

Pero no presentaría estas preguntas como un examen.

El sistema podría comenzar con un desafío cercano al problema del artículo:

> En un problema convencional de autovalores buscamos valores que satisfacen una relación con un operador. ¿Qué dificultad podría aparecer si el propio operador depende de la frecuencia que queremos determinar?

Si el usuario domina los conceptos necesarios, avanzamos directamente.

Si no, se abre una exploración visual corta sobre el prerrequisito relevante.

Después de comprender la dificultad, el usuario podría intentar proponer alguna representación alternativa del sistema.

Solo entonces la plataforma muestra cómo los autores abordaron el problema.

### Aquí introduciría dos funcionalidades muy importantes

**Reconstruction Mode:** el usuario intenta reconstruir el razonamiento que condujo a un resultado conocido.

**Investigation Mode:** el usuario plantea una hipótesis propia, define sus supuestos y busca formas de comprobarla.

Son actividades distintas.

En la primera conocemos el resultado al que queremos llegar, aunque temporalmente no se lo mostremos al estudiante.

En la segunda puede no existir una respuesta conocida.

Eso cambia cómo debe comportarse la IA.

En _Investigation Mode_, no debería fingir que existe una respuesta correcta oculta. Tendría que ayudar a identificar incertidumbres, comparar explicaciones, encontrar fuentes y proponer experimentos.

Esto puede convertirse en una herramienta genuinamente útil para investigadores.

---

# 8. Ejemplo D: resolver un problema de trabajo sin que la IA lo resuelva

Imagina que un ingeniero acaba de incorporarse a una empresa y recibe un ticket:

> El servicio presenta un aumento de latencia durante los periodos de mayor tráfico.

Una IA convencional puede revisar el repositorio y proponer cambios.

Tu sistema debería comenzar de otra manera:

**¿Qué información necesitarías para distinguir si el problema está relacionado con la CPU, la memoria, la base de datos o una dependencia externa?**

El ingeniero propone métricas.

La plataforma le ayuda a inspeccionarlas.

Después de observar los resultados, pregunta qué hipótesis siguen siendo plausibles.

Si propone que el problema está relacionado con la base de datos, el sistema puede preguntar:

> ¿Qué medición te permitiría distinguir entre una consulta lenta y un problema de saturación de conexiones?

El usuario decide qué comprobar.

La plataforma muestra los resultados de las herramientas correspondientes.

Eventualmente, el ingeniero formula una propuesta de solución, justifica por qué debería funcionar y diseña cómo evaluarla.

Este caso me parece muy valioso porque el sistema no solo enseña información: **enseña a investigar problemas profesionales**.

Además, permite utilizar una habilidad que ya tienes por tu trabajo en seguridad: distinguir una hipótesis de una observación y una observación de una conclusión demostrada.

---

# 9. El componente técnico que considero realmente interesante

Hasta ahora hemos hablado de experiencias de usuario. Pero para competir en Meta necesitamos una arquitectura suficientemente sólida.

No construiría un único agente que recibe el historial y genera la siguiente pregunta.

Lo dividiría en varios componentes con responsabilidades claramente delimitadas.

## A. Knowledge Model

Representa los conocimientos necesarios para realizar una tarea.

Por ejemplo:

`Área → Aproximación → Sumas → Límite → Integral definida`

Las relaciones no son necesariamente lineales. Algunos conceptos requieren varios prerrequisitos, mientras que otros pueden aprenderse siguiendo diferentes caminos.

El sistema debería distinguir entre prerrequisitos indispensables y conocimientos simplemente útiles.

## B. Learner Model

Representa lo que el usuario parece comprender.

No guardaría únicamente un número que diga «domina cálculo: 80 %».

Registraría evidencia más específica.

| Evidencia                      | Interpretación posible                   |
| ------------------------------ | ---------------------------------------- |
| Define un concepto             | Conoce parte del vocabulario.            |
| Resuelve un ejercicio conocido | Puede aplicar un procedimiento familiar. |
| Explica por qué funciona       | Muestra comprensión conceptual.          |
| Encuentra un contraejemplo     | Reconoce límites de una regla.           |
| Resuelve un problema nuevo     | Demuestra transferencia.                 |
| Corrige su propia hipótesis    | Muestra capacidad de revisión.           |

Una sola respuesta no debe permitir concluir que alguien domina un tema. El modelo debe representar incertidumbre y actualizar sus estimaciones a medida que recibe nueva evidencia.

## C. Discovery Engine

Este sería el núcleo del proyecto.

En cada interacción decide qué estrategia de aprendizaje utilizar.

Puede elegir entre formular una pregunta, proponer un experimento, solicitar una predicción, mostrar un contraejemplo, ofrecer una pista, introducir una explicación breve o comprobar transferencia.

La decisión depende de lo que el usuario quiere conseguir, de los conocimientos demostrados y de lo que sucedió durante las interacciones anteriores.

Por ejemplo:

**Si el usuario comprende un concepto, pero no puede aplicarlo**, conviene proponer una tarea de transferencia.

**Si propone una explicación incorrecta, pero razonable**, puede ser mejor mostrar un contraejemplo.

**Si no tiene los conocimientos necesarios para participar en el problema**, una explicación breve puede ser más útil que formular otras cinco preguntas.

**Si lleva varios intentos sin avanzar**, el sistema debe aumentar el nivel de ayuda.

No utilizaría un LLM exclusivamente para controlar estas decisiones. Tendría un controlador explícito que impone límites a la cantidad de preguntas, las pistas disponibles y las condiciones para avanzar.

Un modelo puede proponer la intervención pedagógica, pero el sistema debe poder comprobar que respeta las reglas.

Esto conecta con un trabajo publicado en agosto de 2026, [_Teaching a Large Language Model Tutor to Withhold the Answer_](https://arxiv.org/abs/2608.12292), que estudia precisamente cómo imponer restricciones verificables al comportamiento de un tutor.

La oportunidad no está en implementar nuevamente ese mecanismo, sino en extender el control pedagógico a **interacciones multimodales, experimentos y descubrimiento de hipótesis**.

## D. Experiment Engine

Este componente diferencia la plataforma de un chat.

Las respuestas del usuario pueden producir cambios reales en un entorno.

Dependiendo del dominio, esos entornos pueden incluir gráficos matemáticos, simulaciones sencillas, representaciones de algoritmos, pequeños programas ejecutables o mapas de relaciones.

No todo debe generarse desde cero.

Para matemáticas, por ejemplo, SymPy puede verificar determinadas expresiones y una biblioteca gráfica representar funciones.

Para programación, podemos ejecutar tests aislados.

Para investigación, podemos contrastar afirmaciones con referencias verificables.

El LLM interpreta la experiencia, pero **la ejecución matemática o experimental no debe depender exclusivamente de lo que el LLM dice que ocurrió**.

## E. Understanding Evaluator

Este componente determina cuándo hay evidencia suficiente para avanzar.

No esperaría que el sistema establezca que una persona es «experta» después de tres preguntas.

Definiría criterios específicos por concepto.

Por ejemplo, para considerar provisionalmente comprendida la idea de integral definida, el usuario debería poder aplicar la aproximación a una nueva región, explicar por qué puede mejorar al refinar la partición y reconocer una situación donde su intuición inicial necesita modificarse.

Si logra hacerlo sin pistas importantes, el sistema registra evidencia de comprensión y permite continuar.

Esto resuelve tu preocupación sobre las preguntas infinitas.

**El tutor no termina porque el usuario escribió la respuesta esperada. Termina porque demostró suficiente comprensión para el objetivo de esa sesión.**

También permitiría pruebas breves para saltarse contenido ya dominado.

---

# 10. Cómo utilizaría Anatomy para las visualizaciones

Revisé el repositorio [wheresryan22/anatomy](https://github.com/wheresryan22/anatomy), incluyendo su README, las instrucciones de la skill y su licencia.

Hay una diferencia técnica importante: **Anatomy no es simplemente una API que recibe un concepto y devuelve un diagrama interactivo**.

Es una skill para agentes de programación que construye ilustraciones detalladas mediante SVG, JavaScript, React y, en determinados casos, WebGL.

Su principio de diseño es explicar un concepto mediante un objeto cuyo funcionamiento represente ese concepto.

Por ejemplo, puede representar una idea abstracta de software mediante el mecanismo de una máquina física.

Esto es muy relevante para tu propuesta, pero no intentaría generar una ilustración tridimensional completamente nueva después de cada respuesta del estudiante.

Sería lento, costoso y difícil de verificar.

### Mi propuesta: un lenguaje visual de experimentos

El Discovery Engine seleccionaría una representación visual estructurada.

Por ejemplo:

```json
{
  "scene": "area_approximation",
  "function": "x^2",
  "interval": [0, 2],
  "rectangles": 4,
  "controls": ["rectangle_count"],
  "show_exact_area": false
}
```

Un componente visual previamente implementado interpreta esta descripción.

El usuario mueve un control y cambia el número de rectángulos.

Los cálculos provienen del motor matemático y se reflejan en el gráfico.

Si el usuario pregunta algo nuevo, el sistema puede modificar la escena sin tener que generar y ejecutar código arbitrario.

Para las representaciones más avanzadas utilizaría componentes construidos con las herramientas de Anatomy. Su licencia MIT permite reutilización y modificación, conservando los avisos correspondientes. ([Licencia de Anatomy](https://github.com/wheresryan22/anatomy/blob/main/LICENSE))

A largo plazo, el sistema podría generar nuevas experiencias visuales dentro de un entorno aislado.

Pero para el hackathon comenzaría con un conjunto limitado de simulaciones excelentes.

---

# 11. Cómo lo haría multimodal con las herramientas de Meta

Aquí encontré una ventaja concreta para tu candidatura.

La documentación actual de Meta confirma que sus modelos permiten combinar distintas modalidades:

| Herramienta               | Papel dentro de la plataforma                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| **Muse Spark 1.3**        | Interpretar respuestas, generar preguntas, diagnosticar dificultades y proponer experimentos. |
| **Muse Wonder**           | Analizar tareas complejas, documentos técnicos y artículos científicos.                       |
| **Muse Voice Transcribe** | Permitir que el usuario explique sus hipótesis hablando.                                      |
| **Muse Image**            | Generar recursos visuales de apoyo, sin sustituir las simulaciones interactivas.              |
| **SAM 3.1**               | Posible extensión para manipular elementos de imágenes o vídeos aportados por el usuario.     |

Muse Wonder admite texto, imágenes, audio, vídeo y PDF como entrada. Muse Voice Transcribe tiene un endpoint específico de transcripción, incluso para streaming. ([Documentación oficial de Meta Model API](https://dev.meta.ai/docs/models))

No intentaría utilizar los cinco modelos únicamente para demostrar integración.

Para un MVP escogería **Muse Spark, Muse Wonder y Muse Voice Transcribe**. Añadiría Muse Image solo cuando resolviera una necesidad concreta.

La funcionalidad de voz me parece particularmente importante.

Cuando alguien tiene que explicar una idea, escribir puede interrumpir su razonamiento. Poder hablar mientras manipula un gráfico ofrece una experiencia más natural.

También permitiría subir imágenes de apuntes, diagramas o problemas, además de documentos PDF.

---

# 12. Cómo evitar que simplemente copien las respuestas de otra IA

Aquí haría un cambio en tu planteamiento.

No intentaría diseñar ejercicios imposibles de resolver con otra IA.

**No existe una garantía general de que un usuario no pueda externalizar un problema a un modelo más potente.**

En cambio, diseñaría interacciones donde copiar una respuesta aporte poca evidencia de comprensión.

Por ejemplo, cuando alguien resuelve un problema, el sistema puede cambiar una condición y preguntar si su explicación sigue siendo válida.

Si aprende una técnica matemática, le pide construir un caso donde esa técnica necesite modificarse.

Si presenta una hipótesis científica, le solicita identificar una observación que la contradiga.

Si explica un fragmento de código, introduce un cambio pequeño y le pregunta qué comportamiento espera observar.

En una sesión por voz, el usuario puede defender su propio razonamiento mientras manipula un experimento.

Estas pruebas no impiden el uso de otra IA, pero permiten evaluar dimensiones de comprensión que una respuesta final aislada no demuestra.

Tampoco convertiría el producto en una herramienta de vigilancia académica.

El objetivo es fomentar la autonomía intelectual, no detectar trampas mediante mecanismos intrusivos.

---

# 13. Lo que cambiaría de tu regla de «nunca dar respuestas»

Creo que esa regla es demasiado absoluta.

Tu objetivo es que el usuario descubra las ideas por sí mismo, no que permanezca atrapado.

Implementaría una **escalera de ayuda adaptativa**.

En el primer intento, la plataforma deja explorar.

Si aparece una dificultad, formula una pregunta más específica.

Si el usuario continúa bloqueado, presenta un caso más sencillo o una visualización.

Si sigue sin comprender, ofrece una explicación breve de la pieza que falta.

Después presenta otra oportunidad de aplicar la idea de manera independiente.

Es una distinción importante: **ofrecer una explicación no implica resolverle el problema al usuario**.

En escenarios médicos y otros contextos de alto riesgo, además, no deberíamos retrasar información crítica por cumplir una regla socrática.

Un estudiante de medicina puede practicar razonamiento clínico sobre casos simulados. Pero si una persona busca orientación sobre una situación médica real y potencialmente urgente, debe recibir información de seguridad y derivación apropiada sin superar primero un cuestionario.

La pedagogía tiene que adaptarse también a las consecuencias del contexto.

---

# 14. La demo con la que competiría en Meta

Quiero que imagines una experiencia que los jueces puedan entender sin una explicación técnica extensa.

La aplicación tiene tres elementos principales.

A la izquierda, un mapa pequeño del proceso de descubrimiento. No muestra simplemente un temario, sino las ideas que el usuario ha construido y las dificultades que todavía está investigando.

En el centro hay un **espacio de experimentación interactivo**. Aquí aparecen gráficos, diagramas, modelos, código o representaciones de un artículo.

A la derecha está el acompañante de IA. No ocupa toda la pantalla ni genera respuestas interminables. Presenta una pregunta o intervención breve relacionada con lo que sucede en el espacio central.

El elemento más importante es que **la interacción principal no sea necesariamente escribirle al chat**.

Puede ser mover una figura, modificar una hipótesis, dibujar una relación o explicar algo mediante voz.

### La escena que mostraría

Una persona solicita aprender integración.

En lugar de recibir una lección, aparece un terreno irregular.

La IA pregunta cómo calcularía su superficie.

El usuario propone dividirlo en rectángulos.

La aplicación representa su propuesta y permite experimentar.

Después aparece una dificultad que exige revisar la intuición inicial.

El usuario modifica su hipótesis.

Finalmente, resuelve un problema nuevo y explica por qué su procedimiento funciona.

En ese momento aparece una reconstrucción de su recorrido intelectual:

**Lo que creías → lo que observaste → lo que cambiaste → lo que puedes justificar ahora.**

Este último elemento me gusta particularmente.

En lugar de un certificado que dice «completaste el módulo de integrales», la plataforma produce un **registro del descubrimiento**: las hipótesis, los experimentos y las explicaciones que llevaron a comprender un concepto.

Ese registro puede convertirse en una característica distintiva de todo el producto.

Para cerrar la demo, mostraría cómo el mismo motor puede utilizarse para investigar las decisiones de arquitectura de _Attention Is All You Need_.

No intentaría demostrar diez disciplinas diferentes en dos minutos.

---

# 15. Qué construiría durante los diez días

La visión completa es demasiado grande para un hackathon, pero podemos desarrollar un MVP que demuestre su idea central.

| Componente             | MVP para Meta                                                   | Evolución futura                               |
| ---------------------- | --------------------------------------------------------------- | ---------------------------------------------- |
| Aprendizaje adaptativo | Diagnóstico de conocimientos para dos temas                     | Mapas de conocimiento generales                |
| Motor pedagógico       | Estrategias de preguntas, pistas, contradicción y transferencia | Selección adaptativa aprendida y validada      |
| Visualizaciones        | Dos experiencias interactivas de alta calidad                   | Generación de entornos visuales por dominio    |
| Matemáticas            | Descubrimiento de integración                                   | Matemáticas y física avanzadas                 |
| Investigación          | Reconstrucción guiada de un concepto de un paper                | Análisis de literatura e investigación abierta |
| Voz                    | Respuestas habladas transcritas                                 | Conversación multimodal fluida                 |
| Imágenes               | Interpretación de diagramas proporcionados                      | Experimentación visual sobre imágenes          |
| Evaluación             | Ejercicios nuevos y explicaciones conceptuales                  | Seguimiento longitudinal del aprendizaje       |

La decisión más importante sería **no prometer que cualquier PDF se convierte automáticamente en una experiencia científica perfecta**.

Para demostrar que el sistema puede generalizar, separaría claramente los contenidos preparados a mano de los pasos generados dinámicamente por el modelo.

Tendría dos recorridos especialmente cuidados:

**Integración:** muestra el proceso de redescubrimiento visual, la manipulación y la validación matemática.

**Attention Is All You Need:** muestra el diagnóstico de prerrequisitos, el razonamiento sobre una arquitectura y la reconstrucción de conocimiento técnico.

Como tercera prueba de generalización, permitiría que el usuario subiera un documento nuevo y obtuviera una sesión de exploración conceptual más sencilla, sin prometer simulaciones arbitrarias.

Eso ofrece una demo potente sin ocultar las limitaciones.

---

# 16. Cómo demostraría que funciona mejor que un tutor convencional

Aquí es donde podrías incorporar una mentalidad experimental alineada con tus objetivos de investigación.

Compararía tu propuesta con un tutor de IA convencional y una modalidad de preguntas socráticas sin experimentos visuales.

El objetivo sería investigar si la combinación de descubrimiento, manipulación y evaluación conceptual mejora el aprendizaje independiente.

Mediría principalmente la capacidad de resolver problemas nuevos sin asistencia.

También registraría cuántas pistas necesitan los participantes, cuánto tardan, cuántos abandonan una sesión y si pueden justificar sus respuestas.

Una evaluación pequeña con participantes reales puede aportar información útil durante el hackathon, aunque no sería suficiente para afirmar que el sistema mejora causalmente el aprendizaje de toda la población.

Hay investigaciones recientes que respaldan estudiar este problema. Por ejemplo, un experimento de septiembre de 2026 sobre tutoría estructurada mediante IA encontró mejoras en razonamiento escrito, mientras que la modalidad de voz incrementó la interacción sin demostrar una mejora adicional equivalente en aprendizaje. ([Yang y colaboradores, 2026](https://arxiv.org/abs/2609.23958))

Es una distinción relevante: **tener una experiencia más conversacional no equivale necesariamente a aprender más**.

Si decides continuar el proyecto después de la competición, esta línea podría dar lugar a una investigación rigurosa sobre aprendizaje adaptativo, razonamiento humano e interacción con modelos.

---

# 17. Mi evaluación para el track Indie

La idea tiene ventajas competitivas importantes, pero también una amenaza considerable.

| Dimensión                                                       | Evaluación                           |
| --------------------------------------------------------------- | ------------------------------------ |
| Impacto potencial                                               | Muy alto                             |
| Facilidad de comunicar el problema                              | Muy alta                             |
| Atractivo de una demo interactiva                               | Muy alto                             |
| Uso natural de Meta                                             | Alto                                 |
| Afinidad con tus objetivos de investigación                     | Muy alta                             |
| Originalidad de un tutor socrático tradicional                  | Baja                                 |
| Originalidad potencial del motor de descubrimiento experimental | Interesante, pendiente de validación |
| Viabilidad de la visión completa en diez días                   | Baja                                 |
| Viabilidad de una demo enfocada                                 | Alta                                 |

El mayor competidor conceptual no es una pequeña startup educativa.

Son los propios ChatGPT, Gemini y Claude, que ya ofrecen aprendizaje guiado y, en algunos casos, visualizaciones interactivas.

Por eso no intentaría construir una versión más bonita de esas herramientas.

**La apuesta sería convertir al usuario en el autor de las hipótesis y de los experimentos, mientras la IA organiza las condiciones para que pueda descubrir, refutar y comprender.**

Eso distingue la experiencia de un asistente que simplemente responde preguntas o enseña conceptos.

Además, el encaje con el hackathon es razonable: Meta busca creatividad, ambición técnica y funcionamiento real en Indie, y contempla expresamente proyectos que amplíen las capacidades de sus modelos para comprender y explorar problemas. ([Convocatoria oficial](https://dev.meta.ai/events/global-hackathon))

---

# 18. El nombre y la propuesta que presentaría

Mantendría **Aporia** como nombre conceptual provisional, aunque encontré que ya se ha utilizado comercialmente en el sector de IA, entre otros por una empresa de observabilidad y seguridad adquirida por Coralogix. Habría que buscar una marca definitiva antes del lanzamiento. ([Aporia](https://docs.aporia.com/))

El concepto que presentaría sería:

### Aporia — AI for the art of discovery

_What if AI didn't think for you, but helped you think further than you could alone?_

> Today's AI assistants are designed to give answers. Aporia is designed to develop the person asking the question.
>
> Inspired by Socratic inquiry, mathematical circles, and scientific discovery, Aporia transforms learning and problem-solving into interactive investigations.
>
> Instead of immediately explaining a concept or solving a problem, it helps users formulate hypotheses, construct experiments, confront counterexamples, and develop their own understanding.
>
> Powered by Meta's multimodal models, Aporia adapts its questions, visual environments, and guidance to the user's demonstrated understanding.
>
> Users can explore mathematical concepts, reconstruct ideas from research papers, or investigate real engineering problems through interactive diagrams, voice, and structured reasoning.
>
> The goal isn't to help people reach an answer faster.
>
> **It's to help them become capable of discovering the next answer themselves.**

Esta propuesta es coherente con las dos temáticas del hackathon, aunque yo la presentaría principalmente como **Build for Your World**, aprovechando tu experiencia como estudiante, investigador y desarrollador que utiliza IA para aprender y trabajar.

---

## Mi conclusión

De todas las ideas que hemos discutido para Meta, **esta tiene una de las mejores conexiones con lo que quieres construir a largo plazo**.

No porque sea fácil de ganar. De hecho, compite conceptualmente con productos de algunas de las empresas más grandes de IA.

Lo interesante es que puede evolucionar hacia algo que va más allá de un producto educativo.

La combinación de modelado del conocimiento, generación de hipótesis, experimentación interactiva y evaluación del razonamiento humano constituye una dirección de investigación legítima.

Para mí, el mayor riesgo sería reducirla a «un tutor socrático que no te da las respuestas». Eso ya existe y puede ser frustrante para los usuarios.

**La convertiría en un laboratorio personal de descubrimiento.**

Una plataforma donde puedas llegar sin conocer las integrales y construir gradualmente la intuición que las motiva; donde puedas leer un paper avanzado y reconstruir sus argumentos; donde puedas investigar un problema de software y diseñar tus propios experimentos.

Y donde la IA no celebre simplemente que respondiste correctamente, sino que te ayude a descubrir por qué tu idea funciona, dónde deja de funcionar y qué podrías investigar después.

**Esa sería la característica que intentaría demostrar en el hackathon: no que la IA puede enseñarte un concepto, sino que puede crear las condiciones para que tú desarrolles una idea que todavía no sabías formular.**
