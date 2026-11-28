import { SOURCE, TRANSLATIONS } from "./i18n-data.js";

export const LANGUAGES = [
  { id: "en", label: "English" },
  { id: "zh-CN", label: "简体中文" },
  { id: "ja", label: "日本語" },
  { id: "ko", label: "한국어" },
  { id: "es", label: "Español" },
  { id: "fr", label: "Français" },
  { id: "de", label: "Deutsch" },
  { id: "pt-BR", label: "Português (Brasil)" },
];

const SUPPORTED = new Set(LANGUAGES.map((language) => language.id));
const originals = new WeakMap();
const attributeOriginals = new WeakMap();
let currentLanguage = "en";
let lookup = new Map();

const EXTRA = {
  "zh-CN": {
    Language: "语言",
    Siamese: "暹罗猫",
    "Orange Tabby": "橘色虎斑",
    "MX Clear · Tactile": "MX Clear · 触感",
    "MX Blue · Clicky": "MX Blue · 清脆",
    "Settings could not open": "设置无法打开",
    Close: "关闭",
    "System Settings ↗": "系统设置 ↗",
    Enable: "启用",
    Disable: "停用",
    DONE: "已完成",
    FAILED: "失败",
    ATTENTION: "需要注意",
    RUNNING: "进行中",
    "Checking credential…": "正在检查凭据…",
    "Testing…": "测试中…",
  },
  ja: {
    Language: "言語",
    Siamese: "シャム",
    "Orange Tabby": "オレンジタビー",
    "MX Clear · Tactile": "MX Clear · タクタイル",
    "MX Blue · Clicky": "MX Blue · クリッキー",
    "Settings could not open": "設定を開けませんでした",
    Close: "閉じる",
    "System Settings ↗": "システム設定 ↗",
    Enable: "有効にする",
    Disable: "無効にする",
    DONE: "完了",
    FAILED: "失敗",
    ATTENTION: "要確認",
    RUNNING: "実行中",
    "Checking credential…": "認証情報を確認中…",
    "Testing…": "テスト中…",
  },
  ko: {
    Language: "언어",
    Siamese: "샴",
    "Orange Tabby": "오렌지 태비",
    "MX Clear · Tactile": "MX Clear · 택타일",
    "MX Blue · Clicky": "MX Blue · 클릭키",
    "Settings could not open": "설정을 열 수 없습니다",
    Close: "닫기",
    "System Settings ↗": "시스템 설정 ↗",
    Enable: "활성화",
    Disable: "비활성화",
    DONE: "완료",
    FAILED: "실패",
    ATTENTION: "확인 필요",
    RUNNING: "실행 중",
    "Checking credential…": "자격 증명 확인 중…",
    "Testing…": "테스트 중…",
  },
  es: {
    Language: "Idioma",
    Siamese: "Siamés",
    "Orange Tabby": "Atigrado naranja",
    "MX Clear · Tactile": "MX Clear · Táctil",
    "MX Blue · Clicky": "MX Blue · Clic",
    "Settings could not open": "No se pudieron abrir los ajustes",
    Close: "Cerrar",
    "System Settings ↗": "Ajustes del sistema ↗",
    Enable: "Activar",
    Disable: "Desactivar",
    DONE: "HECHO",
    FAILED: "FALLIDO",
    ATTENTION: "ATENCIÓN",
    RUNNING: "EN CURSO",
    "Checking credential…": "Comprobando credencial…",
    "Testing…": "Probando…",
  },
  fr: {
    Language: "Langue",
    Siamese: "Siamois",
    "Orange Tabby": "Tigré orange",
    "MX Clear · Tactile": "MX Clear · Tactile",
    "MX Blue · Clicky": "MX Blue · Clicky",
    "Settings could not open": "Impossible d’ouvrir les réglages",
    Close: "Fermer",
    "System Settings ↗": "Réglages système ↗",
    Enable: "Activer",
    Disable: "Désactiver",
    DONE: "TERMINÉ",
    FAILED: "ÉCHEC",
    ATTENTION: "ATTENTION",
    RUNNING: "EN COURS",
    "Checking credential…": "Vérification de l’identifiant…",
    "Testing…": "Test en cours…",
  },
  de: {
    Language: "Sprache",
    Siamese: "Siam",
    "Orange Tabby": "Orange Tabby",
    "MX Clear · Tactile": "MX Clear · Taktil",
    "MX Blue · Clicky": "MX Blue · Klickend",
    "Settings could not open": "Einstellungen konnten nicht geöffnet werden",
    Close: "Schließen",
    "System Settings ↗": "Systemeinstellungen ↗",
    Enable: "Aktivieren",
    Disable: "Deaktivieren",
    DONE: "FERTIG",
    FAILED: "FEHLGESCHLAGEN",
    ATTENTION: "AUFMERKSAMKEIT",
    RUNNING: "LÄUFT",
    "Checking credential…": "Anmeldedaten werden geprüft…",
    "Testing…": "Wird getestet…",
  },
  "pt-BR": {
    Language: "Idioma",
    Siamese: "Siamês",
    "Orange Tabby": "Tigrado laranja",
    "MX Clear · Tactile": "MX Clear · Tátil",
    "MX Blue · Clicky": "MX Blue · Clicky",
    "Settings could not open": "Não foi possível abrir as configurações",
    Close: "Fechar",
    "System Settings ↗": "Ajustes do sistema ↗",
    Enable: "Ativar",
    Disable: "Desativar",
    DONE: "CONCLUÍDO",
    FAILED: "FALHOU",
    ATTENTION: "ATENÇÃO",
    RUNNING: "EM ANDAMENTO",
    "Checking credential…": "Verificando credencial…",
    "Testing…": "Testando…",
  },
};


for (const code of Object.keys(TRANSLATIONS)) {
  if (TRANSLATIONS[code]?.length !== SOURCE.length) {
    console.warn(`Catz i18n: ${code} has ${TRANSLATIONS[code]?.length ?? 0} strings, expected ${SOURCE.length}`);
  }
}

export function normalizeLanguage(value) {
  if (!value) return "en";
  if (SUPPORTED.has(value)) return value;
  const lower = String(value).toLowerCase();
  if (lower.startsWith("zh")) return "zh-CN";
  if (lower.startsWith("pt")) return "pt-BR";
  const base = lower.split("-")[0];
  return SUPPORTED.has(base) ? base : "en";
}

export function getLanguage() {
  return currentLanguage;
}

export function setLanguage(value) {
  const next = normalizeLanguage(value);
  if (next === currentLanguage) return;
  currentLanguage = next;
  document.documentElement.lang = next;
  document.documentElement.dir = "ltr";
  const table = TRANSLATIONS[next];
  lookup = new Map();
  if (table) {
    SOURCE.forEach((source, index) => {
      const translated = table[index];
      if (translated) lookup.set(source, translated);
    });
  }
  for (const [source, translated] of Object.entries(EXTRA[next] || {})) {
    lookup.set(source, translated);
  }
  applyTranslations(document.body);
}

export function t(text) {
  if (currentLanguage === "en") return text;
  return lookup.get(text) || text;
}

function translateTextNode(node) {
  if (!node || node.nodeType !== Node.TEXT_NODE) return;
  const raw = node.nodeValue;
  if (raw === null) return;
  const trimmed = raw.trim();
  if (!trimmed) return;
  const parent = node.parentElement;
  if (parent && ["SCRIPT", "STYLE", "CODE", "PRE", "TEXTAREA"].includes(parent.tagName)) return;
  let original = originals.get(node);
  if (original === undefined) {
    original = raw;
    originals.set(node, raw);
  }
  const originalTrimmed = original.trim();
  const translated = currentLanguage === "en" ? originalTrimmed : lookup.get(originalTrimmed) || originalTrimmed;
  const leading = original.match(/^\s*/)?.[0] ?? "";
  const trailing = original.match(/\s*$/)?.[0] ?? "";
  const next = `${leading}${translated}${trailing}`;
  if (node.nodeValue !== next) node.nodeValue = next;
}

function translateAttributes(element) {
  if (!element?.getAttribute) return;
  const names = ["placeholder", "aria-label", "title"];
  let originalsForElement = attributeOriginals.get(element);
  if (!originalsForElement) {
    originalsForElement = new Map();
    attributeOriginals.set(element, originalsForElement);
  }
  for (const name of names) {
    const value = element.getAttribute(name);
    if (value === null) continue;
    if (!originalsForElement.has(name)) originalsForElement.set(name, value);
    const original = originalsForElement.get(name).trim();
    const translated = currentLanguage === "en" ? original : lookup.get(original) || original;
    if (value !== translated) element.setAttribute(name, translated);
  }
}

export function applyTranslations(root = document.body) {
  if (!root) return;
  if (root.nodeType === Node.TEXT_NODE) {
    translateTextNode(root);
    return;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node = walker.currentNode;
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) translateTextNode(node);
    else if (node.nodeType === Node.ELEMENT_NODE) translateAttributes(node);
    node = walker.nextNode();
  }
}

let observer;

export function observeTranslations() {
  if (observer) return observer;
  observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node.nodeType === Node.ELEMENT_NODE || node.nodeType === Node.TEXT_NODE) {
          applyTranslations(node);
        }
      }
    }
  });
  if (document.body) observer.observe(document.body, { childList: true, subtree: true });
  return observer;
}
