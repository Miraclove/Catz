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
const LOCALIZED_ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"];
const originals = new WeakMap();
const attributeOriginals = new WeakMap();
let currentLanguage = "en";
let lookup = new Map();

const EXTRA = {
  "zh-CN": {
    Language: "语言",
    Siamese: "暹罗猫",
    "Orange Tabby": "橘色虎斑",
    Ragdoll: "布偶猫",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows 阻止了这个试用版修改开机启动。请在已安装的 Catz 中重试。",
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
    "Load models": "加载模型",
    "Handover sound": "交接音效",
    "Click the leaf on the cat to restore interaction.": "点击猫咪旁的叶子可恢复互动。",
    "Cat profile": "猫咪档案",
    "Model ID": "模型 ID",
    "Enter model ID": "手动输入模型 ID",
    "No models returned.": "未返回模型。",
    "Models loaded.": "模型已加载。",
    "Select or enter a model first.": "请先选择或输入模型。",
    "Model": "模型",
    "Loading…": "加载中…",
    "Testing…": "测试中…",
  },
  ja: {
    Language: "言語",
    Siamese: "シャム",
    "Orange Tabby": "オレンジタビー",
    Ragdoll: "ラグドール",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows により、この Catz のログイン時の起動設定を変更できません。インストール済みのアプリでお試しください。",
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
    "Load models": "モデルを読み込む",
    "Handover sound": "交代の効果音",
    "Click the leaf on the cat to restore interaction.": "猫の葉のアイコンをクリックすると操作を再開できます。",
    "Cat profile": "猫のプロフィール",
    "Model ID": "モデル ID",
    "Enter model ID": "モデル ID を入力",
    "No models returned.": "モデルが返されませんでした。",
    "Models loaded.": "モデルを読み込みました。",
    "Select or enter a model first.": "モデルを選択するか、ID を入力してください。",
    "Model": "モデル",
    "Loading…": "読み込み中…",
    "Testing…": "テスト中…",
  },
  ko: {
    Language: "언어",
    Siamese: "샴",
    "Orange Tabby": "오렌지 태비",
    Ragdoll: "랙돌",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows가 이 Catz에서 로그인 시 실행 설정 변경을 차단했습니다. 설치된 앱에서 다시 시도하세요.",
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
    "Load models": "모델 불러오기",
    "Handover sound": "교대 효과음",
    "Click the leaf on the cat to restore interaction.": "고양이의 잎 아이콘을 클릭하면 다시 상호작용할 수 있습니다.",
    "Cat profile": "고양이 프로필",
    "Model ID": "모델 ID",
    "Enter model ID": "모델 ID 입력",
    "No models returned.": "반환된 모델이 없습니다.",
    "Models loaded.": "모델을 불러왔습니다.",
    "Select or enter a model first.": "먼저 모델을 선택하거나 입력하세요.",
    "Model": "모델",
    "Loading…": "불러오는 중…",
    "Testing…": "테스트 중…",
  },
  es: {
    Language: "Idioma",
    Siamese: "Siamés",
    "Orange Tabby": "Atigrado naranja",
    Ragdoll: "Ragdoll",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows bloqueó los cambios de inicio de sesión para esta copia de Catz. Prueba con la aplicación instalada.",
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
    "Load models": "Cargar modelos",
    "Handover sound": "Sonido del relevo",
    "Click the leaf on the cat to restore interaction.": "Haz clic en la hoja del gato para volver a interactuar.",
    "Cat profile": "Perfil del gato",
    "Model ID": "ID del modelo",
    "Enter model ID": "Introducir ID del modelo",
    "No models returned.": "No se recibieron modelos.",
    "Models loaded.": "Modelos cargados.",
    "Select or enter a model first.": "Primero selecciona o introduce un modelo.",
    "Model": "Modelo",
    "Loading…": "Cargando…",
    "Testing…": "Probando…",
  },
  fr: {
    Language: "Langue",
    Siamese: "Siamois",
    "Orange Tabby": "Tigré orange",
    Ragdoll: "Ragdoll",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows a bloqué la modification du lancement à la connexion pour cette copie de Catz. Essayez depuis l’application installée.",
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
    "Load models": "Charger les modèles",
    "Handover sound": "Son du passage de relais",
    "Click the leaf on the cat to restore interaction.": "Cliquez sur la feuille du chat pour rétablir l’interaction.",
    "Cat profile": "Profil du chat",
    "Model ID": "ID du modèle",
    "Enter model ID": "Saisir l’ID du modèle",
    "No models returned.": "Aucun modèle renvoyé.",
    "Models loaded.": "Modèles chargés.",
    "Select or enter a model first.": "Sélectionnez ou saisissez d’abord un modèle.",
    "Model": "Modèle",
    "Loading…": "Chargement…",
    "Testing…": "Test en cours…",
  },
  de: {
    Language: "Sprache",
    Siamese: "Siam",
    "Orange Tabby": "Orange Tabby",
    Ragdoll: "Ragdoll",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "Windows hat Änderungen am Start bei der Anmeldung für diese Kopie von Catz blockiert. Versuche es mit der installierten App.",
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
    "Load models": "Modelle laden",
    "Handover sound": "Übergabeton",
    "Click the leaf on the cat to restore interaction.": "Klicke auf das Blatt bei der Katze, um wieder mit ihr zu interagieren.",
    "Cat profile": "Katzenprofil",
    "Model ID": "Modell-ID",
    "Enter model ID": "Modell-ID eingeben",
    "No models returned.": "Keine Modelle zurückgegeben.",
    "Models loaded.": "Modelle geladen.",
    "Select or enter a model first.": "Wähle zuerst ein Modell aus oder gib eine Modell-ID ein.",
    "Model": "Modell",
    "Loading…": "Wird geladen…",
    "Testing…": "Wird getestet…",
  },
  "pt-BR": {
    Language: "Idioma",
    Siamese: "Siamês",
    "Orange Tabby": "Tigrado laranja",
    Ragdoll: "Ragdoll",
    "Windows blocked startup changes for this copy of Catz. Try the installed app.": "O Windows bloqueou alterações na inicialização desta cópia do Catz. Tente no aplicativo instalado.",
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
    "Load models": "Carregar modelos",
    "Handover sound": "Som da troca",
    "Click the leaf on the cat to restore interaction.": "Clique na folha do gato para voltar a interagir.",
    "Cat profile": "Perfil do gato",
    "Model ID": "ID do modelo",
    "Enter model ID": "Digitar ID do modelo",
    "No models returned.": "Nenhum modelo retornado.",
    "Models loaded.": "Modelos carregados.",
    "Select or enter a model first.": "Selecione ou digite um modelo primeiro.",
    "Model": "Modelo",
    "Loading…": "Carregando…",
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
  applyTranslations(document.querySelector("head > title"));
  applyTranslations(document.body);
}

export function t(text, values) {
  const message = lookup.get(text) || text;
  if (!values) return message;
  return message.replace(/\{(\w+)\}/g, (token, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : token,
  );
}

export function setLocalizedText(element, text, values) {
  const node = document.createTextNode(text);
  originals.set(node, { text, values });
  element.replaceChildren(node);
  translateTextNode(node);
}

export function setLocalizedAttribute(element, name, text, values) {
  const attributes = attributeOriginals.get(element) ?? new Map();
  attributes.set(name, { text, values });
  attributeOriginals.set(element, attributes);
  element.setAttribute(name, t(text, values));
}

function translateTextNode(node) {
  if (node.parentElement?.closest("script, style, code, pre, textarea, [translate='no']")) return;
  const raw = node.nodeValue;
  if (!raw?.trim()) return;
  let message = originals.get(node);
  if (message === undefined) {
    message = { text: raw };
    originals.set(node, message);
  }
  const leading = message.text.match(/^\s*/)?.[0] ?? "";
  const trailing = message.text.match(/\s*$/)?.[0] ?? "";
  const next = `${leading}${t(message.text.trim(), message.values)}${trailing}`;
  if (node.nodeValue !== next) node.nodeValue = next;
}

function translateAttributes(element) {
  if (element.closest("[translate='no']")) return;
  for (const name of LOCALIZED_ATTRIBUTES) {
    const value = element.getAttribute(name);
    if (value === null) continue;
    const message = attributeOriginals.get(element)?.get(name);
    if (message) {
      const translated = t(message.text, message.values);
      if (value !== translated) element.setAttribute(name, translated);
    } else {
      setLocalizedAttribute(element, name, value.trim());
    }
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
