// =======================================================
// GASTOS COMPARTIDOS — división proporcional al sueldo
// =======================================================
// Idea: cada persona pone según lo que gana. Si Thomas gana
// 1.000.000 y Sofi 500.000, Thomas aporta 2/3 de los gastos
// y Sofi 1/3. La app compara eso con lo que cada uno pagó de
// verdad y dice quién le tiene que pasar plata a quién.

import { firebaseConfig } from "./firebase-config.js";

const FIREBASE_VERSION = "10.12.2";
const CATEGORIAS_BASE = ["Alquiler", "Expensas", "Luz", "Gas", "Agua", "Internet", "ABL", "Supermercado", "Mascota"];
const COLORES = ["#0b6b47", "#d6336c", "#2f6fd6", "#e08a00", "#7a4fd0", "#008b8b"];
const CLAVE_LOCAL = "agenda-gastos";

// ---------- Utilidades ----------
const $ = (id) => document.getElementById(id);
const plata = (n) => "$" + Math.round(n).toLocaleString("es-AR");
const porc = (n) => (n * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 }) + "%";
const mismo = (a, b) => String(a) === String(b); // los datos viejos tienen ids numéricos
const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
const clave = (s) => s.trim().toLocaleLowerCase("es");
const esCelu = () => matchMedia("(max-width: 860px)").matches;

// Acepta "200.000", "200000", "1.500,50" o "1500.5"
function parseMonto(texto) {
  let s = String(texto).trim().replace(/[$\s]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// Crea elementos del DOM. Todo lo que viene de los datos entra como TEXTO,
// nunca como HTML, así nadie puede inyectar código con un nombre raro.
function el(tag, props = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "style") e.style.cssText = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) e.append(h instanceof Node ? h : String(h));
  return e;
}

const ICONO_BORRAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
function botonIcono(svg, etiqueta, onclick) {
  const b = el("button", { type: "button", class: "ic", "aria-label": etiqueta, title: etiqueta, onclick });
  b.innerHTML = svg; // SVG fijo nuestro, no datos del usuario
  return b;
}

// ---------- Datos ----------
// Todo vive en UN documento de Firestore (agenda/datos), igual que la versión
// anterior, así los datos que ya tenían cargados siguen apareciendo.
function normalizar(d = {}) {
  const personas = (Array.isArray(d.personas) ? d.personas : []).map((p) => ({
    id: p.id, nombre: String(p.nombre ?? ""), sueldo: Number(p.sueldo) || 0,
  }));
  const gastos = (Array.isArray(d.gastos) ? d.gastos : []).map((g) => ({
    id: g.id, categoria: String(g.categoria ?? "Otro"), monto: Number(g.monto) || 0,
    pagadorId: g.pagadorId, nota: String(g.nota ?? ""), fecha: Number(g.fecha) || 0,
  }));
  let categorias = Array.isArray(d.categorias) ? d.categorias.map(String) : [...CATEGORIAS_BASE];
  // Si un gasto usa una sección que no está en la lista (datos viejos), la sumamos
  for (const g of gastos) if (!categorias.some((c) => clave(c) === clave(g.categoria))) categorias.push(g.categoria);
  return { personas, gastos, categorias };
}

let datos = normalizar({});
let cargado = false; // hasta que lleguen los datos mostramos "Cargando…"
let backend = null; // { mutar(fn) } — Firestore o localStorage
let mensajeSesion = ""; // si no hay sesión, qué mostramos en lugar de "Cargando…"
let haceFaltaSesion = false; // con Firebase: true hasta que entres con Google

// ---------- Conexión: Firebase si está configurado, si no, local ----------
const hayFirebase = firebaseConfig?.apiKey && !String(firebaseConfig.apiKey).startsWith("TU_");

// Si el celu tiene guardada una versión vieja de la página, puede faltar el
// botón de entrar. Lo creamos acá para que la app no se rompa por eso.
function botonEntrar() {
  let b = $("btn-entrar");
  if (!b) {
    b = el("button", { type: "button", id: "btn-entrar", class: "btn-entrar" }, "Entrar con Google");
    b.hidden = true;
    $("barras").after(b);
  }
  return b;
}

async function conectar() {
  if (hayFirebase) {
    haceFaltaSesion = true;
    try {
      const base = `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}`;
      const { initializeApp } = await import(`${base}/firebase-app.js`);
      const fs = await import(`${base}/firebase-firestore.js`);
      const au = await import(`${base}/firebase-auth.js`);
      const app = initializeApp(firebaseConfig);
      const db = fs.getFirestore(app);
      const auth = au.getAuth(app);
      const ref = fs.doc(db, "agenda", "datos");

      // Por qué hay que iniciar sesión: las reglas de Firestore solo dejan
      // leer y escribir a las cuentas de Google de ustedes dos. Sin sesión,
      // Firestore no sabe quién pide los datos y los rechaza a todos.
      // La sesión queda guardada en el celu: se entra una sola vez.
      botonEntrar().addEventListener("click", async () => {
        const proveedor = new au.GoogleAuthProvider();
        proveedor.setCustomParameters({ prompt: "select_account" }); // deja elegir la cuenta
        try {
          if (auth.currentUser) await au.signOut(auth); // "Probar con otra cuenta"
          await au.signInWithPopup(auth, proveedor);
        } catch (e) {
          // Algunos navegadores (por ejemplo, la app instalada en iPhone) no abren
          // ventanas emergentes: en ese caso vamos a la página de Google y volvemos.
          if (["auth/popup-blocked", "auth/operation-not-supported-in-this-environment"].includes(e.code)) {
            await au.signInWithRedirect(auth, proveedor);
          } else if (!["auth/popup-closed-by-user", "auth/cancelled-popup-request"].includes(e.code)) {
            console.error(e);
            avisar("No se pudo iniciar sesión. Probá de nuevo.");
          }
        }
      });

      // Por qué una transacción y no setDoc directo: si los dos cargan algo
      // al mismo tiempo, setDoc pisaba lo del otro. La transacción lee la
      // última versión, aplica SOLO tu cambio y guarda; si chocan, reintenta.
      backend = {
        mutar: (fn) => fs.runTransaction(db, async (t) => {
          const snap = await t.get(ref);
          const d = normalizar(snap.exists() ? snap.data() : {});
          fn(d);
          t.set(ref, d);
        }),
      };

      // Cada vez que cambia la sesión (entrás, salís), arrancamos o cortamos la escucha.
      let dejarDeEscuchar = null;
      au.onAuthStateChanged(auth, (usuario) => {
        if (dejarDeEscuchar) { dejarDeEscuchar(); dejarDeEscuchar = null; }
        if (!usuario) {
          pedirSesion("Entrá con tu cuenta de Google para ver los gastos.", "Entrar con Google");
          return;
        }
        botonEntrar().hidden = true;
        haceFaltaSesion = false;
        mensajeSesion = "";
        marcarEstado("conectando");
        // Escucha en tiempo real: si tu novia carga algo, te aparece solo.
        dejarDeEscuchar = fs.onSnapshot(ref, (snap) => {
          datos = normalizar(snap.exists() ? snap.data() : {});
          cargado = true;
          marcarEstado("vivo");
          render();
        }, (err) => {
          console.error(err);
          if (err.code === "permission-denied") {
            // Entró con una cuenta que no está en las reglas
            pedirSesion(`La cuenta ${usuario.email} no tiene acceso a esta agenda.`, "Probar con otra cuenta");
          } else {
            cargado = true;
            marcarEstado("error");
            render();
          }
        });
      });
      return;
    } catch (e) {
      // Antes, si algo fallaba acá, la app pasaba sola a "Solo acá" y guardaba
      // en el navegador: lo que cargabas no le llegaba a nadie y se perdía al
      // borrar los datos de Safari. Ahora mostramos el error y no dejamos cargar.
      console.error("No se pudo conectar a Firebase", e);
      const detalle = e?.code || e?.message || String(e);
      pedirSesion(`No se pudo conectar con la base de datos (${detalle}). Recargá la página.`, "Recargar");
      const viejo = botonEntrar(), nuevo = viejo.cloneNode(true); // sin el clic de entrar
      viejo.replaceWith(nuevo);
      nuevo.onclick = () => location.reload();
      marcarEstado("error");
      return;
    }
  }

  // Modo local: sirve para probar sin Firebase (solo este navegador)
  try { datos = normalizar(JSON.parse(localStorage.getItem(CLAVE_LOCAL) || "{}")); } catch { datos = normalizar({}); }
  backend = {
    mutar: async (fn) => {
      fn(datos);
      try { localStorage.setItem(CLAVE_LOCAL, JSON.stringify(datos)); } catch {}
      render();
    },
  };
  cargado = true;
  marcarEstado("local");
  render();
}

// Sin sesión no se guarda nada: avisamos antes de que cargues de más
function faltaSesion() {
  if (!haceFaltaSesion) return false;
  avisar("Primero entrá con Google, si no no se guarda.");
  return true;
}

async function cambiar(fn) {
  if (!backend || faltaSesion()) return;
  try {
    await backend.mutar(fn);
  } catch (e) {
    console.error(e);
    avisar("No se pudo guardar. Revisá la conexión y probá de nuevo.");
  }
}

// Sin sesión (o con una cuenta sin permiso): vaciamos la pantalla y mostramos el botón
function pedirSesion(mensaje, textoBoton) {
  datos = normalizar({});
  cargado = false;
  haceFaltaSesion = true;
  mensajeSesion = mensaje;
  const b = botonEntrar();
  b.textContent = textoBoton;
  b.hidden = false;
  marcarEstado("sin-sesion");
  render();
}

function marcarEstado(e) {
  const textos = { vivo: "En vivo", local: "Solo acá", error: "Sin conexión", conectando: "Conectando…", "sin-sesion": "Sin sesión" };
  const span = $("estado");
  span.dataset.estado = e;
  span.textContent = textos[e];
  span.title = { vivo: "Compartido en tiempo real", local: "Se guarda solo en este dispositivo: falta configurar Firebase" }[e] ?? "";
}

// ---------- Cálculo ----------
function calcular(d) {
  // Ignoramos gastos de alguien que ya no está (no deberían existir, pero por las dudas)
  const gastos = d.gastos.filter((g) => d.personas.some((p) => mismo(p.id, g.pagadorId)));
  const totalIngresos = d.personas.reduce((s, p) => s + p.sueldo, 0);
  const totalGastos = gastos.reduce((s, g) => s + g.monto, 0);

  const filas = d.personas.map((p, i) => {
    const proporcion = totalIngresos > 0 ? p.sueldo / totalIngresos : 0;
    const leToca = totalGastos * proporcion;
    const pago = gastos.filter((g) => mismo(g.pagadorId, p.id)).reduce((s, g) => s + g.monto, 0);
    return { persona: p, color: COLORES[i % COLORES.length], proporcion, leToca, pago, saldo: pago - leToca };
  });

  return { gastos, totalIngresos, totalGastos, filas, transferencias: transferencias(filas) };
}

// Quién le paga a quién, con la menor cantidad de transferencias posible:
// el que más debe le paga al que más le deben, y así hasta cerrar.
function transferencias(filas) {
  const deben = filas.filter((f) => f.saldo < -0.5).map((f) => ({ f, m: -f.saldo })).sort((a, b) => b.m - a.m);
  const cobran = filas.filter((f) => f.saldo > 0.5).map((f) => ({ f, m: f.saldo })).sort((a, b) => b.m - a.m);
  const out = [];
  let i = 0, j = 0;
  while (i < deben.length && j < cobran.length) {
    const m = Math.min(deben[i].m, cobran[j].m);
    out.push({ de: deben[i].f, a: cobran[j].f, monto: m });
    deben[i].m -= m;
    cobran[j].m -= m;
    if (deben[i].m < 0.5) i++;
    if (cobran[j].m < 0.5) j++;
  }
  return out;
}

// ---------- Render ----------
let editandoPersona = null;
let editandoGasto = null;

let render = function () {
  const c = calcular(datos);
  renderResultado(c);
  $("mini-veredicto").textContent = $("veredicto").textContent;
  renderPersonas(c);
  renderPagador();
  renderSecciones();
  renderGastos(c);
  renderDetalle(c);
  renderCategorias(c);
}

function renderResultado(c) {
  const titulo = $("veredicto");
  const sub = $("veredicto-sub");
  const barras = $("barras");
  barras.replaceChildren();
  sub.textContent = "";
  if (!cargado) { titulo.textContent = mensajeSesion || "Cargando…"; return; }

  if (datos.personas.length < 2) {
    titulo.textContent = datos.personas.length === 0 ? "Cargá los sueldos para empezar" : "Falta cargar el segundo sueldo";
    sub.textContent = "Los gastos se reparten en proporción a lo que gana cada uno.";
    return;
  }
  if (c.totalGastos === 0) {
    titulo.textContent = "Todavía no hay gastos este mes";
    sub.textContent = "Cargá lo que pagó cada uno y acá aparece quién le debe a quién.";
  } else if (c.transferencias.length === 0) {
    titulo.textContent = "Están a mano";
    sub.textContent = `Gastaron ${plata(c.totalGastos)} y cada uno puso lo que le tocaba.`;
  } else if (c.transferencias.length === 1) {
    const t = c.transferencias[0];
    titulo.textContent = `${t.de.persona.nombre} le pasa ${plata(t.monto)} a ${t.a.persona.nombre}`;
    sub.textContent = `Sobre ${plata(c.totalGastos)} de gastos, repartidos según los sueldos.`;
  } else {
    titulo.textContent = "Transferencias pendientes:";
    sub.textContent = c.transferencias.map((t) => `${t.de.persona.nombre} → ${t.a.persona.nombre}: ${plata(t.monto)}`).join(" · ");
  }

  if (c.totalGastos === 0) return;
  // Barra por persona: relleno = lo que pagó, marca blanca = lo que le toca
  const escala = Math.max(...c.filas.map((f) => Math.max(f.pago, f.leToca)), 1);
  for (const f of c.filas) {
    barras.append(el("div", {},
      el("div", { class: "b-meta" },
        el("strong", {}, f.persona.nombre),
        el("span", { class: "num" }, `pagó ${plata(f.pago)} · le toca ${plata(f.leToca)} (${porc(f.proporcion)})`)),
      el("div", { class: "track", role: "img", "aria-label": `${f.persona.nombre} pagó ${plata(f.pago)} de ${plata(f.leToca)} que le toca` },
        el("div", { class: "fill", style: `width:${(f.pago / escala) * 100}%` }),
        el("div", { class: "marca", style: `left:${(f.leToca / escala) * 100}%` }))
    ));
  }
  barras.append(el("p", { class: "leyenda" }, "Barra oscura: lo que pagó. Marca blanca: lo que le toca."));
}

function renderPersonas(c) {
  const ul = $("lista-personas");
  ul.replaceChildren();
  $("personas-resumen").textContent = datos.personas.map((p) => p.nombre).join(" y ");
  if (datos.personas.length === 0) {
    ul.append(el("li", { class: "vacio" }, "Todavía no hay nadie. Empezá por vos."));
    return;
  }
  for (const f of c.filas) {
    const p = f.persona;
    ul.append(el("li", { class: "item" + (mismo(editandoPersona, p.id) ? " editando" : "") },
      el("button", { type: "button", class: "item-main", "aria-label": `Editar a ${p.nombre}`, onclick: () => editarPersona(p) },
        el("span", { class: "dot", style: `background:${f.color}` }),
        el("span", { class: "t" }, p.nombre),
        el("span", { class: "monto" }, plata(p.sueldo)),
        el("span", { class: "s" }, `${porc(f.proporcion)} del ingreso total`)),
      botonIcono(ICONO_BORRAR, `Borrar a ${p.nombre}`, () => borrarPersona(p))
    ));
  }
}

// "¿Quién pagó?" son botones grandes (radios), más fáciles de tocar que un desplegable
function pagadorElegido() {
  return document.querySelector('input[name="pagador"]:checked')?.value ?? "";
}
function elegirPagador(id) {
  for (const r of document.querySelectorAll('input[name="pagador"]')) r.checked = mismo(r.value, id);
}
function renderPagador() {
  const box = $("g-pagador");
  const previo = pagadorElegido() || leerLocal("ultimo-pagador");
  box.replaceChildren();
  if (datos.personas.length === 0) {
    box.append(el("p", { class: "vacio" }, "Primero cargá a las personas abajo."));
    return;
  }
  datos.personas.forEach((p, i) => {
    box.append(el("label", { class: "pagador", style: `--c:${COLORES[i % COLORES.length]}` },
      el("input", { type: "radio", name: "pagador", value: String(p.id) }),
      el("span", {}, p.nombre)));
  });
  const elegido = datos.personas.find((p) => mismo(p.id, previo)) ?? datos.personas[0];
  elegirPagador(elegido.id);
}

// Secciones: las podés escribir libremente. Las que usás quedan guardadas como chips.
function renderSecciones() {
  const input = $("g-cat");
  const valor = input.value.trim();
  const dl = $("cats");
  dl.replaceChildren(...datos.categorias.map((c) => el("option", { value: c })));

  const usadas = new Set(datos.gastos.map((g) => clave(g.categoria)));
  const chips = $("chips");
  chips.replaceChildren();
  for (const cat of datos.categorias) {
    const activa = valor && clave(cat) === clave(valor);
    const chip = el("span", { class: "chip" + (activa ? " activa" : "") },
      el("button", { type: "button", onclick: () => { input.value = cat; renderSecciones(); $("g-monto").focus({ preventScroll: true }); } }, cat));
    if (!usadas.has(clave(cat))) {
      chip.append(el("button", { type: "button", class: "x", "aria-label": `Quitar la sección ${cat}`, title: "Quitar sección", onclick: () => quitarSeccion(cat) }, "×"));
    }
    chips.append(chip);
  }
  // Si escribiste una sección nueva, el botón para guardarla va primero (en el celu la fila se desliza)
  if (valor && !datos.categorias.some((c) => clave(c) === clave(valor))) {
    chips.prepend(el("span", { class: "chip nueva" },
      el("button", { type: "button", onclick: () => guardarSeccion(valor) }, `+ Guardar “${valor}”`)));
    chips.scrollLeft = 0;
  }
  chips.querySelector(".activa")?.scrollIntoView({ block: "nearest", inline: "center" });
}

function renderGastos(c) {
  const ul = $("lista-gastos");
  ul.replaceChildren();
  $("gastos-total").textContent = c.gastos.length ? `${c.gastos.length} ${c.gastos.length === 1 ? "gasto" : "gastos"} · ${plata(c.totalGastos)}` : "";
  if (c.gastos.length === 0) {
    ul.append(el("li", { class: "vacio" }, datos.personas.length ? "Sin gastos cargados este mes." : "Cargá personas para poder sumar gastos."));
    return;
  }
  const color = (id) => c.filas.find((f) => mismo(f.persona.id, id))?.color;
  const nombre = (id) => datos.personas.find((p) => mismo(p.id, id))?.nombre ?? "—";
  // Los más nuevos arriba
  const orden = c.gastos.map((g, i) => ({ g, i })).sort((a, b) => (b.g.fecha - a.g.fecha) || (b.i - a.i)).map((x) => x.g);
  for (const g of orden) {
    ul.append(el("li", { class: "item" + (mismo(editandoGasto, g.id) ? " editando" : "") },
      el("button", { type: "button", class: "item-main", "aria-label": `Editar ${g.categoria}, ${plata(g.monto)}`, onclick: () => editarGasto(g) },
        el("span", { class: "dot", style: `background:${color(g.pagadorId)}` }),
        el("span", { class: "t" }, g.categoria),
        el("span", { class: "monto" }, plata(g.monto)),
        el("span", { class: "s" }, `Pagó ${nombre(g.pagadorId)}` + (g.nota ? ` · ${g.nota}` : ""))),
      botonIcono(ICONO_BORRAR, `Borrar ${g.categoria}`, () => borrarGasto(g))
    ));
  }
  ul.append(el("li", { class: "pista" }, "Tocá un gasto para editarlo."));
}

function renderDetalle(c) {
  const box = $("detalle");
  box.replaceChildren();
  if (datos.personas.length === 0) {
    box.append(el("p", { class: "vacio" }, "Acá vas a ver cuánto le toca y cuánto puso cada uno."));
    return;
  }
  for (const f of c.filas) {
    const s = Math.abs(f.saldo) < 1 ? el("dd", { class: "saldo" }, "Al día")
      : f.saldo > 0 ? el("dd", { class: "saldo pos" }, `Le deben ${plata(f.saldo)}`)
      : el("dd", { class: "saldo neg" }, `Debe ${plata(-f.saldo)}`);
    box.append(el("article", { class: "card", style: `--c:${f.color}` },
      el("h4", {}, f.persona.nombre),
      el("dl", {},
        el("dt", {}, "Sueldo"), el("dd", {}, plata(f.persona.sueldo)),
        el("dt", {}, "Parte del ingreso"), el("dd", {}, porc(f.proporcion)),
        el("dt", {}, "Le toca pagar"), el("dd", {}, plata(f.leToca)),
        el("dt", {}, "Ya pagó"), el("dd", {}, plata(f.pago)),
        s)
    ));
  }
}

function renderCategorias(c) {
  const box = $("por-categoria");
  box.replaceChildren();
  if (c.totalGastos === 0) {
    box.append(el("p", { class: "vacio" }, "Cuando cargues gastos, acá ves cuánto se va en cada sección y quién lo pagó."));
    return;
  }
  // Agrupamos por sección (sin importar mayúsculas) y, adentro, por quién pagó
  const grupos = new Map();
  for (const g of c.gastos) {
    const k = clave(g.categoria);
    if (!grupos.has(k)) grupos.set(k, { nombre: g.categoria, total: 0, por: new Map() });
    const gr = grupos.get(k);
    gr.total += g.monto;
    gr.por.set(String(g.pagadorId), (gr.por.get(String(g.pagadorId)) || 0) + g.monto);
  }
  box.append(el("div", { class: "cat-ley" }, c.filas.map((f) => el("span", {}, el("i", { style: `background:${f.color}` }), f.persona.nombre))));
  const max = Math.max(...[...grupos.values()].map((g) => g.total));
  for (const gr of [...grupos.values()].sort((a, b) => b.total - a.total)) {
    const seg = el("div", { class: "seg", style: `width:${Math.max((gr.total / max) * 100, 2)}%` });
    for (const f of c.filas) {
      const m = gr.por.get(String(f.persona.id)) || 0;
      if (m > 0) seg.append(el("span", { style: `width:${(m / gr.total) * 100}%;background:${f.color}`, title: `${f.persona.nombre}: ${plata(m)}` }));
    }
    box.append(el("div", { class: "cat-fila" },
      el("div", { class: "cat-meta" }, el("strong", {}, gr.nombre), el("span", { class: "num" }, `${plata(gr.total)} · ${porc(gr.total / c.totalGastos)}`)),
      seg));
  }
}

// ---------- Acciones: personas ----------
function editarPersona(p) {
  editandoPersona = p.id;
  $("det-personas").open = true;
  $("p-nombre").value = p.nombre;
  $("p-sueldo").value = Math.round(p.sueldo).toLocaleString("es-AR");
  $("p-submit").textContent = "Guardar cambios";
  $("p-cancelar").hidden = false;
  $("form-persona").classList.add("editando");
  $("form-persona").scrollIntoView({ block: "center" });
  $("p-nombre").focus({ preventScroll: true });
  render();
}

function resetPersona() {
  editandoPersona = null;
  $("form-persona").reset();
  $("form-persona").classList.remove("editando");
  $("p-submit").textContent = "Agregar persona";
  $("p-cancelar").hidden = true;
  render();
}

$("form-persona").addEventListener("submit", (e) => {
  e.preventDefault();
  if (faltaSesion()) return;
  const nombre = $("p-nombre").value.trim();
  const sueldo = parseMonto($("p-sueldo").value);
  if (!nombre) return invalido("p-nombre", "Poné un nombre.");
  if (!(sueldo > 0)) return invalido("p-sueldo", "Poné un sueldo mayor a 0.");
  const id = editandoPersona;
  const nid = nuevoId();
  cambiar((d) => {
    if (id != null) {
      const p = d.personas.find((x) => mismo(x.id, id));
      if (p) { p.nombre = nombre; p.sueldo = sueldo; }
    } else {
      d.personas.push({ id: nid, nombre, sueldo });
    }
  });
  resetPersona();
  if (id == null && !esCelu()) $("p-nombre").focus();
});
$("p-cancelar").addEventListener("click", resetPersona);

async function borrarPersona(p) {
  const suyos = datos.gastos.filter((g) => mismo(g.pagadorId, p.id));
  if (suyos.length) {
    const ok = await confirmar(`${p.nombre} tiene ${suyos.length} ${suyos.length === 1 ? "gasto cargado" : "gastos cargados"}. Si la borrás, se borran también.`, "Borrar igual");
    if (!ok) return;
  }
  if (mismo(editandoPersona, p.id)) resetPersona();
  await cambiar((d) => {
    d.personas = d.personas.filter((x) => !mismo(x.id, p.id));
    d.gastos = d.gastos.filter((g) => !mismo(g.pagadorId, p.id));
  });
  avisar(`Borraste a ${p.nombre}`, () => cambiar((d) => {
    if (!d.personas.some((x) => mismo(x.id, p.id))) d.personas.push(p);
    for (const g of suyos) if (!d.gastos.some((x) => mismo(x.id, g.id))) d.gastos.push(g);
  }));
}

// ---------- Acciones: secciones ----------
function guardarSeccion(nombre) {
  const n = nombre.trim();
  if (!n) return;
  cambiar((d) => { if (!d.categorias.some((c) => clave(c) === clave(n))) d.categorias.push(n); });
}

function quitarSeccion(nombre) {
  cambiar((d) => { d.categorias = d.categorias.filter((c) => clave(c) !== clave(nombre)); });
  avisar(`Quitaste “${nombre}”`, () => guardarSeccion(nombre));
}

$("g-cat").addEventListener("input", () => { $("g-cat").removeAttribute("aria-invalid"); renderSecciones(); });

// ---------- Acciones: gastos ----------
function editarGasto(g) {
  editandoGasto = g.id;
  $("g-cat").value = g.categoria;
  $("g-monto").value = g.monto.toLocaleString("es-AR");
  $("g-nota").value = g.nota;
  if (g.nota) $("nota-det").open = true;
  render();
  elegirPagador(g.pagadorId);
  $("g-submit").textContent = "Guardar cambios";
  $("g-cancelar").hidden = false;
  $("form-gasto").classList.add("editando");
  $("form-gasto").scrollIntoView({ block: "start" });
  $("g-monto").focus({ preventScroll: true });
}

function resetGasto() {
  editandoGasto = null;
  const pagador = pagadorElegido();
  $("form-gasto").reset();
  $("nota-det").open = false;
  elegirPagador(pagador);
  $("form-gasto").classList.remove("editando");
  $("g-submit").textContent = "Agregar gasto";
  $("g-cancelar").hidden = true;
  render();
}

$("form-gasto").addEventListener("submit", (e) => {
  e.preventDefault();
  if (faltaSesion()) return;
  if (datos.personas.length === 0) return invalido("p-nombre", "Primero cargá al menos una persona.");
  const escrita = $("g-cat").value.trim();
  const monto = parseMonto($("g-monto").value);
  const pagadorTexto = pagadorElegido();
  const nota = $("g-nota").value.trim();
  if (!escrita) return invalido("g-cat", "Escribí o elegí una sección.");
  if (!(monto > 0)) return invalido("g-monto", "Poné un monto mayor a 0.");

  // Si la sección ya existe con otras mayúsculas, usamos la guardada
  const categoria = datos.categorias.find((c) => clave(c) === clave(escrita)) ?? escrita;
  // Respetamos el tipo de id original (los datos viejos usan números)
  const pagadorId = datos.personas.find((p) => mismo(p.id, pagadorTexto))?.id ?? pagadorTexto;
  guardarLocal("ultimo-pagador", pagadorTexto);

  const id = editandoGasto;
  const nid = nuevoId();
  const fecha = Date.now();
  cambiar((d) => {
    if (!d.categorias.some((c) => clave(c) === clave(categoria))) d.categorias.push(categoria);
    if (id != null) {
      const g = d.gastos.find((x) => mismo(x.id, id));
      if (g) Object.assign(g, { categoria, monto, pagadorId, nota });
    } else {
      d.gastos.push({ id: nid, categoria, monto, pagadorId, nota, fecha });
    }
  });
  resetGasto();
  avisar(id != null ? "Gasto actualizado" : `Sumaste ${categoria}: ${plata(monto)}`);
  // En el celu cerramos el teclado para que se vea el resultado; en la compu seguís cargando
  if (esCelu()) document.activeElement?.blur();
  else if (id == null) $("g-cat").focus();
});
$("g-cancelar").addEventListener("click", resetGasto);

async function borrarGasto(g) {
  if (mismo(editandoGasto, g.id)) resetGasto();
  await cambiar((d) => { d.gastos = d.gastos.filter((x) => !mismo(x.id, g.id)); });
  avisar(`Borraste ${g.categoria} (${plata(g.monto)})`, () => cambiar((d) => {
    if (!d.gastos.some((x) => mismo(x.id, g.id))) d.gastos.push(g);
  }));
}

// Formatea el monto con puntos de miles al salir del campo
for (const id of ["g-monto", "p-sueldo"]) {
  $(id).addEventListener("blur", () => {
    const n = parseMonto($(id).value);
    if (n > 0) $(id).value = n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  });
  $(id).addEventListener("input", () => $(id).removeAttribute("aria-invalid"));
}
$("p-nombre").addEventListener("input", () => $("p-nombre").removeAttribute("aria-invalid"));

// ---------- Mes nuevo / borrar todo ----------
$("btn-mes-nuevo").addEventListener("click", async () => {
  if (!datos.gastos.length) return avisar("No hay gastos para cerrar.");
  const ok = await confirmar("Se borran los gastos de este mes. Las personas, los sueldos y tus secciones quedan como están.", "Empezar mes nuevo");
  if (!ok) return;
  const anteriores = datos.gastos.slice();
  await cambiar((d) => { d.gastos = []; });
  avisar("Mes nuevo arrancado", () => cambiar((d) => {
    for (const g of anteriores) if (!d.gastos.some((x) => mismo(x.id, g.id))) d.gastos.push(g);
  }));
});

$("btn-borrar").addEventListener("click", async () => {
  const ok = await confirmar("Se borran personas, sueldos, gastos y secciones. Para los dos.", "Borrar todo");
  if (!ok) return;
  const copia = structuredClone(datos);
  await cambiar((d) => { d.personas = []; d.gastos = []; d.categorias = [...CATEGORIAS_BASE]; });
  avisar("Borraste todo", () => cambiar((d) => { Object.assign(d, copia); }));
});

// ---------- Diálogo, avisos y validación ----------
function confirmar(texto, ok = "Confirmar") {
  const dlg = $("dialogo");
  $("dlg-texto").textContent = texto;
  $("dlg-ok").textContent = ok;
  dlg.returnValue = "";
  return new Promise((res) => {
    dlg.addEventListener("close", () => res(dlg.returnValue === "si"), { once: true });
    dlg.showModal();
  });
}

let timerAviso;
function avisar(texto, deshacer) {
  const t = $("toast");
  const b = $("toast-accion");
  $("toast-texto").textContent = texto;
  b.hidden = !deshacer;
  b.onclick = deshacer ? () => { t.hidden = true; deshacer(); } : null;
  t.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => { t.hidden = true; }, deshacer ? 6000 : 3000);
}

function invalido(id, mensaje) {
  const input = $(id);
  input.setAttribute("aria-invalid", "true");
  input.focus();
  avisar(mensaje);
}

function leerLocal(k) { try { return localStorage.getItem(k); } catch { return null; } }
function guardarLocal(k, v) { try { localStorage.setItem(k, v); } catch {} }

// ---------- Arranque ----------
const meses = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const hoy = new Date();
$("mes").textContent = `${meses[hoy.getMonth()]} ${hoy.getFullYear()}`;
$("hero-label").textContent = `Balance de ${meses[hoy.getMonth()]}`;
// Barra de abajo: "+ Gasto" te lleva al formulario y abre el teclado
$("btn-nuevo-gasto").addEventListener("click", () => {
  $("form-gasto").scrollIntoView({ block: "start" });
  $("g-cat").focus({ preventScroll: true });
});

// La barra se esconde cuando ya estás viendo el formulario o tenés el teclado abierto
const barra = $("barra-movil");
let formVisible = false, escribiendo = false;
const actualizarBarra = () => {
  const oculta = formVisible || escribiendo;
  barra.classList.toggle("oculta", oculta);
  document.body.classList.toggle("sin-barra", oculta); // el aviso baja cuando no hay barra
};
const obsForm = new IntersectionObserver(([e]) => { formVisible = e.isIntersecting; actualizarBarra(); }, { threshold: 0.35 });
obsForm.observe($("form-gasto"));
document.addEventListener("focusin", (e) => { if (e.target.matches("input")) { escribiendo = true; actualizarBarra(); } });
document.addEventListener("focusout", () => { escribiendo = false; setTimeout(actualizarBarra, 50); });

// Con las personas ya cargadas, en el celu esa sección arranca plegada (se carga una vez y listo)
let plegadoInicial = false;
const renderOriginal = render;
render = function () {
  renderOriginal();
  if (!plegadoInicial && cargado) {
    plegadoInicial = true;
    if (esCelu() && datos.personas.length >= 2) $("det-personas").open = false;
  }
};

render();
conectar();
