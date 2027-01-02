# DIOR · Panel del operador (Frontend)

Frontend de la app DIOR construido con **React 19 + Vite 8 + Material UI 9**, siguiendo el documento
*Readme Frontend Dior* (funcionalidad, endpoints y estructura) y la **interfaz aprobada por el cliente**
(tema oscuro esmeralda / menta con paneles de cristal).

> **Probarlo en 1 minuto:** viene con un *modo demo* que simula el backend dentro del navegador.
> No necesitas servidor, base de datos ni WhatsApp para ver y usar toda la interfaz.

---

## 1. Arranque rápido en Visual Studio Code

**Requisitos:** [Node.js](https://nodejs.org) **20.19+** o **22.12+** (lo exige Vite 8). Comprueba con `node -v`.

1. Descomprime el `.zip` y abre la carpeta `dior-frontend` en VS Code (*Archivo → Abrir carpeta…*).
2. VS Code te sugerirá instalar las extensiones recomendadas (Prettier y snippets de React): acepta.
3. Abre la terminal integrada (``Ctrl + ` ``) y ejecuta:

```bash
npm install
npm run dev
```

4. Se abre **http://localhost:5173**. Entra con las credenciales demo:

| Usuario    | Contraseña |
| ---------- | ---------- |
| `operador` | `dior2026` |

   (en la pantalla de acceso, el botón **Rellenar** las escribe por ti).

Scripts disponibles:

| Comando           | Qué hace                                                             |
| ----------------- | -------------------------------------------------------------------- |
| `npm run dev`     | Servidor de desarrollo con recarga instantánea (puerto 5173)         |
| `npm run build`   | Compilación de producción en `dist/`                                 |
| `npm run preview` | Sirve `dist/` localmente (puerto 4173) para probar la compilación    |
| `npm test`        | Tests (Vitest + Testing Library), en `tests/`                        |
| `npm run lint`    | ESLint sobre todo el proyecto                                        |

Depurar en Chrome desde VS Code: con `npm run dev` en marcha, pulsa **F5** (configuración incluida en `.vscode/launch.json`).

### ¿Qué puedo probar en el modo demo?

- **Login** de operador único (sin registro ni recuperación de contraseña).
- **Banco acumulado (5 %)** en vivo en la barra superior, en **USD y CUP**.
- Pestañas **República Dominicana** y **Cuba** (cada una con su historial).
- **Apostadores** (menú lateral): la agenda. **Agregar apostador** (barra superior), editar, buscar y desactivar. No puede haber
  dos con el mismo nombre ni con el mismo teléfono. Cada fila dice cómo va hoy y en la semana. En **Ver historial**, o tocando su nombre en una pelea, se abre su **historial**: la semana en curso (desde el
  lunes) destacada, con hoy y el total, USD y CUP por separado, sus peleas y, plegadas al final, las **semanas anteriores** cuyas peleas ya se borraron
  (una línea por semana; el total ya las incluye).
  En su ficha, **Gana el 100% (no se le quita el 5%)** lo marca como **Sin 5%**; la marca se ve en la agenda y junto a su nombre al
  cargar, revisar y calcular. Marcar o desmarcar no cambia las peleas guardadas.
- **Mensajes** (menú lateral): los mensajes de WhatsApp de Cuba y de República Dominicana tal como llegan — **Gana**, **Pierde** y
  **Varias apuestas** (un renglón por cada apuesta). **Cambiar** abre uno: la burbuja queda a la vista, los datos se ven resaltados
  en el texto, los más usados están a un toque y el resto en **Más datos**. **Volver al original** se puede deshacer, salir con
  cambios sin guardar pregunta antes y cada pelea conserva los textos con los que se distribuyó.
- **Nueva pelea** → **pegar la lista de WhatsApp** (o cargar las filas a mano) → revisar → ganador → **Realizar Cálculos** →
  resultados y **texto exacto de cada mensaje** → **foto de la pelea** (una, o dos que se mandan unidas en una sola imagen) → **Distribuir**.
  Cada persona recibe un solo mensaje por pelea. Si alguien apostó en dólares, pregunta en qué moneda va su mensaje.
  - La lista no dice la moneda: hay que elegirla antes de leer. El ganador se propone por la columna de «Ganó».
  - Las apuestas van de a dos: cada línea es una pareja, agregar o quitar es de a dos y cambiar de lado a uno cambia al
    otro. A quien quede sin contrario se lo señala y no se calcula. Al editar una ronda vieja, se juntan las vecinas de
    lados opuestos para que el operador las revise.
  - Un nombre que no está en la agenda se resuelve ahí mismo (elegir un parecido o agregarlo) y vale para todas sus filas.
  - Una línea que no se entiende nunca se descarta sola: hay que cargarla a mano o descartarla para poder calcular.
  - Las líneas repetidas, o de alguien contra sí mismo, se señalan sin impedir el cálculo.
  - El **número de pelea** es el siguiente del día si se deja vacío. Si ya hay otra pelea con ese número, avisa.
  - Lo cargado no se pierde: cerrar pregunta antes, y si se sale con **Atrás**, se recarga o vence la sesión, vuelve al abrir.
  - Solo se guardan los mensajes que se vieron. Si otra pelea cambió un saldo o el número en el medio, no se guarda nada y se muestran los nuevos.
  - Si **Distribuir** queda sin respuesta, se puede repetir aunque se cambie la foto o un monto: la pelea no se guarda dos veces.
- Cada monto se escribe en **USD o en CUP** (selector dentro del campo *Monto*). En CUP se escribe en **miles**, como en la lista del cliente (20 = 20,000 CUP), y debajo se ve el monto real. Un monto en pesos pasa la ronda a CUP; los
  dólares de esa ronda se convierten con el **cambio**, que solo se pide si hay alguno.
- **WhatsApp** (menú lateral): estado del teléfono que envía, vincularlo **con código** (para hacerlo desde el mismo teléfono) o
  **con QR**, reconectar, desvincular y cola de mensajes. En el demo la conexión, el código y el QR son simulados.
- En el detalle de una ronda del historial: **reenviar** los mensajes fallidos y **corregir el teléfono** de los que no salieron.
- La foto de una pelea se guarda **un día**. Después, el historial dice que ya no se guarda y, al reenviar, corregir un teléfono o
  confirmar una corrección, se pide otra vez: subirla, o **Seguir sin foto** y sale solo el texto. Si la subida falla no se envía nada.
- Si la misma persona (mismo teléfono y nombre) apuesta a los dos lados, sus filas muestran **"Se vira (Ambos bandos)"**.
- Historial con búsqueda en todas las páginas (nombre, teléfono, número de pelea o fecha), filtros (Todas / Completadas / Canceladas), paginación y "Ver todo".
- Notificaciones, menú del operador y diseño adaptable (móvil con menú lateral tipo *drawer*).

Las rondas de ejemplo del demo están en USD: crea una ronda en **CUP** para ver el contador de CUP, el historial y las
tarjetas del panel en esa moneda (el selector USD | CUP de "Total Banco" aparece cuando hay rondas en las dos).

Las rondas que crees en modo demo se guardan en el `localStorage` del navegador. Para borrarlas, ejecuta en la consola
del navegador: `window.__diorMock.reset()` y recarga la página.

---

## 2. Conectar con el backend real (Express)

**Forma rápida** (backend de DIOR en `http://localhost:3000`, usuario `operador` y la contraseña que tenga configurada):

```bash
npm run dev:backend
```

Arranca el panel con `VITE_USE_MOCK=false` y `VITE_API_URL=http://localhost:3000` sin tocar ningún archivo de entorno.
Para otra URL: `VITE_API_URL=https://mi-api npm run dev:backend`.

**Forma manual:**

La configuración se lee de variables de entorno de Vite. Para tus valores personales crea un archivo **`.env.local`**
(no se sube a git y tiene prioridad sobre `.env`):

```env
VITE_API_URL=http://localhost:3000   # URL del servidor Express, sin barra final
VITE_USE_MOCK=false                  # false = backend real · true = backend simulado
```

Reinicia `npm run dev` después de cambiar variables. Con `VITE_USE_MOCK=false` el backend debe permitir **CORS** desde
`http://localhost:5173` (y, en producción, desde el dominio de Vercel).

| Variable        | Valor por defecto (`.env`)  | Producción (`.env.production`)       |
| --------------- | --------------------------- | ------------------------------------ |
| `VITE_API_URL`  | `http://localhost:3000`     | **Se define en Vercel** (obligatorio) |
| `VITE_USE_MOCK` | `true`                      | `false` (nunca datos simulados)      |

> En compilaciones de producción el modo demo **se elimina por completo del código** (ni el adaptador simulado ni las
> credenciales demo llegan al `dist/`). Si `npm run build` avisa de que `VITE_API_URL` apunta a localhost, falta definirla.

### Contrato de API que usa el frontend

El Readme define los endpoints pero **no el formato JSON exacto**, así que se asumió el siguiente contrato. Cada método
*normaliza* la respuesta (acepta varios nombres de campo habituales, ver tabla) y entrega a la interfaz siempre la misma
forma. **Si tu backend usa otros nombres, solo hay que tocar `src/api/auth.api.js` y `src/api/rounds.api.js`.**

Todas las peticiones (salvo el login) envían `Authorization: Bearer <token>`. Si el backend responde **401**, la app
cierra la sesión y vuelve al login, donde avisa que la sesión terminó. Los errores se muestran con el campo `message` de la
respuesta; si nombra piezas internas (campos, variables, rutas) o no viene, el panel dice el suyo (ver `getErrorMessage`).

| Endpoint | Petición | Respuesta esperada (alias aceptados entre paréntesis) |
| -------- | -------- | ----------------------------------------------------- |
| `POST /api/auth/operator-login` | `{ username, password }` | `{ token (accessToken, access_token), operator (user): { name (nombre), username } }` |
| `POST /api/auth/logout` | — | `204`; el token deja de servir |
| `GET /api/bank/summary` | — | `{ total (bankTotal, accumulated, balance, amount) }`, opcionalmente dentro de `{ data: … }` |
| `POST /api/rounds/calculate` (el panel ya no lo usa: ver `preview`) | `{ region, winner, bettors: [{ name, phone, amount, side }] }` | `{ operations (results, items, bettors): [{ name, phone, amount, side, won (result: "WON"), net, lost }], bankProfit (bank_profit), calculationId? }` |
| `POST /api/rounds/distribute` | `multipart/form-data`: `photo` (archivo), `region`, `winner`, `bettors` (JSON en texto), `calculationId?` | `{ roundId (id), messagesSent (sent), bankTotal (bank_total), message }` |
| `GET /api/rounds/history?region=RD\|CUBA` | — | Lista `[…]`, o `{ rounds (history, items) }`, o separada por región `{ RD: […], CUBA: […] }`. Cada ronda: `{ id, date (createdAt), winner (winnerSide), totalBet (total_bet), bankProfit (bank_profit), bettorsCount (participants), status ("COMPLETED"/"CANCELLED", también "DISTRIBUIDA"/"CANCELADA"), photoUrl? }` |

Convenciones:

- **Regiones** enviadas al backend: `RD` (República Dominicana) y `CUBA`.
- **Lados / ganador**: `AZUL` y `BLANCO` (Cuba los muestra como "Azul Arriba" / "Blanco Abajo").
- **Regla del 5 %**: las apuestas van de a dos, una en AZUL contra otra en BLANCO. El ganador cobra lo suyo y gana
  el 95 % de lo que apostó su contrario; el 5 % de eso va al banco; el perdedor pierde su monto. El banco nunca pierde.
  Quien está marcado **Sin 5%** en la agenda gana el 100 % y en esa pareja el banco no cobra nada.
  Con el backend real el cálculo lo hace el servidor. La implementación de referencia del modo demo es `settle()`
  (`src/api/mock/mockEngine.js`), que trabaja en centavos para evitar errores de coma flotante.
- **Parejas (`pair`)**: `calculate`, `preview`, `distribute`, la edición y su vista previa llevan en cada jugada
  `pair` (1 a 500), cada número una vez en AZUL y otra en BLANCO; sin eso el servidor responde 400. Las respuestas
  traen `pair` (`null` en las rondas guardadas antes, que no se recalculan).
- **Foto obligatoria** para distribuir (máx. 8 MB). Se cambia en `src/config/app.js` (`PHOTO_REQUIRED`, `MAX_PHOTO_MB`).
- El backend es quien sube la foto, guarda en PostgreSQL (Neon), envía los WhatsApp y suma al banco; el frontend solo
  refleja el resultado (actualiza el contador del encabezado y recarga el historial).

### Moneda CUP / USD, "Se vira" y vista previa de WhatsApp (Readme v3)

El Readme v3 añade un selector de moneda, el banco en CUP y USD, la etiqueta **"Se vira (Ambos bandos)"** y la vista
previa de los 3 mensajes de WhatsApp. El Readme **no define el JSON exacto**, así que el frontend asume lo siguiente
(todo está aislado en `src/api/rounds.api.js` y `src/config/app.js`; los nombres de campo vigentes de login, rondas e
`Idempotency-Key` están en `src/api/*.js`, la tabla de arriba es el contrato inicial):

| Qué | Cómo lo envía / lo lee el frontend |
| --- | ---------------------------------- |
| **Moneda de la ronda** | `calculate` y `distribute` envían `currency: "CUP"` o `"USD"` (en `distribute` va como un campo más del `multipart`). La respuesta puede devolver `currency`; si no, se usa la elegida. Una ronda del historial sin `currency` cuenta como **USD**. |
| **Moneda de cada monto** | Cada jugada envía `amountBet` tal como se escribió y `amountCurrency: "USD"` o `"CUP"` (CUP solo en rondas en CUP). El backend convierte los dólares con `exchangeRate`, que solo se envía si hay alguno, y devuelve `rawAmount` + `amountCurrency` (lo escrito) y `amountBet` (monto real en la moneda de la ronda). **Requiere el backend con la migración `009_amount_currency`.** |
| **Apostadores** | `GET` y `POST /api/bettors`, `PATCH /api/bettors/:id` y `GET /api/bettors/:id/history` (`src/api/bettors.api.js`). El historial puede traer `summarizedWeeks: [{ weekStart, weekEnd, USD, CUP }]` (semanas ya borradas, incluidas en `balances.total`); si no viene, se toma como vacío. |
| **Nueva pelea** | `POST /api/rounds/parse-list` lee la lista pegada y `POST /api/rounds/preview` calcula y devuelve el texto de cada mensaje. Las jugadas llevan `bettorId`; `preview`, `distribute` y `PUT` aceptan `fightNumber`. |
| **WhatsApp** | `GET /api/whatsapp/status` y `/outbox`, `POST /api/whatsapp/reconnect` y `/unlink`, `POST /api/rounds/:id/resend` y `PATCH /api/rounds/:id/entries/:entryId/phone`. Los códigos de `whatsappError` se traducen en `src/utils/whatsappErrors.js`. |
| **Foto vencida** | El backend devuelve `photoUrl: null`. `POST /api/rounds/:id/photo` (`multipart`, campo `photo`) la vuelve a subir sin enviar nada ni cambiar la `revision`; `409 PHOTO_NOT_EXPIRED` = ya hay una y se sigue. El envío se hace solo después. |
| **Sin 5%** | Los apostadores llevan `commissionExempt` (booleano; se envía al crear y editar) y cada jugada de una respuesta trae el suyo. El panel no lo envía en las jugadas: lo pone el servidor. |
| **Textos de los mensajes** | `GET /api/message-templates` (`templates`, `defaults`, `fields`, `maxLength`, `lineMaxLength`), `PUT /api/message-templates/:region` y `POST /api/message-templates/preview` (`src/api/messageTemplates.api.js`). Cada región tiene `win`, `loss`, `many`, `lineWin` y `lineLoss`. Los campos, sus nombres, ejemplos y cuáles van a un toque (`common`) salen siempre del servidor. |
| **Vincular con código** | `POST /api/whatsapp/pairing-code { phone }` y `DELETE` para cancelar; `GET /api/whatsapp/status` trae `pairing: { code, phone, expiresAt }` o `null`. Sin ese campo (servidor anterior) solo se ofrece el QR. |
| **Banco en CUP y USD** | `GET /api/bank/summary`: se lee `balances: { CUP, USD }`, o `totalBalance: { CUP, USD }`, o campos planos (`totalBalanceCUP`, `totalBalanceUSD`). Si solo llega un `totalBalance` numérico se toma como USD y el CUP queda en 0. |
| **"Se vira (Ambos bandos)"** | El frontend lo detecta solo: mismo teléfono (se ignoran espacios, guiones y el prefijo de país) y mismo nombre en lados opuestos. Si el backend marca la jugada (`virado: true`, `isVirado: true` o `status: "VIRADO"`) también se respeta. |
| **Mensajes de WhatsApp** | El texto lo arma siempre el backend (`messages` en `preview`, `previews` en `edit/preview`) y el panel lo muestra tal cual. |

**Vista previa de los mensajes** (`WhatsAppPreview.jsx`, dentro de los resultados): pestañas **GANÓ**, **PERDIÓ** y
**SE VIRA** con el número de destinatarios de cada formato y una burbuja estilo WhatsApp con el texto exacto que arma el
backend, según los textos de la pantalla **Mensajes**. Quien tiene varias apuestas recibe **un solo mensaje** con un renglón por cada una.

---

## 3. Estructura del proyecto

```
dior-frontend/
├── index.html
├── vite.config.js            # alias "@" → src, chunks de librerías, avisos de producción
├── vercel.json               # reescritura SPA y cabeceras de seguridad (CSP)
├── eslint.config.js · tests/
├── .env / .env.production / .env.example
├── .vscode/                  # extensiones recomendadas, depuración en Chrome, formato al guardar
├── public/favicon.svg
└── src/
    ├── main.jsx · App.jsx    # proveedores (tema, sesión, banco, notificaciones) y rutas
    ├── theme/
    │   ├── palette.js        # colores muestreados de la imagen aprobada → palette de MUI
    │   └── diorTheme.js      # createTheme: tipografía, formas y estilos de cada componente
    ├── api/
    │   ├── axiosClient.js    # instancia Axios (VITE_API_URL, Bearer, manejo de 401)
    │   ├── auth.api.js       # operatorLogin
    │   ├── rounds.api.js     # banco, cálculo, distribución, historial, editar, anular, reenviar y corregir teléfono
    │   ├── bettors.api.js    # agenda e historial de cada apostador
    │   ├── messageTemplates.api.js # textos de los mensajes y su vista previa
    │   ├── whatsapp.api.js   # estado, cola, vincular con código, reconectar y desvincular
    │   └── mock/             # backend simulado (solo modo demo)
    ├── context/              # AuthContext · BankContext (refresco cada 30 s) · WhatsappContext · NotificationsContext
    ├── pages/
    │   ├── OperatorLoginPage.jsx
    │   ├── DashboardPage.jsx · EditRoundPage.jsx · BettorsPage.jsx · BettorPage.jsx
    │   └── MessagesPage.jsx · WhatsappPage.jsx
    ├── components/
    │   ├── layout/           # AppLayout · Sidebar · TopbarDIOR · ProtectedRoute
    │   ├── dashboard/        # BetSummaryCard · TotalAssetCard · AssetDonut
    │   ├── rounds/           # CreateRoundPanel · CreateRoundDialog · RoundForm · PasteListBox · ResultsPreview · WhatsAppPreview · PhotoPair · PhotoDropzone · ExpiredPhotoDialog · MessageCurrency · HistoryTable
    │   ├── bettors/          # BettorDialog · BettorField
    │   ├── messages/         # pantalla Mensajes: tarjetas, editor, datos y burbuja de ejemplo
    │   ├── whatsapp/         # LinkDevice (código o QR) · PairingCode
    │   └── common/           # DiorLogo · GlassCard · SideSelector · ExemptMark
    ├── hooks/                # useAgenda · useRegion · useRoundsHistory · useRoundsVolume · useDebounced…
    ├── utils/                # format (dinero y moneda, fechas…) · regions · session · virado ("Se vira") · whatsappMessages (nombres de los tipos de mensaje) · bettorName
    ├── config/               # app.js (constantes y .env)
    └── assets/event-hero.jpg # solo la usa el modo demo como foto de las rondas de ejemplo
```

La región activa vive en la URL (`/?region=RD` o `/?region=CUBA`), así que se conserva al recargar y se puede compartir el enlace.

---

## 4. Tema y paleta de colores (Material UI)

Los colores se **muestrearon píxel a píxel de la imagen aprobada** y están en `src/theme/palette.js` como tokens con su
origen documentado; `diorTheme.js` los convierte en el tema de MUI (`createTheme` + `responsiveFontSizes`).

| Token (`colors.*`) | Hex       | Uso                                                       |
| ------------------ | --------- | --------------------------------------------------------- |
| `mint`             | `#22E5B9` | `primary.main` · botón principal ("Agregar apostador")    |
| `aqua`             | `#31F9E7` | `primary.light` · botón "Apostar Arriba"                  |
| `emerald`          | `#019371` | `primary.dark`                                            |
| `green`            | `#15EF8E` | `success.main` · ganadores                                |
| `red` / `redSoft`  | `#FD2D65` / `#FF7B96` | `error.main` · perdedores, canceladas        |
| `bg` / `surface`   | `#020F15` / `#08161D` | fondo de la app / tarjetas                   |
| `surfaceRaised`    | `#0D2B2F` | cabeceras de tabla, chips                                 |
| `glowTeal`         | `#014640` | resplandor esmeralda del fondo                            |
| `blue` / `white`   | `#2563EB` / `#FFFFFF` | lados **Azul** y **Blanco** (definidos en el Readme) |
| `textPrimary` / `textSecondary` | `#F4F8F7` / `#AFC0C0` | texto                              |

Además del `palette` estándar, el tema expone extensiones propias: `theme.palette.glass`, `theme.palette.sides.AZUL|BLANCO`
y `theme.palette.status.completed|cancelled`. Tipografías: **Inter** (interfaz) y **Playfair Display** (logotipo DIOR).

> El Readme menciona una identidad monocroma (negro/azul/blanco); se siguió la **imagen aprobada** como pidió el cliente.
> Para cambiar de identidad solo hay que editar `src/theme/palette.js`.

### Componentes de Material UI utilizados

`Alert, AppBar, Avatar, Badge, Box, Button, ButtonBase, Checkbox, Chip, Collapse, CssBaseline, Dialog, DialogContent,
DialogTitle, Divider, Drawer, Fade, FormControl, FormControlLabel, FormHelperText, IconButton, InputAdornment, InputBase,
InputLabel, LinearProgress, List, ListItem, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Paper, Select,
Skeleton, Snackbar, Stack, Step, StepLabel, Stepper, Tab, Table, TableBody, TableCell, TableContainer, TableHead,
TablePagination, TableRow, Tabs, TextField, ToggleButton, ToggleButtonGroup, Toolbar, Tooltip, Typography`
+ `useMediaQuery`, `ThemeProvider`, `styled`, `alpha` y 33 iconos de `@mui/icons-material`.

> Esta versión usa **MUI 9**: las *system props* (`mt`, `color`, `p`…) ya no existen en `Box/Stack/Typography`, por eso
> todo el código usa `sx`, y los componentes usan `slotProps` en lugar de `InputProps`/`PaperProps`.

---

## 5. Despliegue en Vercel

1. Sube el proyecto a un repositorio (GitHub, GitLab…) e impórtalo en Vercel: se detecta **Vite** automáticamente
   (build `npm run build`, salida `dist`).
2. En **Settings → Environment Variables** define:
   - `VITE_API_URL` = URL pública del backend (p. ej. `https://tu-backend.onrender.com`)
   - `VITE_USE_MOCK` = `false`
3. Despliega. `vercel.json` ya incluye la reescritura para que las rutas de la SPA (`/login`, `/?region=…`) no den 404 al recargar.
4. En el backend, permite **CORS** desde el dominio de Vercel.

**Política de seguridad (CSP).** `vercel.json` solo permite scripts, imágenes y fuentes del propio sitio, y la compilación limita
las conexiones al backend de `VITE_API_URL` (`connectPolicy` en `vite.config.js`). Si añades un servicio externo (analítica, imágenes
de otro dominio…) hay que sumarlo ahí; si cambias `VITE_API_URL`, basta con volver a desplegar.

Las variables `VITE_*` se incorporan **al compilar**: si las cambias en Vercel, hay que volver a desplegar.

---

## 6. Antes de pasar a producción

- La sesión se guarda en `localStorage` (clave `dior.session`) y el contador del banco se refresca cada 30 s y al volver a
  la pestaña (`BANK_POLL_MS` en `src/config/app.js`).
- Si el backend usa otros nombres de campo o de región, ajusta únicamente `src/api/*.js` (ver sección 2).
