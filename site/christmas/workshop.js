import { SOURCE, TRANSLATIONS } from "../pet/i18n-data.js";
import { getLanguage, LANGUAGES, normalizeLanguage } from "../pet/i18n.js";
import { mountDesktopPet } from "../pet/workshop-pet-stage.js";
import { b as previewAdapter } from "../pet/workshop-settings-panel.js";

SOURCE.push(
  "Catz Christmas Workshop",
  "I left you a gift.",
  "Tap the present to see what’s inside.",
  "— Your desktop cat",
  "Download Catz for desktop",
);
const workshopTranslations = {
  "zh-CN": [
    "Catz 圣诞工坊", "给你留了份礼物。", "点开礼盒看看？", "— 你桌上的猫", "下载 Catz 桌面版",
  ],
  ja: [
    "Catz クリスマス工房", "プレゼントを置いておいたよ。", "箱を開けて、中を見てみてね。", "— デスクの猫より", "デスクトップ版 Catz をダウンロード",
  ],
  ko: [
    "Catz 크리스마스 공방", "너한테 줄 선물을 두고 갔어.", "선물 상자를 열어 볼래?", "— 네 책상 위 고양이", "데스크톱용 Catz 다운로드",
  ],
  es: [
    "Taller de Navidad de Catz", "Te dejé un regalo.", "Abre el regalo y mira qué hay dentro.", "— Tu gato de escritorio", "Descargar Catz para escritorio",
  ],
  fr: [
    "Atelier de Noël de Catz", "Je t’ai laissé un cadeau.", "Ouvre le cadeau pour voir ce qu’il y a dedans.", "— Ton chat de bureau", "Télécharger Catz pour ordinateur",
  ],
  de: [
    "Catz-Weihnachtswerkstatt", "Ich hab ein Geschenk für dich.", "Mach das Geschenk auf und schau hinein.", "— Deine Schreibtischkatze", "Catz für den Desktop herunterladen",
  ],
  "pt-BR": [
    "Oficina de Natal do Catz", "Deixei um presente pra você.", "Abra o presente pra ver o que tem dentro.", "— Seu gato de mesa", "Baixar Catz para desktop",
  ],
};
for (const [language, messages] of Object.entries(workshopTranslations)) {
  TRANSLATIONS[language].push(...messages);
}

const languageKey = "catz.christmas.language";
function savedPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const requestedLanguage = new URLSearchParams(location.search).get("lang");
const preferences = {
  language: normalizeLanguage(requestedLanguage || savedPreference(languageKey) || navigator.language),
};
if (savedPreference("catz.christmas.christmasTheme") === null) preferences.christmasTheme = true;
await previewAdapter.updateSettings(preferences);

const workshop = document.querySelector(".workshop");
const app = document.getElementById("app");
mountDesktopPet(app);
app.querySelector(".stage-shell").after(app.querySelector(".preview-workshop"));

function addLanguagePicker(dialog) {
  const sidebar = dialog.querySelector(".panel-sidebar");
  if (sidebar.querySelector(".language-picker")) return;

  const picker = document.createElement("div");
  picker.className = "language-picker";
  picker.innerHTML = '<label for="catz-language">Language</label><select class="language-select" id="catz-language"></select>';
  const select = picker.querySelector("select");
  for (const { id, label } of LANGUAGES) {
    const option = new Option(label, id);
    option.translate = false;
    select.append(option);
  }
  select.value = getLanguage();
  select.addEventListener("change", async () => {
    const { language } = await previewAdapter.updateSettings({ language: select.value });
    try {
      localStorage.setItem(languageKey, language);
    } catch {
      // Language still applies to the open preview.
    }
  });
  sidebar.insertBefore(picker, sidebar.querySelector(".panel-footer"));
}

const settingsButton = app.querySelector("#preview-prefs");
let settingsDialog = null;
new MutationObserver(() => {
  const dialog = document.querySelector(".preview-settings #settings");
  if (dialog === settingsDialog) return;

  settingsDialog = dialog;
  workshop.inert = Boolean(dialog);
  if (dialog) {
    dialog.setAttribute("aria-modal", "true");
    addLanguagePicker(dialog);
  } else if (document.activeElement === document.body) {
    settingsButton.focus({ preventScroll: true });
  }
}).observe(document.body, { childList: true });
