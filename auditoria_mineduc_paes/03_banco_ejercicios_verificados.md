# Banco de Ejercicios Originales Isomórficos Verificados (PAES M1 / M2 — 2027–2028)

> Todos los ejercicios listados aquí son **100 % originales e isomórficos**, diseñados respetando la cláusula legal del DEMRE (los folletos oficiales Formas 113/193 y documentos DIA se usaron exclusivamente como referencia estructural y taxonomía de errores frecuentes, sin copiar ni redistribuir ítems textuales).
> Cada ejercicio fue recalculado y auditado con `/tmp/verify_paes_updates.py` (verificación algebraica/numérica exacta, parseo AST con `scripts/latex_ast.py`, coincidencia 1:1 guía–solucionario–tabla de claves y renderizado TikZ con `scripts/tikz_to_svg.py`: `66` figuras `tier2a_transpiler`, `0` `tier3_fallback`).

## Resumen de cobertura (14 patrones auditados)

| Patrón | Tema / Error auditado | Módulo y Pregunta | OA oficial MINEDUC | Habilidad PAES | Clave |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Jerarquía de operaciones en $\mathbb{Q}$ | M1-01 · P21 | `MA1M OA 01` | Resolver problemas | **B** |
| 2 | Término central en cuadrado de binomio | M1-03 · P21 | `MA1M OA 03` | Representar | **A** |
| 3 | Suma de radicandos y perímetro rectangular | M1-02 · P21 | `MA2M OA 01` | Resolver problemas | **C** |
| 4 | Logaritmo base 10 y propiedad del cociente | M2-01 · P18 | `MA2M OA 02` | Resolver problemas | **D** |
| 5 | Dispersión vs. promedio | M2-10 · P19 | `FG-MATE-3M-OAC-02` | Argumentar | **B** |
| 6 | Sinusoides: amplitud $\lvert b\rvert$ vs. frecuencia $c$ | M2-05 · P18 | `FG-MATE-4M-OAC-03` | Representar | **D** |
| 7 | Bloques íntegros sin redondeo mecánico (Forma 113) | M1-01 · P22 | `MA1M OA 01` | Resolver problemas | **C** |
| 8 | Evaluación afín con decimales sin calculadora (Forma 113) | M1-06 · P21 | `MA1M OA 05` / Base 8°B OA 10 | Modelar | **D** |
| 9 | Promedio con datos repetidos (Forma 113) | M1-10 · P21 | Base 7°–8°B (Prob. y Est. M1) | Resolver problemas | **B** |
| 10 | pH / notación científica con ajuste de exponente (Forma 193) | M2-01 · P19 | `MA2M OA 02` | Resolver problemas | **B** |
| 11 | Exponencial con cambio minutos $\leftrightarrow$ horas (Forma 193) | M2-04 · P19 | `FG-MATE-3M-OAC-03` | Modelar | **B** |
| 12 | Recta desde ángulo recto a punto medio de hipotenusa (Forma 193, novedad M2 2027) | M2-09 · P18 | `FG-MATE-4M-OAC-04` | Resolver problemas | **C** |
| 13 | Variación ponderada / inversión de la media (Forma 193) | M2-10 · P20 | Base 7°–8°B / Prob. y Est. M2 | Resolver problemas | **C** |
| 14 | Suficiencia de Datos en interés compuesto ($C_0$ se cancela, Forma 193) | M2-02 · P19 | `MA2M OA 06` y `FG-MATE-4M-OAC-01` | Argumentar | **A** |

---

## Detalle completo y verificación Python por ejercicio

### 1. Patrón 1 — Jerarquía en $\mathbb{Q}$ (`M1-01 · P21`)
- **Archivos:** `03_Fuentes_LaTeX/01_PAES_M1/Ejercicios/01_Numeros_G01-02_Enteros_Racionales_y_Porcentajes.tex` y `Solucionarios/01_Numeros_S01-02_Enteros_Racionales_y_Porcentajes.tex`
- **Código OA / Habilidad:** `MA1M OA 01` · Resolver problemas
- **Enunciado original:** Valor exacto de $\dfrac{3}{5} + \dfrac{1}{2} \div \dfrac{5}{6} - \dfrac{2}{5}$.
- **Clave:** **B** ($\dfrac{4}{5}$)
- **Distractores y error frecuente:**
  - **A) $\dfrac{2}{7}$:** sumar numeradores y denominadores directo ($\frac{3+1}{5+2} = \frac{4}{7}$) antes de dividir ($\frac{4}{7}\cdot\frac{6}{5} - \frac{2}{5} = \frac{2}{7}$).
  - **C) $\dfrac{23}{25}$:** sumar antes de dividir: $(\frac{3}{5}+\frac{1}{2})\div\frac{5}{6} - \frac{2}{5} = \frac{23}{25}$.
  - **D) $\dfrac{37}{60}$:** multiplicar sin invertir el divisor ($\frac{1}{2}\cdot\frac{5}{6} = \frac{5}{12}$, luego $\frac{1}{5} + \frac{5}{12} = \frac{37}{60}$).
- **Verificación Python:** `exact=4/5, A=2/7, C=23/25, D=37/60 -> OK` (4 valores distintos).

### 2. Patrón 7 — Bloques íntegros sin redondeo mecánico (`M1-01 · P22`)
- **Archivos:** `01_Numeros_G01-02_Enteros_Racionales_y_Porcentajes.tex` y `01_Numeros_S01-02_Enteros_Racionales_y_Porcentajes.tex`
- **Código OA / Habilidad:** `MA1M OA 01` · Resolver problemas
- **Enunciado original:** Taller fabrica $2.340$ marcadores y despacha únicamente cajas cerradas completas de $24$ unidades. ¿Cuántas cajas completas puede despachar?
- **Clave:** **C** ($97$)
- **Distractores y error frecuente:**
  - **A) $96$:** subestimar cociente entero ($24 \cdot 96 = 2.304$, dejando $36$ marcadores, aún alcanza otra caja).
  - **B) $98$:** redondeo mecánico de $97{,}5 \to 98$ ignorando restricción de cajas íntegras ($24 \cdot 98 = 2.352 > 2.340$).
  - **D) $99$:** estimar $24 \cdot 100 = 2.400$ y restar una sola caja ($24 \cdot 99 = 2.376 > 2.340$).
- **Verificación Python:** `2340/24=97.5, floor=97 (resto 12), traps A=96 B=98 D=99 -> OK`.

### 3. Patrón 3 — Suma de radicandos y perímetro rectangular (`M1-02 · P21`)
- **Archivos:** `01_PAES_M1/Ejercicios/02_Numeros_G03-04_Potencias_y_Raices.tex` y `Solucionarios/02_Numeros_S03-04_Potencias_y_Raices.tex`
- **Código OA / Habilidad:** `MA2M OA 01` · Resolver problemas
- **Enunciado original:** Perímetro de huerta rectangular de ancho $\sqrt{18}\text{ m}$ y largo $\sqrt{50}\text{ m}$.
- **Clave:** **C** ($16\sqrt{2}\text{ m}$)
- **Distractores y error frecuente:**
  - **A) $8\sqrt{2}\text{ m}$:** olvida duplicar los lados (entrega el semiperímetro $3\sqrt{2} + 5\sqrt{2}$).
  - **B) $\sqrt{68}\text{ m}$:** suma radicandos ($\sqrt{18+50}$) y olvida duplicar lados.
  - **D) $2\sqrt{68}\text{ m}$:** duplica bien, pero suma radicandos ($\sqrt{18} + \sqrt{50} = \sqrt{68}$).
- **Verificación Python:** `exact=22.627417=16sqrt(2), A=11.3137, B=8.2462, D=16.4924 -> OK`.

### 4. Patrón 2 — Término central en cuadrado de binomio (`M1-03 · P21`)
- **Archivos:** `01_PAES_M1/Ejercicios/03_Algebra_G05-06_Expresiones_Productos_Notables_y_Factorizacion.tex` y `Solucionarios/03_Algebra_S05-06_Expresiones_Productos_Notables_y_Factorizacion.tex`
- **Código OA / Habilidad:** `MA1M OA 03` · Representar
- **Enunciado original:** Área de una lámina cuadrada de lado $(2x - 5)\text{ cm}$ ($x > 3$).
- **Clave:** **A** ($4x^2 - 20x + 25$)
- **Distractores y error frecuente:**
  - **B) $4x^2 - 25$:** confunde $(a-b)^2$ con $a^2 - b^2$ (omite término central y erra signo del último).
  - **C) $4x^2 + 25$:** omite el término central $-2ab = -20x$.
  - **D) $4x^2 - 10x + 25$:** olvida multiplicar por $2$ en el doble producto.
- **Verificación Python:** `(2x-5)^2 = 4x^2-20x+25; B,C,D falsos para x=4,5,10,13 -> OK`.

### 5. Patrón 8 — Evaluación afín sin calculadora (`M1-06 · P21`)
- **Archivos:** `01_PAES_M1/Ejercicios/06_Funciones_G11-12_Funcion_Lineal_Afin_y_Modelamiento.tex` y `Solucionarios/06_Funciones_S11-12_Funcion_Lineal_Afin_y_Modelamiento.tex`
- **Código OA / Habilidad:** `MA1M OA 05` / Base 8°B OA 10 · Modelar
- **Enunciado original:** Consumo de bomba solar $E(t) = 1{,}4t + 2{,}75$ (kWh) evaluado en $t = 3{,}5$ h.
- **Clave:** **D** ($7{,}65\text{ kWh}$)
- **Distractores y error frecuente:**
  - **A) $14{,}525\text{ kWh}$:** suma pendiente e intercepto antes de multiplicar: $(1{,}4 + 2{,}75)\cdot 3{,}5$.
  - **B) $6{,}65\text{ kWh}$:** error de acarreo decimal en $4{,}90 + 2{,}75$.
  - **C) $11{,}025\text{ kWh}$:** intercambia pendiente e intercepto: $2{,}75\cdot 3{,}5 + 1{,}4$.
- **Verificación Python:** `exact=7.65, A=14.525, B=6.65, C=11.025 -> OK`.

### 6. Patrón 9 — Promedio con datos repetidos (`M1-10 · P21`)
- **Archivos:** `01_PAES_M1/Ejercicios/10_Prob_Est_G19-20_Datos_Posicion_Probabilidad_y_Tactica.tex` y `Solucionarios/10_Prob_Est_S19-20_Datos_Posicion_Probabilidad_y_Tactica.tex`
- **Código OA / Habilidad:** Base 7°–8°B (Media aritmética) · Resolver problemas
- **Enunciado original:** Promedio de libros leídos por $10$ estudiantes: $\{2, 2, 2, 2, 4, 5, 5, 6, 6, 8\}$.
- **Clave:** **B** ($4{,}2$)
- **Distractores y error frecuente:**
  - **A) $2{,}5$:** suma solo los $5$ valores distintos ($25$) y divide por $10$.
  - **C) $4{,}5$:** confunde media aritmética con mediana ($\frac{4+5}{2}$).
  - **D) $5{,}0$:** promedia solo los $5$ valores distintos ignorando frecuencias ($25/5$).
- **Verificación Python:** `media=4.2, A=2.5, C=4.5, D=5.0 -> OK`.

### 7. Patrón 4 — Logaritmos base 10 y cociente (`M2-01 · P18`)
- **Archivos:** `02_PAES_M2/Ejercicios/01_Numeros_M2_Guia_Logaritmos.tex` y `Solucionarios/01_Numeros_M2_Solucionario_Logaritmos.tex`
- **Código OA / Habilidad:** `MA2M OA 02` · Resolver problemas
- **Enunciado original:** Evaluar $S = \log\!\left(\dfrac{I}{I_0}\right)$ (base $10$) con $I = 10^{-4}$ e $I_0 = 10^{-12}$.
- **Clave:** **D** ($8$)
- **Distractores y error frecuente:**
  - **A) $-16$:** suma los exponentes negativos ($-4 + (-12)$) en vez de restarlos.
  - **B) $-8$:** resta en sentido inverso ($\log I_0 - \log I = -12 - (-4)$).
  - **C) $\dfrac{1}{3}$:** confunde $\log(I/I_0)$ con $\dfrac{\log I}{\log I_0} = \dfrac{-4}{-12}$.
- **Verificación Python:** `exact=8, A=-16, B=-8, C=0.3333 -> OK`.

### 8. Patrón 10 — pH / notación científica y ajuste de exponente (`M2-01 · P19`)
- **Archivos:** `02_PAES_M2/Ejercicios/01_Numeros_M2_Guia_Logaritmos.tex` y `Solucionarios/01_Numeros_M2_Solucionario_Logaritmos.tex`
- **Código OA / Habilidad:** `MA2M OA 02` · Resolver problemas
- **Enunciado original:** Con $\text{pH} = -\log[\text{H}^+]$ y $[\text{H}^+] = 4{,}5 \cdot 10^{-6}$, expresar el pH en función de $\log(45)$.
- **Clave:** **B** ($7 - \log(45)$)
- **Distractores y error frecuente:**
  - **A) $6 - \log(45)$:** transforma $4{,}5 \to 45$ sin ajustar el exponente (mantiene $10^{-6}$).
  - **C) $5 - \log(45)$:** ajusta el exponente en sentido inverso ($10^{-6} \to 10^{-5}$).
  - **D) $-7 - \log(45)$:** omite distribuir el signo menos exterior delante de $-7$.
- **Verificación Python:** `pH=5.346787=7-log(45), A=4.3468, C=3.3468, D=-8.6532 -> OK`.

### 9. Patrón 14 — Suficiencia de Datos en interés compuesto (`M2-02 · P19`)
- **Archivos:** `02_PAES_M2/Ejercicios/02_Numeros_M2_Guia_Reales_y_Matematica_Financiera.tex` y `Solucionarios/02_Numeros_M2_Solucionario_Reales_y_Matematica_Financiera.tex`
- **Código OA / Habilidad:** `MA2M OA 06` y `FG-MATE-4M-OAC-01` · Argumentar (Suficiencia de Datos A–E)
- **Enunciado original:** Tiempo real positivo $t$ (años) para que un capital $C_0 > 0$ se **triplique** con interés compuesto anual $i > 0$. (1) $i = 0{,}08$; (2) $C_0 = \$1.200.000$.
- **Clave:** **A** (`(1) por sí sola`)
- **Distractores y error frecuente:**
  - **B) (2) por sí sola:** creer que el capital basta sin conocer la tasa $i$.
  - **C) Ambas juntas:** trampa principal Forma 193 — ver dos parámetros ($C_0$ e $i$) y no notar que $C_0$ se cancela en $3C_0 = C_0(1+i)^t$.
  - **D) Cada una por sí sola:** asumir que (2) también determina $t$.
  - **E) Se requiere información adicional:** pensar que falta el monto final, cuando «triplicar» ya fija $C_f = 3C_0$.
- **Verificación Python:** `t=14.2749 años independiente de C0; (2) sola ambigua -> OK`.

### 10. Patrón 11 — Exponencial con cambio min $\leftrightarrow$ horas (`M2-04 · P19`)
- **Archivos:** `02_PAES_M2/Ejercicios/04_Funciones_M2_Guia_Potencia_Exponencial_y_Logaritmica.tex` y `Solucionarios/04_Funciones_M2_Solucionario_Potencia_Exponencial_y_Logaritmica.tex`
- **Código OA / Habilidad:** `FG-MATE-3M-OAC-03` · Modelar
- **Enunciado original:** Colonia inicia con $400$ levaduras y se duplica cada $15$ min. Modelo $N(t)$ para $t$ **horas**.
- **Clave:** **B** ($N(t) = 400 \cdot 2^{4t}$)
- **Distractores y error frecuente:**
  - **A) $400 \cdot 2^{15t}$:** inserta $15$ sin convertir minutos a horas.
  - **C) $400 \cdot 2^{t/4}$:** invierte la razón temporal (divide por $4$ en lugar de multiplicar por $4$).
  - **D) $400 \cdot 2^{t/15}$:** divide por $15$ mezclando horas y minutos.
- **Verificación Python:** `N(1)=6400, N(0.5)=1600; A,C,D falsos -> OK`.

### 11. Patrón 6 — Sinusoides $\lvert b\rvert$ vs. $c$ (`M2-05 · P18`)
- **Archivos:** `02_PAES_M2/Ejercicios/05_Funciones_M2_Guia_Funciones_Trigonometricas_Seno_y_Coseno.tex` y `Solucionarios/05_Funciones_M2_Solucionario_Funciones_Trigonometricas_Seno_y_Coseno.tex`
- **Código OA / Habilidad:** `FG-MATE-4M-OAC-03` · Representar
- **Enunciado original:** Altura $h(t) = 8 - 6\cos\!\left(\frac{\pi}{5}t\right)$ (m, $t$ en s). Amplitud y período respectivamente.
- **Clave:** **D** (Amplitud $6\text{ m}$ y período $10\text{ s}$)
- **Distractores y error frecuente:**
  - **A) $-6\text{ m}$ y $10\text{ s}$:** olvida valor absoluto en amplitud $|b|$.
  - **B) $6\text{ m}$ y $\frac{2\pi^2}{5}\text{ s}$:** multiplica $2\pi$ por $c$ en lugar de dividir por $|c|$.
  - **C) $\frac{\pi}{5}\text{ m}$ y $\frac{\pi}{3}\text{ s}$:** intercambia $|b|$ y $c$ ($T = 2\pi/|-6| = \pi/3$).
- **Verificación Python:** `amp=6, T=10; A,B,C falsos -> OK`.

### 12. Patrón 12 — Recta desde vértice recto a punto medio de hipotenusa (`M2-09 · P18`)
- **Archivos:** `02_PAES_M2/Ejercicios/09_Geometria_M2_Guia_Esferas_y_Rectas_en_el_Plano.tex` y `Solucionarios/09_Geometria_M2_Solucionario_Esferas_y_Rectas_en_el_Plano.tex`
- **Código OA / Habilidad:** `FG-MATE-4M-OAC-04` (novedad Geometría M2 2027) · Resolver problemas
- **Enunciado original:** Triángulo no isósceles $A(5,6)$, $B(3,2)$, $C(2,3)$. Ecuación de la recta $L$ que pasa por el vértice del ángulo recto y el punto medio de la hipotenusa.
- **Clave:** **C** ($y = \dfrac{1}{2}x + 2$)
- **Distractores y error frecuente:**
  - **A) $y = -\frac{1}{2}x + 4$:** traza la perpendicular a la hipotenusa desde $C(2,3)$ confundiendo mediana con altura.
  - **B) $y = 2x - 1$:** usa erróneamente la pendiente paralela a la hipotenusa ($m_{AB} = 2$).
  - **D) $y = 5x - 13$:** no verifica el ángulo recto y traza la recta por $B(3,2)$ y el punto medio de $\overline{AC}$, $(3{,}5,\; 4{,}5)$.
- **Verificación Python:** `recto en C, M=(4,4), y=1/2x+2; A(-1/2,4), B(2,-1), D(5,-13) -> OK`. Incluye figura TikZ renderizada con `tier2a_transpiler`.

### 13. Patrón 5 — Dispersión vs. promedio (`M2-10 · P19`)
- **Archivos:** `02_PAES_M2/Ejercicios/10_Prob_Est_M2_Guia_Medidas_de_Dispersion_y_Probabilidad_Condicional.tex` y `Solucionarios/10_Prob_Est_M2_Solucionario_Medidas_de_Dispersion_y_Probabilidad_Condicional.tex`
- **Código OA / Habilidad:** `FG-MATE-3M-OAC-02` · Argumentar
- **Enunciado original:** Comparar Equipo X $\{62, 64, 65, 66, 68\}$ y Equipo Y $\{40, 58, 65, 72, 90\}$ respecto de media y dispersión.
- **Clave:** **B** (Ambos tienen media $65$, pero Equipo X es más regular por menor desviación estándar)
- **Distractores y error frecuente:**
  - **A):** asumir que igual promedio implica igual dispersión.
  - **C):** confundir valor máximo extremo ($90$) con consistencia u homogeneidad.
  - **D):** interpretar mayor desviación estándar como mejor puntaje promedio.
- **Verificación Python:** `muX=muY=65, sigmaX=2.00, sigmaY=16.42 -> OK`.

### 14. Patrón 13 — Variación ponderada / inversión de la media (`M2-10 · P20`)
- **Archivos:** `02_PAES_M2/Ejercicios/10_Prob_Est_M2_Guia_Medidas_de_Dispersion_y_Probabilidad_Condicional.tex` y `Solucionarios/10_Prob_Est_M2_Solucionario_Medidas_de_Dispersion_y_Probabilidad_Condicional.tex`
- **Código OA / Habilidad:** Base 7°–8°B / Prob. y Est. M2 · Resolver problemas
- **Enunciado original:** Sección A ($20$ estudiantes) sube $+0{,}5$ y Sección B ($30$ estudiantes) baja $-0{,}2$; media final global de los $50$ queda en $5{,}28$. Hallar media original.
- **Clave:** **C** ($5{,}20$)
- **Distractores y error frecuente:**
  - **A) $4{,}98$:** restar la diferencia simple $0{,}5 - 0{,}2 = 0{,}30$ sin ponderar ni dividir por $50$.
  - **B) $5{,}13$:** promediar sin ponderar las variaciones ($\frac{0{,}5 - 0{,}2}{2} = 0{,}15$) y restar.
  - **D) $5{,}36$:** calcular bien $+0{,}08$, pero sumar en lugar de restar al invertir la variación.
- **Verificación Python:** `orig=5.20, A=4.98, B=5.13, D=5.36 -> OK`.
