// Amanat · Fecha islámica (cargar después de app.js)
const HIJRI_MONTHS = [
    ["Muharram", "مُحَرَّم"], ["Safar", "صَفَر"],
    ["Rabi' al-Awwal", "رَبِيع الأَوَّل"], ["Rabi' al-Thani", "رَبِيع الآخِر"],
    ["Yumada al-Ula", "جُمَادَى الأُولَى"], ["Yumada al-Akhira", "جُمَادَى الآخِرَة"],
    ["Rajab", "رَجَب"], ["Sha'ban", "شَعْبَان"],
    ["Ramadán", "رَمَضَان"], ["Shawwal", "شَوَّال"],
    ["Dhu al-Qa'da", "ذُو القَعْدَة"], ["Dhu al-Hiyya", "ذُو الحِجَّة"]
];
 
function getHijriDate(now, maghrib, offset) {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    // El día islámico empieza con el maghrib
    if (maghrib && now >= maghrib) d.setDate(d.getDate() + 1);
    d.setDate(d.getDate() + offset);
 
    const parts = new Intl.DateTimeFormat("en-US-u-ca-islamic-umalqura", {
        day: "numeric", month: "numeric", year: "numeric"
    }).formatToParts(d);
    const get = type => parseInt(parts.find(p => p.type === type).value, 10);
    return { day: get("day"), month: get("month"), year: get("year") };
}
 
function renderHijriDate() {
    const el = document.getElementById("hijriDate");
    if (!el) return;
    const now = new Date();
    const offset = Number(appData.settings.hijriOffset || 0);
    const h = getHijriDate(now, getMaghribToday(), offset);
    const [es, ar] = HIJRI_MONTHS[h.month - 1];
 
    el.textContent = `${h.day} de ${es} de ${h.year}`;
    // document.getElementById("hijriArabic").textContent = `${h.day} ${ar} ${h.year}`;
    document.getElementById("gregorianDate").textContent =
        now.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
 
const hijriSelect = document.getElementById("hijriOffsetSelect");
if (hijriSelect) {
    hijriSelect.value = String(appData.settings.hijriOffset || 0);
    hijriSelect.addEventListener("change", () => {
        appData.settings.hijriOffset = Number(hijriSelect.value);
        saveData();
    });
}
 
renderHijriDate();
setInterval(renderHijriDate, 60_000);
document.addEventListener("visibilitychange", renderHijriDate);
// Actualizar también tras cambiar cualquier ajuste
document.addEventListener("change", renderHijriDate);
document.addEventListener("click", () => setTimeout(renderHijriDate, 0));