# Aporia — Arquitectura de una plataforma universal para aprender, investigar y producir conocimiento

**Investigación tecnológica y propuesta de arquitectura · Octubre de 2026**

Después de revisar cómo funcionan Claude, Codex, MCP, ACP y las tecnologías actuales para construir interfaces con agentes, mi recomendación es bastante clara:

**Aporia debería ser una plataforma web-first, con un motor de razonamiento propio, modelos de IA externos mediante API, una interfaz interactiva declarativa y un runtime local opcional para utilizar las herramientas instaladas en el computador del usuario.**

No construiría un modelo fundacional propio. Tampoco basaría todo el producto en Claude Code, Codex o un framework multiagente.

La ventaja competitiva de Aporia no estará en tener el modelo más inteligente. Estará en **cómo organiza el conocimiento, decide qué intervención intelectual necesita una persona, genera experiencias interactivas y verifica lo que esa persona aprende o produce**.

Esta es la arquitectura que exploraría:

```text
                         APORIA
                Web / Desktop / Mobile
                           │
                           ▼
                 Interaction Engine
            Voice · Text · Files · Canvas
                           │
                           ▼
                  Discovery Engine
             Pedagogy · Reasoning · Planning
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
       Knowledge System           Project System
       Concepts                   Hypotheses
       Prerequisites              Experiments
       Mastery                    Evidence
       Curriculum                 Artifacts
              │                         │
              └────────────┬────────────┘
                           ▼
                    AI Runtime
              Model Router · Agents
                           │
          ┌────────────────┼────────────────┐
          ▼                ▼                ▼
       OpenAI           Anthropic        Other LLMs
                           │
                           ▼
                    Tool Runtime
              MCP · Sandboxes · APIs
                           │
          ┌────────────────┼────────────────┐
          ▼                ▼                ▼
     Cloud Tools       Local Tools       External Apps
     Python            Files             GitHub
     Simulations       Jupyter           CAD
     Research          IDEs              Scientific Tools
```

La decisión más importante es **separar la inteligencia del modelo de la inteligencia del producto**.

Un modelo puede ayudar a generar una pregunta, interpretar una respuesta o diseñar un experimento. Pero no debería ser responsable por sí solo de decidir qué capítulos componen un curso, qué conocimientos ha demostrado dominar el usuario o qué resultados científicos pueden considerarse verificados.

Esas decisiones necesitan estructuras persistentes, reglas explícitas, evidencia y mecanismos de evaluación que Aporia controle.

---

# 1. ACP, MCP, APIs, Claude y Codex: qué es cada cosa

Estos sistemas resuelven problemas diferentes. No son alternativas mutuamente excluyentes.

| Tecnología           | Para qué sirve                                                            | Papel que tendría en Aporia                |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------ |
| **LLM API**          | Acceder directamente a modelos de IA                                      | Motor principal de inferencia              |
| **Claude Agent SDK** | Ejecutar agentes con herramientas, sesiones y permisos                    | Trabajos autónomos especializados          |
| **Codex SDK**        | Incorporar capacidades del agente de programación Codex                   | Proyectos de código y tareas de desarrollo |
| **MCP**              | Conectar agentes con herramientas y fuentes de información                | Integraciones locales y remotas            |
| **ACP**              | Conectar agentes de programación con editores y clientes                  | Integración con IDEs; opcional             |
| **A2A**              | Comunicación entre agentes independientes                                 | Colaboraciones entre sistemas; futura      |
| **AG-UI**            | Comunicación entre un agente y una interfaz de usuario                    | Eventos y actualizaciones interactivas     |
| **A2UI**             | Describir interfaces mediante estructuras declarativas                    | Generación segura de interfaces            |
| **MCP Apps**         | Incorporar interfaces interactivas dentro de clientes compatibles con MCP | Distribuir Aporia en otros asistentes      |

La documentación oficial de [ACP](https://agentclientprotocol.com/get-started/introduction) confirma que es un protocolo impulsado inicialmente por Zed para interoperabilidad entre agentes y editores. [MCP](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture) tiene otro propósito: conectar aplicaciones de IA con herramientas, recursos y servicios externos. [Zed](https://zed.dev/acp?utm_source=chatgpt.com)

Esta distinción responde a una de tus dudas.

**No usaría ACP como protocolo central de Aporia. Utilizaría MCP para las herramientas y un protocolo de interacción con la interfaz, como AG-UI, para conectar el motor con el frontend.**

ACP sería útil cuando un usuario quiera trabajar desde un editor de código.

## 1.1. ¿Por qué no construir simplemente sobre Claude Code?

Anthropic ofrece el [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview), que proporciona capacidades importantes:

- Herramientas para leer y modificar archivos.
- Ejecución de comandos.
- Sesiones persistentes.
- Subagentes.
- Integración MCP.
- Sistemas de permisos, hooks y checkpoints.

Es una tecnología real para desarrollar productos, no únicamente una aplicación de escritorio.

Su documentación distingue entre la API directa de Claude, el SDK que ejecuta el agente de Claude Code en un proceso controlado por el desarrollador y los agentes administrados por Anthropic. [Claude Platform](https://platform.claude.com/docs/en/agent-sdk/overview?utm_source=chatgpt.com)

**¿Dónde lo utilizaría?**

Imagina que un investigador le pide a Aporia:

> Necesito ejecutar estos experimentos sobre mi repositorio y comparar los resultados.

El Claude Agent SDK podría funcionar como uno de los ejecutores disponibles.

Pero no le encargaría administrar todo el aprendizaje del usuario.

Claude Code está diseñado fundamentalmente para completar tareas utilizando herramientas. Aporia requiere otro tipo de control: a veces debe evitar completar una tarea, ofrecer un contraejemplo, esperar la hipótesis del usuario o evaluar su comprensión antes de avanzar.

Eso debe decidirlo Aporia.

## 1.2. ¿Y Codex?

OpenAI dispone del [Codex SDK](https://github.com/openai/codex/blob/main/sdk/typescript/README.md), que permite integrar Codex en aplicaciones mediante TypeScript.

El SDK ejecuta el CLI de Codex, recibe eventos estructurados y permite mantener conversaciones de trabajo mediante sesiones.

También existe el [Codex App Server](https://developers.openai.com/codex/app-server), que ofrece una interfaz para desarrollar clientes e integraciones más completas.

**No utilizaría Codex para generar todas las preguntas pedagógicas.**

Sí lo consideraría para casos donde el usuario está produciendo software.

Por ejemplo:

1. El usuario diseña un experimento.
2. Aporia registra qué quiere comprobar.
3. Codex implementa los scripts necesarios en un entorno autorizado.
4. Un runtime ejecuta los experimentos.
5. Aporia organiza los resultados.
6. El usuario interpreta y defiende sus conclusiones.

Codex ejecuta trabajo de ingeniería. **Aporia controla el proceso intelectual y el significado de sus resultados.**

Esta separación te permite beneficiarte de modelos de programación especializados sin convertir tu producto en un clon de Codex.

## 1.3. Una advertencia comercial importante

No asumiría que porque una persona paga ChatGPT o Claude puede utilizar esa suscripción para alimentar Aporia.

Las APIs y las suscripciones de aplicaciones de consumo son productos diferentes.

Anthropic especifica que, salvo autorización previa, los desarrolladores externos no pueden ofrecer autenticación de claude.ai ni reutilizar sus límites de consumo dentro de productos propios basados en Claude Agent SDK. Deben emplear los métodos de autenticación API permitidos. [Claude Platform](https://platform.claude.com/docs/en/agent-sdk/overview?utm_source=chatgpt.com)

Por eso diseñaría Aporia para utilizar **credenciales de API válidas**, ya sean tuyas o proporcionadas por el usuario en una modalidad BYOK (_Bring Your Own Key_), cuando las condiciones del proveedor lo permitan.

No dependería de sesiones extraídas de aplicaciones de escritorio ni de mecanismos no documentados.

---

# 2. La decisión arquitectónica más difícil: cómo evitar hardcodear cada materia

Aquí está el verdadero problema de Aporia.

No podemos construir manualmente un tutor para cálculo, otro para compiladores, otro para filosofía y otro para ingeniería.

Pero tampoco podemos escribir un prompt como:

> Eres un profesor universal. Genera las mejores preguntas, gráficos y experimentos para cualquier tema.

Eso sería fácil de implementar, pero extremadamente difícil de evaluar, mantener y convertir en un producto confiable.

La solución que propongo es **separar tres capas que habitualmente se mezclan**:

1. **Representación del conocimiento:** qué se quiere aprender, investigar o construir.
2. **Representación de la actividad intelectual:** qué debe hacer el usuario para avanzar.
3. **Representación de la interfaz:** cómo interactúa con esa actividad.

Ninguna de esas capas necesita conocer de antemano «MIT 18.03», «Dragon Book» o «molecular docking».

## 2.1. Primer nivel: un modelo universal del conocimiento

Imagina que importamos MIT 18.03.

El sistema analiza el programa, las secciones y los objetivos de aprendizaje.

Podría producir una estructura semejante a esta:

```json
{
  "objective": "Understand resonance in forced oscillations",
  "requires": ["second_order_differential_equations", "harmonic_motion", "frequency"],
  "competencies": ["predict", "model", "solve", "explain", "transfer"],
  "sources": [
    {
      "document": "MIT 18.03SC",
      "section": "Forced Oscillations"
    }
  ]
}
```

Ahora importamos el Dragon Book.

Una sección sobre análisis de flujo de datos podría producir otra estructura:

```json
{
  "objective": "Understand data-flow analysis",
  "requires": ["control_flow_graphs", "sets", "program_semantics"],
  "competencies": ["predict", "derive", "analyze", "justify", "transfer"]
}
```

Las competencias utilizan un vocabulario común, pero los conocimientos son específicos del dominio.

Eso es importante.

**Universalizar el formato no significa afirmar que todos los conceptos son equivalentes.**

El sistema debe poder representar relaciones entre conceptos, dependencia de prerrequisitos, objetivos de aprendizaje y criterios para determinar si alguien los ha alcanzado.

Y todo debe conservar su origen.

Si Aporia inventa un prerrequisito que el curso no exige explícitamente, debe distinguirlo de los requisitos documentados por la fuente.

## 2.2. Segundo nivel: un lenguaje de actividades intelectuales

Este es el componente que construiría con mayor cuidado.

En lugar de programar miles de ejercicios específicos, definimos un pequeño conjunto de operaciones cognitivas reutilizables.

Por ejemplo:

| Operación     | Qué solicita                                  |
| ------------- | --------------------------------------------- |
| `predict`     | Anticipar qué sucederá en una situación.      |
| `hypothesize` | Formular una explicación posible.             |
| `compare`     | Analizar diferencias entre alternativas.      |
| `construct`   | Construir un modelo o representación.         |
| `experiment`  | Modificar variables y observar resultados.    |
| `derive`      | Desarrollar una relación matemática o lógica. |
| `refute`      | Encontrar un contraejemplo.                   |
| `justify`     | Defender una conclusión mediante argumentos.  |
| `transfer`    | Aplicar conocimientos a un problema nuevo.    |
| `critique`    | Examinar limitaciones de una propuesta.       |

Estas operaciones no son cursos ni materias.

Son acciones intelectuales que aparecen en diferentes disciplinas.

Por ejemplo, `refute` puede utilizarse en matemáticas, filosofía, investigación científica o ingeniería.

Lo que cambia es **la naturaleza de la evidencia que permite comprobar la refutación**.

En matemáticas puede ser un contraejemplo formal.

En ingeniería, una simulación válida bajo determinados supuestos.

En filosofía, una objeción argumentativa que debe sostenerse mediante una reconstrucción textual.

En investigación, un experimento cuyo resultado contradice una predicción.

El motor central puede ser común.

La evaluación no tiene por qué serlo.

## 2.3. Tercer nivel: una representación universal de actividades interactivas

Aporia debería poder generar actividades sin generar un programa nuevo cada vez.

Por ejemplo:

```json
{
  "type": "discovery_activity",
  "objective": "Understand area approximation",
  "strategy": "predict_then_experiment",
  "prompt": "How could we estimate this area?",
  "response": {
    "type": "free_text"
  },
  "visualization": {
    "type": "function_plot",
    "function": "x^2",
    "interval": [0, 2],
    "interactive_parameters": {
      "rectangles": {
        "min": 1,
        "max": 100
      }
    }
  },
  "assessment": {
    "type": "conceptual_transfer",
    "target": "approximation_by_partitioning"
  }
}
```

El sistema devuelve esta estructura validada.

El frontend sabe renderizar `function_plot`.

También sabe representar un `free_text`, una pregunta y un control deslizante.

Cuando el usuario interactúa, sus acciones se convierten en eventos que Aporia puede interpretar.

**El LLM no necesita generar React, CSS y JavaScript arbitrarios para cada explicación.**

Esta es una decisión crítica para conseguir estabilidad, seguridad, rendimiento y una experiencia visual consistente.

---

# 3. A2UI y AG-UI: las tecnologías que más me interesan para la interfaz

Aquí encontré avances bastante relevantes durante 2026.

## A2UI: interfaces generadas como datos, no como código arbitrario

[A2UI](https://a2ui.org/) es un protocolo abierto para que los agentes describan interfaces mediante estructuras declarativas.

El frontend mantiene un catálogo de componentes autorizados.

El modelo puede solicitar que se muestre un gráfico, un formulario o una tarjeta, pero no puede ejecutar libremente cualquier código dentro de la aplicación.

La versión **0.9.1 es la versión actual publicada**, mientras que la 1.0 aparece como candidata en la documentación consultada. ([a2ui.org](https://a2ui.org/))

Este planteamiento encaja muy bien con Aporia.

Podríamos tener un catálogo de componentes como:

| Componente           | Uso                                     |
| -------------------- | --------------------------------------- |
| `MathExpression`     | Expresiones matemáticas y derivaciones. |
| `FunctionPlot`       | Funciones, curvas y regiones.           |
| `InteractiveDiagram` | Relaciones entre elementos.             |
| `Timeline`           | Procesos, secuencias y eventos.         |
| `ArgumentMap`        | Premisas, inferencias y objeciones.     |
| `KnowledgeMap`       | Prerrequisitos y conocimientos.         |
| `DocumentViewer`     | Artículos y libros con referencias.     |
| `DataTable`          | Datos y comparaciones.                  |
| `ParameterExplorer`  | Experimentos con variables.             |
| `CodeWorkspace`      | Código, tests y resultados.             |
| `Scene3D`            | Modelos tridimensionales.               |
| `EvidenceBoard`      | Hipótesis, evidencias y decisiones.     |

Estos son **tipos de componentes**, no componentes hechos específicamente para cada asignatura.

Una escena tridimensional podría representar una molécula o un mecanismo, siempre que exista un adaptador de datos apropiado.

Un `ArgumentMap` serviría para analizar un texto filosófico, un argumento jurídico o la justificación de una hipótesis científica.

No todos los componentes tienen que estar disponibles desde la primera versión.

### Pero A2UI no resuelve todo el problema

A2UI especifica cómo describir una interfaz.

**No sabe calcular integrales, simular moléculas ni verificar argumentos.**

Aporia necesita un motor de actividades que produzca datos válidos y seleccione los componentes apropiados.

También necesitaría un catálogo propio para experiencias educativas, porque los componentes genéricos de A2UI no representan por sí mismos todas nuestras necesidades.

Mi recomendación sería inspirarse en A2UI o adoptar sus estructuras donde resulten convenientes, pero mantener un **Aporia Activity Schema** independiente de la tecnología del frontend.

Así no vinculamos toda nuestra lógica pedagógica a una especificación de interfaz que todavía está evolucionando.

## AG-UI: conectar el agente y la aplicación

[AG-UI](https://docs.ag-ui.com/) resuelve un problema diferente.

Es un protocolo basado en eventos para transmitir información entre agentes y aplicaciones.

Permite representar actualizaciones de estado, llamadas a herramientas, respuestas parciales e interacciones con el usuario.

La especificación 1.0 estaba en fase de borrador público en septiembre de 2026. ([AG-UI, anuncio de septiembre de 2026](https://github.com/ag-ui-protocol/ag-ui/discussions/2608))

Para Aporia sería útil porque una interacción no siempre es una pregunta seguida de una respuesta.

Imagina que el usuario está explorando un experimento.

Modifica una variable.

El gráfico cambia inmediatamente, sin esperar una llamada al LLM.

Después formula una predicción.

Aporia solicita una aclaración.

El usuario responde por voz.

El sistema ejecuta una evaluación, actualiza el estado de conocimiento y presenta la siguiente actividad.

**La interfaz, los modelos y las herramientas necesitan compartir eventos estructurados.**

AG-UI ofrece una base posible para esa comunicación.

Distinguiría claramente tres niveles:

```text
Aporia Activity Schema
   Qué está haciendo intelectualmente el usuario
                 │
                 ▼
A2UI / Custom UI Renderer
   Cómo se representa visualmente
                 │
                 ▼
AG-UI / Event Stream
   Cómo se sincroniza con el motor de Aporia
```

AG-UI y A2UI no deberían confundirse. Uno se ocupa de la interacción y los eventos; el otro, de la representación declarativa de interfaces. Sus propias documentaciones explican que son complementarios. ([AG-UI](https://github.com/ag-ui-protocol/ag-ui/blob/main/docs/concepts/generative-ui-specs.mdx))

### Una decisión de diseño importante

**Las interacciones simples deben ejecutarse sin consultar un modelo.**

Mover un punto en una gráfica, cambiar el número de rectángulos o inspeccionar un grafo debe ser inmediato.

El LLM interviene cuando necesitamos interpretar razonamientos, seleccionar una estrategia pedagógica o generar una actividad nueva.

Esta separación será esencial para que Aporia se sienta como un laboratorio interactivo y no como un chatbot lento con animaciones.

---

# 4. Cómo hacemos que las experiencias funcionen en cualquier disciplina

Hay un límite que debemos reconocer: **podemos generalizar el razonamiento pedagógico y la composición de interfaces, pero no podemos generalizar mágicamente todas las operaciones científicas**.

El mismo componente puede dibujar una gráfica matemática o un grafo de argumentos.

Pero verificar una integral y evaluar una interpretación de Kant son problemas distintos.

Por eso diseñaría Aporia con dos clases de extensiones.

## A. Cognitive Strategies

Son estrategias independientes de la disciplina.

Por ejemplo, _Socratic questioning_, _productive failure_, comparación de alternativas, búsqueda de contraejemplos, razonamiento causal y evaluación mediante transferencia.

El Discovery Engine elige una estrategia según el estado del usuario y del problema.

Estas estrategias pertenecen al núcleo de Aporia.

No habría una implementación distinta de «preguntar por qué» para física y para matemáticas.

## B. Capabilities

Son capacidades especializadas que permiten representar, ejecutar o verificar actividades.

Una _capability_ tendría un contrato similar a este:

```typescript
interface Capability {
  id: string;
  description: string;

  accepts: string[];
  produces: string[];

  canExecute: boolean;
  canVerify: boolean;

  permissions: string[];
}
```

Por ejemplo:

| Capability             | Entradas                 | Salidas                               |
| ---------------------- | ------------------------ | ------------------------------------- |
| `symbolic_math`        | Expresiones y ecuaciones | Resultados verificables               |
| `numerical_simulation` | Modelos y parámetros     | Datos de simulación                   |
| `code_execution`       | Código y tests           | Resultados de ejecución               |
| `literature_search`    | Preguntas y filtros      | Artículos con procedencia             |
| `argument_analysis`    | Afirmaciones y fuentes   | Estructuras argumentativas propuestas |
| `data_analysis`        | Datos y preguntas        | Análisis estadístico                  |
| `document_analysis`    | Documentos               | Fragmentos y relaciones               |
| `diagram_rendering`    | Objetos estructurados    | Representaciones interactivas         |

No todas permiten verificación determinista.

Por ejemplo, `symbolic_math` puede comprobar determinadas identidades.

`argument_analysis` puede identificar incoherencias y contrastar afirmaciones con textos, pero no demostrar automáticamente que una interpretación filosófica es correcta.

**El sistema debe conocer los límites de cada herramienta.**

### ¿Quién decide qué capability utilizar?

Un _Capability Registry_.

Cada herramienta registra sus operaciones, formatos, requisitos y límites.

Cuando el usuario quiere estudiar docking, Aporia identifica que puede necesitar visualización molecular, geometría y herramientas computacionales especializadas.

Si la capacidad existe, la utiliza.

Si no existe, puede recurrir a explicaciones textuales y diagramas más generales, informando de la limitación.

Lo que no debería hacer es improvisar una simulación molecular físicamente inválida solo porque puede generar una interfaz convincente.

### ¿Podemos permitir que se instalen nuevas capabilities?

Sí. De hecho, lo diseñaría desde el principio para que fuera posible.

Un desarrollador podría crear un paquete que proporciona análisis de circuitos, simulación de control, visualización molecular o evaluación de compiladores.

El paquete declararía qué herramientas incorpora y qué tipos de actividades puede ejecutar.

**La arquitectura sería universal. Las capacidades disponibles crecerían mediante extensiones.**

Este es el punto de equilibrio entre hardcodear cada curso y pretender que un LLM puede implementar de forma confiable cualquier disciplina.

---

# 5. Cómo se importaría un libro, curso o conjunto de papers

Construiría un servicio llamado **Knowledge Ingestion Pipeline**.

Su propósito sería convertir documentos y materiales heterogéneos en una representación que el Discovery Engine pueda utilizar.

Imaginemos que importas el Dragon Book, una edición de MIT 18.03 o veinte artículos científicos.

El proceso sería:

```text
       PDF / Website / Syllabus / Video / Papers
                           │
                           ▼
                    Source Parser
           Texto · Fórmulas · Figuras · Tablas
                           │
                           ▼
                Structure Extractor
          Capítulos · Secciones · Referencias
                           │
                           ▼
                 Knowledge Extractor
             Objetivos · Conceptos · Relaciones
                           │
                           ▼
                   Coverage Auditor
         ¿Qué secciones faltan o son ambiguas?
                           │
                           ▼
                 Knowledge Workspace
                           │
                           ▼
                    Discovery Engine
```

## 5.1. No convertiría directamente el libro en embeddings

Una implementación ingenua podría fragmentar todo el libro, generar embeddings y utilizar RAG para responder preguntas.

Eso es útil para recuperar fragmentos, pero insuficiente para Aporia.

**Un índice vectorial no conserva necesariamente el orden, las dependencias conceptuales ni la cobertura de una obra.**

Por tanto, tendría dos representaciones diferentes.

La primera sería documental: capítulos, secciones, páginas, párrafos, figuras, ecuaciones y referencias.

La segunda sería conceptual: conocimientos, prerrequisitos, afirmaciones, objetivos y relaciones.

Ambas estarían conectadas.

Cuando el usuario estudia un concepto, Aporia conoce dónde aparece en el material original.

Cuando completa una actividad, el Coverage Ledger sabe qué objetivos se han trabajado.

Y cuando aparece una pregunta interpretativa, el sistema puede recuperar los fragmentos exactos que deben examinarse.

## 5.2. Cómo evitar conocimientos inventados

No confiaría ciegamente en la primera extracción realizada por el modelo.

Utilizaría un proceso de validación.

Primero se recupera el índice original y se construye una estructura documental.

Después el modelo propone objetivos de aprendizaje y conceptos.

Un verificador compara esas propuestas con las fuentes y señala las que no tienen respaldo suficiente.

Finalmente, se genera un informe de cobertura.

Por ejemplo:

**Dragon Book — 2.ª edición**

| Estado                | Significado                             |
| --------------------- | --------------------------------------- |
| Sección reconocida    | Se identificó dentro del índice         |
| Contenido procesado   | El sistema pudo extraerlo               |
| Objetivos propuestos  | Se generaron objetivos para esa sección |
| Objetivos verificados | Existe suficiente respaldo documental   |
| Material incompleto   | Faltan páginas, figuras o información   |
| Revisión requerida    | La extracción contiene ambigüedades     |

Un libro escaneado con ecuaciones mal interpretadas podría necesitar revisión manual.

Eso es preferible a desarrollar un curso entero sobre una extracción incorrecta.

### Una decisión importante

**No generaría todas las actividades de un libro inmediatamente después de importarlo.**

Generaría primero su estructura, objetivos y relaciones.

Las actividades concretas se crearían cuando el usuario las necesite.

Podríamos conservar y reutilizar actividades que hayan sido verificadas y demostrado buenos resultados.

Así reducimos costos y evitamos llenar la base de datos con miles de ejercicios generados que nadie ha utilizado.

---

# 6. El Discovery Engine no debería ser un agente completamente libre

Este es el componente que más me preocuparía diseñar correctamente.

Un agente autónomo puede decidir utilizar herramientas, buscar información y continuar hasta completar una tarea.

Pero Aporia necesita algo diferente.

A veces debe detenerse deliberadamente para permitir que el usuario piense.

Otras veces debe continuar sin preguntar porque está realizando trabajo instrumental.

Y en determinados momentos debe ofrecer ayuda porque el usuario está bloqueado.

Por eso utilizaría **una máquina de estados gobernada por políticas, asistida por modelos de IA**.

### Flujo de una interacción

```text
                 User Action
                     │
                     ▼
              Observe Evidence
                     │
                     ▼
              Update User State
                     │
                     ▼
             Determine Next Goal
                     │
                     ▼
            Select Cognitive Strategy
                     │
                     ▼
                Generate Action
                     │
                     ▼
              Validate / Execute
                     │
                     ▼
                Render Activity
                     │
                     ▼
                Await User
```

El modelo participa especialmente en interpretar respuestas, proponer actividades y seleccionar intervenciones.

Pero el backend establece restricciones.

Por ejemplo, puede impedir que se marque un objetivo como dominado cuando todavía no existe evidencia suficiente.

Puede establecer que, después de varios intentos improductivos, aumente el nivel de ayuda.

Puede prohibir una ejecución que no tenga los permisos necesarios.

Y puede impedir que una afirmación sin referencias verificables aparezca como una conclusión científica comprobada.

### Una unidad de interacción bien definida

Usaría un contrato interno parecido a este:

```typescript
type DiscoveryAction =
  | "ask"
  | "hint"
  | "explain"
  | "visualize"
  | "experiment"
  | "verify"
  | "retrieve"
  | "critique"
  | "advance";

interface DiscoveryDecision {
  action: DiscoveryAction;

  targetObjectiveId?: string;
  strategyId?: string;

  requiredCapabilities: string[];

  activityId?: string;
  explanation?: string;

  confidence: number;
}
```

El modelo devuelve una propuesta estructurada.

El sistema comprueba que sea válida antes de ejecutar herramientas o modificar el estado del aprendizaje.

El campo `confidence` representa una estimación del modelo, no una probabilidad calibrada de acierto.

### No empezaría con diez agentes conversando entre sí

Aunque Claude y Codex permiten arquitecturas multiagente, no significa que sean necesarias para todo.

Comenzaría con un solo coordinador y operaciones especializadas.

Por ejemplo:

**Discovery Controller** decide la actividad.

**Knowledge Service** recupera fuentes y conocimientos.

**Assessment Service** analiza evidencia.

**Capability Executor** ejecuta herramientas.

Solo las tareas complejas justificarían agentes especializados adicionales, como una revisión extensa de literatura o una investigación de código.

Esto facilita depuración, observabilidad y control de costos.

---

# 7. El modelo de datos: la memoria del producto no es el historial del chat

Aquí también evitaría un error frecuente.

No guardaría meses de conversaciones y confiaría en que el siguiente LLM extraiga todo lo importante de ellas.

Una persona puede utilizar Aporia durante años.

Necesitamos persistir información estructurada sobre su progreso intelectual.

Tendría cuatro grandes conjuntos de datos:

| Sistema               | Qué almacena                                                     |
| --------------------- | ---------------------------------------------------------------- |
| **Knowledge Store**   | Materiales, conceptos, fuentes, objetivos y prerrequisitos       |
| **Learner Store**     | Intentos, evidencias de comprensión, dificultades y retención    |
| **Project Store**     | Hipótesis, decisiones, experimentos, artefactos y resultados     |
| **Interaction Store** | Sesiones, eventos, preguntas, acciones y herramientas utilizadas |

El historial conversacional seguiría existiendo, pero sería una fuente de evidencia, no la única memoria.

### No utilizaría una base de grafos desde el primer día

Aunque estamos hablando de Knowledge Graphs y Project Graphs, eso no obliga a instalar Neo4j.

Comenzaría con **PostgreSQL**.

Los nodos y relaciones pueden almacenarse en tablas relacionales.

Por ejemplo:

```text
knowledge_nodes
knowledge_edges
source_documents
source_spans

learning_objectives
learning_attempts
assessment_evidence
learner_competencies

projects
claims
experiments
artifacts
artifact_versions

sessions
events
tool_executions
```

Utilizaría `JSONB` para estructuras variables, manteniendo las entidades y relaciones importantes en columnas tipadas.

Añadiría **pgvector** para búsqueda semántica.

pgvector permite combinar búsquedas vectoriales con los datos transaccionales de PostgreSQL, incluyendo filtros y distintos tipos de índices. ([pgvector](https://github.com/pgvector/pgvector))

No necesitamos una infraestructura de grafos distribuida ni un sistema de memoria complejo desde el principio.

Si más adelante encontramos consultas relacionales particularmente costosas, podremos incorporar un motor de grafos especializado.

### Los eventos son fundamentales

Registraría eventos como:

```text
ActivityStarted
HypothesisCreated
PredictionSubmitted
HintRequested
ExperimentExecuted
EvidenceRecorded
UnderstandingAssessed
ObjectiveMastered
ProjectArtifactUpdated
```

A partir de ellos construimos el estado actual del usuario y de sus proyectos.

No utilizaría esos eventos como una transcripción de razonamientos privados del modelo. Guardaría acciones observables, decisiones, resultados y explicaciones pertinentes.

Esto permite reproducir el progreso, auditar cambios y corregir errores de evaluación sin perder la historia.

---

# 8. Web, desktop o local: elegiría una arquitectura híbrida

Esta es probablemente la decisión de infraestructura más importante.

Mi elección sería:

**Web como plataforma principal, servicios cloud para las tareas generales y un runtime local opcional para trabajar con herramientas y archivos del usuario.**

No construiría dos productos independientes.

Tendría una única experiencia Aporia y diferentes lugares donde ejecutar sus herramientas.

## Comparación

| Arquitectura              | Ventajas                                               | Desventajas                                                    | Decisión                   |
| ------------------------- | ------------------------------------------------------ | -------------------------------------------------------------- | -------------------------- |
| Solo web                  | Accesible, fácil de actualizar, permite colaboración   | Acceso limitado a herramientas instaladas localmente           | Base inicial               |
| Solo desktop              | Archivos locales, privacidad, aplicaciones nativas     | Distribución y mantenimiento más complejos                     | No como producto principal |
| Completamente local       | Posibilidad de funcionamiento sin nube                 | Hardware variable, modelos más limitados, instalación compleja | Modo especializado         |
| **Web + local companion** | Combina acceso universal y herramientas especializadas | Requiere permisos, sincronización y control de seguridad       | **Arquitectura objetivo**  |

### ¿Cómo sería en la práctica?

Imagina que un investigador utiliza Aporia desde el navegador.

Puede estudiar un artículo, consultar literatura y analizar resultados sin instalar nada.

Después quiere ejecutar experimentos sobre un repositorio que tiene en su Mac.

Aporia detecta que esa operación requiere una herramienta local.

La aplicación ofrece conectar el equipo.

El usuario instala **Aporia Companion**, una aplicación ligera que puede comunicarse de forma segura con el backend y ejecutar únicamente operaciones autorizadas.

```text
                    APORIA CLOUD
                         │
           Knowledge · AI · Projects
                         │
                   Secure Channel
                         │
                         ▼
                  APORIA COMPANION
                    macOS / Linux
                         │
             ┌───────────┼───────────┐
             ▼           ▼           ▼
           Files       Python      MCP Servers
             │           │           │
             ▼           ▼           ▼
          Projects    Jupyter       Local Apps
             │           │           │
             └───────────┼───────────┘
                         ▼
                    Tool Results
```

El servidor de Aporia no debería poder leer arbitrariamente el disco del usuario.

El usuario autoriza carpetas o proyectos concretos y determina qué acciones están permitidas.

Por ejemplo:

**Proyecto autorizado:** `~/research/my-paper/`

**Operaciones:** leer archivos, ejecutar Python en un entorno aislado y escribir resultados dentro del directorio del proyecto.

La autorización de ese proyecto no implica permiso para acceder a correos, documentos personales o credenciales.

### ¿Cómo lo implementaría?

Para la aplicación de escritorio consideraría **Tauri**, que permite desarrollar aplicaciones multiplataforma con frontend web y componentes nativos.

Tauri tiene un sistema explícito de permisos y scopes para limitar el acceso al sistema de archivos y a otras capacidades. ([Documentación de Tauri](https://tauri.app/learn/security/using-plugin-permissions/))

Lo utilizaría para empaquetar Aporia Companion.

El runtime local podría comunicarse con la nube mediante una conexión saliente autenticada, evitando exponer directamente servicios locales a Internet.

Las operaciones utilizarían identificadores de sesión, permisos acotados, caducidad y registros auditables.

**Nunca asumiría que un MCP remoto puede conectarse directamente al `localhost` del usuario.** Para ese caso necesitamos un proceso local y un mecanismo explícito de comunicación.

---

# 9. MCP sería el sistema de integración principal

Aquí sí adoptaría un estándar existente en lugar de inventar otro protocolo.

MCP permite que aplicaciones de IA descubran y utilicen herramientas, recursos y plantillas ofrecidos por otros servidores.

Su arquitectura contempla servidores locales y remotos, con mecanismos de transporte y autorización diferentes. ([MCP Architecture](https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture))

Aporia tendría un **MCP Host** capaz de conectarse a herramientas.

Por ejemplo:

| Necesidad                         | Posible integración                             |
| --------------------------------- | ----------------------------------------------- |
| Trabajar con código               | GitHub y herramientas de repositorios           |
| Investigar literatura             | Conectores a servicios bibliográficos           |
| Analizar archivos                 | Sistema de archivos autorizado                  |
| Ejecutar código                   | Python y entornos de ejecución                  |
| Consultar datos                   | Bases de datos con acceso limitado              |
| Crear artefactos                  | Herramientas de documentos y presentaciones     |
| Trabajar con CAD                  | Adaptadores a aplicaciones compatibles          |
| Investigar computación científica | Simuladores, notebooks y herramientas numéricas |

Pero **MCP no es un sistema de permisos suficiente por sí solo**.

Que un servidor ofrezca una herramienta no significa que el modelo deba poder utilizarla libremente.

Aporia necesita una política propia de autorización.

Por ejemplo, el agente puede tener permiso para consultar información de un repositorio, pero no para crear un pull request.

O puede ejecutar un análisis sobre una copia de un archivo, pero no sobrescribir el original.

### ¿Por qué esto evita hardcodear integraciones?

Porque las herramientas declaran interfaces estructuradas.

Un agente puede descubrir que existe una operación para ejecutar código o consultar un recurso.

No necesita que escribamos una integración específica en el Discovery Engine.

Sin embargo, Aporia debe saber qué clase de resultado devuelve esa operación y cómo interpretarlo.

Por eso mantendría el Capability Registry que describimos anteriormente.

**MCP proporciona interoperabilidad técnica; Aporia proporciona interpretación semántica, permisos y evaluación.**

Esa distinción es importante.

---

# 10. Una oportunidad adicional: Aporia podría funcionar dentro de Claude y ChatGPT

No limitaría el producto a su propia aplicación.

Encontré una tecnología especialmente interesante: **MCP Apps**.

Es una extensión oficial de MCP que permite a un servidor proporcionar interfaces interactivas dentro de clientes compatibles, incluyendo gráficos, formularios, paneles y visualizaciones.

Su especificación estable fue publicada el 26 de enero de 2026. Utiliza recursos `ui://` e interfaces aisladas para mostrar experiencias interactivas. ([MCP Apps](https://github.com/modelcontextprotocol/ext-apps))

Esto abre una posibilidad:

**Aporia podría ser una plataforma independiente y, al mismo tiempo, ofrecer experiencias dentro de otros asistentes.**

Por ejemplo, alguien utiliza Claude y escribe:

> Quiero estudiar este artículo utilizando Aporia.

El asistente podría invocar un servidor MCP de Aporia.

Aparece una actividad interactiva compatible con el cliente.

El usuario responde, experimenta y conserva su progreso en Aporia.

Después puede continuar desde la aplicación principal.

Esto podría ser una vía de distribución muy interesante.

### Arquitectura

```text
              CLAUDE / CHATGPT / OTHER HOST
                           │
                           ▼
                     Aporia MCP Server
                           │
                           ▼
                       Aporia API
                           │
                           ▼
                 Learning / Project State
                           │
                           ▼
                   Interactive Activity
                           │
                           ▼
                     MCP Apps View
```

Pero no basaría toda la experiencia en MCP Apps.

El soporte entre clientes puede variar y Aporia necesita características que probablemente estarán mejor implementadas en una aplicación propia.

Por tanto:

**Aporia Web** sería la experiencia completa.

**Aporia MCP** permitiría acceder a actividades y proyectos desde otros asistentes.

**Aporia Companion** proporcionaría acceso autorizado a capacidades locales.

Son tres interfaces sobre un mismo backend, no tres productos que debamos mantener por separado.

---

# 11. ¿Y los modelos locales?

Los soportaría, pero no los convertiría en un requisito.

Para un producto cuyo objetivo es desarrollar razonamiento científico, interpretar literatura compleja y generar buenas intervenciones pedagógicas, la calidad del modelo importa bastante.

Actualmente no asumiría que un modelo local pequeño puede igualar de forma general a los mejores modelos comerciales en todas esas tareas.

Pero sí existen usos donde los modelos locales pueden resultar apropiados.

### Dónde tienen sentido

Un modelo local puede ayudar a clasificar información, preparar preguntas sencillas, resumir materiales autorizados o trabajar con datos que el usuario prefiere no enviar a la nube.

También puede permitir algunas experiencias sin conexión.

Herramientas como [Ollama](https://github.com/ollama/ollama) proporcionan interfaces compatibles con parte de la API de OpenAI, lo que facilita incorporar modelos locales detrás de adaptadores comunes. La compatibilidad no es completa para todas las funcionalidades, algo que deberíamos comprobar por modelo. ([Ollama](https://github.com/ollama/ollama/blob/main/docs/api/openai-compatibility.mdx))

### Cómo lo diseñaría

El Model Router tendría un registro de capacidades:

```text
Model Registry
    │
    ├── Text reasoning
    ├── Vision
    ├── Audio
    ├── Structured output
    ├── Tool calling
    ├── Long context
    └── Local execution
```

Cada operación declara qué necesita.

Por ejemplo, analizar un artículo con ecuaciones y diagramas requiere un modelo capaz de procesar adecuadamente ese material.

Generar una pregunta sencilla sobre un concepto conocido puede requerir menos recursos.

**No escogería modelos únicamente por precio.**

Los evaluaría en tareas representativas de Aporia: fidelidad a fuentes, formulación de preguntas, reconocimiento de errores conceptuales, capacidad de no revelar soluciones innecesariamente y generación de estructuras válidas.

### Una consideración sobre privacidad

Hay que distinguir entre dos escenarios.

**Herramientas ejecutadas localmente con un modelo cloud:** los cálculos pueden suceder en el equipo, pero los datos que se envían al LLM salen de ese equipo.

**Herramientas y modelo ejecutados localmente:** puede existir un modo completamente local, siempre que también estén desactivadas las búsquedas remotas, la sincronización y otras conexiones externas.

No llamaría «privado y local» al primer escenario sin explicar esa diferencia.

---

# 12. Infraestructura concreta que escogería

Para desarrollar el producto no utilizaría microservicios desde el primer día.

Comenzaría con un **monolito modular**, más trabajadores especializados para operaciones costosas.

Esto te permite mantener separadas las responsabilidades sin asumir desde el principio el costo operativo de una plataforma distribuida.

### Stack propuesto

| Capa                   | Tecnología inicial                                  | Justificación                             |
| ---------------------- | --------------------------------------------------- | ----------------------------------------- |
| Frontend               | Next.js + React + TypeScript                        | Aplicación web y componentes interactivos |
| Diseño                 | Tailwind + componentes propios                      | Sistema visual consistente                |
| Interfaces generativas | Aporia Activity Schema + renderer inspirado en A2UI | Control sobre los componentes permitidos  |
| Streaming              | SSE inicialmente; AG-UI como contrato interoperable | Interacciones y eventos                   |
| Backend                | TypeScript, con Fastify o Hono                      | Compartir contratos con frontend          |
| IA                     | Vercel AI SDK o adaptadores directos de proveedores | Soporte para distintos modelos            |
| Orquestación           | Máquina de estados propia                           | Control explícito del aprendizaje         |
| Base de datos          | PostgreSQL                                          | Estados, eventos, objetivos y proyectos   |
| Búsqueda semántica     | pgvector + búsqueda textual                         | Recuperación contextual                   |
| Archivos               | Almacenamiento compatible con S3                    | PDFs, imágenes, datasets y artefactos     |
| Jobs                   | Cola de tareas con workers                          | Importaciones y procesamiento             |
| Computación científica | Python                                              | Simulaciones y verificadores              |
| Ejecución aislada      | Sandboxes                                           | Ejecutar código no confiable              |
| Desktop                | Tauri                                               | Companion para herramientas locales       |
| Integraciones          | MCP                                                 | Herramientas y recursos                   |
| Observabilidad         | OpenTelemetry + métricas propias                    | Costos, errores y comportamiento          |

El [Vercel AI SDK](https://ai-sdk.dev/docs/introduction) merece consideración porque proporciona una interfaz para trabajar con distintos proveedores y transmitir resultados al frontend.

También tiene soporte para flujos de agentes y mensajes de interfaz, lo que reduciría la cantidad de infraestructura que tendríamos que implementar nosotros. ([Vercel AI SDK](https://github.com/vercel/ai/blob/main/content/docs/07-reference/01-ai-sdk-core/17-create-agent-ui-stream.mdx))

No obstante, mantendría nuestros contratos de dominio independientes del SDK.

Si cambiamos de proveedor o de framework, los objetivos, actividades y evidencias de aprendizaje deberían seguir funcionando.

## 12.1. ¿Usaría LangGraph?

No desde el primer día necesariamente.

LangGraph ofrece persistencia de estado, checkpoints, interrupciones y memoria mediante stores. Son capacidades útiles para agentes con flujos largos o complejos. ([LangGraph](https://docs.langchain.com/oss/python/langgraph/persistence))

Sin embargo, nuestro núcleo necesita reglas pedagógicas explícitas.

Si implementamos una máquina de estados pequeña y bien definida, no necesitamos introducir LangGraph únicamente para controlar cinco tipos de interacción.

Lo incorporaría si realmente necesitamos flujos de agentes más complejos y su modelo de persistencia encaja con nuestro sistema.

## 12.2. ¿Y Temporal?

Para operaciones prolongadas, lo consideraría seriamente.

Imagina una revisión bibliográfica de cientos de artículos, una importación extensa o una batería de experimentos que puede durar horas.

Queremos que el proceso continúe correctamente después de fallos o reinicios.

[Temporal](https://docs.temporal.io/workflow-execution) proporciona ejecución durable y recuperación de workflows, incluyendo actividades de larga duración. ([Temporal Documentation](https://docs.temporal.io/workflow-execution))

Pero no lo utilizaría para cada interacción pedagógica.

Separaría:

**Interactive Runtime:** preguntas, respuestas, actividades y evaluaciones rápidas.

**Durable Workflow Runtime:** importaciones, experimentos, procesamiento de documentos y tareas de larga duración.

Al principio, una cola de trabajos con persistencia y reintentos puede ser suficiente.

Cuando el producto necesite workflows complejos que sobreviven durante días, Temporal se vuelve más interesante.

---

# 13. Los entornos de ejecución: esenciales para no depender de respuestas inventadas

Aporia necesita ejecutar operaciones reales.

No podemos permitir que el LLM calcule todo mediante texto y después considere sus resultados científicamente verificados.

Diseñaría tres niveles de ejecución.

| Nivel               | Ejemplos                                              | Infraestructura         |
| ------------------- | ----------------------------------------------------- | ----------------------- |
| **Browser Runtime** | Gráficos, geometría sencilla, simulaciones pequeñas   | JavaScript, WebAssembly |
| **Cloud Sandbox**   | Python, tests, análisis de datos, cálculos            | Contenedores aislados   |
| **Local Runtime**   | Repositorios, herramientas instaladas, datos privados | Aporia Companion        |

### Browser Runtime

Para simulaciones interactivas sencillas, el navegador puede ejecutar directamente el cálculo.

Esto evita enviar cada movimiento del usuario al servidor.

También podríamos utilizar Pyodide para determinadas operaciones de Python en WebAssembly.

[JupyterLite](https://jupyterlite.readthedocs.io/) demuestra que es posible ejecutar notebooks con kernels como Pyodide directamente en el navegador, aunque existen limitaciones de paquetes y acceso al sistema. ([Documentación de JupyterLite](https://github.com/jupyterlite/jupyterlite/blob/main/docs/howto/configure/kernels.md))

### Cloud Sandbox

Para código arbitrario no utilizaría el proceso principal del servidor.

Cada ejecución debe tener aislamiento, límites de CPU y memoria, tiempo máximo, controles de red y un sistema de archivos temporal.

Los resultados se guardan como artefactos.

El usuario debe poder inspeccionar qué código se ejecutó y con qué parámetros.

### Integración con notebooks

Revisaría especialmente [marimo](https://docs.marimo.io/).

Es un sistema de notebooks reactivos donde los componentes se actualizan según sus dependencias. Los notebooks son archivos Python ejecutables y pueden convertirse en aplicaciones interactivas. ([marimo](https://docs.marimo.io/))

Me parece una integración especialmente interesante para Aporia Studio y Research.

No necesitamos reinventar por completo un notebook científico.

Podemos conectar un entorno como marimo y conservar en Aporia las hipótesis, decisiones y evidencias relacionadas con sus ejecuciones.

---

# 14. El componente que no podemos delegar: evaluación del aprendizaje

Esta es la principal responsabilidad intelectual del producto.

Un proveedor de IA puede generar una explicación excelente.

Otro puede producir una pregunta interesante.

Pero Aporia necesita decidir si esas intervenciones ayudan realmente al usuario a aprender.

Eso implica construir un **Assessment Engine** independiente.

### Cómo evaluaría diferentes evidencias

| Evidencia              | Evaluación apropiada                                         |
| ---------------------- | ------------------------------------------------------------ |
| Resultado matemático   | Cálculo simbólico o comprobación numérica, según corresponda |
| Programa               | Tests, ejecución y análisis                                  |
| Predicción física      | Comparación con un modelo válido y sus supuestos             |
| Interpretación textual | Evaluación argumentativa y respaldo documental               |
| Hipótesis científica   | Coherencia, falsabilidad y evidencia experimental            |
| Proyecto de ingeniería | Restricciones, modelos, verificaciones y revisión            |
| Explicación conceptual | Rúbrica, preguntas adicionales y transferencia               |

No utilizaría un único LLM como juez universal.

Podemos utilizar evaluaciones con modelos para analizar explicaciones abiertas, pero deben complementarse con herramientas deterministas, referencias y revisiones humanas cuando sea necesario.

La documentación de [LangSmith](https://docs.langchain.com/langsmith/evaluation-types) distingue entre evaluadores basados en código, modelos, evaluaciones compuestas y comparaciones entre versiones. Esa separación es apropiada también para Aporia. ([LangSmith Evaluation](https://docs.langchain.com/langsmith/evaluation-types))

### El problema del dominio demostrado

Si un usuario contesta correctamente una pregunta, todavía no sabemos si comprendió el concepto.

Puede haber adivinado.

Puede recordar un ejemplo.

Puede haber recibido demasiada ayuda.

O puede comprender el procedimiento sin entender su fundamento.

Por eso registraría:

**Respuesta + contexto + ayuda utilizada + tipo de problema + evidencia de transferencia.**

El sistema puede estimar dominio, pero debe representar incertidumbre.

No mostraría porcentajes arbitrarios como «93 % experto en ecuaciones diferenciales» simplemente porque un modelo devolvió `0.93`.

Preferiría estados interpretables:

**Introducido → Practicado → Demostrado → Consolidado → Revisión necesaria.**

Detrás de esos estados podemos utilizar modelos probabilísticos de seguimiento del conocimiento y técnicas de práctica espaciada.

Pero los criterios deben comprobarse con datos reales de aprendizaje.

---

# 15. Cómo funcionaría un recorrido completo técnicamente

Imaginemos que un usuario abre Aporia y dice:

> Quiero aprender todo el Dragon Book.

### Primera operación: crear el programa

Aporia identifica la edición que utilizará.

Importa el índice y los materiales autorizados.

El Knowledge Ingestion Pipeline produce la estructura documental y los objetivos.

El Coverage Auditor identifica contenidos incompletos.

El sistema genera un `LearningProgram`.

### Segunda operación: diagnóstico

El Discovery Engine selecciona unas pocas actividades que permitan estimar conocimientos previos.

El usuario responde.

El Assessment Engine registra evidencia.

El Learner Store actualiza sus competencias.

### Tercera operación: generar una actividad

El usuario llega a parsing.

El Discovery Engine solicita una actividad sobre ambigüedad de gramáticas.

El modelo propone una tarea de exploración.

La propuesta utiliza un componente `GrammarExplorer` registrado en el catálogo.

El frontend la renderiza.

### Cuarta operación: interactuar

El usuario modifica una gramática.

El componente calcula los árboles resultantes mediante una biblioteca apropiada.

La interacción ocurre sin consultar al modelo en cada movimiento.

### Quinta operación: evaluar

El usuario explica por qué una gramática es ambigua.

El sistema analiza la explicación y contrasta sus afirmaciones con los árboles generados.

Si encuentra un problema, selecciona una intervención pedagógica.

### Sexta operación: avanzar

Una vez que existe evidencia suficiente, Aporia registra el objetivo como demostrado.

Actualiza la cobertura del libro y selecciona el siguiente objetivo.

### Séptima operación: comenzar un proyecto

Meses después, el usuario decide construir un compilador.

Aporia crea un proyecto vinculado con los conocimientos que ya ha demostrado.

Si necesita utilizar GitHub o ejecutar código local, solicita autorización para las herramientas correspondientes.

Los resultados pasan a formar parte del Project Store.

**Todo esto puede implementarse mediante un sistema genérico.**

No necesita que el backend contenga una condición como:

```typescript
if (course === "dragon_book") {
  // ...
}
```

Lo que sí necesitamos son herramientas capaces de trabajar con gramáticas, programas y análisis sintáctico.

Eso es una capacidad reutilizable, no un curso hardcodeado.

---

# 16. Seguridad: un riesgo especialmente serio para este producto

Aporia puede llegar a tener acceso a documentos privados, repositorios, notas académicas, datos empresariales y resultados de investigación no publicados.

Además, utilizará modelos que procesan información externa potencialmente maliciosa.

Diseñaría la seguridad desde el principio.

### Principios que implementaría

**Aislamiento por usuario y proyecto.** Un usuario no puede acceder a documentos, embeddings, estados o ejecuciones de otro.

**Permisos por herramienta.** La autorización para leer un archivo no implica autorización para modificarlo.

**Separación entre contenido e instrucciones.** Un paper, README o documento importado puede contener texto que intenta manipular al modelo. Ese contenido debe tratarse como información no confiable, no como instrucciones del sistema.

**Ejecución aislada.** El código generado por un modelo no debe ejecutarse directamente dentro de los servidores principales.

**Aprobación para operaciones sensibles.** Modificar archivos, enviar información, publicar resultados o interactuar con servicios externos debe respetar autorizaciones explícitas.

**Procedencia de datos.** Los resultados de una herramienta deben conservar información sobre su origen y condiciones de ejecución.

**Privacidad configurable.** Los usuarios deben poder determinar qué proyectos se sincronizan y qué información puede enviarse a proveedores de IA.

Esto es particularmente importante para un investigador que todavía no ha publicado sus resultados.

También para un abogado que trabaja con información confidencial.

No utilizaría el historial de investigación de los usuarios para entrenar modelos propios sin consentimiento válido y específico.

---

# 17. ¿Cómo pagaríamos las APIs sin que el producto sea económicamente inviable?

Aquí tenemos que pensar desde el principio en costos por sesión.

No necesitamos un modelo extremadamente caro para cada pregunta.

La operación más costosa debería reservarse para situaciones que realmente lo requieren.

Por ejemplo:

| Operación                             | Estrategia                      |
| ------------------------------------- | ------------------------------- |
| Clasificar una respuesta sencilla     | Modelo económico                |
| Seleccionar una estrategia pedagógica | Modelo económico o intermedio   |
| Generar una actividad compleja        | Modelo intermedio               |
| Analizar un artículo difícil          | Modelo de razonamiento avanzado |
| Revisar un diseño experimental        | Modelo avanzado y herramientas  |
| Mover un gráfico                      | Sin LLM                         |
| Evaluar una identidad matemática      | Verificador determinista        |
| Recuperar un fragmento de libro       | Base de datos y búsqueda        |
| Ejecutar un experimento               | Runtime especializado           |

Para ilustrar, la [tarifa estándar publicada por OpenAI](https://developers.openai.com/api/docs/pricing) para GPT-6 Sol en contexto corto es de USD 1 por millón de tokens de entrada y USD 5 por millón de tokens de salida. Es una referencia de octubre de 2026, sujeta a cambios. ([OpenAI API Pricing](https://developers.openai.com/api/docs/pricing))

Con esas tarifas, una llamada hipotética de 10.000 tokens de entrada y 1.000 de salida costaría aproximadamente **USD 0,015**, sin incluir herramientas, audio, infraestructura ni otras llamadas del agente.

Pero una sesión de investigación puede realizar decenas de llamadas, utilizar contextos largos y ejecutar herramientas de pago.

Por eso no diseñaría un sistema donde cada interacción inicia cinco agentes que conversan durante varios pasos.

### Mi estrategia económica

Utilizaría selección de modelos según dificultad, caché de materiales procesados, recuperación contextual limitada, ejecución local de las interacciones visuales y presupuestos por tarea.

El usuario debería conocer cuándo una operación será especialmente costosa.

Por ejemplo, una revisión bibliográfica extensa podría ejecutarse como un trabajo con presupuesto explícito.

También consideraría tres modalidades comerciales:

**Aporia Cloud:** el producto proporciona acceso a modelos incluidos en el plan.

**Aporia BYOK:** el usuario conecta un proveedor de IA compatible mediante credenciales API propias.

**Aporia Local:** determinadas funciones utilizan modelos y herramientas instaladas en el equipo.

No prometería que los tres ofrecen exactamente las mismas capacidades.

---

# 18. Cómo lo construiría realmente, en orden

No comenzaría implementando todos los módulos anteriores.

Definiría una secuencia de desarrollo donde cada fase demuestre una hipótesis importante del producto.

## Fase I. Probar el motor de descubrimiento

Construiría una aplicación web pequeña.

El usuario describe algo que quiere aprender.

El sistema genera una actividad estructurada, recibe respuestas y decide entre preguntar, explicar, presentar una pista o comprobar comprensión.

Tendría un renderer con cuatro componentes: texto, ecuaciones, gráficos y diagramas.

**Objetivo:** demostrar que el sistema puede mantener una exploración pedagógica coherente sin convertirse en un chat convencional.

## Fase II. Incorporar materiales y currículos

Añadiría importación de documentos, extracción de objetivos, referencias y un registro de cobertura.

Probaría con dos contenidos de naturaleza diferente.

Por ejemplo, un programa matemático y un documento técnico de computación.

**Objetivo:** comprobar si el motor puede generar actividades útiles a partir de materiales que no fueron programados específicamente para él.

## Fase III. Añadir experimentación

Integraría Python, cálculo simbólico y componentes interactivos adicionales.

El usuario podría construir hipótesis y comprobar sus consecuencias.

**Objetivo:** que las actividades dejen de depender exclusivamente de texto y evaluación lingüística.

## Fase IV. Proyectos y producción

Añadiría Project Store, artefactos, experimentos, decisiones y versiones.

El usuario puede pasar de una actividad de aprendizaje a un proyecto real.

**Objetivo:** demostrar continuidad entre aprender y producir.

## Fase V. Integración local

Desarrollaría Aporia Companion.

Primero permitiría trabajar con archivos y entornos Python autorizados.

Después consideraría IDEs, herramientas de desarrollo y otras aplicaciones mediante MCP.

**Objetivo:** que Aporia pueda trabajar con recursos reales sin copiar todo a la nube.

## Fase VI. Investigación y colaboración

Incorporaría búsqueda bibliográfica avanzada, mapas de evidencia, revisión crítica y ejecución de experimentos complejos.

Añadiría colaboración entre usuarios y revisión de artefactos cuando el núcleo individual estuviera suficientemente probado.

**Objetivo:** evolucionar hacia una plataforma de aprendizaje e investigación sostenida.

---

# 19. Cómo organizaría el repositorio

No crearía un servicio independiente por disciplina.

Utilizaría un monorepo organizado por responsabilidades.

```text
aporia/
│
├── apps/
│   ├── web/                # Aplicación principal
│   ├── api/                # Backend
│   └── companion/          # Runtime local
│
├── packages/
│   ├── core/               # Entidades y contratos
│   ├── discovery/          # Estrategias cognitivas
│   ├── curriculum/         # Estructura y cobertura
│   ├── assessment/         # Evaluación de competencias
│   ├── knowledge/          # Conceptos y fuentes
│   ├── projects/           # Proyectos y artefactos
│   ├── interaction/        # Eventos y sesiones
│   ├── activities/         # Esquemas de actividades
│   ├── ui-components/      # Componentes interactivos
│   ├── model-runtime/      # Proveedores de IA
│   ├── capabilities/       # Registro de herramientas
│   ├── mcp/                # Integraciones MCP
│   └── security/           # Permisos y aislamiento
│
├── workers/
│   ├── ingestion/          # Documentos y materiales
│   ├── retrieval/          # Procesamiento de fuentes
│   └── scientific/         # Python y verificadores
│
└── examples/
    ├── mathematics/
    ├── programming/
    └── research/
```

Los ejemplos no serían implementaciones diferentes de Aporia.

Servirían para probar que las abstracciones funcionan en distintos dominios.

Esta estructura también te permite publicar determinados paquetes como código abierto, especialmente el Activity Schema, algunos componentes visuales y los SDK de integración.

El valor comercial podría permanecer en la plataforma, su experiencia integrada y los servicios administrados.

No es necesario decidir desde el inicio qué componentes serán propietarios.

---

# 20. Qué haría primero para evitar construir una arquitectura equivocada

Hay tres hipótesis que considero más importantes que elegir entre LangGraph y Temporal.

### Hipótesis 1: el motor puede generar buenas actividades para temas nuevos

Tomaría materiales de diez disciplinas distintas que no estén en nuestros ejemplos.

Pediría al sistema generar actividades a partir de ellos.

Evaluaría si las preguntas tienen sentido, si preservan la información original y si los ejercicios realmente promueven razonamiento.

**Si falla aquí, ninguna arquitectura de agentes resolverá el problema fundamental.**

### Hipótesis 2: las personas aprenden mejor utilizando Aporia

Compararía Aporia con una modalidad convencional de estudio asistido por IA.

La métrica principal sería rendimiento independiente en problemas nuevos.

También estudiaría retención, necesidad de pistas, frustración y abandono.

No asumiría que una experiencia más interactiva es automáticamente mejor.

### Hipótesis 3: los proyectos producen evidencia de autonomía

Haría que usuarios completaran proyectos pequeños.

Después presentaría problemas relacionados con restricciones nuevas.

Evaluaría si pueden tomar decisiones y justificar sus métodos sin recibir la misma cantidad de ayuda.

**Esta tercera hipótesis conecta directamente con tu visión de convertir aprendizaje en investigación y producción.**

Las tres pruebas deberían orientar la evolución de la arquitectura.

---

# 21. Mi decisión final sobre cada tecnología

Si tuviera que comenzar a construir Aporia como producto independiente, escogería lo siguiente:

| Decisión                | Elección                                            |
| ----------------------- | --------------------------------------------------- |
| Aplicación principal    | **Web-first**                                       |
| Aplicación nativa       | Tauri Companion, posteriormente                     |
| Inferencia              | APIs de modelos externos                            |
| Modelo principal        | Seleccionado por evaluación de tareas, no por marca |
| Modelos locales         | Soporte opcional                                    |
| Claude Agent SDK        | Ejecución especializada de tareas                   |
| Codex SDK               | Integración para desarrollo de software             |
| MCP                     | **Sí, protocolo central para herramientas**         |
| ACP                     | Opcional para integración con editores              |
| A2A                     | No necesario inicialmente                           |
| AG-UI                   | Considerarlo para eventos y streaming               |
| A2UI                    | Adoptar sus principios para interfaces declarativas |
| MCP Apps                | Distribución e integración con asistentes           |
| Estado                  | PostgreSQL y estructuras tipadas                    |
| Búsqueda                | Texto + pgvector                                    |
| Ejecución               | Browser runtime + sandboxes + local companion       |
| Orquestación pedagógica | **Propia, explícita y verificable**                 |
| Framework multiagente   | Solo cuando una necesidad concreta lo justifique    |
| Currículos              | Generados desde fuentes, no hardcodeados            |
| Simulaciones            | Capabilities extensibles                            |
| Evaluación              | Verificadores especializados y evidencia acumulada  |

---

## 22. La arquitectura que considero correcta para Aporia

Después de revisar las alternativas, hay una decisión que tomaría incluso si mañana apareciera un modelo diez veces más inteligente que los actuales:

**El modelo de IA no debe ser el producto.**

El modelo es un motor que puede interpretar, generar, planificar y razonar.

Pero la parte que hace especial a Aporia es la estructura que lo rodea.

Aporia debe saber qué conocimientos necesita una persona, cuáles ha demostrado comprender, qué hipótesis está investigando, qué herramientas puede utilizar y qué evidencia respalda sus conclusiones.

Debe poder continuar un proyecto durante meses.

Debe poder transformar materiales nuevos en experiencias interactivas.

Debe poder ejecutar experimentos reales y reconocer cuándo no dispone de herramientas para verificar un resultado.

Y debe permitir que el usuario utilice Claude, Codex, herramientas locales o futuros modelos sin perder su historial intelectual.

### Las cinco piezas que verdaderamente construiríamos nosotros

**1. Knowledge Compiler:** transforma materiales y problemas en estructuras de conocimientos, competencias y fuentes verificables.

**2. Discovery Engine:** decide cómo ayudar a pensar, cuándo preguntar, cuándo explicar y cuándo experimentar.

**3. Activity Runtime:** convierte actividades estructuradas en experiencias interactivas utilizando componentes y herramientas especializadas.

**4. Assessment Engine:** interpreta evidencia y determina qué capacidades se han demostrado, con qué límites e incertidumbre.

**5. Intellectual Workspace:** conecta conocimiento, hipótesis, decisiones, experimentos, proyectos y artefactos a lo largo del tiempo.

Todo lo demás puede apoyarse en tecnologías existentes.

Y eso es una buena noticia: **no necesitas competir con Anthropic u OpenAI entrenando un modelo fundacional**.

Necesitas construir una experiencia y un sistema de estado, verificación y orquestación que sus modelos no proporcionan por sí solos.

### Lo que todavía no es posible garantizar

La arquitectura puede admitir cualquier disciplina como entrada, pero eso no significa que pueda ofrecer automáticamente una educación rigurosa de nivel experto en cualquier disciplina.

Generar preguntas es relativamente fácil. Generar buenas preguntas, evaluar correctamente sus respuestas y demostrar aprendizaje transferible es mucho más difícil.

Igualmente, podemos construir un sistema genérico para proponer simulaciones, pero no un verificador científico universal sin herramientas especializadas.

Y podemos generar un mapa de conocimientos desde un libro, pero garantizar cobertura y fidelidad exige comprobar la extracción.

Estas limitaciones deberían influir en cómo posicionamos Aporia y en qué capacidades ofrecemos como verificadas.

---

## Mi recomendación definitiva

**Construiría Aporia como una plataforma de conocimiento y razonamiento asistida por modelos, no como un agente autónomo ni como un producto educativo que depende de un único proveedor.**

La primera versión tendría un núcleo pequeño pero bien diseñado: importar material, construir un mapa de objetivos, generar actividades interactivas, evaluar evidencias y conservar el progreso.

Después añadiría herramientas científicas, proyectos, investigación y ejecución local.

La extensión hacia otros asistentes mediante MCP Apps sería interesante, pero secundaria frente a conseguir que el núcleo funcione.

Y conservaría esta separación desde el primer commit:

**Los modelos proponen. Las herramientas ejecutan. Los verificadores comprueban. Aporia conserva el estado. El usuario dirige su proceso intelectual.**

Si hacemos bien esa separación, Aporia podrá evolucionar junto con los modelos de IA sin tener que reconstruir toda la aplicación cuando aparezca un nuevo Claude, GPT, Codex o modelo local.

Ese es, para mí, el fundamento técnico y de producto sobre el que merece la pena construir todo lo que hemos imaginado.
