// =======================================================
// AGENDA DE GASTOS MENSUALES — con Firebase (compartido)
// =======================================================

import {
    doc, setDoc, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Todo el estado se guarda en UN SOLO documento de Firestore,
// en la coleccion "agenda", documento "datos"
const refDatos = doc(window.db, "agenda", "datos");

let personas = [];
let gastos = [];

// ---- Escuchar cambios en tiempo real (si otro usuario agrega algo, se actualiza solo) ----
onSnapshot(refDatos, function(snapshot) {
    if (snapshot.exists()) {
        let datos = snapshot.data();
        personas = datos.personas || [];
        gastos = datos.gastos || [];
    } else {
        personas = [];
        gastos = [];
    }
    renderizarTodo();
});

// ---- Guardar el estado actual en Firestore ----
function guardarTodo() {
    setDoc(refDatos, {
        personas: personas,
        gastos: gastos
    });
}

// ---- Mostrar el mes actual en el header ----
function mostrarMesActual() {
    let meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio",
                 "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    let hoy = new Date();
    document.getElementById("mes-actual").textContent =
        meses[hoy.getMonth()] + " " + hoy.getFullYear();
}

// =======================================================
// PERSONAS
// =======================================================

function agregarPersona() {
    let inputNombre = document.getElementById("input-nombre");
    let inputSueldo = document.getElementById("input-sueldo");

    let nombre = inputNombre.value.trim();
    let sueldo = Number(inputSueldo.value);

    if (nombre === "") {
        alert("Poné un nombre para la persona.");
        return;
    }
    if (!inputSueldo.value || sueldo <= 0) {
        alert("Poné un sueldo válido (mayor a 0).");
        return;
    }

    let nuevaPersona = {
        id: Date.now(),
        nombre: nombre,
        sueldo: sueldo
    };

    personas.push(nuevaPersona);
    guardarTodo();

    inputNombre.value = "";
    inputSueldo.value = "";
}

function borrarPersona(id) {
    let tieneGastos = gastos.some(function(gasto) {
        return gasto.pagadorId === id;
    });

    if (tieneGastos) {
        let confirmar = confirm("Esta persona tiene gastos cargados a su nombre. Si la borrás, esos gastos también se van a borrar. ¿Continuar?");
        if (!confirmar) {
            return;
        }
        gastos = gastos.filter(function(gasto) {
            return gasto.pagadorId !== id;
        });
    }

    let tarjeta = document.getElementById("persona-" + id);
    if (tarjeta) {
        tarjeta.classList.add("saliendo");
    }

    setTimeout(function() {
        personas = personas.filter(function(persona) {
            return persona.id !== id;
        });
        guardarTodo();
    }, 250);
}

function renderizarPersonas() {
    let contenedor = document.getElementById("lista-personas");
    contenedor.innerHTML = "";

    if (personas.length === 0) {
        contenedor.innerHTML = '<p class="vacio">Todavía no agregaste a nadie.</p>';
        return;
    }

    personas.forEach(function(persona) {
        let tarjeta = document.createElement("div");
        tarjeta.className = "tarjeta";
        tarjeta.id = "persona-" + persona.id;

        let info = document.createElement("div");
        info.className = "tarjeta-info";

        let nombre = document.createElement("strong");
        nombre.textContent = persona.nombre;

        let sueldo = document.createElement("span");
        sueldo.textContent = "Sueldo: $" + persona.sueldo.toLocaleString("es-AR");

        info.appendChild(nombre);
        info.appendChild(sueldo);

        let btnBorrar = document.createElement("button");
        btnBorrar.className = "btn-borrar";
        btnBorrar.textContent = "🗑️";
        btnBorrar.onclick = function() {
            borrarPersona(persona.id);
        };

        tarjeta.appendChild(info);
        tarjeta.appendChild(btnBorrar);
        contenedor.appendChild(tarjeta);
    });
}

function renderizarSelectPagador() {
    let select = document.getElementById("input-pagador");
    let valorPrevio = select.value;
    select.innerHTML = "";

    if (personas.length === 0) {
        let opcion = document.createElement("option");
        opcion.textContent = "Agregá una persona primero";
        select.appendChild(opcion);
        return;
    }

    personas.forEach(function(persona) {
        let opcion = document.createElement("option");
        opcion.value = persona.id;
        opcion.textContent = persona.nombre;
        select.appendChild(opcion);
    });

    if (valorPrevio) {
        select.value = valorPrevio;
    }
}

// =======================================================
// GASTOS
// =======================================================

function agregarGasto() {
    if (personas.length === 0) {
        alert("Primero agregá al menos una persona.");
        return;
    }

    let categoria = document.getElementById("input-categoria").value;
    let inputMonto = document.getElementById("input-monto");
    let monto = Number(inputMonto.value);
    let pagadorId = Number(document.getElementById("input-pagador").value);

    if (!inputMonto.value || monto <= 0) {
        alert("Poné un monto válido (mayor a 0).");
        return;
    }

    let nuevoGasto = {
        id: Date.now(),
        categoria: categoria,
        monto: monto,
        pagadorId: pagadorId
    };

    gastos.push(nuevoGasto);
    guardarTodo();

    inputMonto.value = "";
}

function borrarGasto(id) {
    let tarjeta = document.getElementById("gasto-" + id);
    if (tarjeta) {
        tarjeta.classList.add("saliendo");
    }

    setTimeout(function() {
        gastos = gastos.filter(function(gasto) {
            return gasto.id !== id;
        });
        guardarTodo();
    }, 250);
}

function nombrePorId(id) {
    let persona = personas.find(function(p) {
        return p.id === id;
    });
    return persona ? persona.nombre : "(persona borrada)";
}

function renderizarGastos() {
    let contenedor = document.getElementById("lista-gastos");
    contenedor.innerHTML = "";

    if (gastos.length === 0) {
        contenedor.innerHTML = '<p class="vacio">Todavía no cargaste gastos este mes.</p>';
        return;
    }

    gastos.forEach(function(gasto) {
        let tarjeta = document.createElement("div");
        tarjeta.className = "tarjeta";
        tarjeta.id = "gasto-" + gasto.id;

        let info = document.createElement("div");
        info.className = "tarjeta-info";

        let categoria = document.createElement("strong");
        categoria.textContent = gasto.categoria + " — $" + gasto.monto.toLocaleString("es-AR");

        let pagador = document.createElement("span");
        pagador.textContent = "Pagó: " + nombrePorId(gasto.pagadorId);

        info.appendChild(categoria);
        info.appendChild(pagador);

        let btnBorrar = document.createElement("button");
        btnBorrar.className = "btn-borrar";
        btnBorrar.textContent = "🗑️";
        btnBorrar.onclick = function() {
            borrarGasto(gasto.id);
        };

        tarjeta.appendChild(info);
        tarjeta.appendChild(btnBorrar);
        contenedor.appendChild(tarjeta);
    });
}

// =======================================================
// RESUMEN Y BALANCE
// =======================================================

function renderizarResumen() {
    let totalDiv = document.getElementById("resumen-total");
    let contenedor = document.getElementById("resumen-personas");
    contenedor.innerHTML = "";

    if (personas.length === 0) {
        totalDiv.textContent = "Agregá personas para ver el resumen.";
        return;
    }

    let totalIngresos = 0;
    personas.forEach(function(persona) {
        totalIngresos = totalIngresos + persona.sueldo;
    });

    let totalGastos = 0;
    gastos.forEach(function(gasto) {
        totalGastos = totalGastos + gasto.monto;
    });

    totalDiv.textContent = "Gasto total del mes: $" + totalGastos.toLocaleString("es-AR");

    personas.forEach(function(persona) {
        let proporcion = totalIngresos > 0 ? persona.sueldo / totalIngresos : 0;
        let leCorresponde = totalGastos * proporcion;

        let pagoReal = 0;
        gastos.forEach(function(gasto) {
            if (gasto.pagadorId === persona.id) {
                pagoReal = pagoReal + gasto.monto;
            }
        });

        let balance = pagoReal - leCorresponde;

        let tarjeta = document.createElement("div");
        tarjeta.className = "tarjeta tarjeta-resumen";

        let nombre = document.createElement("strong");
        nombre.textContent = persona.nombre + " (" + (proporcion * 100).toFixed(1) + "% del ingreso total)";
        tarjeta.appendChild(nombre);

        let filaCorresponde = document.createElement("div");
        filaCorresponde.className = "fila-resumen";
        filaCorresponde.innerHTML = "<span>Le corresponde pagar:</span><span>$" + leCorresponde.toLocaleString("es-AR", {maximumFractionDigits: 0}) + "</span>";
        tarjeta.appendChild(filaCorresponde);

        let filaPago = document.createElement("div");
        filaPago.className = "fila-resumen";
        filaPago.innerHTML = "<span>Ya pagó:</span><span>$" + pagoReal.toLocaleString("es-AR") + "</span>";
        tarjeta.appendChild(filaPago);

        let filaBalance = document.createElement("div");
        filaBalance.className = "fila-resumen";

        let textoBalance = "";
        let claseBalance = "";

        if (Math.abs(balance) < 1) {
            textoBalance = "Está al día";
            claseBalance = "balance-neutro";
        } else if (balance > 0) {
            textoBalance = "Le deben $" + balance.toLocaleString("es-AR", {maximumFractionDigits: 0});
            claseBalance = "balance-positivo";
        } else {
            textoBalance = "Tiene que poner $" + Math.abs(balance).toLocaleString("es-AR", {maximumFractionDigits: 0});
            claseBalance = "balance-negativo";
        }

        filaBalance.innerHTML = "<span>Balance:</span><span class='" + claseBalance + "'>" + textoBalance + "</span>";
        tarjeta.appendChild(filaBalance);

        contenedor.appendChild(tarjeta);
    });
}

// =======================================================
// BORRAR TODO
// =======================================================

function borrarTodo() {
    let confirmar = confirm("¿Seguro que querés borrar todas las personas y gastos del mes? Esta acción no se puede deshacer.");
    if (!confirmar) {
        return;
    }
    personas = [];
    gastos = [];
    guardarTodo();
}

// =======================================================
// RENDER GENERAL
// =======================================================

function renderizarTodo() {
    renderizarPersonas();
    renderizarSelectPagador();
    renderizarGastos();
    renderizarResumen();
}

// =======================================================
// EVENTOS INICIALES
// =======================================================

document.getElementById("btn-agregar-persona").onclick = agregarPersona;
document.getElementById("btn-agregar-gasto").onclick = agregarGasto;
document.getElementById("btn-borrar-todo").onclick = borrarTodo;

mostrarMesActual();
