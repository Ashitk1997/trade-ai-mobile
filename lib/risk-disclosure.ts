/**
 * Risk disclosure shown in the moving strip at the top of the app. Same text as trade-ai-web/src/lib/risk-disclosure.ts: change both together. The F&O text is the wording SEBI
 * asked brokers to show (study of 25 January 2023). Check it with the CA or lawyer before going live, and after any
 * new SEBI circular.
 */
export const RISK_DISCLOSURE: Record<'en' | 'mr' | 'hi', { label: string; items: string[] }> = {
  en: {
    label: 'Risk disclosure',
    items: [
      'Investments in securities market are subject to market risks. Read all the related documents carefully before investing.',
      '9 out of 10 individual traders in the equity Futures and Options (F&O) segment incurred net losses. On average, loss makers registered a net trading loss close to ₹50,000, and spent an additional 28% of it as transaction costs. Source: SEBI study dated 25 January 2023 (FY 2021-22).',
      'Trade Nexus AI provides software tools and information only. It is not investment advice and does not promise or guarantee any returns.',
      'Backtest and past results do not indicate future returns. Algo and options trading carry a high level of risk; trade only with money you can afford to lose.',
    ],
  },
  mr: {
    label: 'जोखीम सूचना',
    items: [
      'सिक्युरिटीज मार्केटमधील गुंतवणूक बाजारातील जोखमींच्या अधीन आहे. गुंतवणूक करण्यापूर्वी सर्व संबंधित कागदपत्रे काळजीपूर्वक वाचा.',
      'इक्विटी फ्युचर्स आणि ऑप्शन्स (F&O) मधील 10 पैकी 9 वैयक्तिक ट्रेडर्सना निव्वळ तोटा झाला. तोटा झालेल्यांचा सरासरी निव्वळ तोटा सुमारे ₹50,000 होता, आणि त्यावर 28% जास्त खर्च व्यवहार शुल्कात गेला. स्रोत: SEBI अभ्यास, 25 जानेवारी 2023 (FY 2021-22).',
      'Trade Nexus AI फक्त सॉफ्टवेअर टूल्स आणि माहिती देते. हा गुंतवणूक सल्ला नाही आणि कोणत्याही परताव्याचे वचन किंवा हमी नाही.',
      'बॅकटेस्ट आणि मागील निकाल भविष्यातील परतावा दर्शवत नाहीत. अल्गो आणि ऑप्शन ट्रेडिंगमध्ये मोठी जोखीम असते; गमावणे परवडेल इतक्याच पैशाने ट्रेड करा.',
    ],
  },
  hi: {
    label: 'जोखिम सूचना',
    items: [
      'प्रतिभूति बाज़ार में निवेश बाज़ार जोखिमों के अधीन है। निवेश करने से पहले सभी संबंधित दस्तावेज़ ध्यान से पढ़ें।',
      'इक्विटी फ़्यूचर्स और ऑप्शंस (F&O) में 10 में से 9 व्यक्तिगत ट्रेडर्स को शुद्ध घाटा हुआ। घाटे वालों का औसत शुद्ध घाटा लगभग ₹50,000 था, और उस पर 28% अतिरिक्त खर्च लेन-देन शुल्क में गया। स्रोत: SEBI अध्ययन, 25 जनवरी 2023 (FY 2021-22)।',
      'Trade Nexus AI केवल सॉफ़्टवेयर टूल्स और जानकारी देता है। यह निवेश सलाह नहीं है और किसी भी रिटर्न का वादा या गारंटी नहीं है।',
      'बैकटेस्ट और पिछले नतीजे भविष्य के रिटर्न नहीं बताते। एल्गो और ऑप्शन ट्रेडिंग में बड़ा जोखिम है; उतने ही पैसे से ट्रेड करें जितना खोना सह सकें।',
    ],
  },
};
