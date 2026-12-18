import { SUPPORTED_LANGUAGES } from "./constants";
export { SUPPORTED_LANGUAGES };

export function detectLanguageHeuristic(text: string): string {
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  if (/[\u0B80-\u0BFF]/.test(text)) return "ta";
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0980-\u09FF]/.test(text)) return "bn";
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(text)) return "ja";
  if (/[\u0600-\u06FF]/.test(text)) return "ar";
  if (/[¡¿ñáéíóú]/i.test(text) || /\b(muy|excelente|sobre|para|gracias|hola)\b/i.test(text)) return "es";
  if (/[àâçéèêëîïôûùü]/i.test(text) || /\b(bonjour|merci|très|avec|vidéo)\b/i.test(text)) return "fr";
  if (/[äöüß]/i.test(text) || /\b(danke|sehr|gut|video|und)\b/i.test(text)) return "de";
  return "en";
}

// Offline/resilient multilingual seed translations for instant zero-latency translation
const BUILTIN_TRANSLATIONS: Array<{
  match: RegExp;
  translations: Partial<Record<string, string>>;
}> = [
  {
    match: /यह वीडियो बहुत बढ़िया है/,
    translations: {
      en: "This video is great! The edge computing and Next.js example is explained very clearly. @ashok thank you!",
      es: "¡Este video es genial! El ejemplo de edge computing y Next.js está explicado muy claramente. @ashok ¡gracias!",
      ja: "この動画はとても素晴らしいです！エッジコンピューティングとNext.jsの例がとても分かりやすく説明されています。@ashok ありがとう！",
      fr: "Cette vidéo est géniale ! L'exemple d'edge computing et Next.js est expliqué très clairement. @ashok merci !",
      ta: "இந்த வீடியோ மிகவும் அருமையாக உள்ளது! எட்ஜ் கம்ப்யூட்டிங் மற்றும் Next.js உதாரணம் மிகத் தெளிவாக விளக்கப்பட்டுள்ளது. @ashok நன்றி!",
    },
  },
  {
    match: /本当に素晴らしい解説でした/,
    translations: {
      en: "It was a truly wonderful explanation! @priya I also use the same architecture in production.",
      hi: "यह वास्तव में बहुत शानदार व्याख्या थी! @priya मैं भी प्रोडक्शन में इसी आर्किटेक्चर का उपयोग करता हूँ।",
      es: "¡Fue una explicación realmente maravillosa! @priya Yo también uso la misma arquitectura en producción.",
      fr: "C'était une explication vraiment merveilleuse ! @priya J'utilise aussi la même architecture en production.",
    },
  },
  {
    match: /Excelente explicación sobre el reproductor/,
    translations: {
      en: "Excellent explanation of the custom player and keyboard shortcuts! Very useful for developers.",
      hi: "कस्टम प्लेयर और कीबोर्ड शॉर्टकट्स के बारे में बेहतरीन व्याख्या! डेवलपर्स के लिए बहुत उपयोगी।",
      ja: "カスタムプレーヤーとキーボードショートカットについての素晴らしい解説です！開発者にとって非常に役立ちます。",
      fr: "Excellente explication sur le lecteur personnalisé et les raccourcis clavier ! Très utile pour les développeurs.",
    },
  },
  {
    match: /प्रकृति के दृश्य और रंग संयोजन/,
    translations: {
      en: "The nature scenes and color grading are extraordinarily stunning!",
      es: "¡Las escenas de naturaleza y la gradación de color son extraordinariamente impresionantes!",
      ja: "自然の風景とカラーグレーディングが信じられないほど素晴らしいです！",
    },
  },
  {
    match: /Welcome everyone to utubeee!/,
    translations: {
      hi: "utubeee में सभी का स्वागत है! ऊपर किसी भी हिंदी, जापानी या स्पेनिश कमेंट पर Translate बटन आज़माएँ, या थिएटर मोड के लिए T दबाएँ।",
      es: "¡Bienvenidos todos a utubeee! Prueben el botón Traducir en cualquier comentario en hindi, japonés o español arriba, o presionen T para el modo Teatro.",
      ja: "utubeeeへようこそ！上のヒンディー語、日本語、スペイン語のコメントで翻訳ボタンを押すか、Tキーでシアターモードを試してみてください。",
      fr: "Bienvenue à tous sur utubeee ! Essayez le bouton Traduire sur n'importe quel commentaire ci-dessus, ou appuyez sur T pour le mode Cinéma.",
      ta: "utubeee-க்கு அனைவரையும் வரவேற்கிறோம்! மேலே உள்ள எந்தக் கருத்திலும் மொழிபெயர் பொத்தானை முயற்சிக்கவும், அல்லது தியேட்டர் பயன்முறைக்கு T ஐ அழுத்தவும்.",
    },
  },
];

export async function translateCommentText(params: {
  text: string;
  sourceLang?: string;
  targetLang: string;
  simulateFailure?: boolean;
}): Promise<{
  ok: true;
  translatedText: string;
  detectedSourceLang: string;
  provider: string;
} | {
  ok: false;
  error: string;
  detectedSourceLang: string;
}> {
  const detectedSourceLang =
    params.sourceLang && params.sourceLang !== "auto"
      ? params.sourceLang
      : detectLanguageHeuristic(params.text);

  if (params.simulateFailure) {
    return {
      ok: false,
      detectedSourceLang,
      error: "Translation service temporarily unreachable. Please retry or view original text.",
    };
  }

  if (detectedSourceLang === params.targetLang) {
    return {
      ok: true,
      translatedText: params.text,
      detectedSourceLang,
      provider: "same-language",
    };
  }

  // 1. Check built-in instant translation table
  for (const item of BUILTIN_TRANSLATIONS) {
    if (item.match.test(params.text) && item.translations[params.targetLang]) {
      return {
        ok: true,
        translatedText: item.translations[params.targetLang]!,
        detectedSourceLang,
        provider: "utubeee-cache",
      };
    }
  }

  // 2. Try configured LibreTranslate if set
  if (process.env.LIBRETRANSLATE_URL) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(process.env.LIBRETRANSLATE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          q: params.text,
          source: detectedSourceLang,
          target: params.targetLang,
          api_key: process.env.LIBRETRANSLATE_API_KEY || undefined,
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { translatedText?: string };
        if (data.translatedText) {
          return {
            ok: true,
            translatedText: data.translatedText,
            detectedSourceLang,
            provider: "libretranslate",
          };
        }
      }
    } catch {
      // fall through to MyMemory
    }
  }

  // 3. Try MyMemory public API with safe timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      params.text
    )}&langpair=${encodeURIComponent(detectedSourceLang)}|${encodeURIComponent(
      params.targetLang
    )}`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      const translated = data?.responseData?.translatedText;
      if (
        data?.responseStatus === 200 &&
        translated &&
        !translated.toUpperCase().includes("MYMEMORY WARNING")
      ) {
        return {
          ok: true,
          translatedText: translated,
          detectedSourceLang,
          provider: "mymemory",
        };
      }
    }
  } catch {
    // handle translation failure gracefully
  }

  // 4. Graceful offline fallback or explicit error if completely unreachable
  const targetLabel =
    SUPPORTED_LANGUAGES.find((l) => l.code === params.targetLang)?.label ??
    params.targetLang;
  return {
    ok: false,
    detectedSourceLang,
    error: `External translation provider unavailable for ${targetLabel}. Showing original comment (${detectedSourceLang.toUpperCase()}) — click Retry when online.`,
  };
}
