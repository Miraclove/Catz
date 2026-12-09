import { SOURCE, TRANSLATIONS } from "../pet/i18n-data.js";
import { normalizeLanguage } from "../pet/i18n.js";
import { mountDesktopPet } from "../pet/workshop-pet-stage.js";
import { b as previewAdapter } from "../pet/workshop-settings-panel.js";

SOURCE.push(
  "Catz Christmas Workshop",
  "Browser preview · Current desktop release",
  "Download Catz for desktop",
);
const workshopTranslations = {
  "zh-CN": ["Catz 圣诞工坊", "浏览器预览 · 当前桌面版", "下载 Catz 桌面版"],
  ja: ["Catz クリスマス工房", "ブラウザプレビュー · 現在のデスクトップ版", "デスクトップ版 Catz をダウンロード"],
  ko: ["Catz 크리스마스 공방", "브라우저 미리보기 · 현재 데스크톱 버전", "데스크톱용 Catz 다운로드"],
  es: ["Taller de Navidad de Catz", "Vista previa en el navegador · Versión de escritorio actual", "Descargar Catz para escritorio"],
  fr: ["Atelier de Noël de Catz", "Aperçu dans le navigateur · Version actuelle pour ordinateur", "Télécharger Catz pour ordinateur"],
  de: ["Catz-Weihnachtswerkstatt", "Browservorschau · Aktuelle Desktop-Version", "Catz für den Desktop herunterladen"],
  "pt-BR": ["Oficina de Natal do Catz", "Prévia no navegador · Versão atual para desktop", "Baixar Catz para desktop"],
};
for (const [language, messages] of Object.entries(workshopTranslations)) {
  TRANSLATIONS[language].push(...messages);
}

const requestedLanguage = new URLSearchParams(location.search).get("lang");
const preferences = { language: normalizeLanguage(requestedLanguage || navigator.language) };
let savedTheme = null;
try {
  savedTheme = localStorage.getItem("catz.christmas.christmasTheme");
} catch {
  // The preview can still run with in-memory settings.
}
if (savedTheme === null) preferences.christmasTheme = true;

await previewAdapter.updateSettings(preferences);
mountDesktopPet(document.getElementById("app"));
