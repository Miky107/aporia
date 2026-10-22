# Aporia: de tutor socrático a sistema universal de investigación y descubrimiento

Estos ocho casos revelan algo importante: **Aporia no debería ser un sistema que siempre enseña haciendo preguntas. Debería ser un sistema que identifica qué tipo de razonamiento necesita desarrollar una persona y construye una experiencia para ayudarla a conseguirlo.**

Un estudiante aprendiendo integrales, un investigador buscando una contribución para NeurIPS y un abogado preparando un caso tienen necesidades muy distintas.

En el primero existe una respuesta matemática conocida. En el segundo, estamos buscando conocimiento que posiblemente todavía no existe. En el tercero, debemos tomar decisiones bajo incertidumbre, considerando hechos, normas, alternativas y consecuencias.

Intentar resolver los tres con el mismo tutor socrático produciría una experiencia artificial.

## 1. El principio fundamental: Aporia debe trabajar, pero no pensar en lugar del usuario

Hay una distinción que haría central en el producto:

**La IA puede automatizar la obtención y organización de información sin automatizar necesariamente el razonamiento que queremos desarrollar en la persona.**

Por ejemplo, sería absurdo exigir a un investigador que busque manualmente 200 artículos cuando una herramienta puede recuperarlos, organizarlos y relacionarlos.

Pero también sería problemático que la IA terminara diciendo:

«He revisado la literatura, identificado el gap, formulado tu hipótesis y diseñado el experimento. Aquí tienes tu paper».

El investigador habría recibido un proyecto sin necesariamente haber desarrollado criterio científico.

Por tanto, distinguiría tres actividades:

| Actividad                  | Qué debería hacer Aporia                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Trabajo instrumental**   | Buscar artículos, procesar documentos, organizar información, visualizar datos, ejecutar cálculos y preparar experimentos.                   |
| **Desarrollo intelectual** | Ayudar al usuario a construir intuiciones, formular hipótesis, encontrar contradicciones, justificar decisiones y comprender sus resultados. |
| **Verificación**           | Contrastar hipótesis con evidencia, comprobar cálculos, identificar errores, evaluar alternativas y mostrar incertidumbre.                   |

El trabajo instrumental puede ser bastante autónomo. El desarrollo intelectual debe preservar la participación del usuario. Y la verificación debe basarse en evidencia, no simplemente en la opinión del modelo.

Con esta distinción, imaginemos cómo funcionarían tus ocho casos.

---

# Caso 1. Un investigador quiere encontrar una idea publicable en NeurIPS

**Aquí Aporia debe hacer investigación bibliográfica real.** No hacerlo sería una limitación importante.

Pero hay una diferencia entre hacer una revisión de literatura y decidir por el investigador cuál es la contribución que debe desarrollar.

### Escenario

Una persona escribe:

> Quiero publicar en NeurIPS. Me interesa MLSys, particularmente el rendimiento de sistemas de inferencia, pero no tengo una idea de investigación concreta.

### Etapa 1. Identificar una dirección científica

Aporia no debería comenzar generando diez títulos llamativos de papers.

Podría preguntar:

> ¿Qué te interesa más: comprender por qué funcionan los sistemas actuales, desarrollar nuevos métodos o encontrar situaciones donde sus supuestos dejan de cumplirse?

Supongamos que el usuario responde:

«Me interesa entender por qué algunos sistemas funcionan bien en benchmarks, pero su comportamiento cambia bajo condiciones reales».

Esta respuesta aporta algo importante: el usuario está interesado en comportamiento, evaluación y modelado, no necesariamente en inventar una arquitectura nueva.

Aporia adapta la exploración.

### Etapa 2. Investigar automáticamente la literatura

Aquí sí utilizaría agentes de búsqueda.

Aporia consulta fuentes académicas, recupera artículos relevantes, examina referencias y trabajos posteriores y organiza las contribuciones principales.

Una integración viable es [Semantic Scholar Academic Graph](https://api.semanticscholar.org/api-docs/), cuya API permite buscar publicaciones, consultar citas y referencias y recuperar metadatos académicos. [Semantic Scholar](https://api.semanticscholar.org/api-docs/?utm_source=chatgpt.com)

El sistema podría construir un mapa como este:

| Dimensión            | Qué investiga                                                     |
| -------------------- | ----------------------------------------------------------------- |
| Métodos              | ¿Qué estrategias de planificación de inferencia se han propuesto? |
| Supuestos            | ¿Qué condiciones consideran los modelos?                          |
| Evaluación           | ¿Sobre qué cargas de trabajo se han evaluado?                     |
| Limitaciones         | ¿Qué reconocen los autores que no han resuelto?                   |
| Resultados negativos | ¿En qué situaciones fallan las estrategias?                       |
| Preguntas abiertas   | ¿Qué afirmaciones importantes siguen sin suficiente evidencia?    |

**Importante:** esto sería una estructura de análisis, no un conjunto de hallazgos ya verificados sobre la literatura de MLSys.

Cada afirmación debería estar vinculada al artículo correspondiente, con información sobre el fragmento que la respalda y la fecha de consulta.

No llamaría «revisión sistemática» a una búsqueda exploratoria. Si se necesita una revisión exhaustiva, el sistema debe adoptar un protocolo explícito de búsqueda, selección y reporte, como los que contempla PRISMA 2020. [PRISMA statement](https://www.prisma-statement.org/prisma-2020?utm_source=chatgpt.com)

### Etapa 3. El sistema presenta una contradicción interesante

Imaginemos que, durante una investigación real, Aporia encontrara evidencia de que dos enfoques de planificación obtienen buenos resultados, pero utilizan cargas de trabajo y métricas diferentes.

En lugar de concluir automáticamente cuál es superior, plantea:

> Estos dos trabajos presentan resultados favorables, pero sus evaluaciones no parecen directamente comparables.
>
> ¿Qué necesitaríamos mantener constante para averiguar si sus diferencias se deben al método o a las condiciones experimentales?

El usuario empieza a pensar.

Quizá responde:

«Utilizar las mismas cargas de trabajo, el mismo hardware y las mismas restricciones de latencia».

Aporia continúa:

> ¿Y crees que esa comparación sería suficiente para determinar cuál funcionaría mejor bajo tráfico variable?

Ahora el investigador está identificando una posible debilidad metodológica.

La IA no inventó arbitrariamente una idea de paper. **Ayudó al usuario a construir una pregunta a partir de evidencia existente.**

### Etapa 4. Descubrir si realmente existe un gap

Esta es probablemente la parte más importante.

Supongamos que el usuario propone:

«Quiero estudiar cómo cambia el comportamiento de distintas estrategias bajo cargas variables».

Aporia no debería responder inmediatamente que es una excelente contribución.

Debería investigar si alguien ya lo hizo.

Puede realizar una búsqueda bibliográfica específica, encontrar trabajos relacionados y solicitar al usuario que compare su hipótesis con esos precedentes.

Después podría preguntar:

> Imagina que encontramos un artículo que ya estudió cargas variables. ¿Qué tendría que ser diferente en tu investigación para aportar conocimiento nuevo?

La conversación puede evolucionar hacia la identificación de una condición no evaluada, una explicación causal insuficiente, una propiedad teórica desconocida o una metodología de comparación más rigurosa.

Y si no encuentra un gap defendible, debe decirlo.

**Un espacio vacío en una tabla de literatura no demuestra que exista una contribución importante.** Puede ser una pregunta irrelevante, un problema ya resuelto bajo otra terminología o una dirección técnicamente inviable.

Esto coincide con los criterios de NeurIPS 2026, que reconocen distintas formas de originalidad, incluyendo nuevas formulaciones de problemas, nuevas técnicas y combinaciones novedosas entre disciplinas. [NeurIPS](https://neurips.cc/Conferences/2026/ReviewerGuidelines?utm_source=chatgpt.com)

### Etapa 5. El investigador diseña un experimento

Aporia podría mostrar tres hipótesis alternativas formuladas durante la conversación.

Por ejemplo, una relacionada con sensibilidad a la variación de carga, otra con políticas de planificación y una tercera con limitaciones de las métricas utilizadas.

Ahora pregunta:

> ¿Qué resultado experimental te convencería de que tu hipótesis es incorrecta?

Esta pregunta me parece mucho más valiosa que «¿cómo implementarías el sistema?».

Porque obliga a construir una hipótesis falsable.

Aporia puede ayudar a encontrar datasets, preparar un entorno experimental y automatizar mediciones. Pero el investigador debe poder justificar por qué esos experimentos responden a la pregunta.

### Resultado de la sesión

No entregaría simplemente una lista de ideas para NeurIPS.

Produciría un **Research Investigation Board**:

| Elemento                  | Resultado                                                            |
| ------------------------- | -------------------------------------------------------------------- |
| Pregunta de investigación | Formulada y justificada por el usuario.                              |
| Estado de la literatura   | Trabajos relacionados con referencias verificables.                  |
| Hipótesis                 | Una o varias explicaciones candidatas.                               |
| Evidencia existente       | Qué resultados las apoyan o contradicen.                             |
| Novedad                   | Qué elementos parecen diferenciadores y cuáles siguen sin verificar. |
| Experimento decisivo      | Qué prueba podría refutar la hipótesis.                              |
| Viabilidad                | Datos, hardware, tiempo y competencias necesarias.                   |
| Próximo paso              | Un experimento exploratorio concreto.                                |

La sesión puede terminar con un resultado legítimo como «todavía no tenemos una contribución suficientemente novedosa».

Eso también representa progreso científico.

**Esta modalidad no es principalmente enseñanza. Es investigación asistida donde la iniciativa intelectual permanece en el investigador.**

---

# Caso 2. Un estudiante de biología quiere hacer molecular docking, pero no sabe por dónde empezar

Aquí tenemos una situación diferente.

El estudiante tiene un objetivo técnico relativamente concreto, pero no domina los conocimientos necesarios.

Aporia debe ayudarlo a construir esos conocimientos mientras desarrolla un proyecto práctico.

### Etapa 1. Comprender qué quiere conseguir

El usuario escribe:

> Quiero hacer molecular docking, pero no sé nada.

Una IA tradicional probablemente comenzaría explicando proteínas, ligandos, afinidad y software de docking.

Aporia debería averiguar primero qué entiende el estudiante y qué desea hacer.

Podría comenzar con una pregunta sencilla:

> Imagina que tienes una proteína y una molécula pequeña. ¿Qué crees que significa que ambas puedan unirse?

El usuario responde:

«Que la molécula encaja en algún lugar de la proteína».

No hace falta corregir inmediatamente esa intuición. Podemos utilizarla como punto de partida.

### Etapa 2. Convertir la intuición en una experiencia visual

Aparece una proteína tridimensional con una cavidad y una molécula pequeña.

El usuario puede mover y rotar la molécula.

Aporia pregunta:

> Si consigues introducir la molécula en esta cavidad, ¿eso significa necesariamente que se unirá de manera estable?

El usuario puede descubrir que una interpretación puramente geométrica es insuficiente.

En ese momento, la plataforma introduce gradualmente conceptos como interacciones moleculares, conformación, solvatación y energía.

Pero no mediante una lección enorme.

Cada concepto aparece porque resuelve una dificultad que el usuario acaba de encontrar.

### Etapa 3. Descubrir qué es realmente docking

Una vez que el estudiante comprende la idea de un sitio de unión, Aporia presenta varias orientaciones posibles del mismo ligando.

Pregunta:

> Si tienes diez posiciones posibles, ¿qué necesitarías para decidir cuáles vale la pena investigar?

Esto permite introducir dos problemas fundamentales: explorar posibles poses y evaluar sus interacciones mediante aproximaciones computacionales.

El estudiante descubre por qué hacen falta métodos de búsqueda y funciones de puntuación.

También debe comprender una limitación esencial: **una puntuación favorable no demuestra afinidad experimental, actividad biológica ni eficacia terapéutica**.

### Etapa 4. Construir un experimento real

Ahora sí, Aporia ayuda a trabajar con una estructura experimental conocida.

Podría seleccionar, con el usuario, un complejo proteína-ligando del PDB adecuado para aprendizaje.

El sistema se encarga de recuperar los archivos y presentar su estructura, procedencia y calidad.

Después guía al estudiante para comprender la preparación de las moléculas, la elección del sitio y los supuestos del método.

Antes de ejecutar el docking podría preguntar:

> Ya conocemos una posición experimental del ligando. ¿Cómo podríamos utilizarla para comprobar si nuestro procedimiento recupera una geometría razonable?

Esto introduce el _redocking_ como una comprobación limitada del protocolo.

La validación estructural es especialmente importante: EMBL-EBI destaca que los modelos macromoleculares deben evaluarse mediante su calidad experimental, geometría e interpretación física antes de sacar conclusiones. [EMBL-EBI](https://www.ebi.ac.uk/training/online/courses/analysing-evaluating-macromolecular-models/global-quality-assessment/summary/?utm_source=chatgpt.com)

### Etapa 5. Interpretación de resultados

El estudiante ejecuta un ejemplo sencillo y obtiene varias poses candidatas.

En lugar de explicarle inmediatamente cuál es la mejor, Aporia muestra las diferencias y pregunta:

> Dos poses tienen puntuaciones similares, pero orientaciones muy distintas. ¿Qué evidencia adicional necesitarías antes de confiar en una de ellas?

Ahora estamos enseñando juicio científico.

El usuario puede investigar las interacciones, las limitaciones de la función de puntuación y la evidencia experimental.

### Resultado

Al finalizar, el estudiante debería tener un experimento básico reproducible y comprender qué representa cada entrada, qué se calculó, qué limitaciones existen y por qué no puede interpretar una predicción de docking como una prueba definitiva de unión.

**Aquí Aporia sí enseña conceptos desde cero, pero siempre conectados con un objetivo práctico.**

No le exigiría aprender toda la biología estructural antes de ejecutar su primer experimento.

También evitaría convertir el flujo en un asistente que automáticamente ejecuta docking y entrega un informe que el estudiante no comprende.

---

# Caso 3. Un estudiante de cine tiene una idea vaga para una película

Este es uno de los ejemplos más interesantes porque **no existe una respuesta correcta que Aporia deba conducir al usuario a descubrir**.

En matemáticas podemos comprobar una demostración.

En cine, la calidad de una historia no se reduce a verificar una solución.

Aquí el objetivo es desarrollar la creatividad, la capacidad narrativa y el criterio artístico del estudiante.

### Etapa 1. Explorar la intuición original

El usuario escribe:

> Quiero hacer una película sobre alguien que puede ver el futuro, pero no tengo una historia.

Una IA convencional probablemente generaría una sinopsis, personajes, tres actos y varios finales.

Aporia no debería hacer eso inmediatamente.

Podría preguntar:

> ¿Qué es lo que más te interesa de poder ver el futuro: conocer lo que va a suceder o descubrir que no puedes cambiarlo?

Supongamos que responde:

«Me gusta la idea de saber que algo terrible va a pasar y no poder evitarlo».

Acabamos de identificar un interés creativo: la impotencia frente a un acontecimiento conocido.

El sistema podría continuar:

> Imagina que el personaje puede evitarlo, pero hacerlo tendría un costo terrible para alguien a quien ama. ¿Qué cambiaría en tu historia?

No estamos seleccionando automáticamente la mejor trama.

Estamos permitiendo que el estudiante descubra qué clase de conflicto le interesa explorar.

### Etapa 2. Experimentación narrativa

Aparece un espacio visual con tres elementos:

**Personaje → Deseo → Obstáculo**

El usuario puede modificar las relaciones entre ellos.

Por ejemplo, podría crear tres versiones de la misma situación:

| Versión | Conflicto                                                                            |
| ------- | ------------------------------------------------------------------------------------ |
| A       | El protagonista conoce el futuro, pero nadie le cree.                                |
| B       | Todos le creen, pero evitar el desastre exige un sacrificio.                         |
| C       | Puede cambiar el futuro, pero cada intervención destruye algo importante de su vida. |

Estas alternativas no tienen que ser generadas exclusivamente por la IA. Pueden surgir de las hipótesis del estudiante.

Aporia puede ofrecer restricciones creativas:

> ¿Podrías contar la misma historia sin mostrar nunca una visión del futuro?

O:

> ¿Cómo contarías esta historia si el protagonista no pudiera hablar?

Estas restricciones obligan a encontrar recursos narrativos diferentes.

### Etapa 3. Un laboratorio visual de escenas

Aquí las herramientas multimodales resultarían especialmente útiles.

El estudiante describe una escena. Aporia genera un storyboard preliminar que puede modificar.

Después pregunta:

> Si eliminamos el diálogo, ¿cómo podría el espectador descubrir que el protagonista sabe algo que los demás desconocen?

El estudiante modifica encuadres, acciones y secuencia de planos.

La IA puede explicar convenciones cinematográficas cuando sea necesario, pero no debería reemplazar automáticamente las decisiones del director.

### Etapa 4. Evaluación creativa

No calificaría una escena como «85 % correcta».

Evaluaría aspectos concretos, siempre abiertos a discusión: si el conflicto resulta comprensible, si las acciones expresan las intenciones del personaje, si hay contradicciones internas o si la puesta en escena produce el efecto emocional buscado.

Podría preguntar:

> Dices que quieres generar ansiedad, pero en esta secuencia el espectador conoce la solución antes que el protagonista. ¿Crees que eso favorece el tipo de tensión que buscas?

Es una pregunta que puede desarrollar criterio cinematográfico.

### Resultado

El estudiante termina con una propuesta narrativa propia, escenas exploratorias, un storyboard y una explicación de sus decisiones.

**La IA no debería convertirse en el guionista principal. Debería funcionar como un compañero de exploración, un editor crítico y un entorno donde probar ideas.**

Este modo necesita una filosofía distinta de la enseñanza tradicional: no busca converger hacia una respuesta conocida, sino explorar posibilidades y desarrollar una intención artística coherente.

---

# Caso 4. Un estudiante de robótica necesita diseñar un actuador para lanzar objetos

Aquí Aporia necesita combinar aprendizaje, ingeniería, modelado físico y diseño experimental.

Tomemos un escenario seguro y concreto: un dispositivo educativo que debe lanzar suavemente pelotas de espuma hacia un recipiente, dentro de un laboratorio protegido.

### Etapa 1. Comprender el problema de ingeniería

El usuario escribe:

> Necesito construir un mecanismo que lance objetos, pero no sé diseñar actuadores.

Aporia debería empezar identificando restricciones.

Por ejemplo:

> ¿Qué características del objeto y del movimiento crees que deberíamos conocer antes de escoger un mecanismo?

Quizá el estudiante propone masa, distancia y dirección.

La plataforma registra esas variables y ayuda a identificar otras relevantes, como repetibilidad, alimentación, presupuesto y seguridad.

### Etapa 2. Descubrir los principios físicos

En lugar de explicar inmediatamente motores y mecanismos, aparece una simulación sencilla.

Una pelota de espuma puede moverse mediante diferentes perfiles de movimiento.

Aporia pregunta:

> Si dos dispositivos consiguen que la pelota llegue al mismo lugar, ¿necesariamente necesitarán el mismo tipo de movimiento o mecanismo?

El usuario puede explorar alternativas.

Después aparece una representación del movimiento y de las principales variables involucradas.

Si no comprende aceleración, energía o trayectoria, el sistema puede abrir pequeñas exploraciones sobre esos conceptos.

Pero si ya conoce mecánica, los omite.

### Etapa 3. Diseñar alternativas

El estudiante empieza a formular ideas.

Podría investigar distintas familias de actuadores y sus compromisos de precisión, complejidad, mantenimiento, costo y control.

Aporia construye una matriz comparativa, pero solicita que el estudiante justifique sus criterios.

> Para tu aplicación, ¿qué importa más: repetir consistentemente el mismo movimiento o poder modificarlo durante la operación?

La respuesta influye en los diseños que merece la pena estudiar.

### Etapa 4. Construir un modelo

El sistema presenta un entorno de simulación de baja energía.

El estudiante propone un diseño conceptual, observa sus resultados y compara las predicciones con mediciones de un prototipo seguro.

Aporia puede ayudar a realizar los cálculos y a detectar inconsistencias físicas.

Pero el usuario debe comprender qué representan las variables y por qué espera que una modificación produzca un efecto.

### Etapa 5. Aprender de las discrepancias

Supongamos que el prototipo no reproduce exactamente los resultados del modelo.

Aquí aparece una oportunidad de aprendizaje:

> Nuestro modelo predijo un comportamiento distinto del observado. ¿Qué efectos físicos dejamos fuera?

Tal vez el usuario propone fricción, deformación del material o variaciones en el mecanismo.

Ahora no solo ha construido algo. Está aprendiendo a **modelar, experimentar y revisar supuestos**.

### Resultado

Un diseño conceptual justificado, una simulación, un conjunto de mediciones y un registro de las decisiones tomadas.

La plataforma también debe poder establecer restricciones de seguridad: no debería optimizar automáticamente mecanismos de lanzamiento peligrosos ni permitir que la curiosidad pedagógica sustituya medidas de protección.

**Este modo sería particularmente interesante porque combina razonamiento físico con ingeniería práctica.**

---

# Caso 5. Un postdoctorado en transporte tiene una hipótesis sobre el comportamiento de una ciudad

Aquí sería un error utilizar el mismo proceso que con el estudiante de robótica.

Estamos hablando de una persona que probablemente ya domina su disciplina.

No necesita que Aporia le pregunte qué es una variable o qué significa una correlación.

Necesita un interlocutor científico que pueda identificar supuestos, investigar explicaciones alternativas y ayudar a diseñar experimentos rigurosos.

### Escenario

El investigador escribe:

> Creo que aumentar la frecuencia del transporte público en ciertas zonas puede reducir la dependencia del automóvil, pero sospecho que el efecto depende de la conectividad de cada barrio.

### Etapa 1. Precisar la hipótesis

Aporia podría preguntar:

> Cuando hablas de reducir la dependencia del automóvil, ¿te interesa medir viajes en automóvil, propiedad de vehículos, reparto modal o congestión?

Esta pregunta no es introductoria.

Es metodológica.

Obliga al investigador a identificar qué fenómeno quiere estudiar.

Supongamos que elige el número de viajes realizados en automóvil.

Aporia continúa:

> ¿Esperarías que el efecto fuera igual en barrios con diferentes niveles de acceso a otros medios de transporte?

El investigador plantea una hipótesis sobre heterogeneidad de efectos.

### Etapa 2. Construir un modelo causal

Aquí mostraría un **grafo causal interactivo**.

Por ejemplo:

```text
Conectividad del barrio
       │
       ├──────────────┐
       ▼              ▼
Frecuencia       Acceso a otros
de autobuses     medios de transporte
       │              │
       └──────┬───────┘
              ▼
     Uso del automóvil
```

Este es solo un esquema inicial, no un modelo causal validado.

El investigador puede añadir factores como ingresos, densidad poblacional, empleo, estacionamientos y cambios en la demanda.

Aporia podría preguntar:

> ¿Podría la frecuencia de los autobuses ser mayor precisamente en los barrios donde ya existe una demanda de transporte público diferente?

Estamos investigando la posibilidad de selección y confusión causal.

### Etapa 3. Investigar literatura y datos

Aporia sí debería buscar estudios anteriores.

Por ejemplo, existe una investigación de 2025 sobre el efecto del TransMiCable de Bogotá que utiliza datos de movilidad y un diseño de diferencias en diferencias para estudiar cambios en el comportamiento de los habitantes.

El trabajo constituye un precedente metodológico relevante, aunque no responde directamente a toda la hipótesis del investigador imaginario. [arXiv](https://arxiv.org/abs/2506.09311?utm_source=chatgpt.com)

La plataforma también debería localizar fuentes de datos: transporte, movilidad, infraestructura, indicadores socioeconómicos y series temporales disponibles.

Después presenta sus características y limitaciones.

### Etapa 4. Seleccionar una estrategia de identificación

En lugar de decir «utiliza diferencias en diferencias», Aporia podría mostrar varias posibilidades metodológicas y preguntar:

> ¿Qué observación nos permitiría estimar cómo habría cambiado el comportamiento de estos barrios si la frecuencia del servicio no hubiera aumentado?

El investigador está reflexionando sobre el contrafactual.

Después puede evaluar si existe un grupo de comparación creíble, si es posible aprovechar un cambio de política o si resulta más apropiado realizar una investigación observacional con conclusiones limitadas.

La IA puede ejecutar análisis estadísticos, producir gráficos de tendencias, estimar incertidumbre y realizar comprobaciones de robustez.

Pero no debería transformar una asociación observacional en un resultado causal sin justificar los supuestos necesarios.

### Etapa 5. Intentar refutar la hipótesis

Esta es la parte más importante para un postdoctorado.

Aporia debería adoptar temporalmente el papel de un investigador escéptico:

> Tu resultado parece compatible con una reducción en los viajes en automóvil. ¿Cómo distinguirías ese efecto de un cambio general en la actividad económica de los barrios?

El investigador propone pruebas.

La plataforma puede ejecutarlas, cuando dispone de los datos adecuados.

Después pregunta:

> ¿Qué resultado te haría abandonar tu explicación original?

Eso es investigación.

No es tutoría elemental.

### Resultado

Un modelo causal, antecedentes bibliográficos, datos seleccionados, un diseño experimental o cuasiexperimental, análisis de sensibilidad y una lista explícita de incertidumbres.

**El objetivo no es enseñarle transporte al investigador. Es ayudarlo a desarrollar y someter a prueba una teoría.**

---

# Caso 6. Un investigador de física quiere comprender un concepto de química

Este caso introduce otra capacidad importante: **transferencia entre disciplinas**.

Una persona puede ser experta en un área y principiante en otra.

Sería frustrante que el sistema ignorara sus conocimientos y comenzara desde cero.

### Escenario

Un investigador de física escribe:

> Entiendo mecánica estadística, pero no comprendo bien qué significa la energía libre de unión entre una proteína y un ligando.

### Etapa 1. Encontrar conocimientos transferibles

Aporia podría preguntar:

> Si dos estados tienen energías potenciales diferentes, ¿qué otros factores podrían influir en cuál es termodinámicamente más favorable?

El usuario, que conoce mecánica estadística, probablemente mencionará entropía y temperatura.

No necesitamos enseñarle esos conceptos.

Podemos conectarlos con el nuevo dominio.

### Etapa 2. Construir un puente conceptual

Aparecen dos estados:

**Proteína y ligando separados ↔ Complejo unido**

Aporia muestra una representación simplificada de sus contribuciones energéticas y entrópicas.

Después pregunta:

> Si una molécula forma interacciones energéticamente favorables con una proteína, ¿por qué eso no garantiza que su unión sea termodinámicamente favorable?

El usuario puede explorar la pérdida de libertad conformacional, las contribuciones del solvente y otros efectos.

Aquí aprende química utilizando herramientas intelectuales que ya domina.

### Etapa 3. Introducir un experimento visual

La plataforma presenta dos ligandos hipotéticos.

Uno tiene interacciones favorables, pero un costo entrópico importante al unirse.

Otro presenta un balance diferente.

El usuario modifica los parámetros de un modelo didáctico.

Aporia le pregunta:

> ¿En qué condiciones cambiaría cuál de los dos estados resulta más favorable?

Después conecta esta experiencia con la interpretación de cálculos de energía libre y con las limitaciones de los modelos de puntuación utilizados en docking.

### Etapa 4. Comprender un paper

Ahora puede abrir un artículo de química computacional.

En lugar de preguntar por cada concepto introductorio, Aporia identifica qué elementos ya puede comprender gracias a su formación en física.

Los nuevos conceptos se introducen únicamente cuando son necesarios.

Una pregunta avanzada podría ser:

> Este método utiliza una aproximación determinada del entorno molecular. ¿Qué fenómenos esperarías que quedaran mal representados?

El investigador no está memorizando terminología química.

Está aprendiendo a razonar en un dominio nuevo.

### Resultado

Un mapa de equivalencias y diferencias entre los conceptos físicos y químicos, más un conjunto de problemas que permiten comprobar si realmente puede utilizar esa transferencia.

**Esta capacidad me parece muy interesante para el futuro de Aporia: ayudar a investigadores a desarrollar intuición fuera de su especialidad sin tratarlos como principiantes absolutos.**

---

# Caso 7. Un abogado no sabe cuál es la mejor forma de cerrar un caso

Este caso es distinto de todos los anteriores porque introduce decisiones jurídicas reales, obligaciones profesionales y posibles consecuencias graves.

Aporia no debería tratarlo como un rompecabezas con una solución oculta.

### Escenario

Un abogado escribe:

> Tengo un litigio contractual y no sé si conviene negociar un acuerdo o continuar con el proceso.

### Etapa 1. Entender el contexto jurídico

Lo primero sería identificar la jurisdicción, la etapa del procedimiento y los objetivos del cliente.

También habría que establecer qué información puede tratarse de forma segura y confidencial.

La plataforma no debe asumir que un contrato o expediente puede enviarse sin restricciones a servicios externos de IA.

Como referencia, la American Bar Association ha señalado que el uso de IA por abogados exige atención a confidencialidad, competencia profesional y revisión de resultados. Las obligaciones concretas dependen de la jurisdicción aplicable. [American Bar Association](https://www.americanbar.org/news/abanews/aba-news-archives/2024/07/aba-issues-first-ethics-guidance-ai-tools/?utm_source=chatgpt.com)

### Etapa 2. Construir un mapa del caso

Aporia puede organizar documentos y evidencias autorizadas.

La interfaz tendría una matriz:

| Cuestión                     | Evidencia favorable        | Evidencia contraria                    | Incertidumbre               |
| ---------------------------- | -------------------------- | -------------------------------------- | --------------------------- |
| Existencia de una obligación | Documentos contractuales   | Posibles controversias interpretativas | Vigencia y alcance          |
| Incumplimiento               | Comunicaciones y registros | Posibles justificaciones               | Qué hechos pueden probarse  |
| Daño                         | Documentación económica    | Objeciones a la cuantificación         | Relación causal             |
| Alternativas de cierre       | Propuestas y antecedentes  | Riesgos procesales                     | Costos, tiempos y objetivos |

Las normas, decisiones judiciales y plazos deben recuperarse de fuentes jurídicas verificables y vigentes.

No permitiría que el modelo invente jurisprudencia ni que presente una referencia no verificada como autoridad.

### Etapa 3. Identificar el razonamiento del abogado

Aporia podría preguntar:

> ¿Cuál es el elemento de tu posición que consideras más difícil de demostrar?

Supongamos que responde:

«El incumplimiento es bastante claro, pero no estoy seguro de poder demostrar todos los daños reclamados».

Ahora la plataforma conoce la principal incertidumbre.

En lugar de recomendar inmediatamente un acuerdo, puede ayudarlo a explorar cómo esa incertidumbre afecta las alternativas.

### Etapa 4. Debate adversarial

Este sería el mecanismo más interesante.

Aporia adopta diferentes perspectivas para someter a prueba el razonamiento, sin fingir que conoce cómo fallará un tribunal.

Por ejemplo, podría plantear:

> Imagina que representas a la contraparte. ¿Qué cuestionarías primero de tu cálculo de daños?

El abogado responde.

Aporia contrasta su explicación con la evidencia disponible y con las normas aplicables.

Después puede introducir nuevos escenarios:

> Si el tribunal acepta la existencia del incumplimiento, pero rechaza parte de los daños, ¿cómo cambiaría tu evaluación de un acuerdo?

Esto permite investigar escenarios sin asumir que uno es necesariamente el correcto.

### Etapa 5. Tomar una decisión informada

Aporia puede construir una matriz comparativa entre negociar, continuar el litigio y explorar otras vías procesales disponibles.

Debe reflejar plazos, costos, consecuencias jurídicas, objetivos del cliente y riesgos.

La decisión final corresponde al profesional y a su cliente, no al sistema.

No sería adecuado que una IA calcule una probabilidad arbitraria de ganar y la utilice como fundamento de una recomendación definitiva.

### Resultado

Un análisis estructurado y verificable de alternativas, fortalezas, debilidades, requisitos probatorios y cuestiones pendientes de revisión profesional.

**Aquí Aporia no enseña derecho principalmente. Ayuda a mejorar la calidad de una deliberación profesional.**

---

# Caso 8. Un especialista en marketing no entiende por qué sus ventas no mejoraron

Este caso tiene un potencial comercial enorme.

Muchos problemas empresariales no requieren una respuesta generada por IA. Requieren descubrir qué está ocurriendo y distinguir entre explicaciones plausibles.

### Escenario

El usuario escribe:

> Optimicé mis campañas durante el último mes. Mejoró el CTR, bajó el CPC, pero las ventas siguen iguales. No entiendo qué pasa.

Una IA convencional podría generar recomendaciones genéricas sobre segmentación, creatividades y conversiones.

Aporia debería investigar.

### Etapa 1. Identificar qué significa «mejorar»

La primera pregunta podría ser:

> Cuando dices que tus campañas mejoraron, ¿qué indicador utilizaste para determinarlo?

El usuario responde:

«El CTR aumentó y el costo por clic bajó».

Aporia pregunta:

> ¿Crees que recibir clics más baratos necesariamente significa que estamos atrayendo compradores con mayor intención de compra?

Acabamos de cuestionar un supuesto.

### Etapa 2. Investigar los datos

Aquí la IA sí debería realizar trabajo instrumental.

Con autorización, puede recuperar información de campañas, analítica web, pedidos, inventario y ventas.

Construye una visualización del embudo:

**Impresiones → Clics → Visitas → Carritos → Checkout → Compras**

Permite comparar periodos, segmentos y canales.

Supongamos que, en los datos de ejemplo, encontramos lo siguiente:

| Indicador                 |    Antes |  Después |
| ------------------------- | -------: | -------: |
| CTR                       |    2,0 % |    3,0 % |
| CPC                       | USD 0,50 | USD 0,40 |
| Conversión web            |    3,0 % |    2,0 % |
| Valor promedio por pedido |   USD 50 |   USD 50 |

_Estos valores son ficticios y sirven únicamente para ilustrar la interacción._

No podemos concluir automáticamente que la nueva segmentación atrajo usuarios de menor calidad.

También podría haber cambiado la experiencia del sitio, el inventario, los precios, la medición o el comportamiento de la demanda.

### Etapa 3. Formular hipótesis

Aporia pregunta:

> ¿Qué explicaciones podrían producir simultáneamente más clics y una menor tasa de conversión?

El usuario propone algunas hipótesis.

Quizá menciona tráfico menos cualificado.

Aporia puede ayudarlo a compararla con otras explicaciones.

Después pregunta:

> Si el problema fuera la calidad del tráfico, ¿qué diferencia esperarías observar entre los segmentos nuevos y los anteriores?

Ahora estamos convirtiendo una explicación vaga en una predicción comprobable.

### Etapa 4. Diseñar un experimento

El sistema muestra varias posibilidades:

Comparar segmentos, revisar cambios en el checkout, auditar eventos de conversión o realizar un experimento controlado si existe suficiente tráfico.

También debe distinguir atribución de causalidad.

Google explica que las pruebas de incrementalidad buscan medir conversiones adicionales causadas por la publicidad mediante comparaciones controladas, en lugar de atribuir todos los resultados observados a los anuncios. [Google Help](https://support.google.com/google-ads/answer/12003020?hl=en&utm_source=chatgpt.com)

Aporia podría preguntar:

> Si las ventas observadas se mantienen, ¿cómo comprobarías si la campaña generó ventas adicionales que no habrían ocurrido de otra manera?

Es una pregunta conceptualmente poderosa.

### Etapa 5. Interpretar el resultado

Supongamos que, después de investigar, encontramos evidencia compatible con un problema en una etapa específica del embudo.

Aporia ayuda al usuario a formular una intervención y definir de antemano cómo evaluarla.

Cuando llegan nuevos datos, los compara con las predicciones.

Si los resultados contradicen la hipótesis inicial, invita a revisarla.

### Resultado

Un diagnóstico sustentado en datos, varias hipótesis priorizadas, evidencia a favor y en contra, experimentos propuestos y criterios para evaluar la siguiente decisión.

**Aquí el objetivo no es enseñar marketing desde cero. Es desarrollar pensamiento diagnóstico y causal para resolver un problema real.**

---

# 9. Lo que estos ocho casos nos enseñan sobre el diseño del producto

Después de recorrerlos, veo algo bastante claro.

**No deberíamos diseñar Aporia alrededor de materias académicas. Deberíamos diseñarlo alrededor de actividades intelectuales.**

Las actividades aparecen en múltiples disciplinas.

Por ejemplo, formular hipótesis es importante tanto para encontrar un tema publicable en NeurIPS como para investigar una caída de ventas.

Buscar contraejemplos puede ser útil para comprender una demostración matemática, cuestionar una teoría científica o evaluar una estrategia jurídica.

Y utilizar modelos ejecutables puede ayudar a aprender cálculo, diseñar un mecanismo o estudiar el transporte de una ciudad.

## Cinco modos principales

En lugar de crear ocho productos diferentes, desarrollaría cinco modos intelectuales.

| Modo            | Pregunta fundamental                                                 | Casos                                         |
| --------------- | -------------------------------------------------------------------- | --------------------------------------------- |
| **Learn**       | ¿Cómo puedo comprender y utilizar una idea?                          | Biología, docking, física y química.          |
| **Discover**    | ¿Qué puedo investigar que todavía no está suficientemente explicado? | NeurIPS, investigación en transporte.         |
| **Create**      | ¿Cómo puedo desarrollar una idea original y coherente?               | Cine, diseño creativo.                        |
| **Build**       | ¿Cómo convierto una intención en algo que funciona?                  | Robótica, ingeniería, programación.           |
| **Investigate** | ¿Por qué sucede esto y qué deberíamos hacer?                         | Marketing, litigios, problemas profesionales. |

No los convertiría en compartimentos cerrados.

Un mismo proyecto puede cambiar de modo durante su desarrollo.

Por ejemplo, el estudiante de biología comienza en **Learn**, pasa a **Build** cuando ejecuta docking y puede terminar en **Discover** si identifica una pregunta científica interesante.

El investigador que busca una idea para NeurIPS utiliza **Discover**, pero quizá necesita volver temporalmente a **Learn** para comprender un método matemático.

El estudiante de cine utiliza **Create**, pero puede pasar a **Investigate** si quiere estudiar por qué una escena no transmite la emoción que esperaba.

### Lo importante: el usuario no debería tener que escoger siempre el modo

Aporia debería inferir inicialmente qué tipo de actividad está realizando el usuario y permitir cambiarla.

El usuario simplemente escribe:

«Quiero entender este artículo».

O:

«No sé por qué mi experimento falla».

O:

«Tengo una idea de película, pero no sé cómo desarrollarla».

El sistema identifica el tipo de problema y prepara el espacio de trabajo correspondiente.

---

# 10. La arquitectura fundamental: no un Knowledge Graph, sino un Discovery Graph

Esta es probablemente la modificación más importante que haría a nuestra arquitectura anterior.

Un **Knowledge Graph** tradicional puede representar conceptos y relaciones.

Pero aquí necesitamos representar mucho más que conocimientos.

Necesitamos guardar lo que el usuario cree, lo que ha observado, lo que ha demostrado y las decisiones que ha tomado.

Lo llamaría provisionalmente **Discovery Graph**.

### Tipos de nodos

| Nodo           | Qué representa                                     |
| -------------- | -------------------------------------------------- |
| Concept        | Una idea o conocimiento.                           |
| Question       | Una pregunta que estamos investigando.             |
| Hypothesis     | Una explicación o propuesta todavía no confirmada. |
| Evidence       | Un dato, documento, observación o resultado.       |
| Assumption     | Una condición que aceptamos provisionalmente.      |
| Experiment     | Una prueba diseñada para investigar algo.          |
| Counterexample | Un caso que contradice una afirmación.             |
| Decision       | Una elección realizada por el usuario.             |
| Artifact       | Un modelo, diagrama, programa, escena o documento. |

Las relaciones entre estos nodos permiten construir una representación del proceso intelectual.

Por ejemplo:

`Pregunta → Hipótesis → Predicción → Experimento → Evidencia → Revisión`

Cada elemento debe conservar su procedencia y estado.

Una afirmación extraída de un paper no es equivalente a una hipótesis propuesta por la IA.

Una predicción no es equivalente a una medición.

Y una conclusión provisional no debería presentarse como un hecho establecido.

### Lo que hace especial al Discovery Graph

La plataforma podría recuperar una conversación meses después y no limitarse a recordar qué temas discutieron.

Podría saber:

- Qué hipótesis intentó explorar el usuario.
- Qué evidencia encontró.
- Qué supuestos quedaron sin comprobar.
- Qué experimentos realizó.
- Qué contradicciones identificó.
- Por qué abandonó o aceptó determinada explicación.

Esto permitiría continuar investigaciones complejas sin reconstruir el contexto desde cero.

También permitiría visualizar cómo evoluciona una idea.

En el caso de NeurIPS, el grafo contiene literatura, preguntas y experimentos.

En cine, contiene decisiones narrativas, conflictos y alternativas exploradas.

En marketing, contiene variables, observaciones e hipótesis causales.

En derecho, contiene afirmaciones, fundamentos normativos y evidencia.

**El motor intelectual es compartido; los tipos de evidencia, los métodos de validación y las interfaces cambian según el dominio.**

---

# 11. Cómo debería decidir la IA cuál es la siguiente pregunta

Aquí hay una dificultad técnica que no resolvería simplemente con un prompt.

El modelo debe elegir entre distintas acciones:

- Preguntar algo.
- Buscar información.
- Presentar un experimento.
- Generar una visualización.
- Ofrecer una explicación breve.
- Solicitar una justificación.
- Comprobar una hipótesis.
- Proponer un contraejemplo.
- Permitir que el usuario continúe sin intervención.

Pero ¿cómo decide?

Mi propuesta sería mantener explícitamente tres estados.

### Estado del usuario

Qué parece comprender, qué está intentando conseguir, qué hipótesis ha construido y dónde encuentra dificultades.

### Estado del problema

Qué información conocemos, qué permanece incierto, qué herramientas están disponibles y qué evidencia falta.

### Estado de la investigación

Qué hemos intentado, qué resultados obtuvimos, cuáles fueron las contradicciones y qué acciones podrían aportar información nueva.

El motor selecciona una intervención que intente producir **progreso intelectual útil**.

No necesariamente una respuesta.

Por ejemplo, si el usuario formula una hipótesis razonable pero sin evidencia, puede ser mejor ayudarlo a diseñar una prueba.

Si no conoce un concepto indispensable, puede ser mejor explicarlo.

Si tiene suficientes datos pero no puede interpretarlos, puede ser útil presentar un gráfico.

Si ya ha demostrado comprensión, debe permitirle avanzar.

Y si la persona tiene prisa o necesita información directa, no tiene sentido obligarla a participar en un ejercicio largo.

**La IA no debería maximizar el número de preguntas. Debería maximizar el valor intelectual de cada intervención.**

---

# 12. Una característica adicional: Intellectual Ownership

Añadiría una funcionalidad que no habíamos considerado.

El sistema debe distinguir las ideas desarrolladas por el usuario de las sugerencias realizadas por la IA.

No hablo de propiedad intelectual legal, sino de procedencia del razonamiento.

Por ejemplo, cuando se construye una hipótesis científica, el sistema podría indicar:

| Contribución                 | Procedencia                                |
| ---------------------------- | ------------------------------------------ |
| Pregunta inicial             | Usuario                                    |
| Antecedentes bibliográficos  | Fuentes verificadas recuperadas por Aporia |
| Primera hipótesis            | Usuario                                    |
| Contraejemplo                | Propuesto por Aporia                       |
| Modificación de la hipótesis | Usuario                                    |
| Experimento                  | Diseñado conjuntamente                     |
| Resultado                    | Herramienta de cálculo o datos observados  |
| Interpretación               | Usuario, posteriormente contrastada        |

Esto me parece especialmente valioso para investigadores y estudiantes.

Puedes utilizar IA intensivamente sin perder de vista qué razonamientos has desarrollado tú.

También permitiría estudiar algo muy interesante: **hasta qué punto una persona se vuelve más independiente intelectualmente con el uso continuado del sistema**.

Un buen resultado sería que, con el tiempo, el usuario necesitara menos ayuda para formular hipótesis, diseñar experimentos y detectar contradicciones.

No significa que deba dejar de utilizar herramientas.

Significa que mejora su capacidad para dirigirlas.

---

# 13. Cómo se vería la interfaz en estos casos

No tendría ocho interfaces completamente independientes.

Usaría una estructura compartida:

**Panel izquierdo: contexto y conocimiento.** Muestra conceptos, hipótesis, evidencia, fuentes y el progreso de la investigación.

**Panel central: espacio de trabajo.** Cambia según la actividad: un artículo con un mapa bibliográfico, un modelo molecular tridimensional, un storyboard, una simulación mecánica, un grafo causal, una matriz jurídica o un embudo de ventas.

**Panel derecho: acompañante intelectual.** Presenta intervenciones breves, preguntas, pistas y resultados de acciones solicitadas.

El panel central debe ser el protagonista.

El chat no debería ocupar la mayor parte de la experiencia.

| Caso           | Interfaz central                          |
| -------------- | ----------------------------------------- |
| NeurIPS        | Literature map + hipótesis + experimentos |
| Docking        | Visor molecular 3D + simulación           |
| Cine           | Storyboard + estructura narrativa         |
| Robótica       | Simulador + diseño conceptual             |
| Transporte     | Mapa urbano + grafo causal + datos        |
| Física/química | Modelo científico interactivo             |
| Derecho        | Mapa de evidencia + alternativas          |
| Marketing      | Embudo de conversión + hipótesis          |

La identidad visual puede ser coherente, pero la interacción debe responder a la naturaleza de cada actividad.

No utilizaría ilustraciones 3D complejas cuando un gráfico estadístico, una tabla o un texto jurídico bien estructurado sean herramientas mejores.

El enfoque de Anatomy es valioso para crear explicaciones visuales, pero no deberíamos convertirlo en una restricción sobre toda la plataforma.

---

# 14. La pregunta difícil: ¿qué hacemos cuando el usuario realmente no sabe nada?

Es importante porque tu proyecto pretende servir tanto a principiantes como a expertos.

Creo que la solución es evitar los diagnósticos largos y utilizar **evaluación progresiva**.

Cuando alguien comienza una sesión, Aporia hace una pregunta inicial que permita observar su razonamiento.

Después adapta la dificultad.

Si demuestra comprensión, avanza.

Si no comprende los conocimientos necesarios, introduce un problema más elemental.

Pero el retroceso debe ser significativo.

Por ejemplo, si alguien quiere aprender docking y no entiende qué es una proteína, Aporia puede comenzar por su estructura y función.

Eso no significa que tenga que aprender toda la biología molecular.

Debe comprender lo necesario para avanzar con criterio.

Igualmente, si un físico comprende mecánica estadística pero desconoce un término químico, basta con conectar el nuevo concepto con sus conocimientos existentes.

Y si un investigador experto está desarrollando una hipótesis, el sistema no necesita evaluar nuevamente sus fundamentos académicos.

**El nivel del usuario es específico del concepto y de la tarea, no una etiqueta global como principiante, intermedio o experto.**

---

# 15. ¿Qué de todo esto construiría para el hackathon?

La visión es grande. Construir las ocho experiencias con calidad sería poco realista para una competición de diez días.

Pero podemos demostrar la arquitectura compartida con tres casos.

Elegiría:

| Demo                                        | Qué demuestra                                                              |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| **Redescubrir integrales**                  | Aprendizaje mediante hipótesis, experimentos visuales y comprensión.       |
| **Encontrar una pregunta de investigación** | Revisión de literatura, análisis de evidencia, hipótesis y falsación.      |
| **Investigar una caída de conversiones**    | Diagnóstico causal, manipulación de datos y decisiones bajo incertidumbre. |

Esta combinación demuestra tres actividades intelectuales diferentes.

La primera tiene una solución matemática conocida.

La segunda explora conocimiento potencialmente nuevo.

La tercera intenta comprender un problema real mediante datos.

Además, son visualmente distintas: gráficos matemáticos, mapas de literatura y paneles de análisis.

Si la misma arquitectura es capaz de mantener el razonamiento del usuario en las tres, habremos demostrado algo más interesante que un tutor para una materia específica.

No necesitaríamos implementar docking, cine, robótica y derecho antes de tener ese núcleo funcionando.

---

## 16. Mi conclusión: Aporia no debería ser principalmente una plataforma educativa

Al comienzo de la conversación planteaste una IA inspirada en los círculos matemáticos rusos y en la mayéutica socrática.

Después de considerar estos ocho escenarios, cambiaría ligeramente su definición.

La describiría como:

### **Aporia — An AI that helps humans discover, understand, and create knowledge.**

La diferencia entre Aporia y un asistente convencional no sería que uno contesta y el otro pregunta.

Sería esta:

| Asistente convencional                         | Aporia                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| Optimiza la obtención de un resultado.         | Optimiza el desarrollo de la comprensión y el criterio del usuario.  |
| Organiza información para producir respuestas. | Organiza información para construir y poner a prueba ideas.          |
| Puede resolver el problema por ti.             | Te ayuda a participar intelectualmente en su resolución.             |
| Genera explicaciones.                          | Construye experiencias para investigar esas explicaciones.           |
| Evalúa principalmente resultados.              | Evalúa también razonamiento, evidencia y capacidad de transferencia. |

Y esto nos lleva a la pregunta más importante de todo el diseño:

**¿Cómo podemos saber que Aporia está ayudando a una persona a pensar mejor, y no simplemente haciendo que una tarea sencilla parezca más difícil?**

Para mí, esa pregunta debería orientar el desarrollo del sistema.

Porque la meta no es obligar a todos a convertirse en filósofos cuando quieren resolver un problema práctico.

Es lograr que un estudiante, científico, artista o profesional termine una investigación con algo que antes no tenía: **una comprensión más profunda, una idea mejor fundamentada o una capacidad nueva para descubrir cosas por sí mismo**.

Si construimos eso correctamente, Aporia puede ser útil tanto para alguien que está descubriendo las integrales como para un investigador que está intentando formular una teoría que todavía no existe.
