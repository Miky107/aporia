# Aporia Studio: de comprender el mundo a construir algo nuevo

Creo que acabamos de encontrar una de las piezas que faltaban en Aporia.

Hasta ahora habíamos diseñado un sistema para **aprender, comprender, cuestionar y descubrir**. Pero hay una transición igualmente importante:

**¿Qué ocurre cuando la persona ya comprende un tema y quiere utilizar ese conocimiento para crear algo que antes no existía?**

Un estudiante que comprende las ecuaciones diferenciales debería poder utilizarlas para diseñar y analizar un sistema físico.

Alguien que ha estudiado el Golden Gate durante meses debería poder enfrentarse a un problema auténtico de diseño de puentes.

Un investigador que ha encontrado una pregunta prometedora debería poder construir un programa experimental, generar evidencia, defender sus conclusiones y eventualmente publicarlas.

No quiero que Aporia produzca simplemente personas capaces de explicar cosas. Quiero que las ayude a desarrollar la capacidad de **hacer cosas difíciles de manera independiente y justificar por qué funcionan**.

Eso requiere un cambio fundamental en el producto.

## 1. Aporia tendría dos capacidades complementarias

| Aporia Discover       | Aporia Studio                       |
| --------------------- | ----------------------------------- |
| Comprender conceptos  | Aplicar conocimientos               |
| Reconstruir ideas     | Diseñar soluciones originales       |
| Explorar hipótesis    | Convertir hipótesis en experimentos |
| Resolver ejercicios   | Trabajar en proyectos abiertos      |
| Desarrollar intuición | Tomar decisiones bajo restricciones |
| Demostrar comprensión | Producir y defender resultados      |

La distinción no es absoluta. Puedes descubrir cosas mientras construyes un proyecto, y necesitar aprender conceptos adicionales durante una investigación.

De hecho, **ambos entornos deberían compartir el mismo modelo de conocimiento del usuario**.

La diferencia está en cuál es el objetivo principal.

En Discover, el resultado fundamental es una capacidad intelectual adquirida.

En Studio, el resultado fundamental es un artefacto, diseño, experimento, argumento o contribución que puede evaluarse independientemente de la conversación con la IA.

### Una transición más interesante que terminar un curso

No diseñaría el recorrido así:

`Estudiar todo → Aprobar examen → Comenzar proyecto`

Lo haría así:

**Explorar → Practicar → Construir → Evaluar → Profundizar → Reconstruir → Producir**

Es un proceso iterativo.

El estudiante puede comenzar un proyecto cuando todavía está aprendiendo, y el proyecto puede convertirse en el motivo para aprender conocimientos adicionales.

Este enfoque tiene conexiones con dos tradiciones educativas importantes.

La primera es el _cognitive apprenticeship_, desarrollado por Collins, Brown y Newman. Propone hacer visibles las estrategias de los expertos, acompañar al estudiante mientras practica y reducir progresivamente la ayuda conforme desarrolla autonomía. ([Collins, Brown y Newman, 1989](https://web.eecs.umich.edu/~mjguz/csl/home.cc.gatech.edu/allison/uploads/4/collins1989.pdf))

La segunda es **CDIO: Conceive, Design, Implement, Operate**, un enfoque de educación en ingeniería que conecta aprendizaje con el ciclo completo de proyectos técnicos. Una revisión académica de 2024 destaca la importancia de evaluar las competencias desarrolladas a lo largo del proceso, no únicamente el resultado terminado. ([Education Sciences, 2024](https://doi.org/10.3390/educsci14101107))

Aporia podría aplicar estos principios de manera adaptativa y extenderlos fuera de la ingeniería.

---

# 2. Caso A: estudiaste el Golden Gate durante meses. Ahora debes diseñar tu propio puente.

Este ejemplo es especialmente interesante porque hay una diferencia enorme entre comprender cómo se diseñó una estructura histórica y ser capaz de tomar decisiones de ingeniería ante un problema nuevo.

Imagina que una persona ha utilizado Aporia durante tres meses.

Ha investigado la historia del Golden Gate, los principios de los puentes colgantes, sus cargas, los materiales, las cimentaciones y los procedimientos de construcción.

También ha resuelto ejercicios matemáticos y experimentado con modelos estructurales interactivos.

¿Qué hacemos ahora?

## Etapa 1. Aporia propone un desafío de ingeniería auténtico

La plataforma podría mostrar:

### Tu siguiente desafío: diseña un puente

> Has estudiado cómo los ingenieros abordaron el diseño del Golden Gate.
>
> Ahora tienes que proponer una solución para un cruce diferente.
>
> No existe una única respuesta correcta. Tendrás que comparar alternativas, justificar decisiones y comprobar que tu modelo satisface las restricciones del proyecto.

Aparece un terreno tridimensional.

Tenemos un río, dos orillas, condiciones geológicas simplificadas y restricciones de navegación.

El usuario puede explorar la topografía.

Hay información sobre el terreno, la demanda prevista y las condiciones ambientales.

**Aporia no propone inmediatamente construir un puente colgante.**

El estudiante debe decidir qué información necesita y qué alternativas merece la pena investigar.

### ¿Por qué es importante?

Porque alguien podría haber memorizado perfectamente los componentes del Golden Gate y asumir que construir otro puente colgante siempre es la mejor solución.

El nuevo problema debe obligarlo a transferir sus conocimientos, no a reproducir una solución familiar.

---

## Etapa 2. El usuario define el problema

Aporia pregunta:

> Antes de escoger una estructura, ¿qué características del cruce determinarían cuáles alternativas son viables?

El usuario propone factores.

Quizá identifica longitud, cargas y disponibilidad de cimentaciones.

Aporia le permite consultar datos del escenario.

Después puede preguntar:

> Si la cimentación en una orilla resulta especialmente costosa, ¿cómo influiría eso en tu evaluación de alternativas?

Ahora el estudiante debe considerar algo más que resistencia estructural.

Empieza a comprender el puente como un sistema donde interactúan ingeniería, materiales, construcción, presupuesto y entorno.

### El proyecto conserva decisiones reales

Cada decisión se registra en un _Design Log_:

| Decisión                               | Justificación                               | Evidencia necesaria          |
| -------------------------------------- | ------------------------------------------- | ---------------------------- |
| Estudiar tres tipologías estructurales | Comparar viabilidad para el cruce propuesto | Modelos preliminares         |
| Descartar una alternativa              | Restricción geotécnica o constructiva       | Datos del terreno y análisis |
| Seleccionar una configuración          | Balance entre distintos criterios           | Comparación documentada      |

El estudiante puede cambiar sus decisiones posteriormente.

Pero debe comprender por qué las cambió.

---

## Etapa 3. El sistema permite descubrir lo que los ingenieros históricos tuvieron que resolver

Aquí podemos hacer algo extraordinariamente interesante.

La propia historia del Golden Gate ofrece un ejemplo de diseño iterativo.

El proyecto original de Joseph Strauss utilizaba una configuración híbrida de voladizos y suspensión. Posteriormente se adoptó el diseño totalmente suspendido, influido por las propuestas de Leon Moisseiff y el trabajo de otros ingenieros, incluido Charles Ellis.

Además, el equipo verificó aspectos del diseño mediante pruebas físicas, incluyendo un modelo a escala 1:56 de una torre. Todo esto está documentado por el organismo responsable del puente. ([Golden Gate Bridge, Engineering the Design](https://www.goldengate.org/exhibits/engineering-the-design/))

Aporia podría utilizar esa historia para plantear:

> Los ingenieros originales cambiaron una decisión importante durante el desarrollo del proyecto.
>
> ¿Qué tipo de evidencia te haría abandonar tu diseño inicial?

El estudiante no está aprendiendo únicamente qué construyeron.

Está aprendiendo **cómo se revisan decisiones de ingeniería cuando aparecen nuevas evidencias**.

---

## Etapa 4. Entramos en un laboratorio de diseño

El usuario selecciona una alternativa conceptual.

Aparece un entorno interactivo donde puede definir una geometría preliminar, asignar propiedades de materiales y estudiar el comportamiento de un modelo estructural simplificado.

Puede modificar variables y observar cómo afectan los resultados.

Pero aquí es fundamental separar tres cosas:

- **Lo que el usuario supone.**
- **Lo que predice el modelo.**
- **Lo que ha sido comprobado independientemente.**

No permitiría que Aporia presente una simulación como prueba suficiente de que un puente real es seguro.

Los modelos simplificados sirven para aprender y comparar hipótesis; la ingeniería real exige normas aplicables, análisis especializados, información geotécnica adecuada y revisión profesional.

### Una interacción posible

El estudiante aumenta la rigidez de un componente.

La simulación muestra un cambio en el comportamiento.

Aporia pregunta:

> ¿Esperabas que este cambio modificara también la distribución de esfuerzos en otras partes de la estructura?

El estudiante explica su predicción.

Después puede activar una visualización de esfuerzos o deformaciones.

Si el resultado contradice su intuición, el sistema lo invita a revisar el modelo.

La IA no está diseñando el puente por él.

Está proporcionando herramientas para que el estudiante **diseñe, experimente y comprenda las consecuencias de sus decisiones**.

---

## Etapa 5. Un proyecto necesita verificaciones, no solamente simulaciones bonitas

Esta etapa es esencial para diferenciar Aporia de un generador de modelos visuales.

El usuario debe demostrar que su diseño tiene fundamentos.

Por ejemplo, Aporia puede solicitar:

**Verificación analítica:** comprobar manualmente una parte del comportamiento previsto por el simulador.

**Análisis de sensibilidad:** estudiar qué sucede cuando cambian parámetros importantes.

**Comparación de alternativas:** demostrar por qué la configuración escogida resulta preferible bajo determinados criterios.

**Análisis de limitaciones:** identificar qué fenómenos no representa el modelo simplificado.

**Validación experimental:** cuando sea viable, construir una maqueta segura a pequeña escala y comparar mediciones con predicciones.

La plataforma debe permitir registrar experimentos fallidos.

Un diseño que funciona únicamente bajo condiciones ideales no debería recibir una evaluación excelente por tener una presentación atractiva.

---

## Etapa 6. Aporia organiza una revisión de diseño

Esta sería una de mis funcionalidades favoritas.

Cuando el estudiante considera que su propuesta está suficientemente desarrollada, puede seleccionar:

### Defend your design

Aporia simula una revisión interdisciplinaria.

El usuario presenta su propuesta y recibe preguntas desde distintas perspectivas.

**Ingeniería estructural:**

> ¿Qué supuestos del modelo tienen mayor influencia sobre tus conclusiones?

**Geotecnia:**

> ¿Qué evidencia necesitarías para justificar la solución de cimentación?

**Construcción:**

> ¿Has considerado cómo se sostendría la estructura durante las distintas etapas de montaje?

**Economía:**

> ¿Qué ocurre si cambia significativamente el precio de un material crítico?

**Revisión técnica:**

> Tu comparación favorece esta alternativa, pero ¿cuál es la principal debilidad de tu conclusión?

No todos los evaluadores necesitan estar presentes en cada sesión. El sistema selecciona revisiones relevantes para las decisiones efectivamente tomadas.

Y las críticas no deberían ser ocurrencias inventadas para dificultar el ejercicio.

Aporia tendría que vincular cada objeción con una restricción del proyecto, una propiedad del modelo o una práctica técnica identificable.

### Lo más importante: permitir defender una buena decisión

Imagina que Aporia cuestiona un supuesto, pero el estudiante presenta evidencia que lo justifica.

El sistema debe reconocer que la objeción quedó respondida.

No puede continuar cuestionando indefinidamente solo porque está configurado para ser socrático.

El objetivo es fortalecer el diseño, no ganar una discusión contra el usuario.

---

## Etapa 7. El usuario produce algo propio

Al finalizar, Aporia Studio podría generar un espacio de entrega con:

| Artefacto              | Qué contiene                                 |
| ---------------------- | -------------------------------------------- |
| **Design Brief**       | Problema, restricciones y criterios de éxito |
| **Alternatives Study** | Comparación de soluciones consideradas       |
| **Design Model**       | Geometría y modelo computacional             |
| **Analysis Report**    | Resultados, supuestos y verificaciones       |
| **Decision Log**       | Justificación de decisiones y cambios        |
| **Validation Record**  | Pruebas realizadas y discrepancias           |
| **Design Review**      | Objeciones recibidas y respuestas            |
| **Final Presentation** | Defensa del proyecto                         |

No sería un conjunto de documentos que la IA escribió automáticamente.

Sería una representación organizada del trabajo que el usuario desarrolló, con asistencia proporcional a sus necesidades.

**El resultado podría ser un portafolio de ingeniería con modelos ejecutables, evidencia experimental y decisiones justificadas.**

No una certificación de competencia para diseñar puentes reales.

### La última prueba: ¿puedes hacerlo de nuevo?

Antes de considerar dominada la competencia, Aporia podría presentar otro problema con restricciones distintas.

Esta vez ofrece menos orientación.

El usuario debe identificar los criterios relevantes, seleccionar sus métodos y justificar su estrategia inicial de manera independiente.

Ese es el salto que queremos medir: no solamente producir un buen proyecto con mucha ayuda, sino desarrollar la capacidad de abordar nuevos proyectos con mayor autonomía.

---

# 3. Caso B: un investigador ya tiene una hipótesis. Ahora quiere convertirla en un paper defendible.

Este caso requiere un funcionamiento distinto.

Un estudiante que diseña su primer puente puede beneficiarse de ejercicios, simulaciones y preguntas sobre fundamentos.

Un investigador experimentado no necesita que Aporia lo trate permanentemente como estudiante.

Necesita algo más parecido a un **laboratorio de investigación con un colaborador crítico, herramientas de experimentación y un registro riguroso de evidencia**.

Imaginemos que un investigador de MLSys propone:

> Creo que las políticas actuales de planificación de inferencia pueden mostrar resultados favorables bajo cargas estables, pero perder rendimiento o equidad cuando cambia la distribución de solicitudes.

Esta es una hipótesis plausible para explorar, no una contribución novedosa ya demostrada.

El investigador ya comprende el problema. Quiere investigarlo.

## Etapa 1. Convertir la intuición en afirmaciones comprobables

Aporia podría responder:

> Tu hipótesis relaciona la variabilidad de las solicitudes con el comportamiento del planificador.
>
> ¿Qué propiedad crees que se deteriora primero cuando cambia la carga: latencia, throughput, utilización de recursos o equidad entre solicitudes?

El usuario responde:

«Me interesa la latencia de cola y la equidad».

Ahora el sistema puede ayudarlo a formular una pregunta más precisa.

Pero antes de diseñar experimentos, necesita establecer qué significa exactamente cada concepto.

Por ejemplo:

**¿Cómo mediremos equidad?**

No basta con afirmar que una política es menos equitativa. Necesitamos una definición operacional y una métrica apropiada.

Después aparece una pregunta fundamental:

> ¿Qué observación te haría concluir que tu hipótesis es incorrecta?

Si el usuario no puede responderla, todavía no tiene un diseño experimental suficientemente claro.

Aporia no debería compensar esa dificultad generando inmediatamente diez experimentos.

Debería ayudarlo a formular una predicción contrastable.

## Etapa 2. Revisar la literatura en función de la hipótesis

En este punto, Aporia puede trabajar de forma más autónoma.

Busca investigaciones relacionadas, identifica métodos de evaluación, recupera benchmarks y construye una tabla de antecedentes.

Pero hay una diferencia respecto a la revisión de literatura realizada al principio del proyecto.

**Ahora la búsqueda está orientada a intentar refutar la originalidad o los supuestos de una hipótesis concreta.**

El sistema podría presentar una pregunta:

> Encontré un trabajo que estudia una condición experimental cercana a la que propones.
>
> ¿En qué se diferencia exactamente tu hipótesis de la suya?

Si el artículo ya respondió la misma pregunta, el investigador debe replantear su contribución.

Si las condiciones son distintas, debe justificar por qué esa diferencia merece estudiarse.

También es posible que la revisión revele que la pregunta original está mal formulada.

Ese resultado debe considerarse progreso, no fracaso.

### Una característica interesante: Novelty Watch

Mientras el proyecto avanza, Aporia podría revisar periódicamente publicaciones nuevas relacionadas con la hipótesis.

Si aparece un trabajo relevante, lo incorpora como evidencia y señala qué afirmaciones del proyecto podrían verse afectadas.

Esto sería especialmente útil para investigaciones que duran meses.

No debe prometer una vigilancia bibliográfica exhaustiva. Debe mostrar qué fuentes y periodos está cubriendo.

---

## Etapa 3. Diseñar el programa experimental

Una vez que la hipótesis es clara, el investigador abre un espacio llamado:

### Experiment Design

La interfaz presenta el problema y permite definir sus elementos.

| Elemento                       | Ejemplo                                                             |
| ------------------------------ | ------------------------------------------------------------------- |
| Hipótesis                      | Una política pierde determinadas propiedades bajo cambios de carga. |
| Variable independiente         | Características de las cargas de trabajo.                           |
| Variables dependientes         | Latencia, throughput y una métrica definida de equidad.             |
| Baselines                      | Políticas representativas de la literatura.                         |
| Controles                      | Hardware, presupuestos de recursos y condiciones de comparación.    |
| Experimentos                   | Cargas estables y variables bajo condiciones controladas.           |
| Posibles factores de confusión | Diferencias de implementación, configuración y consumo de recursos. |
| Criterio de refutación         | Resultados que contradigan la predicción principal.                 |

Aporia puede proponer elementos faltantes, pero el investigador debe poder revisar las decisiones que afectan la interpretación científica.

### Aquí aparece una pregunta mucho más valiosa que «¿quieres que ejecute el benchmark?»

> Si una política produce menor latencia utilizando más memoria, ¿considerarías que demuestra una mejora en planificación?

El investigador debe decidir qué comparación es justa.

Quizá necesita normalizar recursos.

Quizá el objetivo es estudiar una frontera entre rendimiento y memoria.

O quizá no es una comparación válida para su hipótesis original.

El sistema lo ayuda a construir un experimento que responda a su pregunta, no simplemente uno que produzca gráficos favorables.

### El plan puede quedar registrado antes de ejecutar

Aporia podría ofrecer una versión controlada del protocolo experimental.

La plataforma [Open Science Framework](https://help.osf.io/article/330-welcome-to-registrations) explica cómo el prerregistro permite documentar hipótesis, variables y métodos de análisis antes de observar los resultados. También permite distinguir análisis confirmatorios de exploraciones posteriores. ([OSF Support](https://help.osf.io/article/330-welcome-to-registrations))

No todos los trabajos computacionales necesitan un prerregistro público.

Pero **conservar una versión fechada del diseño experimental** es útil para evitar reinterpretar retrospectivamente una hipótesis después de ver los resultados.

Y no impediría modificar el protocolo: simplemente registraría qué cambió y por qué.

---

## Etapa 4. Aporia ayuda a construir y ejecutar los experimentos

Aquí llegamos a la pregunta decisiva de tu propuesta.

**¿Debe Aporia escribir código, ejecutar experimentos y producir gráficos?**

Mi respuesta es sí.

Pero la automatización debe ser compatible con el objetivo intelectual del usuario.

No tiene sentido que un investigador que ya comprende su metodología tenga que escribir manualmente cientos de líneas de código repetitivo únicamente porque la IA está configurada para «no resolver problemas».

Por ejemplo, el investigador puede decidir:

«Quiero comparar tres políticas bajo estas distribuciones de solicitudes y mantener constantes estos recursos».

Aporia puede ayudar a preparar el entorno experimental, implementar los scripts, ejecutar las pruebas autorizadas y registrar los resultados.

El investigador no tiene necesariamente que escribir cada línea.

**Lo que no debería delegar sin comprender es la decisión metodológica que determina si el experimento realmente responde a su hipótesis.**

Es una distinción fundamental.

El sistema debe conservar información sobre el código generado, sus cambios, los parámetros utilizados y las decisiones tomadas por el usuario.

### Un laboratorio experimental interactivo

Imagina una pantalla con tres áreas.

A la izquierda está el protocolo experimental.

En el centro, el entorno ejecutable: scripts, datasets, configuraciones y controles.

A la derecha, los resultados: métricas, gráficos y registros de ejecución.

El investigador cambia una condición.

Aporia ejecuta los experimentos correspondientes y muestra qué cambió.

Pero no concluye automáticamente que el método nuevo es superior.

Puede preguntar:

> La diferencia parece favorable, pero existe variabilidad entre ejecuciones.
>
> ¿Qué análisis necesitaríamos para determinar si la evidencia es suficientemente sólida?

El usuario investiga.

La IA puede calcular intervalos de confianza y realizar comprobaciones estadísticas apropiadas.

No debería seleccionar retrospectivamente la prueba estadística que produce el resultado más favorable.

---

## Etapa 5. La investigación debe sobrevivir a resultados negativos

Esto es especialmente importante.

Imaginemos que los experimentos iniciales no respaldan la hipótesis.

Una IA convencional que intenta ser excesivamente útil podría proponer inmediatamente cambiar parámetros, datasets o métricas hasta obtener algo positivo.

Ese comportamiento puede introducir sesgos metodológicos graves.

Aporia debería adoptar una postura diferente.

> Los resultados no respaldan nuestra predicción inicial bajo estas condiciones.
>
> ¿Crees que debemos rechazar la hipótesis, revisar sus supuestos o investigar si nuestro experimento permite evaluarla adecuadamente?

El investigador decide qué explicación investigar.

Puede descubrir que el fenómeno no existe bajo las condiciones probadas.

O que el experimento no tenía suficiente sensibilidad.

O que había un factor de confusión.

O que existe un resultado diferente, pero científicamente interesante.

Cualquiera de esas posibilidades debe quedar registrada.

**Aporia no debería estar optimizada para producir papers con resultados positivos. Debería estar optimizada para producir conclusiones que resistan el escrutinio.**

---

## Etapa 6. Defender la contribución antes de escribir el paper

Aquí introduciría una funcionalidad central:

### Research Defense

El usuario declara que tiene resultados suficientes para defender una contribución.

Aporia construye un mapa de afirmaciones y evidencia.

Por ejemplo:

| Afirmación                                             | Evidencia              | Estado                                    |
| ------------------------------------------------------ | ---------------------- | ----------------------------------------- |
| Una política presenta mayor latencia bajo cierta carga | Experimento A          | Respaldada bajo las condiciones evaluadas |
| El comportamiento se debe a un mecanismo específico    | Experimento B          | Explicación todavía no aislada            |
| El fenómeno se reproduce con diferentes cargas         | Experimentos C y D     | Evidencia parcial                         |
| La contribución no ha sido estudiada anteriormente     | Revisión bibliográfica | Novedad pendiente de corroboración        |

Ahora comienza la defensa.

Aporia actúa como un revisor científico crítico.

No para producir objeciones arbitrarias, sino para investigar los puntos débiles de cada afirmación.

Puede preguntar:

> Demuestras que la latencia aumenta bajo una condición específica. ¿Cómo sabes que ese comportamiento se debe a la política de planificación y no a diferencias en la implementación?

El investigador presenta evidencia.

Si no puede responder, el sistema puede ayudarlo a diseñar un experimento adicional.

Después:

> Tu evaluación utiliza dos familias de cargas. ¿Hasta dónde puedes generalizar las conclusiones?

El usuario debe delimitar el alcance de su afirmación.

Después:

> Si eliminamos el componente que propones como responsable del resultado, ¿qué predice tu explicación?

Aparece una posible ablación.

La IA puede ayudar a implementarla, pero el investigador debe justificar qué información aportará.

### Esta sería una forma de entrenar criterio científico

El objetivo no es aprender a contestar preguntas difíciles durante una presentación.

Es aprender a identificar debilidades metodológicas **antes de que un revisor externo las encuentre**.

En las guías oficiales de NeurIPS se insiste precisamente en que las afirmaciones deben corresponderse con la evidencia, que se documenten limitaciones y que los resultados sean reproducibles cuando corresponda. También se contempla información sobre variabilidad estadística y recursos computacionales. ([NeurIPS Paper Checklist](https://neurips.cc/public/guides/PaperChecklist))

Aporia podría convertir esos criterios en revisiones progresivas del proyecto.

Sin afirmar que pasar una revisión simulada equivalga a superar una revisión por pares real.

---

## Etapa 7. Producir el paper y sus artefactos

Cuando el investigador ya tiene una contribución suficientemente defendible, la plataforma puede ayudar con la comunicación.

Podría generar una estructura inicial del manuscrito:

**Problema → Antecedentes → Hipótesis → Método → Resultados → Limitaciones → Conclusiones.**

Pero no debería inventar una narrativa que no corresponde con los experimentos.

Cada afirmación importante del manuscrito podría estar vinculada a una fuente, una derivación o un experimento.

Esto permitiría algo interesante.

Si el usuario afirma:

«Nuestro método mejora consistentemente el rendimiento».

Aporia puede comprobar si los resultados respaldan el término _consistentemente_.

Si la mejora únicamente aparece en determinadas condiciones, debería señalarlo y proponer una formulación más precisa.

Lo mismo sucede con las figuras.

Una gráfica del paper debería conservar la referencia a los datos y al procedimiento que la produjo.

De esa manera, si un experimento cambia, Aporia puede identificar qué resultados y afirmaciones necesitan revisión.

### Resultado final

Un investigador podría terminar con:

**Un manuscrito**, **un repositorio reproducible**, **un conjunto de experimentos**, **resultados verificables**, **un mapa de afirmaciones y evidencia** y **un registro de las críticas abordadas**.

En computación, esta visión coincide con la importancia que la comunidad concede a los artefactos científicos. Por ejemplo, ACM distingue entre artefactos disponibles, funcionales, reutilizables y resultados reproducidos de forma independiente. ([ACM SIGSIM Artifact Evaluation](https://sigsim.acm.org/conf/pads/2024/blog/artifact-evaluation/))

Aporia no garantizaría una publicación en NeurIPS.

Pero sí podría ayudar a que el investigador llegue a la presentación de su trabajo con una comprensión mucho más sólida de lo que realmente puede afirmar.

---

# 4. El cambio fundamental: Aporia debe permitir distintos grados de autonomía

Aquí hay una decisión de producto que considero especialmente importante.

Hasta ahora hemos insistido en que Aporia no debe resolver los problemas por el usuario. Pero aplicar esa regla literalmente a proyectos reales sería contraproducente.

Un estudiante puede necesitar aprender a implementar un algoritmo.

Un investigador que ya comprende el algoritmo quizá necesita dedicar su tiempo a analizar los resultados, no a escribir código repetitivo.

Un arquitecto puede querer diseñar personalmente una estructura, pero delegar la preparación de determinadas visualizaciones.

Por tanto, **Aporia no debería tener una única política de asistencia**.

Propondría cuatro niveles:

| Nivel             | Qué hace el usuario                                        | Qué hace Aporia                                                                                 |
| ----------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Guided**        | Aprende y toma pequeñas decisiones.                        | Demuestra técnicas, ofrece preguntas y proporciona apoyo cercano.                               |
| **Assisted**      | Dirige partes importantes del proyecto.                    | Ayuda a implementar, comprueba decisiones y propone experimentos.                               |
| **Independent**   | Formula, diseña y ejecuta sus propias estrategias.         | Interviene principalmente para revisar, cuestionar y verificar.                                 |
| **Collaborative** | Dirige el trabajo intelectual y delega tareas específicas. | Ejecuta trabajo instrumental autorizado, integra herramientas y ayuda a evaluar los resultados. |

El cuarto nivel no significa que el usuario haya aprendido menos.

Significa que ya puede utilizar la IA como una herramienta profesional.

Y estos niveles deberían poder cambiar durante un proyecto.

Por ejemplo, un investigador experimentado en sistemas puede utilizar el modo Collaborative para preparar benchmarks, pero necesitar Guided cuando trabaja con un método estadístico que desconoce.

### La habilidad que Aporia debería desarrollar es saber dirigir la colaboración

Esto conecta con algo importante de tus objetivos personales.

No necesitas convertirte en el mejor programador del mundo para realizar investigación valiosa.

Pero sí necesitas suficiente comprensión técnica para formular buenas preguntas, reconocer implementaciones incorrectas, interpretar resultados y defender tus conclusiones.

Aporia debería ayudarte a desarrollar esas capacidades.

No debería utilizar la IA para ocultar sus carencias.

Y tampoco debería exigirte implementar manualmente todo para demostrar que sabes investigar.

---

# 5. El núcleo técnico: un Project Graph conectado al Discovery Graph

Aquí está la arquitectura que propondría.

Ya habíamos hablado del **Discovery Graph**, que registra conceptos, preguntas, hipótesis y conocimientos del usuario.

Ahora añadiría un **Project Graph**, conectado al anterior.

La diferencia es que el Project Graph representa el estado de un trabajo real.

```text
                 USER KNOWLEDGE
                       │
                       ▼
                 Discovery Graph
                       │
                       │ Qué sabe el usuario
                       │ Qué necesita comprender
                       │ Qué puede hacer independientemente
                       │
                       ▼
                    PROJECT
                       │
            ┌──────────┴──────────┐
            ▼                     ▼
       Requirements           Hypotheses
            │                     │
            ▼                     ▼
        Decisions             Predictions
            │                     │
            ▼                     ▼
        Artifacts             Experiments
            │                     │
            ▼                     ▼
         Tests                 Evidence
            │                     │
            └──────────┬──────────┘
                       ▼
                  Evaluation
                       │
                 ┌─────┴─────┐
                 ▼           ▼
               Revise      Defend
                             │
                             ▼
                          Deliver
```

Un proyecto no estaría compuesto principalmente por mensajes de chat.

Estaría compuesto por **objetos que tienen estados, dependencias, versiones y evidencia asociada**.

### Por ejemplo, una decisión de ingeniería

El usuario decide utilizar una tipología estructural determinada.

Aporia registra qué alternativas consideró, qué supuestos justifican la elección, qué modelo utiliza y qué pruebas respaldan sus conclusiones.

Si posteriormente cambia una condición del terreno, el sistema puede identificar que determinadas decisiones necesitan revisarse.

No necesita reconstruir toda la historia buscando entre miles de mensajes.

### Por ejemplo, una afirmación científica

El investigador escribe:

> El método A presenta menor latencia que el método B bajo estas condiciones.

La afirmación queda vinculada a los experimentos que la respaldan.

Si cambia el benchmark, el código o el conjunto de resultados, Aporia señala que la afirmación puede necesitar una nueva evaluación.

**Esto convertiría a Aporia en una plataforma donde el razonamiento y los artefactos evolucionan conjuntamente.**

No simplemente en una IA con memoria.

---

# 6. El espacio de trabajo: construir dentro de Aporia, no solamente conversar

Para que funcione, Studio necesita herramientas reales.

No crearía desde cero un sustituto de GitHub, Jupyter, CAD o todos los programas especializados.

Construiría una interfaz que permita integrar herramientas externas y conservar sus resultados dentro del proyecto.

| Actividad                   | Espacio de trabajo                                              |
| --------------------------- | --------------------------------------------------------------- |
| Ingeniería estructural      | Modelo geométrico, simulación, cálculos y validaciones          |
| Investigación computacional | Código, datasets, ejecuciones, experimentos y resultados        |
| Matemáticas                 | Editor de expresiones, demostraciones y herramientas de cálculo |
| Robótica                    | Modelos de mecanismos, simulaciones y mediciones                |
| Filosofía                   | Argumentos, fuentes, interpretaciones y manuscritos             |
| Cine                        | Guion, storyboard, animáticas y revisiones narrativas           |

La interfaz central cambia, pero el sistema de razonamiento permanece.

En una investigación de MLSys, por ejemplo, Aporia podría integrarse con GitHub y un entorno de ejecución.

Puede ayudar a crear una rama de trabajo, ejecutar benchmarks y recoger métricas.

Después de cada ejecución, actualiza el Project Graph.

Si el usuario formula una nueva hipótesis, puede vincularla con los resultados anteriores.

Si quiere preparar un paper, los datos y las decisiones relevantes ya están organizados.

En ingeniería, el mismo principio funcionaría con archivos de modelado, simulaciones y reportes técnicos.

**La producción sucede dentro de herramientas apropiadas para cada disciplina. Aporia proporciona continuidad intelectual entre ellas.**

---

# 7. No basta con producir un buen proyecto: hay que demostrar autonomía

Este es el problema de evaluación más importante.

Imagina dos estudiantes.

Ambos presentan diseños de puentes visualmente excelentes.

El primero tomó decisiones, comprendió los resultados y realizó iteraciones fundamentadas.

El segundo aceptó todas las sugerencias de un agente de IA sin examinarlas.

Si únicamente evaluamos el producto final, podríamos asignarles la misma puntuación.

Pero sus capacidades son diferentes.

Aporia necesita evaluar dos cosas por separado:

### A. Calidad del artefacto

¿El proyecto satisface los requisitos? ¿Las comprobaciones funcionan? ¿Los resultados son reproducibles? ¿El análisis es técnicamente defendible?

### B. Autonomía demostrada

¿El usuario puede justificar sus decisiones? ¿Reconoce las limitaciones? ¿Puede interpretar resultados inesperados? ¿Puede resolver un problema nuevo sin depender del mismo nivel de asistencia?

Ambas dimensiones importan.

Una persona puede producir un trabajo profesional utilizando intensivamente IA y aun así demostrar un criterio excelente.

Y otra puede completar manualmente muchas tareas sin comprender bien sus fundamentos.

Por eso no utilizaría métricas simplistas como «porcentaje del código escrito por humanos».

### Cómo lo comprobaría

Después de terminar un proyecto, Aporia podría presentar un desafío de transferencia.

Al estudiante del puente le cambia algunas restricciones del terreno.

Al investigador le presenta resultados de un experimento diferente.

Al estudiante de compiladores le muestra un grafo de flujo de control que no había visto.

El usuario debe decidir cómo abordar la nueva situación y justificar su razonamiento.

Aporia reduce temporalmente las pistas, pero no necesita prohibir todas las herramientas.

**Lo importante es distinguir entre haber producido algo y haber desarrollado la capacidad de producir, evaluar o dirigir algo semejante.**

---

# 8. Cómo sería el ciclo completo de una persona que utiliza Aporia durante años

Aquí es donde creo que aparece una visión mucho más interesante.

Imagina este recorrido:

### Primeros meses: aprender

Una persona estudia matemáticas y física mediante experimentos interactivos.

Aporia identifica qué comprende y cuáles son sus dificultades.

### Meses siguientes: aplicar

Comienza a resolver problemas de ingeniería.

Primero son ejercicios estructurados; después, desafíos cada vez más abiertos.

Aporia proporciona progresivamente menos instrucciones.

### Después: producir

El usuario desarrolla su primer proyecto original.

Diseña un sistema, implementa un prototipo, realiza mediciones y presenta sus resultados.

### Más adelante: investigar

El proyecto revela una pregunta que todavía no sabe responder.

Aporia ayuda a revisar la literatura, formular hipótesis y construir un programa experimental.

### Finalmente: contribuir

El usuario produce un resultado que otras personas pueden utilizar, reproducir, examinar o discutir.

Puede ser un software, un diseño, un estudio, un artículo, una obra artística o una propuesta técnica.

Y el proceso no termina allí.

La siguiente investigación puede exigir nuevos conocimientos.

Entonces Aporia regresa a Discover, pero ahora tiene el contexto de todo lo que la persona ha aprendido y construido.

Eso crea un ciclo:

**Learn → Explore → Build → Test → Defend → Contribute → Learn again.**

No se trata de una secuencia rígida.

Una persona puede investigar desde el primer día, o dedicar varios meses a construir algo sin publicar resultados académicos.

La plataforma debe adaptarse a esos objetivos.

---

# 9. Lo que haría especialmente diferente a Aporia

Creo que hay tres características que podrían distinguir esta visión de un tutor con IA o de un agente que construye proyectos automáticamente.

### Primera: continuidad intelectual

El sistema no olvida qué conocimientos has demostrado, qué preguntas investigaste ni por qué tomaste determinadas decisiones.

Un proyecto puede durar meses sin convertirse en una conversación inmanejable.

### Segunda: conocimiento conectado con producción

Los ejercicios de aprendizaje, los modelos, los experimentos y los resultados forman parte de una misma representación.

Si un estudiante no comprende un comportamiento físico observado durante su proyecto, Aporia puede identificar el concepto correspondiente y abrir una exploración específica.

Cuando lo comprende, vuelve al proyecto.

El conocimiento se incorpora inmediatamente a una actividad real.

### Tercera: capacidad de defensa

El sistema no considera terminado un trabajo únicamente porque existe un archivo final.

Ayuda al usuario a demostrar que los resultados son sólidos, identificar qué limitaciones siguen abiertas y distinguir entre aquello que sabe y aquello que todavía supone.

Esto puede aplicarse a ingeniería, ciencia, arte y trabajo profesional, aunque cada disciplina necesite criterios diferentes.

Y permitiría algo que me parece especialmente valioso: **Aporia podría ayudar a desarrollar criterio a través de proyectos, no solo a través de lecciones**.

---

# 10. Cómo llevaría esta idea al hackathon de Meta

No intentaría desarrollar todos estos componentes en diez días.

Para la competición escogería una experiencia que demuestre la transición completa entre comprender y producir.

Mi favorita sería una combinación de matemáticas y física.

### Una demo: aprender a diseñar un sistema de control de vibraciones

El usuario comienza explorando un sistema masa-resorte-amortiguador.

Aporia le ayuda a descubrir los conceptos de oscilación, amortiguamiento y resonancia.

Después presenta un problema nuevo:

> Diseña una solución para reducir las vibraciones de este modelo estructural bajo condiciones específicas.

El usuario formula hipótesis, modifica el sistema y utiliza una simulación interactiva.

Cuando considera terminado el diseño, Aporia propone pruebas bajo condiciones diferentes.

El usuario descubre una limitación.

Revisa su propuesta.

Finalmente presenta y defiende el resultado.

**En una única demo podríamos mostrar aprendizaje por descubrimiento, modelado, creación, experimentación, verificación y defensa.**

Y no necesitaríamos construir un simulador industrial ni una plataforma completa de ingeniería estructural.

Se podría empezar con un modelo matemático pequeño y verificable.

Como segundo escenario, mostraría un investigador que propone una hipótesis sobre el comportamiento del mismo sistema y diseña un experimento para comprobarla.

Ambos recorridos utilizarían el mismo motor, con distintos objetivos.

Eso demostraría que Aporia no es solamente una experiencia educativa.

Es una plataforma capaz de acompañar el desarrollo de conocimiento hasta convertirlo en trabajo verificable.

---

## 11. La decisión de producto que tomaría

Conservaría **Aporia** como plataforma principal y desarrollaría tres experiencias conectadas:

| Experiencia  | Propósito                                                                               |
| ------------ | --------------------------------------------------------------------------------------- |
| **Discover** | Construir conocimientos y desarrollar intuición mediante exploración.                   |
| **Studio**   | Crear artefactos, desarrollar proyectos y resolver problemas reales.                    |
| **Research** | Formular contribuciones, investigar hipótesis, generar evidencia y defender resultados. |

No serían tres aplicaciones separadas.

Compartirían el mismo perfil de conocimientos, el mismo historial intelectual y las mismas herramientas de evidencia.

El usuario podría pasar de una a otra sin reconstruir lo que ya sabe.

También permitiría que los proyectos surgieran de distintas maneras.

A veces un curso asigna un trabajo final. En ese caso, Aporia importa sus objetivos y criterios de evaluación.

A veces el usuario tiene una idea propia. Aporia lo ayuda a convertirla en un proyecto viable.

Y a veces, después de meses aprendiendo, el sistema puede sugerir un desafío apropiado para las competencias que el usuario ha desarrollado y sus intereses.

Pero debería ser el usuario quien acepte y defina el proyecto.

---

## Mi conclusión

Hay una idea de fondo que me parece especialmente poderosa:

**Aporia debería ayudar a las personas a pasar de consumidoras de conocimiento a productoras de conocimiento, diseños y obras propias.**

Y no mediante una transición artificial donde primero hay que terminar todos los libros y después empezar a hacer cosas.

El aprendizaje puede suceder dentro de la producción.

La investigación puede comenzar antes de dominar completamente un área.

Un proyecto puede enseñar más que varios capítulos cuando obliga a confrontar una dificultad real.

Pero también puede revelar que necesitamos regresar a los fundamentos.

Por eso Aporia debe acompañar todo el proceso.

En el caso del Golden Gate, la experiencia culminaría cuando el usuario pudiera diseñar, analizar y defender una propuesta propia dentro de un entorno de ingeniería educativo.

En el caso de un investigador, culminaría cuando pudiera convertir una hipótesis en una contribución con evidencia verificable, incluso si los resultados contradicen su intuición inicial.

Y hay un criterio que utilizaría para evaluar el éxito de toda la plataforma:

**Si después de utilizar Aporia durante un año una persona es capaz de formular mejores preguntas, diseñar mejores experimentos, construir mejores soluciones y defender sus decisiones con mayor independencia, entonces habremos conseguido algo mucho más importante que enseñarle a utilizar IA.**

Habremos desarrollado su capacidad para pensar y producir conocimiento.

Esa es la visión de Aporia que intentaría construir.
