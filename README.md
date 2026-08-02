# Agenda de Gastos Mensuales

Este es un proyecto que armé para resolver algo real: dividir los gastos del mes de forma justa entre dos personas que ganan sueldos distintos. La idea es que quien gana más, ponga proporcionalmente más, y que quede claro quién le debe plata a quién al final del mes.

## ¿Qué hace?

- Se pueden agregar personas con su sueldo mensual (funciona con 2 o con las que quieras).
- Se cargan los gastos del mes por categoría: alquiler, expensas, luz, agua, ABL, supermercado, mascota, u otros. Cada gasto queda asociado a quién lo pagó.
- La app calcula solo:
  - Qué porcentaje del ingreso total representa cada persona.
  - Cuánto le corresponde pagar según ese porcentaje.
  - Cuánto pagó realmente.
  - El balance final: si le deben plata o si tiene que poner más para emparejar.
- Los datos quedan guardados en la nube (Firebase Firestore), así que dos personas pueden usarlo desde sus propios celus o compus y ver lo mismo en tiempo real, sin tener que estar en el mismo dispositivo.

## Por qué lo hice así

Al principio guardaba todo con `localStorage`, pero eso solo funciona en el navegador de una sola compu. Como el objetivo era que dos personas lo usen a la vez, pasé la persistencia a Firestore, que además se actualiza solo apenas alguien carga un gasto nuevo, sin tener que recargar la página.

## Tecnologías usadas

- HTML5
- CSS3 (Flexbox, animaciones, diseño responsive)
- JavaScript (ES Modules, manipulación del DOM)
- Firebase Firestore (base de datos en tiempo real)

## Cómo usarlo

1. Cloná o descargá este repositorio.
2. Abrí `index.html` con un servidor local (por ejemplo, la extensión Live Server de VS Code — abrir el archivo directo con doble click no funciona porque el proyecto usa módulos de JavaScript).
3. Agregá a las personas con su sueldo.
4. Cargá los gastos del mes indicando quién pagó cada uno.
5. Mirá el resumen para ver el balance de cada persona.

> Nota: para correr este proyecto necesitás tu propia configuración de Firebase (es gratis). El archivo `firebase-config.js` de este repo tiene valores de ejemplo — hay que reemplazarlos por los de tu propio proyecto, creado en [Firebase Console](https://console.firebase.google.com/).

## Estructura del proyecto

```
agenda-gastos/
├── index.html
├── estilo.css
├── script.js
└── firebase-config.js
```

## Estado del proyecto

Funcional y en uso real. Ideas para sumar más adelante: historial de meses anteriores, gráficos de gastos por categoría, y un botón para "cerrar el mes" y arrancar de cero.

## Sobre mí

Estoy en proceso de formación autodidacta en desarrollo web (HTML, CSS, JavaScript, Python), buscando mi primera oportunidad como desarrollador junior.