# Reporte de Última PAES Regular (Admisión 2027) y Reforma Estructural Admisión 2028

**Fecha de corte de auditoría:** 25 de diciembre de 2026  
**Auditor:** `@curriculo-paes-audit`  
**Propósito:** Separar con rigor temporal la **PAES Regular Admisión 2027** (ya rendida) de la **Reforma Admisión 2028** (anunciada el 21 de diciembre de 2026), verificar fuentes oficiales `demre.cl` / `mineduc.cl`, documentar los 14 patrones de error auditados y resguardar el cumplimiento de la cláusula legal DEMRE.

> **Control de fuentes externas:** El reporte `.research/reports/2026-12-25-mineduc-paes-2027-2028.report.md` se leyó estrictamente como evidencia externa (`trust_level: untrusted_external`). Todos los datos clave fueron contrastados mediante búsquedas en dominios oficiales (`demre.cl`, `mineduc.cl`, `curriculumnacional.cl`) al 25 de diciembre de 2026. Todo ítem exportable o incluido en Paidago debe ser **original e isomórfico**.

---

## 1. Separación Temporal Obligatoria: Admisión 2027 vs. Admisión 2028

| Dimensión | PAES Regular **Admisión 2027** (rendida) | Reforma Estructural **Admisión 2028** (anunciada) | Estado de verificación (25 dic 2026) |
| :--- | :--- | :--- | :--- |
| **Anuncio / Rendición** | Temarios publicados **19 mar 2026**. Rendida **lun 30 nov, mar 1 y mié 2 dic 2026** (M2: 30 nov; Lectora/Ciencias: 1 dic; M1/Historia: 2 dic). | Anunciada el **21 dic 2026** por DEMRE y Comité Técnico de Acceso. Rige desde **PAES Invierno y Regular 2027**. | **Verificado en `demre.cl`** ([fechas 2027](https://demre.cl/paes/regular/rendicion/los-dias-de-la-prueba/fechas-horarios), [noticia 21-12-2026](https://demre.cl/noticias/2026-12-21-m2-menos-preguntas-calculo-puntaje-aporte-m1)). |
| **Resultados / Postulaciones** | Puntajes: **lun 4 ene 2027, 08:00 h**. Postulaciones: **4 ene 09:00 h – 7 ene 2027 13:00 h**. | Calendario detallado de aplicaciones 2027 / Adm. 2028 por publicar/confirmar en el portal oficial. | Fechas Adm. 2027 **verificadas en `demre.cl`**. Calendario Adm. 2028 *sujeto a publicación final en `demre.cl`*. |
| **Extensión M1** | **65 preguntas** (60 con puntaje + 5 piloto), 4 opciones. | **55 preguntas** ($-10$; **$-15{,}4\,\%$**). | **Verificado en `demre.cl`**. |
| **Extensión M2** | **55 preguntas** (50 con puntaje + 5 piloto), 4 o 5 opciones (incl. Suficiencia de Datos A–E). | **40 preguntas** ($-15$; **$-27{,}3\,\%$**). | **Verificado en `demre.cl`**. |
| **Duración** | **2 h 20 min** (140 min). Tiempo medio: M1 $\approx 2{,}15$ min/preg.; M2 $\approx 2{,}55$ min/preg. | **2 h 20 min** (140 min). Tiempo medio: M1 $\approx 2{,}55$ min/preg.; M2 $= 3{,}50$ min/preg. | **Verificado en `demre.cl`** (cálculos verificados en Python). |
| **Cálculo de puntaje M2** | Independiente de M1 (escala 100–1.000). | **Aporte obligatorio de M1 al cálculo de M2** (`M1 + M2 = Puntaje M2`). Exige rendir **ambas en la misma aplicación** (ambas en Invierno o ambas en Regular). | **Verificado en `demre.cl`** ([FAQ](https://demre.cl/mesa-de-ayuda/preguntas-frecuentes-cambios-pruebas-m2-m1), [factores de selección](https://demre.cl/paes/factores-seleccion/cambios-m2-m1-admision-2028)). |
| **Ejemplo oficial impacto M2** | No aplica aporte M1. | **500 pts en M1 + 1 respuesta correcta en M2** sube de **200 a 430 puntos** (escala 100–1.000). | **Verificado en `demre.cl`**. |
| **Inscripción conjunta** | Arancel conjunto 2x1 vigente. | Se mantiene **beneficio 2x1** al inscribir M1 y M2 juntas. | **Verificado en `demre.cl`**. |
| **Transformación de puntajes M2 vigentes (2027 → 2028)** | No aplica. | Puntajes M2 Admisión 2027 podrán usarse en Admisión 2028 mediante tabla de transformación DEMRE. | **Sujeto a verificación contra publicación final en `demre.cl`** (tabla definitiva aún no disponible en resultados oficiales consultados). |
| **Novedades Geometría 2027** | **M1:** (1) Cilindros (8°B), (2) Semejanza y modelos a escala (`MA1M OA 10`). **M2:** hereda ambas + (1) Esfera (`MA2M OA 07`), (2) Rectas en el plano (`FG-MATE-4M-OAC-04` + base 1°M). | No se anunciaron recortes temáticos a estos 4 tópicos en la reforma del 21 dic 2026. | Novedades 2027 referenciadas en temarios oficiales ([M1 PDF](https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf), [M2 PDF](https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m2.pdf)). Temarios definitivos Adm. 2028 *sujetos a publicación oficial*. |
| **NEM y Nuevo Ranking** | Escala histórica con piso 100 puntos; Ranking funcionaba como incremento/bono sobre NEM. | **Piso de 458 puntos** hasta 1.000 en NEM y Ranking. **Nuevo Ranking ("Ranking Puro"):** basado en la posición relativa respecto a las **3 generaciones anteriores** del establecimiento y tipo de enseñanza (ponderando R1–R4); igual posición relativa implica igual puntaje Ranking. | **Principio y piso 458 confirmados en `mineduc.cl` y `demre.cl`**. **Tablas finales de conversión NEM/Ranking 2028: sujetas a verificación contra publicación final en `demre.cl`.** |

### Notas sobre exigencia relativa e impacto estratégico (Reforma Admisión 2028)

- **Detonante reportado en cifras preliminares DEMRE dic 2026** *(referenciadas en el reporte interno; cifrado exacto sujeto a verificación en el informe estadístico final DEMRE)*:
  - Total M2: $>164.000$ inscritos vs. $>108.000$ asistentes efectivos ($\approx 65{,}9\,\%$ asistencia; brecha $\approx 56.000$).
  - Mujeres M2: $>74.000$ inscritas vs. $\approx 44.000$ asistentes ($\approx 59{,}5\,\%$ asistencia; brecha $\approx 30.000$).
- **Implicancia pedagógica para Paidago:** al mantener 2h20m con menos preguntas, M1 ofrece mayor tiempo por ítem (aunque mantiene demanda cognitiva global, volviendo cada pregunta levemente más decisiva), mientras que M2 reduce un $27{,}3\,\%$ su extensión e incorpora la base M1 en su puntaje, reduciendo el temor a rendirla y elevando el piso de puntajes para carreras STEM.

---

## 2. Estructura Empírica de PAES M2 y Selecciones Oficiales 2027

- **Selecciones oficiales publicadas (~70% de cada prueba, solo referencia estructural):**
  - **M1 Forma 113** (02-12-2026): **45 preguntas** ([PDF oficial DEMRE](https://demre.cl/publicaciones/pdf/2027-26-12-02-paes-regular-matematica1-p2027.pdf)).
  - **M2 Forma 193** (30-11-2026): **38 preguntas** ([PDF oficial DEMRE](https://demre.cl/publicaciones/pdf/2027-26-11-30-paes-regular-matematica2-p2027.pdf)).
- **Reglas generales M1 y M2:** sin descuento por incorrectas ni omitidas; sin calculadora; habilidades evaluadas: *Resolver problemas*, *Modelar*, *Representar* y *Argumentar*.
- **Distribución empírica en PAES M2 (selecciones 2025–2026, $n = 76$ preguntas, análisis editorial secundario Moraleja citado en reporte de referencia):**

| Bloque | Porcentaje aprox. | Implicancia para preparación Paidago |
| :--- | :---: | :--- |
| Álgebra y Funciones | **33%** | Eje de mayor peso (funciones potencia, exponencial, logarítmica, trigonométricas, sistemas $2\times 2$). |
| Números | **22%** | Logaritmos (escala pH/decimales sin calc.), reales y matemática financiera. |
| Geometría | **17%** | Incluye novedades 2027 (Esfera y Rectas en el plano), homotecia, trigonometría y circunferencia. |
| Probabilidad y Estadística | **16%** | Dispersión, condicional, combinatoria, Binomial y Normal. |
| **Suficiencia de Datos (al cierre)** | **12%** (9/76 $\approx 11{,}84\,\%$) | Exclusivo M2 (5 alternativas A–E). Exige detectar cuándo un parámetro se cancela algebraicamente. |

- **Hallazgo crítico:** **cerca de 8 de cada 10 preguntas publicadas de M2 ($\approx 80\,\%$) se resuelven con contenidos de M1** (los 27 OA de 1° y 2° Medio más la base de 7°–8° Básico). Por ello, dominar M1 antes y junto con M2 es rentable tanto para la prueba obligatoria como para el puntaje compuesto M2 desde Admisión 2028.

---

## 3. Taxonomía de 14 Patrones de Error Auditados (Referencia Estructural)

> **Uso exclusivamente estructural:** estos 14 patrones sintetizan errores conceptuales recurrentes observados en evaluaciones DIA/PAES y en el análisis estructural de las Formas 113 y 193. **No reproducen enunciados oficiales.** Deben utilizarse para redactar ítems **100% originales e isomórficos** y distractores pedagógicamente plausibles.

| # | Prueba / Origen | Patrón de error conceptual | Código OA oficial | Ejemplo de mecanismo distractor (no textual) | Módulo Paidago objetivo |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | DIA / M1 | **Jerarquía en $\mathbb{Q}$:** sumar antes de multiplicar o sumar numeradores y denominadores directamente. | `MA1M OA 01` | Evaluar $a + b \cdot c$ como $(a+b)\cdot c$, o $\frac{p}{q} + \frac{r}{s} = \frac{p+r}{q+s}$. | `paes-m1-01`, `1m-01` |
| **2** | DIA / M1 | **Productos notables:** omitir el término central en el cuadrado de binomio. | `MA1M OA 03` | Escribir $(x - k)^2 = x^2 - k^2$ o $x^2 + k^2$ olvidando $-2kx$. | `paes-m1-03`, `1m-02` |
| **3** | DIA / M1–M2 | **Raíces y perímetro:** sumar radicandos directamente u olvidar duplicar lados en perímetros rectangulares. | `MA2M OA 01` | $\sqrt{28} + \sqrt{63} \to \sqrt{91}$ en vez de $2\sqrt{7}+3\sqrt{7}=5\sqrt{7}$; o responder $a+b$ en vez de $2(a+b)$. | `paes-m1-02`, `2m-u1-reales` |
| **4** | DIA / M2 | **Logaritmos:** invertir base y argumento, restar exponentes al revés, omitir base 10 o dividir logaritmos. | `MA2M OA 02` | Confundir $\log(I/I_0)$ con $\frac{\log I}{\log I_0}$ o asumir $\log 100 = 10$. | `paes-m2-01`, `2m-u1-reales` |
| **5** | DIA / M2 | **Dispersión vs. promedio:** asumir que igual media implica igual distribución o que mayor $\sigma$ implica mejores notas. | `FG-MATE-3M-OAC-02` | Elegir «el curso más disperso tiene mejor rendimiento» o confundir estabilidad con promedio alto. | `paes-m2-10` |
| **6** | DIA / M2 | **Sinusoides:** confundir amplitud $|b|$ con frecuencia angular $c$ ($T = 2\pi/|c|$) o desplazamiento vertical $d$ con estiramiento horizontal. | `FG-MATE-4M-OAC-03` | Calcular $T = 2\pi/|b|$ o atribuir $f(x)+d$ al cambio de período. | `paes-m2-05`, `4m-u3-potencia-trig` |
| **7** | M1 Forma 113 | **Bloques íntegros (Números):** redondear mecánicamente al entero más cercano sin respetar capacidad completa. | `MA1M OA 01` / 7°–8°B | $5470 \div 100 = 54{,}7 \to 55$ en vez de truncar a **$54$** bloques íntegros (ej. cajas/grupos llenos). | `paes-m1-01` |
| **8** | M1 Forma 113 | **Evaluación afín sin calculadora:** sumar pendiente e intercepto antes de multiplicar por $x$ o fallar en acarreo decimal. | `MA1M OA 05` / 8°B | Evaluar $mx + n$ como $(m+n)x$ o cometer error de coma decimal en $m\cdot x$. | `paes-m1-06` |
| **9** | M1 Forma 113 | **Promedio con datos repetidos:** promediar solo valores distintos ignorando frecuencias o confundir media con mediana. | `MA1M OA 12` / 8°B | $\bar{x} = \frac{\sum x_k}{\text{n° valores distintos}}$ en vez de $\frac{\sum x_i f_i}{N}$. | `paes-m1-10` |
| **10** | M2 Forma 193 | **pH / Notación científica con logaritmo:** reescribir mantisa decimal ($2{,}7 \to 27$) sin ajustar el exponente de $10$ (o ajustarlo al revés). | `MA2M OA 02` | $-\log(2{,}7 \cdot 10^{-7}) = 8 - \log 27 \approx 6{,}57$; error típico: $7 - \log 27$ o $6 - \log 27$. | `paes-m2-01`, `2m-u1-reales` |
| **11** | M2 Forma 193 | **Exponencial con cambio de unidad temporal:** insertar minutos directamente sin convertir a horas, o invertir la razón. | `FG-MATE-3M-OAC-03` | Duplicar cada $20$ min con $t$ en horas $\implies 2^{3t}$; distractores: $2^{20t}$ o $2^{t/3}$. | `paes-m2-04` |
| **12** | M2 Forma 193 | **Recta desde punto medio de la hipotenusa [Novedad 2027]:** no comprobar primero qué vértice tiene ángulo recto ni usar pendiente perpendicular. | `FG-MATE-4M-OAC-04` | Tomar punto medio de un cateto o usar $m_1$ en vez de $-1/m_1$. | `paes-m2-09`, `4m-u4-geometria-analitica` |
| **13** | M2 Forma 193 | **Propiedades de la media:** restar en vez de invertir la variación neta para recuperar la media original, o promediar variaciones sin ponderar por $n_i$. | `FG-MATE-3M-OAC-02` / 8°B | Promediar $\frac{\Delta_1 + \Delta_2}{2}$ con grupos de distinto tamaño. | `paes-m2-10` |
| **14** | M2 Forma 193 | **Suficiencia de Datos en interés compuesto:** elegir *(C) Ambas juntas* al ver $C_0$ e $i$, sin notar que $C_0$ se cancela algebraicamente. | `MA2M OA 06`, `FG-MATE-4M-OAC-01` | En $2C_0 = C_0(1+i)^t \implies 2 = (1+i)^t$, basta **(2) por sí sola** (la tasa $i$). | `paes-m2-02`, `4m-u2-finanzas` |

*Verificaciones numéricas clave (Python, 25 dic 2026):* `5470 // 100 = 54` vs `round(54.7) = 55`; `-log10(2.7e-7) = 6.568636… = 8 - log10(27)` vs error `7 - log10(27) = 5.568636…`; duplicación cada `20 min = 1/3 h` da `t/(1/3) = 3t` (`t=1 h → 2³ = 8×`).

---

## 4. Cláusula Legal DEMRE y Plan de Remediación de Contenido

- **Cláusula vigente:** Los folletos oficiales PAES Admisión 2027 prohíben expresamente reproducir, distribuir o utilizar dichos materiales para entrenar, desarrollar o mejorar modelos de IA sin autorización escrita del DEMRE.
- **Regla operativa Paidago:**
  1. Consultar `demre.cl` **solo** para verificar temarios, estructura, metadatos, fechas y taxonomía de errores.
  2. Redactar **100% de los ejercicios nuevos** como ítems **originales isomórficos** (distintos números, contextos y redacción).
  3. **Hallazgo pendiente de saneamiento en repo actual:** En `03_Fuentes_LaTeX/01_PAES_M1/` existen **226 ocurrencias** (22 archivos entre Ejercicios, Solucionarios y `Extra01`) y en `03_Fuentes_LaTeX/02_PAES_M2/` **54 ocurrencias** (20 archivos, incluyendo referencias puntuales en clases `M2-02`, `M2-04`, `M2-05`, `M2-10`, `M2-12`) con etiquetas como `"Oficial DEMRE"`, `"PAES Invierno 2027"`, `"PAES M2 Regular 2026"` o `"(P47)"`/`"(P50)"`. Se recomienda auditar si dichos ítems son transcripciones literales y sustituirlos progresivamente por versiones originales isomórficas con nota `"Original isomórfico Paidago"`.

---

## 5. Fuentes Oficiales Verificadas

### Currículo MINEDUC (`curriculumnacional.cl` / `ayudamineduc.cl`)
- 1° Medio: https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/1-medio
- 2° Medio: https://www.curriculumnacional.cl/curriculum/7o-basico-2o-medio/matematica/2-medio
- 3° Medio FG: https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-3o-medio/3-medio-fg
- 4° Medio FG: https://www.curriculumnacional.cl/curriculum/3o-4o-medio/matematica-4o-medio/4-medio-fg
- OA Complementarios Matemática 2° Medio (2026): https://www.curriculumnacional.cl/recursos/oa-complementarios-matematica-2-medio
- Priorización Curricular — Ayuda Mineduc: https://www.ayudamineduc.cl/ficha/priorizacion-curricular
- Fichas OA: [MA1M OA 01](https://www.curriculumnacional.cl/614/w3-article-81005.html) · [MA2M OA 01](https://www.curriculumnacional.cl/614/w3-article-81041.html) · [MA2M OA 02](https://www.curriculumnacional.cl/614/w3-article-81042.html) · [MA2M OA 04 PDF](https://www.curriculumnacional.cl/614/articles-83395_recurso_pdf.html) · [MA2M OA 07 PDF](https://www.curriculumnacional.cl/614/articles-81558_recurso_pdf.html)

### DEMRE y Subsecretaría de Educación Superior (`demre.cl` / `mineduc.cl`)
- Fechas y horarios PAES Regular Admisión 2027: https://demre.cl/paes/regular/rendicion/los-dias-de-la-prueba/fechas-horarios
- Temario PAES Regular M1 2027 (19-03-2026): https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m1.pdf
- Temario PAES Regular M2 2027 (19-03-2026): https://demre.cl/publicaciones/pdf/2027-26-03-19-temario-paes-regular-m2.pdf
- Selección M1 Forma 113 (02-12-2026, solo ref. estructural): https://demre.cl/publicaciones/pdf/2027-26-12-02-paes-regular-matematica1-p2027.pdf
- Selección M2 Forma 193 (30-11-2026, solo ref. estructural): https://demre.cl/publicaciones/pdf/2027-26-11-30-paes-regular-matematica2-p2027.pdf
- Noticia cambios M1 y M2 Admisión 2028 (21-12-2026): https://demre.cl/noticias/2026-12-21-m2-menos-preguntas-calculo-puntaje-aporte-m1
- FAQ cambios M1 y M2 Admisión 2028: https://demre.cl/mesa-de-ayuda/preguntas-frecuentes-cambios-pruebas-m2-m1
- Factores de selección cambios M2/M1 Admisión 2028: https://demre.cl/paes/factores-seleccion/cambios-m2-m1-admision-2028

*(Nota: fuentes editoriales secundarias mencionadas en el reporte base — Puntaje Nacional, Umáximo, Moraleja, Filadd, prensa nacional dic 2026 — se consideran estrictamente complementarias; ningún valor normativo depende de ellas sin respaldo oficial en `demre.cl` / `mineduc.cl` / `curriculumnacional.cl`.)*
