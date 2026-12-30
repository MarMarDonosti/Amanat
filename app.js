// ===================================
// AMANAT
// ===================================

const STORAGE_PREFIX = "amanat_";
const STORAGE_KEY = STORAGE_PREFIX + "data";

// ---------- Datos por defecto ----------
const defaultData = {
    counter: 0,
    personalAllah: 0,
    personalSalawat: 0,
    history: [],
    userLat: 43.3183,             // San Sebastián por defecto
    userLng: -1.9812,
    locationSource: "default",    // "default" | "geolocation" | "manual"
    settings: {
        maghribMode: "manual",
        maghribTime: "18:30",
        calcMethod: "MWL",
        showOptionalAwrad: false,
        keepScreenOn: false
    },
    asma: { selected: [], completed: {} },
    awrad: {
        dayStamp: null,
        lastMaghribStamp: null,
        obligatory: {},
        optional: {}
    }
};

// ---------- Persistencia ----------
function loadData() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const parsed = JSON.parse(saved);
            return {
                ...defaultData,
                ...parsed,
                settings: { ...defaultData.settings, ...parsed.settings },
                asma: { ...defaultData.asma, ...parsed.asma },
                awrad: { ...defaultData.awrad, ...parsed.awrad }
            };
        }
    } catch (e) {
        console.error("Error al cargar los datos:", e);
    }
    return structuredClone(defaultData);
}

let appData = loadData();

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (e) {
        alert("No se han podido guardar los datos.");
        console.error(e);
    }
}

// ===================================
// MAGHRIB + DÍA ISLÁMICO (una sola lógica)
// ===================================

// Devuelve un Date con la hora del maghrib de HOY, o null si no se puede.
function getMaghribToday() {
    // Modo automático con PrayTime
    if (
        appData.settings.maghribMode === "automatic" &&
        appData.userLat != null &&
        appData.userLng != null &&
        typeof PrayTime !== "undefined"
    ) {
        try {
            const pt = new PrayTime(appData.settings.calcMethod || "MWL");
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            pt.location([appData.userLat, appData.userLng]).timezone(tz);
            const times = pt.getTimes(new Date());
            if (!times.maghrib || times.maghrib === "-----") return null;

            const [h, m] = times.maghrib.split(":").map(Number);
            const d = new Date();
            d.setHours(h, m, 0, 0);
            return d;
        } catch (e) {
            console.warn("PrayTime falló, usando hora manual:", e);
        }
    }

    // Modo manual (o fallback)
    const [h, m] = appData.settings.maghribTime.split(":").map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
}

function checkIslamicDay() {
    const maghrib = getMaghribToday();
    if (!maghrib) return;

    const day = new Date(maghrib);
    if (new Date() < maghrib) day.setDate(day.getDate() - 1);

    const last = appData.awrad.lastMaghribStamp;
    if (last && day <= new Date(last)) return;

    appData.awrad.lastMaghribStamp = appData.awrad.dayStamp = day.toDateString();
    appData.awrad.obligatory = {};
    appData.awrad.optional = {};
    saveData();
    renderAwrad();
}

// Reinicio manual con mensaje explicativo
function resetAwradManually() {
    const msg =
        "¿Quieres reiniciar el Awrad ahora?\n\n" +
        "Esto contará como el INICIO DE UN NUEVO DÍA islámico " +
        "(el día en el Islam comienza con el maghrib).\n\n" +
        "Las marcas actuales se borrarán y empezarás de cero.";
    if (!confirm(msg)) return;

    appData.awrad.obligatory = {};
    appData.awrad.optional = {};

    // Marca el maghrib de hoy como ya procesado para no reiniciar dos veces
    const maghrib = getMaghribToday();
    if (maghrib) {
        appData.awrad.lastMaghribStamp = maghrib.toDateString();
        appData.awrad.dayStamp = maghrib.toDateString();
    }
    saveData();
    renderAwrad();
    alert("Awrad reiniciado. Se contabiliza como nuevo día islámico.");
}

// Solicitar geolocalización y activar modo automático
function enableAutoMaghrib() {
    if (!navigator.geolocation) {
        alert("Tu navegador no soporta geolocalización. Usa el modo manual.");
        return;
    }

    // Comprobamos si el permiso ya está denegado (evita el popup silencioso)
    if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: "geolocation" })
            .then(status => {
                if (status.state === "denied") {
                    alert(
                        "Has bloqueado el acceso a tu ubicación en este navegador.\n\n" +
                        "Para activarlo:\n" +
                        "1. Pulsa el candado 🔒 junto a la barra de direcciones.\n" +
                        "2. Busca 'Ubicación' y cámbialo a 'Permitir'.\n" +
                        "3. Recarga la página.\n\n" +
                        "Mientras tanto, puedes usar el modo manual con una hora fija."
                    );
                    return;
                }
                requestGeolocation();
            })
            .catch(() => requestGeolocation()); // si permissions no existe, va directo
    } else {
        requestGeolocation();
    }
}

function requestGeolocation() {
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            appData.userLat = pos.coords.latitude;
            appData.userLng = pos.coords.longitude;
            appData.locationSource = "geolocation";
            appData.settings.maghribMode = "automatic";
            saveData();
            checkIslamicDay();
            renderMaghribModeLabel();
            renderPrayerTimes();
            alert("Ubicación obtenida correctamente.");
        },
        (err) => {
            let msg = "No se pudo obtener la ubicación.\n\n";
            switch (err.code) {
                case err.PERMISSION_DENIED:
                    msg += "Has denegado el permiso. Actívalo en el candado 🔒 de la barra de direcciones y recarga.";
                    break;
                case err.POSITION_UNAVAILABLE:
                    msg += "La ubicación no está disponible ahora mismo.";
                    break;
                case err.TIMEOUT:
                    msg += "Se agotó el tiempo de espera. Inténtalo de nuevo.";
                    break;
                default:
                    msg += "Error desconocido.";
            }
            alert(msg + "\n\nUsando modo manual mientras tanto.");
            console.warn("Geolocalización:", err);
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 600_000 }
    );
}

// ===================================
// CONTADOR
// ===================================
function render() {
    const el = document.getElementById("counter");
    if (el) el.textContent = appData.counter.toLocaleString("es-ES");
}

function vibrateMilestone() {
    if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
}
function checkMilestone(prev, next) {
    if (next > prev && Math.floor(next / 1000) > Math.floor(prev / 1000)) {
        vibrateMilestone();
    }
}
function addToCounter(amount) {
    const prev = appData.counter;
    appData.counter = Math.max(0, appData.counter + amount);
    checkMilestone(prev, appData.counter);
    saveData();
    render();
}
function resetCounter() {
    appData.counter = 0;
    saveData();
    render();
}

// ===================================
// NAVEGACIÓN
// ===================================
function renderView(name) {
    ["home", "asma", "awrad", "months", "personal"].forEach(v => {
        const el = document.getElementById("view-" + v);
        if (el) el.hidden = (v !== name);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showView(name) {
    if (name !== "home") {
        history.pushState({ view: name }, "");
    } else if (history.state?.view) {
        history.back(); // popstate mostrará el inicio
        return;
    }
    renderView(name);
}

history.replaceState(null, "");
window.addEventListener("popstate", e => renderView(e.state?.view || "home"));

// ===================================
// ASMA UL-HUSNA
// ===================================
function addAsma(id) {
    if (!appData.asma.selected.includes(id)) {
        appData.asma.selected.push(id);
        saveData();
        renderAsmaPanel();
    }
}
function removeAsma(id) {
    appData.asma.selected = appData.asma.selected.filter(x => x !== id);
    delete appData.asma.completed[id];
    saveData();
    renderAsmaPanel();
    renderAsmaCatalog();
}
function toggleAsmaCompleted(id) {
    appData.asma.completed[id] = !appData.asma.completed[id];
    saveData();
    renderAsmaPanel();
}
function clearAsmaSelection() {
    if (appData.asma.selected.length === 0) {
        alert("No hay nombres seleccionados.");
        return;
    }
    if (!confirm("¿Vaciar toda la selección de nombres?\n\nSe perderá también el progreso de completado.")) return;
    appData.asma.selected = [];
    appData.asma.completed = {};
    saveData();
    renderAsmaPanel();
    renderAsmaCatalog();
}

function renderAsmaPanel() {
    const panel = document.getElementById("asmaSelectedPanel");
    if (!panel) return;

    if (appData.asma.selected.length === 0) {
        panel.innerHTML = '<p class="empty-msg">Aún no has seleccionado ningún nombre.</p>';
        return;
    }

    panel.innerHTML = appData.asma.selected.map(id => {
        const name = ASMA_UL_HUSNA.find(n => n.id === id);
        if (!name) return "";
        const done = appData.asma.completed[id] ? " completed" : "";
        return `
            <div class="asma-item${done}" data-id="${id}">
                <div class="asma-info">
                    <span class="asma-arabic">${name.arabic}</span>
                    <span class="asma-translit">${name.translit}</span>
                    <span class="asma-meaning">${name.meaning}</span>
                </div>
                <div class="asma-actions">
                    <button class="asma-check" data-id="${id}" type="button" aria-label="Marcar como completado">
                        ${appData.asma.completed[id] ? "✓" : "○"}
                    </button>
                    <button class="asma-remove" data-id="${id}" type="button" aria-label="Quitar">✕</button>
                </div>
            </div>
        `;
    }).join("");

    panel.querySelectorAll(".asma-check").forEach(btn => {
        btn.addEventListener("click", () => toggleAsmaCompleted(btn.dataset.id));
    });
    panel.querySelectorAll(".asma-remove").forEach(btn => {
        btn.addEventListener("click", () => removeAsma(btn.dataset.id));
    });
}

function renderAsmaCatalog() {
    const catalog = document.getElementById("asmaCatalog");
    if (!catalog) return;

    const selected = new Set(appData.asma.selected);

    catalog.innerHTML = ASMA_UL_HUSNA.map(name => {
        const isSel = selected.has(name.id);
        return `
            <button class="catalog-item${isSel ? " selected" : ""}"
                    data-id="${name.id}" type="button">
                <span class="cat-arabic">${name.arabic}</span>
                <span class="cat-translit">${name.translit}</span>
                <span class="cat-meaning">${name.meaning}</span>
            </button>
        `;
    }).join("");

    catalog.querySelectorAll(".catalog-item").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.dataset.id;
            if (appData.asma.selected.includes(id)) removeAsma(id);
            else addAsma(id);
            renderAsmaCatalog();
        });
    });
}

// ===================================
// AWRAD
// ===================================
function toggleAwradItem(id, category) {
    const store = appData.awrad[category];
    store[id] = !store[id];
    saveData();
    renderAwrad();
}

function renderAwrad() {
    const obList = document.getElementById("awradObligatorio");
    if (obList) {
        obList.innerHTML = AWRAD_OBLIGATORIO.map(item => {
            const done = appData.awrad.obligatory[item.id] ? " completed" : "";
            return `
                <li class="awrad-item${done}" data-id="${item.id}">
                    <div class="awrad-info">
                        <strong>${item.label}</strong>
                        <small>${item.translit}</small>
                    </div>
                    <button class="awrad-check" data-id="${item.id}" data-cat="obligatory" type="button">
                        ${appData.awrad.obligatory[item.id] ? "✓" : "○"}
                    </button>
                </li>
            `;
        }).join("");
    }

    const opList = document.getElementById("awradOpcional");
    if (opList) {
        opList.innerHTML = AWRAD_OPCIONAL.map(item => {
            const done = appData.awrad.optional[item.id] ? " completed" : "";
            return `
                <li class="awrad-item${done}" data-id="${item.id}">
                    <div class="awrad-info">
                        <strong>${item.label}</strong>
                        <small>${item.translit}</small>
                    </div>
                    <button class="awrad-check" data-id="${item.id}" data-cat="optional" type="button">
                        ${appData.awrad.optional[item.id] ? "✓" : "○"}
                    </button>
                </li>
            `;
        }).join("");
        opList.style.display = appData.settings.showOptionalAwrad ? "" : "none";
    }

    document.querySelectorAll(".awrad-check").forEach(btn => {
        btn.addEventListener("click", () => {
            toggleAwradItem(btn.dataset.id, btn.dataset.cat);
        });
    });
}

function initAwradToggle() {
    const toggle = document.getElementById("toggleOptionalAwrad");
    if (!toggle) return;
    toggle.checked = appData.settings.showOptionalAwrad;
    toggle.addEventListener("change", () => {
        appData.settings.showOptionalAwrad = toggle.checked;
        saveData();
        renderAwrad();
    });
}

// ===================================
// BORRAR TODOS LOS DATOS
// ===================================
function initDeleteButton() {
    const btn = document.getElementById("deleteDataButton");
    if (!btn) return;
    btn.addEventListener("click", () => {
        const confirmed = confirm(
            "¿Estás seguro de que quieres borrar TODOS los datos " +
            "de Amanat?\n\n" +
            "Se eliminarán contadores, historial y preferencias. " +
            "Esta acción no se puede deshacer."
        );
        if (!confirmed) return;

        Object.keys(localStorage).forEach(key => {
            if (key.startsWith(STORAGE_PREFIX)) localStorage.removeItem(key);
        });

        appData = structuredClone(defaultData);
        saveData();
        render();
        renderAsmaCatalog();
        renderAsmaPanel();
        renderAwrad();
        alert("Todos los datos de Amanat han sido eliminados.");
    });
}

// ===================================
// HORARIOS DE ORACIÓN
// ===================================

const PRAYER_LABELS = [
    { key: "fajr", ar: "الفجر", es: "Fajr" },
    { key: "sunrise", ar: "الشروق", es: "Amanecer" },
    { key: "dhuhr", ar: "الظهر", es: "Dhuhr" },
    { key: "asr", ar: "العصر", es: "Asr" },
    { key: "maghrib", ar: "المغرب", es: "Maghrib" },
    { key: "isha", ar: "العشاء", es: "Isha" }
];

// Devuelve objeto { fajr, sunrise, dhuhr, asr, maghrib, isha } o null
function getTodayPrayerTimes() {
    if (appData.userLat == null || appData.userLng == null) return null;
    if (typeof PrayTime === "undefined") return null;

    try {
        const pt = new PrayTime(appData.settings.calcMethod || "MWL");
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        pt.location([appData.userLat, appData.userLng]).timezone(tz);
        const t = pt.getTimes(new Date());

        const toDate = (hhmm) => {
            if (!hhmm || hhmm === "-----") return null;
            const [h, m] = hhmm.split(":").map(Number);
            const d = new Date();
            d.setHours(h, m, 0, 0);
            return d;
        };

        return {
            fajr: toDate(t.fajr),
            sunrise: toDate(t.sunrise),
            dhuhr: toDate(t.dhuhr),
            asr: toDate(t.asr),
            maghrib: toDate(t.maghrib),
            isha: toDate(t.isha)
        };
    } catch (e) {
        console.warn("No se pudieron calcular los horarios:", e);
        return null;
    }
}

function getCurrentPrayer(times) {
    if (!times) return null;
    const now = new Date();

    const order = [
        { key: "fajr", at: times.fajr },
        { key: "sunrise", at: times.sunrise },
        { key: "dhuhr", at: times.dhuhr },
        { key: "asr", at: times.asr },
        { key: "maghrib", at: times.maghrib },
        { key: "isha", at: times.isha }
    ].filter(p => p.at);

    if (order.length === 0) return null;

    let current, next, nextAt;

    if (now < order[0].at) {
        // Antes de Fajr → toca Isha (de ayer), próxima Fajr
        current = "isha";
        next = "fajr";
        nextAt = order[0].at;
    } else {
        let found = false;
        for (let i = 0; i < order.length - 1; i++) {
            if (now >= order[i].at && now < order[i + 1].at) {
                current = order[i].key;
                next = order[i + 1].key;
                nextAt = order[i + 1].at;
                found = true;
                break;
            }
        }
        if (!found) {
            // Después de Isha
            current = "isha";
            next = "fajr";
            nextAt = new Date(order[0].at);
            nextAt.setDate(nextAt.getDate() + 1);
        }
    }

    const msRemaining = Math.max(0, nextAt - now);
    return { current, next, nextAt, msRemaining };
}

function formatRemaining(ms) {
    const totalMin = Math.floor(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")}min`;
    return `${m} min`;
}

function formatTime(d) {
    return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
}

function renderPrayerTimes() {
    const section = document.getElementById("prayerTimesSection");
    if (!section) return;

    const times = getTodayPrayerTimes();

    if (!times) {
        document.getElementById("prayerNow").innerHTML =
            '<span class="prayer-now-label">${state.current === "sunrise"? "Ahora no hay oración obligatoria": `Ahora toca <strong>${currentLabel}</strong>`}</span>';
        document.getElementById("prayerList").innerHTML = "";
        document.getElementById("prayerLocation").textContent = "";
        return;
    }

    const isCurrent = key === state.current && key !== "sunrise";
    const state = getCurrentPrayer(times);
    const currentLabel = PRAYER_LABELS.find(l => l.key === state.current)?.es || "";
    const nextLabel = PRAYER_LABELS.find(l => l.key === state.next)?.es || "";

    const MIN_MS = 60_000;
    const showCountdown = state.msRemaining < 60 * MIN_MS;
    const isSoon = state.msRemaining < 15 * MIN_MS;

    document.getElementById("prayerNow").innerHTML = `
        <span class="prayer-now-label">
            Ahora toca <strong>${currentLabel}</strong>
        </span>
        <span class="prayer-now-next">
            Próxima: ${nextLabel} a las ${formatTime(state.nextAt)}
        </span>
        ${showCountdown
            ? `<span class="prayer-countdown${isSoon ? " soon" : ""}">
                   Faltan ${formatRemaining(state.msRemaining)}
               </span>`
            : ""}
    `;

    document.getElementById("prayerList").innerHTML = PRAYER_LABELS.map(({ key, ar, es }) => {
        const t = times[key];
        if (!t) return "";
        const isCurrent = key === state.current;
        return `
            <li class="prayer-item${isCurrent ? " current" : ""}">
                <span class="prayer-name">
                    <span class="ar">${ar}</span>
                    <span>${es}</span>
                </span>
                <span class="prayer-time">${formatTime(t)}</span>
            </li>
        `;
    }).join("");

    // Ubicación + aviso según origen
    const loc = document.getElementById("prayerLocation");
    if (appData.locationSource === "default") {
        loc.textContent = "⚠ Horarios aproximados para San Sebastián. Configura tu ubicación en Ajustes.";
        loc.classList.add("warn");
    } else if (appData.locationSource === "geolocation") {
        loc.textContent = `Tu ubicación (GPS) · Método ${appData.settings.calcMethod}`;
        loc.classList.remove("warn");
    } else {
        loc.textContent = `Ubicación manual (${appData.userLat.toFixed(3)}, ${appData.userLng.toFixed(3)}) · Método ${appData.settings.calcMethod}`;
        loc.classList.remove("warn");
    }
}

// ===================================
// WAKE LOCK (mantener pantalla encendida)
// ===================================

let wakeLockSentinel = null;
let wakeLockDeseado = false; // intención del usuario

async function solicitarWakeLock() {
    if (!("wakeLock" in navigator)) {
        console.warn("Wake Lock no soportado en este navegador.");
        return false;
    }
    if (wakeLockSentinel) return true; // ya activo
    appData.settings.keepScreenOn = true;
    saveData();

    try {
        wakeLockSentinel = await navigator.wakeLock.request("screen");
        wakeLockDeseado = true;
        actualizarBotonWakeLock(true);

        // Si el sistema libera el lock (batería baja, pestaña oculta…)
        wakeLockSentinel.addEventListener("release", () => {
            wakeLockSentinel = null;
            // Solo actualizamos UI si el usuario no lo había desactivado manualmente
            if (wakeLockDeseado) {
                actualizarBotonWakeLock(false);
            }
        });
        return true;
    } catch (err) {
        console.warn("Wake Lock falló:", err.name, err.message);
        actualizarBotonWakeLock(false);
        return false;
    }
}

async function liberarWakeLock() {
    wakeLockDeseado = false;
    if (wakeLockSentinel) {
        try {
            await wakeLockSentinel.release();
        } catch (e) {
            console.warn("Error liberando Wake Lock:", e);
        }
        wakeLockSentinel = null;
    }
    actualizarBotonWakeLock(false);
    appData.settings.keepScreenOn = false;
    saveData();
}

// Re-adquirir al volver a la pestaña si el usuario lo tenía activo
document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && wakeLockDeseado) {
        await solicitarWakeLock();
    }
});

function actualizarBotonWakeLock(activo) {
    const btn = document.getElementById("wakeLockButton");
    if (!btn) return;
    btn.textContent = activo ? "☀️ Pantalla siempre encendida" : "🌙 Mantener pantalla encendida";
    btn.classList.toggle("active", activo);
    btn.setAttribute("aria-pressed", activo ? "true" : "false");
}

// ===================================
// LISTENERS
// ===================================
function initListeners() {

    // Horarios
    const autoBtn = document.getElementById("autoMaghribButton");
    if (autoBtn) autoBtn.addEventListener("click", enableAutoMaghrib);

    // Coordenadas
    const applyBtn = document.getElementById("applyCoordsButton");
    if (applyBtn) {
        applyBtn.addEventListener("click", () => {
            const lat = parseFloat(document.getElementById("latInput").value);
            const lng = parseFloat(document.getElementById("lngInput").value);
            enableManualCoords(lat, lng);
        });
    }

    // Contador
    document.getElementById("addButton")?.addEventListener("click", () => addToCounter(1));
    document.getElementById("subtractButton")?.addEventListener("click", () => addToCounter(-1));
    document.getElementById("add100Button")?.addEventListener("click", () => addToCounter(100));
    document.getElementById("subtract100Button")?.addEventListener("click", () => addToCounter(-100));
    document.getElementById("add1000Button")?.addEventListener("click", () => addToCounter(1000));
    document.getElementById("subtract1000Button")?.addEventListener("click", () => addToCounter(-1000));
    document.getElementById("resetButton")?.addEventListener("click", () => {
        if (confirm("¿Quieres reiniciar el contador?")) resetCounter();
    });

    // Menú
    document.querySelectorAll(".menu-card").forEach(button => {
        button.addEventListener("click", () => {
            const section = button.dataset.section;
            if (["asma", "awrad"].includes(section)) showView(section);
            else alert("Próximamente: " + section);
        });
    });

    // Awrad
    const resetAwradBtn = document.getElementById("resetAwradButton");
    if (resetAwradBtn) resetAwradBtn.addEventListener("click", resetAwradManually);

    // Asma
    const clearAsmaBtn = document.getElementById("clearAsmaButton");
    if (clearAsmaBtn) clearAsmaBtn.addEventListener("click", clearAsmaSelection);

    const manualBtn = document.getElementById("manualMaghribButton");
    if (manualBtn) manualBtn.addEventListener("click", enableManualMaghrib);

    // Mantener la pantalla encendida
    const wakeBtn = document.getElementById("wakeLockButton");
    if (wakeBtn) {
        if (!("wakeLock" in navigator)) {
            wakeBtn.disabled = true;
            wakeBtn.textContent = "Wake Lock no soportado en este navegador";
        } else {
            wakeBtn.addEventListener("click", () => {
                if (wakeLockSentinel) {
                    liberarWakeLock();
                } else {
                    solicitarWakeLock();
                }
            });
        }
    }

    // Borrar datos
    initDeleteButton();

    initCalcMethodSelect();
    initMaghribTimeInput();
}

function renderMaghribModeLabel() {
    const lbl = document.getElementById("maghribModeLabel");
    if (!lbl) return;

    const isAuto = appData.settings.maghribMode === "automatic";
    const src = appData.locationSource;

    let srcTxt = "";
    if (src === "default") srcTxt = " · ubicación por defecto (San Sebastián)";
    if (src === "geolocation") srcTxt = " · GPS";
    if (src === "manual") srcTxt = ` · manual (${appData.userLat.toFixed(2)}, ${appData.userLng.toFixed(2)})`;

    lbl.textContent = isAuto
        ? `Modo actual: automático · Método ${appData.settings.calcMethod}${srcTxt}`
        : `Modo actual: manual (${appData.settings.maghribTime})${srcTxt}`;
}

function enableManualMaghrib() {
    appData.settings.maghribMode = "manual";
    saveData();
    renderMaghribModeLabel();
    renderPrayerTimes();
    alert("Modo manual activado. El maghrib se tomará de la hora configurada.");
}

function initCalcMethodSelect() {
    const sel = document.getElementById("calcMethodSelect");
    if (!sel) return;
    sel.value = appData.settings.calcMethod || "MWL";
    sel.addEventListener("change", () => {
        appData.settings.calcMethod = sel.value;
        saveData();
        renderMaghribModeLabel();
        renderPrayerTimes();
    });
}

function initMaghribTimeInput() {
    const inp = document.getElementById("maghribTimeInput");
    if (!inp) return;
    inp.value = appData.settings.maghribTime;
    inp.addEventListener("change", () => {
        // Validación mínima: formato HH:MM
        const val = inp.value;
        if (!/^\d{2}:\d{2}$/.test(val)) {
            alert("Formato de hora no válido. Usa HH:MM.");
            inp.value = appData.settings.maghribTime;
            return;
        }
        appData.settings.maghribTime = val;
        saveData();
        renderMaghribModeLabel();
        renderPrayerTimes();
    });
}

function enableManualCoords(lat, lng) {
    if (isNaN(lat) || isNaN(lng)) {
        alert("Latitud y longitud deben ser números.");
        return;
    }
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        alert("Coordenadas fuera de rango.\nLat: -90 a 90\nLng: -180 a 180");
        return;
    }
    appData.userLat = lat;
    appData.userLng = lng;
    appData.locationSource = "manual";
    saveData();
    renderMaghribModeLabel();
    renderPrayerTimes();
    alert(`Ubicación manual establecida:\nLat ${lat.toFixed(4)}, Lng ${lng.toFixed(4)}`);
}

function initCoordsInputs() {
    const lat = document.getElementById("latInput");
    const lng = document.getElementById("lngInput");
    if (lat) lat.value = appData.userLat;
    if (lng) lng.value = appData.userLng;
}

// ===================================
// INICIALIZACIÓN
// ===================================
initListeners();
if (appData.settings.keepScreenOn) {
    // Esperar a que el usuario interactúe (algunos navegadores lo exigen)
    document.addEventListener("click", function intentarReactivar() {
        solicitarWakeLock();
        document.removeEventListener("click", intentarReactivar);
    }, { once: true });
}
initCalcMethodSelect();
initMaghribTimeInput();
initCoordsInputs();
checkIslamicDay();
render();
renderAsmaCatalog();
renderAsmaPanel();
renderAwrad();
initAwradToggle();
renderMaghribModeLabel();
renderPrayerTimes();

// Refrescar cada minuto
setInterval(() => {
    checkIslamicDay();
    renderPrayerTimes();
}, 60_000);

document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
        checkIslamicDay();
        renderPrayerTimes();
    }
});

console.log("Amanat iniciado correctamente.");