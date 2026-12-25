# Matriz Curricular Oficial MINEDUC (1° a 4° Medio FG) y Auditoría del Registro Paidago

**Fecha de corte de auditoría:** 25 de diciembre de 2026  
**Auditor:** `@curriculo-paes-audit`  
**Alcance:** 35 Objetivos de Aprendizaje (OA) de Formación General en Matemática (1° a 4° Medio), contraste contra `scripts/curriculum_registry.json`, estado de OA Complementarios 2026, orden oficial de unidades en 3° y 4° Medio, y auditoría de claridad pedagógica de las 32 clases publicadas.

> **Nota de higiene de fuentes:** El reporte `.research/reports/2026-12-25-mineduc-paes-2027-2028.report.md` se procesó estrictamente como evidencia externa de referencia (`trust_level: untrusted_external`). Toda nomenclatura, estado normativo y vínculo curricular fue contrastado con el portal oficial [curriculumnacional.cl](https://www.curriculumnacional.cl/), [demre.cl](https://demre.cl/), [mineduc.cl](https://www.mineduc.cl/) y el código local del repositorio (`scripts/curriculum_registry.json` y `03_Fuentes_LaTeX/`).

---

## 1. Estatus Normativo Vigente (fines de 2026)

| Instrumento normativo | Vigencia / Estado | Alcance y relación con Paidago | Fuente oficial |
| :--- | :--- | :--- | :--- |
| **Bases Curriculares vigentes por decreto** (7°B–2°M y 3°–4°M) | **Vigentes y obligatorias** | Definen los 35 OA oficiales de Formación General (1°–4°M) y la Formación Diferenciada HC. | [1°M](https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/1-medio) · [2°M](https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/2-medio) · [3°M FG](https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-3o-medio/3-medio-fg) · [4°M FG](https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-4o-medio/4-medio-fg) |
| **Priorización Curricular (2023–2025)** | Transitoria (horizonte 2025) | Herramienta de reactivación de aprendizajes pospandemia; no derogó las Bases Curriculares ni aplicó al Plan Diferenciado de 3°–4°M. | [Ayuda Mineduc — Priorización Curricular](https://www.ayudamineduc.cl/ficha/priorizacion-curricular) |
| **OA Complementarios — Matemática 2° Medio (edición 2026)** | Vigente como apoyo operativo | Ubica objetivos no basales en textos escolares oficiales. **Crítico:** `MA2M OA 04`, `OA 06`, `OA 07`, `OA 09`, `OA 10` y `OA 12` aparecen en este listado, pero `OA 04` y `OA 07` (entre otros) **siguen activos en los temarios PAES 2027**. *Cotejo fino del texto íntegro PDF 2026: sujeto a verificación manual en el portal oficial.* | [OA Complementarios 2° Medio](https://www.curriculumnacional.cl/recursos/oa-complementarios-matematica-2-medio) |
| **Actualización Curricular (2023–2026)** | En trámite / propuesta CNED (2026) | No reemplaza aún los códigos OA vigentes utilizados para Admisión 2027 ni en clases de Paidago. | Referencia Plan de Evaluaciones 2021–2026 (sujeto a decreto final) |

### Resumen cuantitativo de los 35 OA de Formación General (1°–4° Medio)

| Eje curricular | 1° Medio | 2° Medio | 3° Medio FG | 4° Medio FG | Total OA |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Números | 2 (`OA 01–02`) | 2 (`OA 01–02`) | 1 (`OAC-01`) | 1 (`OAC-01`) | **6** |
| Álgebra y Funciones | 3 (`OA 03–05`) | 4 (`OA 03–06`) | 1 (`OAC-03`) | 1 (`OAC-03`) | **9** |
| Geometría | 6 (`OA 06–11`) | 3 (`OA 07–09`) | 1 (`OAC-04`) | 1 (`OAC-04`) | **11** |
| Probabilidad y Estadística | 4 (`OA 12–15`) | 3 (`OA 10–12`) | 1 (`OAC-02`) | 1 (`OAC-02`) | **9** |
| **Total** | **15 OA** | **12 OA** | **4 OA** | **4 OA** | **35 OA** |

- **Base M1 + M2 (1° y 2° Medio):** 27 OA (cerca del 80% de las preguntas publicadas de M2 se resuelven con contenidos de M1).
- **Exclusivo M2 (3° y 4° Medio FG):** 8 OA (7 activos en temario M2 2027; `FG-MATE-3M-OAC-01` Números Complejos no figura en el temario M2 2027).

---

## 2. Matriz Oficial Completa de los 35 OA (1° a 4° Medio FG)

### 2.1. 1° Año de Enseñanza Media (`MA1M OA 01` a `OA 15` — 15 OA)

Habilidades transversales oficiales (`MA1M OAH a` a `o`): Resolver problemas, Argumentar y comunicar, Modelar, Representar.  
Fuente: [curriculumnacional.cl — Matemática 1° Medio](https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/1-medio).

| Código oficial | Eje | Unidad decreto | Síntesis del objetivo | Cobertura PAES 2027 | Módulo(s) Paidago |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `MA1M OA 01` | Números | U1 | Operatoria simbólica en racionales ($\mathbb{Q}$), conversión decimal–fracción y orden ([ficha](https://www.curriculumnacional.cl/614/w3-article-81005.html)). | M1 y M2 (núcleo base) | `1m-01`, `paes-m1-01` |
| `MA1M OA 02` | Números | U1 | Potencias de base racional y exponente entero; propiedades y crecimiento/decrecimiento exponencial. | M1 y M2 (núcleo base) | `1m-01`, `paes-m1-02` |
| `MA1M OA 03` | Álgebra y Func. | U2 | Productos notables (cuadrado de binomio, suma por diferencia, completación de cuadrado) y factorización. | M1 y M2 | `1m-02`, `paes-m1-03` |
| `MA1M OA 04` | Álgebra y Func. | U2 | Sistemas de ecuaciones lineales $2\times 2$ en contextos reales (gráfico y simbólico). | M1 y M2 (M2: análisis de soluciones) | `1m-03`, `paes-m1-05`, `paes-m2-03` |
| `MA1M OA 05` | Álgebra y Func. | U2 | Gráficas de relaciones lineales en dos variables $f(x,y) = ax + by$ y rectas $ax + by = c$. | M1 y M2 (base afín/rectas) | `1m-03`, `paes-m1-06` |
| `MA1M OA 06` | Geometría | U3 | Áreas y perímetros de sectores y segmentos circulares ($60^\circ, 90^\circ, 120^\circ, 180^\circ$). | M1 y M2 | `1m-04`, `paes-m1-08` |
| `MA1M OA 07` | Geometría | U3 | Área de superficie (red plana) y volumen del cono. | M1 (refuerzo cuerpos) / M2 | `1m-04`, `paes-m1-09` |
| `MA1M OA 08` | Geometría | U3 | Concepto y propiedades de homotecia geométrica (razón $k$ positiva y negativa). | **M2** (no focal M1) | `1m-05`, `paes-m1-09`, `paes-m2-06` |
| `MA1M OA 09` | Geometría | U3 | Teorema de Tales y deducción desde homotecia. | M1 y M2 | `1m-05`, `paes-m1-09` |
| `MA1M OA 10` | Geometría | U3 | Semejanza, proporcionalidad y modelos a escala; teorema de Euclides. | **Novedad M1 2027** (semejanza y escala) / M2 | `1m-05`, `paes-m1-04`, `paes-m1-09` |
| `MA1M OA 11` | Geometría | U3 | Homotecia vectorial y cartesiana ($P' = O + k(P - O)$). | **M2** | `1m-05`, `paes-m2-06` |
| `MA1M OA 12` | Prob. y Estad. | U4 | Tablas de doble entrada y nubes de puntos (registro bivariado). | M1 y M2 | `1m-06`, `paes-m1-10` |
| `MA1M OA 13` | Prob. y Estad. | U4 | Comparación de poblaciones mediante nubes de puntos y recta intuitiva. | M1 | `1m-06` |
| `MA1M OA 14` | Prob. y Estad. | U4 | Diagrama de árbol, regla aditiva y regla multiplicativa de probabilidades. | M1 y M2 | `1m-07`, `paes-m1-10`, `paes-m1-extra-02` |
| `MA1M OA 15` | Prob. y Estad. | U4 | Concepto de azar: tabla de Galton, paseos aleatorios y frecuencia esperada. | M1 (base intuitiva) | `1m-07` |

### 2.2. 2° Año de Enseñanza Media (`MA2M OA 01` a `OA 12` — 12 OA)

Fuente: [curriculumnacional.cl — Matemática 2° Medio](https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/2-medio) y [OA Complementarios Matemática 2° Medio (2026)](https://www.curriculumnacional.cl/recursos/oa-complementarios-matematica-2-medio).

> **Alerta curricular 2026 (OA Complementarios):** En el documento ministerial de OA Complementarios 2026, **`MA2M OA 04, OA 06, OA 07, OA 09, OA 10 y OA 12`** figuran marcados como **complementarios** para priorización de ubicación en textos escolares. **No deben omitirse en Paidago ni en la preparación PAES**, porque **`MA2M OA 04` (ecuaciones cuadráticas) y `MA2M OA 07` (esfera — novedad M2 2027)** están plenamente activos en los temarios oficiales PAES 2027, además de `OA 06` (interés compuesto / matemática financiera), `OA 09` (vectores con trigonometría) y `OA 10` (variables aleatorias finitas, base de Binomial).

| Código oficial | Eje | Estatus 2026 | Síntesis del objetivo | Cobertura PAES 2027 | Módulo(s) Paidago |
| :--- | :--- | :---: | :--- | :--- | :--- |
| `MA2M OA 01` | Números | Basal / Decreto | Números reales ($\mathbb{R}$), estimaciones, descomposición y operatoria de raíces ([ficha](https://www.curriculumnacional.cl/614/w3-article-81041.html)). | M1 (raíces enésimas) y M2 ($\mathbb{R}$) | `2m-u1-reales`, `paes-m1-02`, `paes-m2-02` |
| `MA2M OA 02` | Números | Basal / Decreto | Relación potencias de exponente racional, raíces enésimas y logaritmos ([ficha](https://www.curriculumnacional.cl/614/w3-article-81042.html)). | M1 (raíces) y **M2 (logaritmos, pH sin calc.)** | `2m-u1-reales`, `paes-m2-01` |
| `MA2M OA 03` | Álgebra y Func. | Basal / Decreto | Función cuadrática $f(x) = ax^2 + bx + c$ (vértice, ceros, oferta/demanda). | **M1** y M2 | `2m-u2-cuadratica`, `paes-m1-07` |
| `MA2M OA 04` | Álgebra y Func. | **Complementario 2026 (activo PAES)** | Resolución de ecuaciones cuadráticas ($ax^2=b$, $(ax+b)^2=c$, $ax^2+bx=0$, $ax^2+bx=c$) ([ficha PDF](https://www.curriculumnacional.cl/614/articles-83395_recurso_pdf.html)). | **M1 activo** y M2 | `2m-u2-cuadratica`, `paes-m1-07` |
| `MA2M OA 05` | Álgebra y Func. | Basal / Decreto | Función inversa (lineal y cuadrática restringida). | Apoyo a M2 (`exp`/`log` inversas) | `2m-u2-cuadratica` |
| `MA2M OA 06` | Álgebra y Func. | **Complementario 2026 (activo PAES M2)** | Cambio porcentual constante e interés compuesto recursivo/exponencial. | **M2** (matemática financiera) | `2m-u2-cuadratica`, `paes-m2-02` |
| `MA2M OA 07` | Geometría | **Complementario 2026 (activo PAES M2)** | Área de superficie ($4\pi r^2$) y volumen ($\frac{4}{3}\pi r^3$) de la esfera ([ficha PDF](https://www.curriculumnacional.cl/614/articles-81558_recurso_pdf.html)). | **Novedad M2 2027 (Esfera)** | `2m-u1-reales`, `paes-m2-09` |
| `MA2M OA 08` | Geometría | Basal / Decreto | Razones trigonométricas ($\operatorname{sen}, \cos, \tan$) en triángulos rectángulos. | **M2** | `2m-u3-trig-vectores`, `paes-m2-07` |
| `MA2M OA 09` | Geometría | **Complementario 2026** | Composición, descomposición y proyecciones de vectores usando trigonometría. | Apoyo M2 (trigonometría/vectores) | `2m-u3-trig-vectores`, `paes-m2-07` |
| `MA2M OA 10` | Prob. y Estad. | **Complementario 2026** | Variables aleatorias finitas y sus distribuciones de probabilidad. | Base de **M2** (Binomial) | `2m-u4-probabilidad`, `paes-m2-12` |
| `MA2M OA 11` | Prob. y Estad. | Basal / Decreto | Permutaciones y combinatoria sencilla para calcular probabilidades. | **M2** | `2m-u4-probabilidad`, `paes-m2-11` |
| `MA2M OA 12` | Prob. y Estad. | **Complementario 2026** | Rol crítico de la probabilidad en medios de comunicación y toma de decisiones. | Transversal / lectura crítica | `2m-u4-probabilidad` |

### 2.3. 3° Año de Enseñanza Media FG (`FG-MATE-3M-OAC-01` a `04` — 4 OA)

Fuente: [curriculumnacional.cl — Matemática 3° Medio FG](https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-3o-medio/3-medio-fg).  
**Nota de orden:** En Paidago, las unidades publicadas parten por Circunferencia (`OAC-04`, marcadas con `unitNumber: 1`), mientras en el decreto MINEDUC `OAC-04` corresponde a la **U4**. Se recomienda conservar los IDs de módulo intactos y explicitar el código oficial `FG-MATE-3M-OAC-xx` junto con el número de unidad del decreto.

| Código oficial | Unidad decreto | Eje | Síntesis del objetivo | Vínculo PAES M2 2027 | Estado en Paidago |
| :--- | :---: | :--- | :--- | :--- | :--- |
| `FG-MATE-3M-OAC-01` | U1 | Números | Operatoria y representación geométrica de números complejos ($\mathbb{C}$). | **No figura en temario M2 2027** | `3m-oa01-complejos` (`coming_soon`) |
| `FG-MATE-3M-OAC-02` | U2 | Prob. y Estad. | Decisiones con medidas de dispersión (rango, DM, varianza, DE, CV) y probabilidad condicional. | **M2 explícito** | `3m-oa02-dispersion` (`coming_soon`), `paes-m2-10` |
| `FG-MATE-3M-OAC-03` | U3 | Álgebra y Func. | Modelos de crecimiento/decrecimiento con funciones exponencial y logarítmica. | **M2 explícito** | `3m-oa03-exp-log` (`coming_soon`), `paes-m2-04` |
| `FG-MATE-3M-OAC-04` | U4 | Geometría | Geometría euclidiana de la circunferencia: ángulos, arcos, cuerdas y secantes. | **M2 explícito** | `3m-oa04-01/02/03` (publicados), `paes-m2-08` |

### 2.4. 4° Año de Enseñanza Media FG (`FG-MATE-4M-OAC-01` a `04` — 4 OA)

Fuente: [curriculumnacional.cl — Matemática 4° Medio FG](https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-4o-medio/4-medio-fg).

**Contraste crítico de orden de unidades (Decreto MINEDUC vs. Registro Paidago):**

| Unidad decreto MINEDUC | Código oficial | Tema oficial | ID actual en `curriculum_registry.json` | Orden/código actual en registro | Acción recomendada |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **U1** | `FG-MATE-4M-OAC-01` | Matemática financiera (créditos, ahorro, AFP, IPC/UF) | `4m-u2-finanzas` | `unitNumber: 2`, `order: 2`, `U2 · OA 01` | **Conservar ID `4m-u2-finanzas`**; actualizar código OA a `FG-MATE-4M-OAC-01` y aclarar en portada/panorama que es **U1 del decreto MINEDUC**. |
| **U2** | `FG-MATE-4M-OAC-02` | Decisiones bajo incerteza (Binomial y Normal) | `4m-u1-incerteza` | `unitNumber: 1`, `order: 1`, `U1 · OA 02` | **Conservar ID `4m-u1-incerteza`**; actualizar código OA a `FG-MATE-4M-OAC-02` y aclarar en portada/panorama que es **U2 del decreto MINEDUC**. |
| **U3** | `FG-MATE-4M-OAC-03` | Función potencia (exponente entero) y trigonométricas $\operatorname{sen}(x)$, $\cos(x)$ | `4m-u3-potencia-trig` | `unitNumber: 3`, `order: 3`, `U3 · OA 03` | Coincide con decreto; actualizar OA a `FG-MATE-4M-OAC-03`. |
| **U4** | `FG-MATE-4M-OAC-04` | Geometría analítica: rectas y circunferencias en el plano (**Novedad M2 2027: rectas**) | `4m-u4-geometria-analitica` | `unitNumber: 4`, `order: 4`, `U4 · OA 04` | Coincide con decreto; actualizar OA a `FG-MATE-4M-OAC-04`. |

*(Si en una migración futura se desea mostrar las tarjetas 4°M en el orden exacto del decreto, basta intercambiar `order`/`unitNumber` y mantener los `id` intactos para no romper URLs, sitemap ni progreso guardado en `localStorage`.)*

### 2.5. Electivos Formación Diferenciada HC (3° y 4° Medio — fuera de M1)

No están sujetos a priorización curricular ni forman parte de M1; fortalecen perfiles científicos/ingeniería:
1. Límites, derivadas e integrales.
2. Probabilidades y estadística descriptiva e inferencial.
3. Geometría 3D (rectas y planos en el espacio).
4. Pensamiento computacional y programación.

---

## 3. Auditoría de Nomenclatura en `scripts/curriculum_registry.json`

Se detectaron **17 módulos** (y **18 tokens OA** en total, porque `paes-m2-04` contiene dos) que usan etiquetas no oficiales `MA3M OA xx` / `MA4M OA xx` en lugar de `FG-MATE-3M-OAC-xx` / `FG-MATE-4M-OAC-xx`:

| Línea aprox. | `id` del módulo | `trackId` | Valor actual (`oas`) | Reemplazo oficial exacto |
| ---: | :--- | :--- | :--- | :--- |
| 466 | `paes-m2-02` | `paes-m2` | `["MA2M OA 01", "MA2M OA 06", "MA4M OA 01"]` | `["MA2M OA 01", "MA2M OA 06", "FG-MATE-4M-OAC-01"]` |
| 525 | `paes-m2-04` | `paes-m2` | `["MA3M OA 03", "MA4M OA 03"]` | `["FG-MATE-3M-OAC-03", "FG-MATE-4M-OAC-03"]` |
| 555 | `paes-m2-05` | `paes-m2` | `["MA4M OA 03"]` | `["FG-MATE-4M-OAC-03"]` |
| 641 | `paes-m2-08` | `paes-m2` | `["MA3M OA 04"]` | `["FG-MATE-3M-OAC-04"]` |
| 670 | `paes-m2-09` | `paes-m2` | `["MA2M OA 07", "MA4M OA 04"]` | `["MA2M OA 07", "FG-MATE-4M-OAC-04"]` |
| 699 | `paes-m2-10` | `paes-m2` | `["MA3M OA 02"]` | `["FG-MATE-3M-OAC-02"]` |
| 755 | `paes-m2-12` | `paes-m2` | `["MA2M OA 10", "MA4M OA 02"]` | `["MA2M OA 10", "FG-MATE-4M-OAC-02"]` |
| 1183 | `3m-oa04-01` | `3m` | `["MA3M OA 04"]` | `["FG-MATE-3M-OAC-04"]` |
| 1212 | `3m-oa04-02` | `3m` | `["MA3M OA 04"]` | `["FG-MATE-3M-OAC-04"]` |
| 1242 | `3m-oa04-03` | `3m` | `["MA3M OA 04"]` | `["FG-MATE-3M-OAC-04"]` |
| 1271 | `3m-oa02-dispersion` | `3m` | `["MA3M OA 02"]` | `["FG-MATE-3M-OAC-02"]` |
| 1289 | `3m-oa03-exp-log` | `3m` | `["MA3M OA 03"]` | `["FG-MATE-3M-OAC-03"]` |
| 1308 | `3m-oa01-complejos` | `3m` | `["MA3M OA 01"]` | `["FG-MATE-3M-OAC-01"]` |
| 1324 | `4m-u1-incerteza` | `4m` | `["MA4M OA 02"]` | `["FG-MATE-4M-OAC-02"]` |
| 1342 | `4m-u2-finanzas` | `4m` | `["MA4M OA 01"]` | `["FG-MATE-4M-OAC-01"]` |
| 1360 | `4m-u3-potencia-trig` | `4m` | `["MA4M OA 03"]` | `["FG-MATE-4M-OAC-03"]` |
| 1379 | `4m-u4-geometria-analitica` | `4m` | `["MA4M OA 04"]` | `["FG-MATE-4M-OAC-04"]` |

**Observaciones adicionales del registro (no bloqueantes, útiles para trazabilidad):**
- En `tracks`, las descripciones de `2m` (`"OA 01 al 12 · enlazado a módulos PAES."`) y `4m` (`"OA 01 al 04 · enlazado a módulos PAES M2."`) quedarán obsoletas al publicar los nuevos `.tex` de `@clases-2m` y `@clases-4m`.
- Algunos módulos PAES M1 mezclan contenidos de 7°–8° Básico sin etiqueta propia (`paes-m1-04` usa `MA1M OA 10` cuando proporcionalidad directa/inversa nace en 7°–8°B; `paes-m1-06` usa `MA1M OA 05` siendo lineal/afín de 8°B; `paes-m1-08` suma Pitágoras de 8°B; `paes-m1-09` incluye **Cilindros** de 8°B y **Homotecia** `MA1M OA 08` propia de M2; `paes-m1-10` incluye cuartiles/cajón de 8°B). Conviene documentar `"Base 7°–8°B"` en el subtítulo o nota de clase para no confundir a docentes ni estudiantes.

---

## 4. Auditoría Pedagógica y de Exactitud de las 32 Clases Publicadas

Se revisaron las **32 clases publicadas** (`10` PAES M1, `12` PAES M2, `7` 1° Medio, `3` 3° Medio OA 04). Los ejemplos numéricos verificados en Python de las clases priorizadas (`M1-01`, `M1-03`, `M1-06`, `M1-09`, `M1-10`, `M2-01`, `M2-02`, `M2-04`, `M2-05`, `M2-09`, `M2-10`, `M2-11`, `M2-12`) resultaron **matemáticamente exactos**. Sin embargo, existen **brechas pedagógicas y estructurales** concretas:

### 4.1. Clases PAES M1 Prioritarias

| Módulo (archivo) | Líneas / `ejemplo` / `demretip` / TikZ | Hallazgos pedagógicos y vacíos explicativos | Acción recomendada para `@paes-m1m2-update` |
| :--- | :---: | :--- | :--- |
| **`M1-01`** Enteros, Racionales y Porcentajes | 218 / 6 / 2 / 1 | 1) Entrega la regla de decimal periódico ($0{,}\overline{6} = 6/9$) sin mostrar la intuición rápida ($10x - x = 6$). 2) Falta el **patrón Forma 113 de bloques íntegros** ($5470 \div 100 = 54{,}7 \to 54$ bloques completos, no redondear a $55$). 3) Ningún ejemplo incluye pausa «Pensar primero». | Agregar micro-intuición de `10x - x`, añadir `demretip` de «bloques íntegros vs. redondeo mecánico» y pausa «Pensar primero» en al menos 1 ejemplo. |
| **`M1-03`** Expresiones, Prod. Notables y Factorización | 213 / 6 / 2 / 1 | 1) Muy buen soporte visual por áreas para $(a+b)^2$ y $a^2-b^2$. 2) Falta una verificación numérica concreta antes de la fórmula (ej. $(10+2)^2 = 144 \neq 10^2 + 2^2 = 104$) para anclar el error de omitir $2ab$ (`MA1M OA 03`). 3) Falta guía «Pensar primero» en `Ejemplo 3`. | Incorporar chequeo numérico inmediato en el `demretip` del doble producto y reforzar el paso «¿Por qué hacemos esto?» en `Ejemplo 3`. |
| **`M1-06`** Función Lineal, Afín y Modelamiento | 146 / 3 / 1 / 2 | 1) Clara distinción lineal vs. afín y buen gráfico de equilibrio. 2) Falta advertir el **patrón Forma 113 de evaluación afín sin calculadora** (multiplicar pendiente antes de sumar intercepto y cuidar el acarreo decimal). 3) En el texto se alude a «plan con minutos incluidos», pero no hay ejemplo resuelto por tramos. | Añadir un `ejemplo` breve de evaluación afín con decimal y acarreo (sin calculadora) o por tramos, y sumar «Pensar primero». |
| **`M1-09`** Cuerpos, Isometrías y Semejanza | 140 / 2 / 1 / 2 | 1) **No señala que Cilindros (8°B) y Semejanza/modelos a escala (`MA1M OA 10`) son novedades PAES M1 2027.** 2) Solo 2 ejemplos; falta un ejemplo de **volumen/escala en cilindro** y uno de **modelo a escala** (1:E) con conversión de unidades ($\text{cm} \leftrightarrow \text{m}$). 3) Falta intuición visual de por qué al duplicar el radio el volumen se cuadruplica ($\times 2^2$). | Destacar novedades M1 2027 en portada/estratega; sumar ejemplo de modelo a escala y de variación de radio en cilindro; explicitar `MA1M OA 08` (homotecia) como puente M2. |
| **`M1-10`** Datos, Posición, Probabilidad y Táctica | **86 / 0 / 1 / 1** | 1) **CRÍTICO (desactualización):** líneas 62 y 67 hablan únicamente de **$65$ preguntas ($\approx 2$ min/preg.)** y «pregunta 1 a la 65», sin separar **Admisión 2027** ($65$ preg.) vs. **Reforma Admisión 2028** ($55$ preg., $\approx 2{,}5$ min/preg.; M2: $55 \to 40$, aporte M1→M2, 2x1). 2) **CRÍTICO (vacío pedagógico):** Clase 19 tiene **cero ejemplos resueltos (`EJ = 0`)**. 3) Falta el **patrón Forma 113 de promedio con datos repetidos** (multiplicar por frecuencia, no promediar valores únicos). | Reescribir Clase 20 separando explícitamente 2027 vs. 2028 + tabla comparativa y hallazgo empírico M2 (~80% base M1, 12% Suficiencia). Agregar al menos 2 ejemplos en Clase 19: (a) media con datos repetidos vs. mediana/cuartiles, (b) probabilidad con «O»/«Y»/complemento. |

### 4.2. Clases PAES M2 Prioritarias

| Módulo (archivo) | Líneas / `ejemplo` / `demretip` / TikZ | Hallazgos pedagógicos y vacíos explicativos | Acción recomendada para `@paes-m1m2-update` |
| :--- | :---: | :--- | :--- |
| **`M2-01`** Logaritmos | 98 / 1 / 1 / **0** | 1) **0 diagramas TikZ**: falta visual de la tríada base–exponente–argumento o recta de estimación ($\log_3 9 < \log_3 15 < \log_3 27$). 2) Falta **patrón Forma 193 de pH / notación científica sin calculadora** ($2{,}7 \times 10^{-7} = 27 \times 10^{-8}$, ajustar exponente al mover la coma). 3) Solo un bloque `ejemplo` agrupado (`a, b, c`) sin «Pensar primero». | Agregar diagrama visual de conversión $\log_b a = x \iff b^x = a$ y/o estimación en recta; incluir ejemplo original isomórfico de pH / escala logarítmica con ajuste de exponente. |
| **`M2-02`** Números Reales y Matemática Financiera | 135 / 1 / 1 / 2 | 1) La fórmula de cuota fija $R = \frac{Ai}{1-(1+i)^{-n}}$ aparece sin intuición previa ni ejemplo aplicado. 2) En el ejemplo de liquidación de sueldo (lín. 114–117), el cálculo `11,44% + 7% + 0,6% = 19,04%` es exacto (`$119.000`, líquido `$506.000`), pero conviene etiquetar `11,44%` como *tasa referencial ilustrativa* (la comisión varía según AFP). 3) Falta advertencia de **Suficiencia de Datos (patrón Forma 193):** $C_0$ se cancela en $2C_0 = C_0(1+i)^t$, bastando solo $i$ para el tiempo de duplicación. 4) Lín. 114 dice `"PAES M2 2026:"`: verificar que el ítem sea **original isomórfico** por cláusula DEMRE. | Explicar la fórmula de cuota en palabras (qué es interés vs. amortización), etiquetar AFP como ilustrativa, agregar `demretip` / mini-ejemplo de **Suficiencia de Datos con cancelación de $C_0$** y revisar atribución DEMRE. |
| **`M2-04`** Funciones Potencia, Exp. y Logarítmica | 122 / 1 / 1 / 2 | 1) Buenas curvas y tabla comparativa. 2) Falta el **patrón Forma 193 de cambio de unidad temporal en exponencial** (ej. duplicación cada 20 min expresada en horas $t$: exponente es $3t$, **no** $20t$ ni $t/3$). 3) Lín. 102 menciona `"estilo PAES M2 2026"`. | Agregar `ojoerror` o sub-ejemplo específico de homogenización minutos↔horas con verificación numérica en $t=1\text{ h}$. |
| **`M2-05`** Funciones Trigonométricas: Seno y Coseno | 125 / 1 / 1 / 2 | 1) Excelente circunferencia unitaria y tabla de parámetros. 2) Falta una **gráfica comparativa superpuesta** ($\operatorname{sen}(x)$ vs. $2\operatorname{sen}(x)$ vs. $\operatorname{sen}(2x)$) para que el estudiante *vea* por qué $|A|$ estira verticalmente y $|B|$ comprime el período (`T = 2\pi/|B|`, patrón #6). 3) Lín. 98 dice `"PAES M2 2026:"`. | Añadir gráfica comparativa o refuerzo visual de amplitud vs. frecuencia angular + «Pensar primero» antes de despejar período/extremos. |
| **`M2-09`** Esferas y Rectas en el Plano | 108 / 1 / 1 / 2 | 1) **Bug editorial real:** el título de `Ejemplo 1` (lín. 82) promete *"Semiesfera sólida, perpendicularidad **y área con los ejes**"*, pero solo incluye `a)` y `b)`; **falta `c)`**. 2) **No indica que Esfera (`MA2M OA 07`) y Rectas en el plano (`FG-MATE-4M-OAC-04`) son novedades PAES M2 2027.** 3) Falta intuición de por qué $A_{\text{esfera}} = 4\pi r^2$ (4 círculos máximos) y falta el **patrón Forma 193**: verificar primero qué vértice forma ángulo recto antes de usar el punto medio de la hipotenusa. | Corregir el título o agregar parte `c)` (área con los ejes), destacar novedades M2 2027 en portada/estratega y añadir alerta + ejemplo de verificación de ángulo recto antes de recta desde punto medio de hipotenusa. |
| **`M2-10`** Medidas de Dispersión y Prob. Condicional | 117 / 1 / 1 / 2 | 1) Muy clara la intuición de «encoge tu espacio muestral». 2) Falta reforzar el **patrón #5** (igual promedio $\neq$ igual distribución; mayor $\sigma$ $\neq$ mejores notas) y el **patrón Forma 193 #13** (invertir variación neta para recuperar media original y ponderar por tamaño de grupo). 3) Lín. 112 cita `"como PAES M2 2026 P47"`. | Añadir `demretip` / ejemplo sobre igual promedio con distinta dispersión y media ponderada / variación neta; sustituir cita literal de P47 por descripción conceptual genérica. |

*(Nota rápida sobre las otras clases M2 revisadas: `M2-11` Permutación y Combinatoria tiene solo **70 líneas y 0 figuras TikZ** — conviene enriquecerla con un árbol de decisión «¿Importa el orden? → ¿Se repite?» en TikZ. `M2-12` Binomial y Normal incluye una «Tabla Oficial DEMRE ($Z$)» útil pero conviene revisar atribución y advertir que es una tabla estándar de referencia.)*

### 4.3. Clases 1° Medio (`04_1ro_Medio/Clases/`) y 3° Medio OA 04 (`05_3ro_Medio/Clases/`)

- **Fortaleza transversal:** Todas mantienen tono cercano («tú»), buen uso de TikZ y tablas limpias.
- **Brechas detectadas:**
  - **Ausencia de «Pensar primero»:** Ninguna de las 32 clases publicadas incluye una pausa metacognitiva explícita «Pensar primero» antes de mostrar el desarrollo de un ejemplo.
  - **1° Medio Módulo 03 (`OA 04–05` Sistemas $2\times 2$):** `0` cajas `ojoerror` (falta advertir cambio de signo al multiplicar una ecuación por $-1$ en reducción o al sustituir un binomio entre paréntesis).
  - **1° Medio Módulo 05 (`OA 08–11` Homotecia, Tales, Semejanza y Euclides):** No destaca que **Semejanza y modelos a escala (`MA1M OA 10`) son novedad PAES M1 2027**, ni que **Homotecia (`OA 08, OA 11`) pasa a M2**.
  - **1° Medio Módulo 06 (`OA 12–13`) y Módulo 07 (`OA 14–15`):** Solo `1` `ejemplo` cada uno; Módulo 07 tiene `0` `ojoerror` (falta error clásico de sumar probabilidades a lo largo de una misma rama o no descontar $P(A\cap B)$ en eventos no excluyentes).
  - **3° Medio `OA 04` (`01`, `02`, `03`):**
    - Usan etiqueta abreviada `OA 4` en vez de explicitar el código oficial `FG-MATE-3M-OAC-04` (U4 del decreto MINEDUC).
    - `3m-oa04-02`: explica *por qué* el cuadrilátero inscrito suma $180^\circ$ (muy bien), pero no la intuición (ángulo exterior de un triángulo) de *por qué* el interior es semisuma y el exterior semidiferencia.
    - `3m-oa04-03`: **0 ejemplos resueltos** para **Teorema de las Secantes** y **0 ejemplos** para **Tangentes desde un punto exterior**; tampoco menciona la intuición vía semejanza de triángulos ($\triangle PAC \sim \triangle PDB$).

### 4.4. Hallazgo crítico de cumplimiento legal DEMRE en guías/solucionarios existentes

El escaneo sobre `03_Fuentes_LaTeX/` detectó **226 referencias** en `01_PAES_M1/` (22 archivos) y **54 referencias** en `02_PAES_M2/` (20 archivos) con etiquetas del tipo `"Oficial DEMRE"`, `"PAES Invierno 2027"`, `"PAES M2 Regular 2026"` o `"(P47)"` / `"(P50)"`.

> [!IMPORTANT]
> **Riesgo legal DEMRE (Regla 4):** Dado que los folletos oficiales PAES incorporan cláusula expresa que prohíbe reproducir, redistribuir o usar ítems oficiales para entrenamiento/mejora de IA sin autorización escrita, `@paes-m1m2-update` y `@coordinator` deben priorizar una revisión editorial para etiquetar y reemplazar todo reactivo no original por **ítems originales isomórficos**, dejando los folletos oficiales solo como referencia estructural (ver detalle en `02_reporte_ultima_paes_y_cambios.md`).
