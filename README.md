# Gastos por voz

App para apuntar gastos hablando desde el móvil y analizarlos en el ordenador.

- **`index.html`** – versión móvil: un botón grande, dices el gasto y se guarda.
- **`panel.html`** – versión web: quesito, gasto por día, fijos frente al año pasado y todos los apuntes, con descarga para Excel.

Las dos usan los mismos datos, guardados en Supabase.

## Cómo se habla

| Dices | Se guarda como |
|---|---|
| `verdura 1,36` | Gasto esporádico |
| `1,36 verdura 2,50 pan` | Dos gastos a la vez |
| `fijo Spotify 10,99 día 5` | Gasto fijo: se apunta solo cada mes |
| `agua casa madre 32,40 alterno` | Gasto alterno: te dice a qué casa le toca |
| `ingreso nómina 1500` | Ingreso |
| `ingreso nómina 1500 hace 10 días` | Con otra fecha (también `ayer`, `anteayer`, `el viernes`, `el día 20`, `el 20 de noviembre`) |

La palabra `fijo`, `alterno` o `ingreso` puede ir al principio o al final. Si no dices ninguna, es un gasto esporádico.

Los fijos se apuntan solos dos días después de su fecha. Si una factura cambia (la luz, por ejemplo), dila otra vez con el importe nuevo y se corrige.

Antes de guardar puedes cambiar la fecha a mano. En el panel del ordenador también puedes apuntar, con su fecha.

## Cuenta de tu madre
Si en la frase dices `madre`, el gasto va a su cuenta y no cuenta como tuyo: `luz madre 41,48`, `fijo hipoteca Hospitalet madre 570 día 1`. El agua alterna de `casa madre` también.
Cuando te pague: `madre me devuelve 200`, o el botón **Me lo ha pagado**. El botón **Enviarle la cuenta** prepara un mensaje con todo lo pendiente.

## Lo que tienes en el banco
Escribe `saldo 247,89` con lo que tienes ahora sumando tus cuentas. A partir de ahí la app suma y resta lo que apuntes y te dice cuánto tienes. Si deja de cuadrar con el banco, vuelve a escribir `saldo …`.

## Modo privado
El botón del ojo oculta todas las cantidades (`•••`). En lugar de lo que te queda verás un semáforo: verde si vas bien, rojo si estás en negativo. Se recuerda en cada dispositivo.

## Puesta en marcha

### 1. Supabase (la base de datos)
1. Entra en [supabase.com](https://supabase.com) y abre tu proyecto (o crea uno gratis).
2. Ve a **SQL Editor**, pega el contenido de `supabase/schema.sql` y pulsa **Run**.
3. Ve a **Authentication → URL Configuration** y en **Site URL** pon la dirección de tu web de GitHub (paso 3), por ejemplo `https://TU-USUARIO.github.io/gastos-voz/`. Añádela también en **Redirect URLs**.
4. Ve a **Settings → API Keys** y copia la **URL del proyecto** y la clave **publishable**.

### 2. Configurar la app
Abre `js/config.js` y pega ahí la URL y la clave. Cambia también `OBJETIVO_AHORRO` si quieres otro objetivo mensual.

La clave publishable puede estar a la vista: los datos están protegidos porque cada persona solo puede leer los suyos (Row Level Security).

### 3. Subirla a GitHub
1. En GitHub, **New repository** → nombre `gastos-voz` → **Create**.
2. **Add file → Upload files** y arrastra todo el contenido de esta carpeta (no la carpeta, lo de dentro). **Commit changes**.
3. **Settings → Pages** → en *Branch* elige `main` y `/ (root)` → **Save**.
4. En un par de minutos estará en `https://TU-USUARIO.github.io/gastos-voz/`.

### 4. Instalarla en el móvil
- **Android (Chrome):** abre la dirección, menú ⋮ → **Añadir a pantalla de inicio**.
- **iPhone (Safari):** abre la dirección, botón **Compartir** → **Añadir a pantalla de inicio**.

La primera vez, entra con tu email: te llega un enlace y ya queda la sesión abierta. En el ordenador abre `panel.html` y entra con el mismo email.

## Si el dictado no funciona
El reconocimiento de voz del navegador funciona en Chrome (Android y ordenador) y en Safari. En algunos iPhone no funciona cuando la app está instalada en la pantalla de inicio. En ese caso, toca la caja de texto y usa el micrófono del teclado: el resultado es el mismo.

## Estructura
```
index.html         versión móvil
panel.html         versión web
css/estilo.css     estilos (modo claro y oscuro)
js/config.js       tus datos de Supabase  ← lo único que tienes que tocar
js/parser.js       entiende lo que dices
js/db.js           guarda y calcula
js/movil.js        lógica del móvil
js/panel.js        lógica del panel
supabase/schema.sql  tablas y seguridad
sw.js, manifest.webmanifest, icons/   para instalarla como app
```
