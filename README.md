# Gastos compartidos

Una app para dividir los gastos del mes de forma justa entre personas que ganan sueldos distintos: **cada uno aporta en proporción a lo que gana**, y la app dice quién le tiene que pasar plata a quién para quedar a mano.

## Cómo calcula

Si Thomas gana $1.000.000 y Sofi $500.000, el ingreso total es $1.500.000: Thomas aporta el 66,7 % de los gastos y Sofi el 33,3 %.

Si en el mes gastaron $250.000 (alquiler $200.000 que pagó Thomas y expensas $50.000 que pagó Sofi):

| | Le toca | Pagó | Saldo |
|---|---|---|---|
| Thomas | $166.667 | $200.000 | le deben $33.333 |
| Sofi | $83.333 | $50.000 | debe $33.333 |

→ **Sofi le pasa $33.333 a Thomas.** Con sueldos iguales serían $75.000 (la mitad de la diferencia de lo que pagó cada uno).

Con más de dos personas, la app arma la menor cantidad de transferencias posible.

## Pensada para el celular

- Lo primero después del resultado es el formulario para cargar un gasto: sección, monto grande y **botones para elegir quién pagó** (más fáciles de tocar que un desplegable).
- Las secciones guardadas van en una fila que se desliza con el dedo.
- **Barra fija abajo** con el resultado siempre a la vista y un botón "+ Gasto" que te lleva al formulario. Se esconde cuando estás escribiendo.
- Tocás un gasto para editarlo; la papelera lo borra (y se puede deshacer).
- Personas y sueldos se pliega solo una vez cargados (se tocan poco).
- Confirmaciones como hoja que sube desde abajo, botones de 48px o más, sin zoom molesto en iPhone y respeta el notch.
- **Se instala como app**: en el celu, menú del navegador → "Agregar a pantalla de inicio". Se abre a pantalla completa, con su ícono.

## Qué hace

- **Resultado arriba de todo**: quién le pasa cuánto a quién, con una barra por persona (lo que pagó contra lo que le toca).
- **Secciones libres**: escribís cualquier sección (Netflix, Nafta, Regalo…). Las que usás quedan guardadas como accesos rápidos; las que no usás se pueden quitar.
- **Editar y deshacer**: se pueden editar sueldos y gastos, y todo lo que se borra se puede deshacer.
- **Notas** opcionales en cada gasto.
- **En qué se va la plata**: total por sección y quién pagó cada parte.
- **Empezar mes nuevo**: borra los gastos y deja personas, sueldos y secciones.
- **Compartido en tiempo real** con Firestore: cada uno lo usa desde su celular y ven lo mismo.
- Montos con formato argentino: se puede escribir `200.000` o `200000`.

## Decisiones técnicas

- **Transacciones en vez de `setDoc`**: la versión anterior guardaba el documento entero con `setDoc`, así que si los dos cargaban algo al mismo tiempo, el último pisaba al otro. Ahora cada cambio es una transacción que lee la última versión, aplica solo ese cambio y, si choca con otro, reintenta.
- **Compatible con los datos anteriores**: usa el mismo documento (`agenda/datos`) y entiende los ids numéricos viejos, así que lo que ya estaba cargado sigue apareciendo.
- **Modo local para probar**: si `firebase-config.js` tiene los valores de ejemplo, la app funciona igual pero guarda en el navegador (el indicador de arriba dice "Solo en este dispositivo").
- **Sin HTML inyectado**: todo lo que escribe el usuario se muestra como texto (`textContent`), nunca como HTML.
- Sin `alert`/`confirm`: diálogos y avisos propios.

## Ponerlo online (Firebase Hosting)

1. En `public/firebase-config.js`, pegá la configuración de tu proyecto (Firebase Console → Configuración del proyecto → Tus apps).
2. En `.firebaserc`, reemplazá `tu-proyecto` por el ID de tu proyecto.
3. Instalá la CLI e iniciá sesión:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
4. Publicá:
   ```bash
   firebase deploy --only hosting
   ```
   Te devuelve una URL tipo `https://tu-proyecto.web.app` para abrir desde los dos celulares.

Los archivos se sirven con `Cache-Control: no-cache` para que, después de cada deploy, los dos vean la versión nueva sin tener que borrar caché.

## Probarlo en local

Los módulos de JavaScript no funcionan abriendo el archivo con doble click. Desde la carpeta del proyecto:

```bash
firebase serve --only hosting
# o, sin Firebase:
python3 -m http.server -d public
```

## Estructura

```
agenda-gastos/
├── firebase.json        # configuración de Hosting
├── .firebaserc          # ID del proyecto
└── public/
    ├── index.html
    ├── estilo.css
    ├── script.js
    ├── firebase-config.js
    ├── manifest.webmanifest   # para instalarla en el celu
    └── icono-*.png
```

## Tecnologías

HTML, CSS (grid, modo oscuro automático), JavaScript con módulos ES y Firebase Firestore.
