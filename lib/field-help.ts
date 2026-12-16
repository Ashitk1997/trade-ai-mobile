/**
 * Info-tip text for fields that need explaining (SL and profit protection, auto-trade, Telegram, brokers,
 * manual trade, Fusion), in the app languages.
 * The same file lives in trade-ai-web/src/lib/field-help.ts: keep the two in step.
 */
export type AppLang = 'en' | 'mr' | 'hi';

export const APP_LANGS: AppLang[] = ['en', 'mr', 'hi'];

export const APP_LANG_LABEL: Record<AppLang, string> = { en: 'English', mr: 'मराठी', hi: 'हिन्दी' };

export function isAppLang(value: unknown): value is AppLang {
  return value === 'en' || value === 'mr' || value === 'hi';
}

type Text = Record<AppLang, string>;

const HELP = {
  // ── SL protection (loss guard) ──
  lgMain: {
    en: 'SL protection closes a losing trade a little before its SL, then re-enters with the same lot, SL and TP if the price comes back. Why: when the price only touches near the SL and turns, you lose a small amount instead of the full SL. It repeats until the original SL or TP is touched. Off by default.',
    mr: 'SL protection तोट्यातला trade SL च्या थोडं आधी बंद करतं, आणि price परत आला तर तोच lot, SL आणि TP घेऊन पुन्हा entry घेतं. का: price SL च्या जवळ येऊन परत फिरला तर पूर्ण SL ऐवजी थोडाच तोटा होतो. Original SL किंवा TP लागेपर्यंत हे चालू राहतं. Default बंद.',
    hi: 'SL protection घाटे वाला trade SL से थोड़ा पहले बंद करता है, और price वापस आए तो वही lot, SL और TP लेकर फिर entry लेता है. क्यों: price SL के पास आकर पलट जाए तो पूरे SL की जगह थोड़ा ही नुकसान होता है. Original SL या TP लगने तक यह चलता रहता है. Default बंद.',
  },
  lgMode: {
    en: 'How the early-exit distance is measured. "$ per 0.01 lot": a loss amount that grows with the lot size (0.02 lot = twice). "Pips": a fixed price distance past the entry.',
    mr: 'लवकर exit चं अंतर कसं मोजायचं. "$ per 0.01 lot": lot नुसार वाढणारी तोट्याची रक्कम (0.02 lot = दुप्पट). "Pips": entry पासून ठराविक price अंतर.',
    hi: 'जल्दी exit की दूरी कैसे नापें. "$ per 0.01 lot": lot के साथ बढ़ने वाली नुकसान की रकम (0.02 lot = दोगुना). "Pips": entry से तय price दूरी.',
  },
  lgUsd: {
    en: 'The trade closes when its loss reaches this many dollars for every 0.01 lot. Example XAUUSD: $1 per 0.01 lot = 1.00 in price, so BUY 4000 closes at 3999.',
    mr: 'प्रत्येक 0.01 lot मागे तोटा इतके डॉलर झाला की trade बंद होतो. उदाहरण XAUUSD: 0.01 lot ला $1 = price मध्ये 1.00, म्हणजे BUY 4000 हा 3999 ला बंद होतो.',
    hi: 'हर 0.01 lot पर नुकसान इतने डॉलर होते ही trade बंद होता है. उदाहरण XAUUSD: 0.01 lot पर $1 = price में 1.00, यानी BUY 4000 पर 3999 पर बंद.',
  },
  lgPips: {
    en: 'The trade closes when the price goes this many pips against it, measured from the entry. Example XAUUSD (1 pip = 0.1): 30 pips on BUY 4000 closes at 3997.',
    mr: 'Entry पासून price इतके pips उलटा गेला की trade बंद होतो. उदाहरण XAUUSD (1 pip = 0.1): BUY 4000 वर 30 pips म्हणजे 3997 ला बंद.',
    hi: 'Entry से price इतने pips उल्टा जाए तो trade बंद होता है. उदाहरण XAUUSD (1 pip = 0.1): BUY 4000 पर 30 pips यानी 3997 पर बंद.',
  },
  lgDelay: {
    en: 'After the early exit, the price must stay back past the exit level for this many seconds before the re-entry. Why: it avoids re-entering on a one-tick spike. Also the minimum wait before an AI re-entry.',
    mr: 'लवकर exit नंतर price इतके seconds exit level च्या पलीकडे टिकला तरच re-entry होते. का: एका tick च्या उडीवर re-entry होऊ नये म्हणून. AI re-entry साठी पण किमान इतकी वाट पाहिली जाते.',
    hi: 'जल्दी exit के बाद price इतने seconds exit level के पार टिके तभी re-entry होती है. क्यों: एक tick के उछाल पर re-entry न हो. AI re-entry के लिए भी कम से कम इतना इंतज़ार.',
  },
  lgAi: {
    en: 'After the early exit, while the price is between the original SL and the exit level, re-enter early if your Fusion agent agrees with the trade direction and the price has bounced at least 10 pips (1.0 on XAUUSD) from its worst point. Why: a better entry than waiting for the exit level. Needs the Fusion agent on with this symbol.',
    mr: 'लवकर exit नंतर price original SL आणि exit level च्या मध्ये असताना, तुमचा Fusion agent trade च्या दिशेशी सहमत असेल आणि price सगळ्यात खालच्या point पासून किमान 10 pips (XAUUSD वर 1.0) उसळला असेल, तर लवकर re-entry. का: exit level ची वाट न पाहता चांगल्या price ला entry. Fusion agent चालू आणि त्यात हा symbol हवा.',
    hi: 'जल्दी exit के बाद price original SL और exit level के बीच हो, आपका Fusion agent trade की दिशा से सहमत हो और price सबसे खराब point से कम से कम 10 pips (XAUUSD पर 1.0) उछला हो, तो जल्दी re-entry. क्यों: exit level का इंतज़ार किए बिना बेहतर price पर entry. Fusion agent चालू और उसमें यह symbol होना चाहिए.',
  },
  lgAiSl: {
    en: 'Stop-loss of the AI re-entry trade, in points from its entry. Example: re-entry BUY at 3991.5 with 5 points → SL 3986.5. This trade is not closed early; it ends at this SL or the TP.',
    mr: 'AI re-entry trade चा SL, त्याच्या entry पासून points मध्ये. उदाहरण: 3991.5 ला BUY re-entry, 5 points → SL 3986.5. हा trade लवकर बंद होत नाही; या SL ला किंवा TP ला संपतो.',
    hi: 'AI re-entry trade का SL, उसकी entry से points में. उदाहरण: 3991.5 पर BUY re-entry, 5 points → SL 3986.5. यह trade जल्दी बंद नहीं होता; इसी SL या TP पर खत्म होता है.',
  },
  lgAiScore: {
    en: 'How strongly Fusion must agree, on its −10 to +10 scale. 5 means BUY needs +5 or more and SELL needs −5 or less, from a score of the last 10 minutes. Higher = fewer but safer re-entries.',
    mr: 'Fusion किती ठामपणे सहमत हवा, त्याच्या −10 ते +10 scale वर. 5 म्हणजे BUY ला +5 किंवा जास्त आणि SELL ला −5 किंवा कमी, मागच्या 10 मिनिटांतला score. जास्त = कमी पण सुरक्षित re-entries.',
    hi: 'Fusion कितनी मज़बूती से सहमत हो, उसके −10 से +10 scale पर. 5 यानी BUY को +5 या ज़्यादा और SELL को −5 या कम, पिछले 10 मिनट का score. ज़्यादा = कम पर सुरक्षित re-entries.',
  },

  // ── Profit protection ──
  ppMain: {
    en: 'Profit protection watches the best price a trade reaches (its peak) and books profit when the price falls back from that peak. Why: a trade that was in profit does not turn into a loss. Off = the trade runs to its own SL or TP.',
    mr: 'Profit protection trade ने गाठलेली सगळ्यात चांगली price (peak) पाहतं आणि price त्या peak वरून परत आला की profit book करतं. का: फायद्यातला trade तोट्यात जाऊ नये. बंद = trade त्याच्या SL किंवा TP पर्यंत चालतो.',
    hi: 'Profit protection trade की सबसे अच्छी price (peak) देखता है और price उस peak से वापस आए तो profit book करता है. क्यों: फायदे वाला trade नुकसान में न जाए. बंद = trade अपने SL या TP तक चलता है.',
  },
  ppPreset: {
    en: 'Ready-made profiles. Off: nothing. Auto Trade style: books half at 50% pullback once the trade made half its SL distance. Telegram standard: keeps 75% of the peak, books half, re-enters. Ladder: also books 25% at TP1 and TP2. Custom: set every value yourself.',
    mr: 'तयार profiles. Off: काही नाही. Auto Trade style: trade ने SL अंतराच्या अर्ध्याइतका फायदा केल्यावर 50% परत आल्यास अर्धा book. Telegram standard: peak चा 75% राखतो, अर्धा book, re-entry. Ladder: TP1 आणि TP2 ला 25% पण book. Custom: सगळी values स्वतः ठेवा.',
    hi: 'तैयार profiles. Off: कुछ नहीं. Auto Trade style: trade ने SL दूरी का आधा फायदा किया तो 50% वापसी पर आधा book. Telegram standard: peak का 75% रखता है, आधा book, re-entry. Ladder: TP1 और TP2 पर 25% भी book. Custom: सब values खुद रखें.',
  },
  ppPeakLock: {
    en: 'How much of the peak profit to keep. 75% means: if the trade went 10 points into profit, book when it falls back to 7.5 points. Higher = books sooner, keeps more.',
    mr: 'Peak profit चा किती भाग राखायचा. 75% म्हणजे: trade 10 points फायद्यात गेला तर 7.5 points वर परत आल्यावर book. जास्त = लवकर book, जास्त राखतो.',
    hi: 'Peak profit का कितना हिस्सा रखना है. 75% यानी: trade 10 points फायदे में गया तो 7.5 points पर लौटते ही book. ज़्यादा = जल्दी book, ज़्यादा बचाता है.',
  },
  ppBookRetrace: {
    en: 'The pullback from the peak, as % of the profit, that triggers the first book. Blank = 100 − peak lock (75% lock → 25%). Example: peak +10 points, 25% → books at +7.5.',
    mr: 'पहिलं book होण्यासाठी peak वरून किती % परत यायला हवं (profit च्या %). रिकामं = 100 − peak lock (75% lock → 25%). उदाहरण: peak +10 points, 25% → +7.5 वर book.',
    hi: 'पहला book होने के लिए peak से कितना % वापस आना चाहिए (profit का %). खाली = 100 − peak lock (75% lock → 25%). उदाहरण: peak +10 points, 25% → +7.5 पर book.',
  },
  ppBookVolume: {
    en: 'How much of the open lots to close at the first book. 50% = half closes and the rest keeps running. 100% = close all. 0.01 lot always closes fully.',
    mr: 'पहिल्या book ला उघड्या lots पैकी किती बंद करायचे. 50% = अर्धे बंद, बाकी चालू राहतात. 100% = सगळे बंद. 0.01 lot नेहमी पूर्ण बंद होतो.',
    hi: 'पहले book पर खुले lots में से कितने बंद करें. 50% = आधे बंद, बाकी चलते रहते हैं. 100% = सब बंद. 0.01 lot हमेशा पूरा बंद होता है.',
  },
  ppFullRetrace: {
    en: 'If the price keeps falling back after the first book, close everything left at this pullback from the peak. Example: peak +10, 40% → close all at +6. 0 = off.',
    mr: 'पहिल्या book नंतरही price परत येत राहिला, तर peak वरून इतकं परत आल्यावर उरलेलं सगळं बंद. उदाहरण: peak +10, 40% → +6 वर सगळं बंद. 0 = बंद.',
    hi: 'पहले book के बाद भी price लौटता रहे, तो peak से इतना लौटने पर बचा हुआ सब बंद. उदाहरण: peak +10, 40% → +6 पर सब बंद. 0 = बंद.',
  },
  ppMinPeak: {
    en: 'Profit protection starts only after the trade has gone this far into profit. Why: small noise near the entry should not book a tiny profit. "Fixed points" = a price distance; "% of SL risk" = part of the entry-to-SL distance (50% with a 10-point SL = 5 points).',
    mr: 'Trade इतका फायद्यात गेल्यानंतरच profit protection सुरू होतं. का: entry जवळच्या छोट्या हालचालीवर अगदी छोटा profit book होऊ नये. "Fixed points" = ठराविक price अंतर; "% of SL risk" = entry ते SL अंतराचा भाग (10 point SL ला 50% = 5 points).',
    hi: 'Trade इतना फायदे में जाने के बाद ही profit protection शुरू होता है. क्यों: entry के पास छोटी हलचल पर बहुत छोटा profit book न हो. "Fixed points" = तय price दूरी; "% of SL risk" = entry से SL दूरी का हिस्सा (10 point SL पर 50% = 5 points).',
  },
  ppReentry: {
    en: 'After the whole position is booked, open the trade again when the price goes past the previous peak. Why: catch the trend if it continues. Stops at the max cycles, at the TP (with "Until TP only") or if the price moves back to the signal SL side.',
    mr: 'पूर्ण position book झाल्यावर price मागच्या peak च्या पुढे गेला की trade पुन्हा उघडतो. का: trend पुढे चालू राहिला तर तो पकडता यावा. Max cycles, TP ("Until TP only" सह) किंवा price signal SL कडे परत गेला तर थांबतं.',
    hi: 'पूरी position book होने के बाद price पिछले peak के पार जाए तो trade फिर खोलता है. क्यों: trend आगे चले तो उसे पकड़ सकें. Max cycles, TP ("Until TP only" के साथ) या price signal SL की तरफ लौटे तो रुकता है.',
  },
  reSlSymbol: {
    en: 'A separate re-entry stop-loss for each symbol, in points from the entry price. Example: XAUUSD 5, BTCUSD 50, XAGUSD 0.3. A symbol that is not listed uses the general re-entry SL.',
    mr: 'प्रत्येक symbol साठी वेगळा re-entry SL, entry price पासून points मध्ये. उदाहरण: XAUUSD 5, BTCUSD 50, XAGUSD 0.3. यादीत नसलेल्या symbol ला सामान्य re-entry SL लागतो.',
    hi: 'हर symbol के लिए अलग re-entry SL, entry price से points में. उदाहरण: XAUUSD 5, BTCUSD 50, XAGUSD 0.3. जो symbol सूची में नहीं है, उस पर सामान्य re-entry SL लगता है.',
  },
  ppReentrySl: {
    en: 'Stop-loss of a profit-protection re-entry, in points from its entry. Small = little risk on the re-entry.',
    mr: 'Profit protection re-entry चा SL, entry पासून points मध्ये. कमी = re-entry वर कमी risk.',
    hi: 'Profit protection re-entry का SL, entry से points में. कम = re-entry पर कम risk.',
  },
  ppMaxCycles: {
    en: 'How many times it may book and re-enter on one signal. 0 = no limit (until the TP or the SL side).',
    mr: 'एका signal वर किती वेळा book करून पुन्हा entry घ्यायची. 0 = मर्यादा नाही (TP किंवा SL बाजू लागेपर्यंत).',
    hi: 'एक signal पर कितनी बार book करके फिर entry लें. 0 = कोई सीमा नहीं (TP या SL तरफ़ लगने तक).',
  },
  ppReentryVolume: {
    en: 'On: the re-entry uses the lot size that was closed in the last book. Off: it uses the original lot size.',
    mr: 'चालू: re-entry मागच्या book मध्ये बंद झालेल्या lot इतकीच. बंद: original lot size.',
    hi: 'चालू: re-entry पिछले book में बंद हुए lot जितनी. बंद: original lot size.',
  },
  ppUntilTp: {
    en: 'On: once the price reaches the signal TP, the cycle ends and there are no more re-entries.',
    mr: 'चालू: price signal च्या TP ला पोहोचला की cycle संपते, पुढे re-entry होत नाही.',
    hi: 'चालू: price signal के TP पर पहुँचते ही cycle खत्म, आगे re-entry नहीं.',
  },
  ppLadder: {
    en: 'Also book part of the lots at TP1 and TP2 (25% each by default) when the signal has them. Why: lock profit in steps on the way to the final TP.',
    mr: 'Signal मध्ये TP1 आणि TP2 असतील तर तिथे पण lots चा भाग book (default प्रत्येकी 25%). का: final TP कडे जाताना टप्प्याटप्प्याने profit राखणे.',
    hi: 'Signal में TP1 और TP2 हों तो वहाँ भी lots का हिस्सा book (default हर एक 25%). क्यों: final TP तक जाते हुए क़दम-क़दम पर profit बचाना.',
  },
  ppKeepTp: {
    en: 'On: the signal TP is also placed on the broker, so the broker closes the trade at TP even if this app is offline. Once the price reaches the TP the cycle ends, with no more re-entries.',
    mr: 'चालू: signal चा TP broker वर पण ठेवला जातो, त्यामुळे app बंद असलं तरी broker TP ला trade बंद करतो. Price TP ला पोहोचला की cycle संपते, पुढे re-entry नाही.',
    hi: 'चालू: signal का TP broker पर भी रखा जाता है, इसलिए app बंद हो तब भी broker TP पर trade बंद करता है. Price TP पर पहुँचते ही cycle खत्म, आगे re-entry नहीं.',
  },
  ppOpposite: {
    en: 'On: if the price goes back to the signal SL while waiting to re-enter, the cycle ends. Why: the idea of the signal has failed, so no new trade.',
    mr: 'चालू: re-entry ची वाट पाहत असताना price signal च्या SL पर्यंत परत गेला तर cycle संपते. का: signal ची कल्पना फसली, म्हणून नवीन trade नाही.',
    hi: 'चालू: re-entry का इंतज़ार करते समय price signal के SL तक लौटे तो cycle खत्म. क्यों: signal का आइडिया फेल हुआ, इसलिए नया trade नहीं.',
  },

  // ── Auto-trade ──
  atRunMode: {
    en: 'What the engine does when started. MT5 only: places trades. Telegram only: sends signals, no trades. Both: trades and sends signals. Off: only saves the settings.',
    mr: 'Start केल्यावर engine काय करेल. MT5 only: trades घेतो. Telegram only: फक्त signals पाठवतो, trade नाही. Both: trade आणि signals दोन्ही. Off: फक्त settings save.',
    hi: 'Start करने पर engine क्या करेगा. MT5 only: trades लेता है. Telegram only: सिर्फ signals भेजता है, trade नहीं. Both: trade और signals दोनों. Off: सिर्फ settings save.',
  },
  atVolume: {
    en: 'Lot size of each bot trade. With pyramid layers on, every added layer uses this lot too. Locked while capital growth mode sets the lot.',
    mr: 'Bot च्या प्रत्येक trade चा lot. Pyramid layers चालू असतील तर प्रत्येक नवीन layer पण इतक्याच lot चा. Capital growth mode lot ठरवत असताना हे बंद असतं.',
    hi: 'Bot के हर trade का lot. Pyramid layers चालू हों तो हर नई layer भी इसी lot की. Capital growth mode lot तय करता हो तब यह बंद रहता है.',
  },
  atMaxSl: {
    en: 'The largest stop-loss allowed, in price points from the entry. The strategy may use a smaller SL from the chart structure, never a bigger one. XAUUSD: 10 points = 10.00 in price.',
    mr: 'Entry पासून जास्तीत जास्त किती points चा SL चालेल. Strategy chart वरून लहान SL घेऊ शकते, पण यापेक्षा मोठा कधीच नाही. XAUUSD: 10 points = price मध्ये 10.00.',
    hi: 'Entry से ज़्यादा से ज़्यादा कितने points का SL चलेगा. Strategy chart से छोटा SL ले सकती है, पर इससे बड़ा कभी नहीं. XAUUSD: 10 points = price में 10.00.',
  },
  atTargets: {
    en: 'Take-profit distances in points from the entry for target 1, 2 and 3. 0 = use the target the strategy calculates.',
    mr: 'Target 1, 2 आणि 3 साठी entry पासून TP चं अंतर points मध्ये. 0 = strategy ने मोजलेला target वापरा.',
    hi: 'Target 1, 2 और 3 के लिए entry से TP की दूरी points में. 0 = strategy का निकाला हुआ target.',
  },
  atTrailBuffer: {
    en: 'Extra gap, in points, the strategy keeps between a trailing SL and the level it follows (a swing or an average), so a small wick does not hit the SL.',
    mr: 'Trailing SL आणि तो ज्या level मागे जातो (swing किंवा average) त्यांच्यात strategy ठेवत असलेलं जादा अंतर, points मध्ये. का: छोट्या wick ने SL लागू नये.',
    hi: 'Trailing SL और जिस level के पीछे वह चलता है (swing या average) उनके बीच strategy जो अतिरिक्त दूरी रखती है, points में. क्यों: छोटी wick से SL न लगे.',
  },
  atTrailing: {
    en: 'Target trailing, the same exits as the backtest: as the trade gains, the broker SL moves up to lock "Peak lock %" of the best open profit. While this is on, the profit protection presets are off.',
    mr: 'Target trailing, backtest सारखेच exits: trade फायद्यात जाईल तसा broker वरचा SL सरकतो आणि सगळ्यात जास्त open profit चा "Peak lock %" भाग राखतो. हे चालू असताना profit protection presets बंद असतात.',
    hi: 'Target trailing, backtest जैसे ही exits: trade फायदे में जाए वैसे broker का SL खिसकता है और सबसे ज़्यादा open profit का "Peak lock %" हिस्सा बचाता है. यह चालू हो तब profit protection presets बंद रहते हैं.',
  },
  atTrailLock: {
    en: 'Share of the best open profit the trailing SL locks. 50%: the trade was +20 points at best → SL at +10.',
    mr: 'सगळ्यात जास्त open profit चा किती भाग trailing SL राखतो. 50%: trade जास्तीत जास्त +20 points → SL +10 वर.',
    hi: 'सबसे ज़्यादा open profit का कितना हिस्सा trailing SL बचाता है. 50%: trade ज़्यादा से ज़्यादा +20 points → SL +10 पर.',
  },
  atMinBook: {
    en: 'When the price falls back from its peak, the SL still books at least this many points from the entry. 0 = off.',
    mr: 'Price peak वरून परत आला तरी SL entry पासून किमान इतके points profit राखतो. 0 = बंद.',
    hi: 'Price peak से लौटे तब भी SL entry से कम से कम इतने points profit बचाता है. 0 = बंद.',
  },
  atPyramid: {
    en: 'Add more trades in the same direction as the price moves in your favour. The first trade keeps the strategy SL. Why: a bigger position when the trend is working.',
    mr: 'Price तुमच्या बाजूने जाईल तसे त्याच दिशेने आणखी trades जोडणे. पहिला trade strategy चा SL ठेवतो. का: trend चालत असताना position मोठी करणे.',
    hi: 'Price आपकी तरफ़ जाए वैसे उसी दिशा में और trades जोड़ना. पहला trade strategy का SL रखता है. क्यों: trend चल रहा हो तो position बड़ी करना.',
  },
  atMaxLayers: {
    en: 'Total number of pyramid entries, the first trade included. 3 = the first trade plus up to 2 adds.',
    mr: 'Pyramid मध्ये एकूण किती entries, पहिला trade धरून. 3 = पहिला trade आणि जास्तीत जास्त 2 जोड.',
    hi: 'Pyramid में कुल कितनी entries, पहला trade मिलाकर. 3 = पहला trade और ज़्यादा से ज़्यादा 2 जोड़.',
  },
  atLayerStep: {
    en: 'How many points the price must move in your favour from the last layer before the next one is added.',
    mr: 'पुढचा layer जोडण्याआधी मागच्या layer पासून price तुमच्या बाजूने किती points जायला हवा.',
    hi: 'अगली layer जोड़ने से पहले पिछली layer से price आपकी तरफ़ कितने points जाना चाहिए.',
  },
  atEarlyExit: {
    en: 'Close the trade at market as soon as its floating profit reaches this amount (account currency). 0 = off.',
    mr: 'Trade चा चालू profit इतकी रक्कम (account currency) झाला की लगेच market ला बंद. 0 = बंद.',
    hi: 'Trade का चालू profit इतनी रकम (account currency) होते ही तुरंत market पर बंद. 0 = बंद.',
  },
  atOpposite: {
    en: 'Close the open bot trade when the strategy gives a signal in the other direction.',
    mr: 'Strategy ने उलट्या दिशेचा signal दिला की bot चा उघडा trade बंद.',
    hi: 'Strategy उल्टी दिशा का signal दे तो bot का खुला trade बंद.',
  },
  atDailyCap: {
    en: 'Stop new entries for the day (IST) once today’s closed profit reaches this many price points. Open trades are not touched. 0 = off.',
    mr: 'आजचा बंद झालेला profit इतके price points झाला की दिवसभर (IST) नवीन entries बंद. उघडे trades तसेच राहतात. 0 = बंद.',
    hi: 'आज का बंद हुआ profit इतने price points होते ही दिन भर (IST) नई entries बंद. खुले trades वैसे ही रहते हैं. 0 = बंद.',
  },
  atGrowth: {
    en: 'Capital growth mode: many small trades in parallel, each closed at a small dollar profit. Built for MRPC Scalp. Trailing and pyramid are off in this mode.',
    mr: 'Capital growth mode: एकाच वेळी अनेक छोटे trades, प्रत्येक थोड्या डॉलर profit ला बंद. MRPC Scalp साठी बनवलेलं. या mode मध्ये trailing आणि pyramid बंद.',
    hi: 'Capital growth mode: एक साथ कई छोटे trades, हर एक थोड़े डॉलर profit पर बंद. MRPC Scalp के लिए बना. इस mode में trailing और pyramid बंद.',
  },
  atGrowthProfit: {
    en: 'Each growth trade closes when its profit reaches this many dollars.',
    mr: 'प्रत्येक growth trade चा profit इतके डॉलर झाला की तो बंद होतो.',
    hi: 'हर growth trade का profit इतने डॉलर होते ही वह बंद होता है.',
  },
  atGrowthMaxOpen: {
    en: 'The most growth trades open at the same time.',
    mr: 'एकाच वेळी जास्तीत जास्त किती growth trades उघडे राहू शकतात.',
    hi: 'एक साथ ज़्यादा से ज़्यादा कितने growth trades खुले रह सकते हैं.',
  },
  atGrowthBaseLot: {
    en: 'Lot of each growth trade before any equity step-up. With "Scale lot from broker equity" off, this lot is always used.',
    mr: 'Equity नुसार वाढ होण्याआधी प्रत्येक growth trade चा lot. "Scale lot from broker equity" बंद असेल तर नेहमी हाच lot.',
    hi: 'Equity के हिसाब से बढ़ने से पहले हर growth trade का lot. "Scale lot from broker equity" बंद हो तो हमेशा यही lot.',
  },
  atGrowthTiers: {
    en: 'Raise the lot as the account equity grows, in fixed steps. Off = always the base lot.',
    mr: 'Account equity वाढेल तसा lot ठराविक टप्प्यांनी वाढवणे. बंद = नेहमी base lot.',
    hi: 'Account equity बढ़े वैसे lot तय क़दमों में बढ़ाना. बंद = हमेशा base lot.',
  },
  atGrowthContinuous: {
    en: 'When a slot is empty, look for a new entry about every 12 seconds, and let the M5 momentum robot fill it when the full scan says HOLD.',
    mr: 'एखादी जागा रिकामी असेल तर दर सुमारे 12 seconds ला नवीन entry शोधणे; पूर्ण scan HOLD सांगत असेल तर M5 momentum robot ती भरतो.',
    hi: 'कोई जगह खाली हो तो लगभग हर 12 seconds नई entry ढूँढना; पूरा scan HOLD कहे तो M5 momentum robot उसे भरता है.',
  },
  atGrowthFlip: {
    en: 'When the live M5 direction turns against the open trades for about 18 seconds, close all bot trades. Why: do not hold a basket against the new direction.',
    mr: 'Live M5 ची दिशा सुमारे 18 seconds उघड्या trades च्या विरुद्ध राहिली तर bot चे सगळे trades बंद. का: नवीन दिशेच्या विरुद्ध trades धरून ठेवू नयेत.',
    hi: 'Live M5 की दिशा लगभग 18 seconds खुले trades के उलट रहे तो bot के सब trades बंद. क्यों: नई दिशा के उलट trades न पकड़े रहें.',
  },
  atChatId: {
    en: 'Send this strategy’s Telegram alerts to another chat or group. Empty = the server’s default group. The bot must be a member of that chat.',
    mr: 'या strategy चे Telegram alerts दुसऱ्या chat किंवा group ला पाठवणे. रिकामं = server चा default group. Bot त्या chat मध्ये member असायला हवा.',
    hi: 'इस strategy के Telegram alerts किसी दूसरे chat या group को भेजना. खाली = server का default group. Bot उस chat में member होना चाहिए.',
  },

  // ── Telegram signals ──
  tgEntryTol: {
    en: 'If the signal entry is within this many points of the current price, the trade opens at market. Farther away, a limit or stop order waits at the entry (a breakout BUY above the price = Buy Stop).',
    mr: 'Signal ची entry सध्याच्या price पासून इतक्या points च्या आत असेल तर trade market ला उघडतो. त्यापेक्षा दूर असेल तर entry वर limit किंवा stop order ठेवली जाते (price च्या वरचा breakout BUY = Buy Stop).',
    hi: 'Signal की entry मौजूदा price से इतने points के अंदर हो तो trade market पर खुलता है. उससे दूर हो तो entry पर limit या stop order रखा जाता है (price के ऊपर breakout BUY = Buy Stop).',
  },
  tgTrail: {
    en: 'SL trail: the SL moves with the profit in steps, and no fixed TP is set. Off: the signal TP is used.',
    mr: 'SL trail: profit वाढेल तसा SL टप्प्याटप्प्याने सरकतो, आणि ठराविक TP ठेवला जात नाही. बंद: signal चा TP वापरला जातो.',
    hi: 'SL trail: profit बढ़े वैसे SL क़दम-क़दम पर खिसकता है, और तय TP नहीं रखा जाता. बंद: signal का TP इस्तेमाल होता है.',
  },
  tgTrailStart: {
    en: 'The trail starts once the trade has been this many points in profit, and every further step of this size moves the SL again. Example BUY 4000, start 20, step 5: at 4020 the SL goes to 4005; at 4040 to 4010.',
    mr: 'Trade इतके points फायद्यात गेल्यावर trail सुरू होतो, आणि पुढच्या प्रत्येक इतक्याच वाढीला SL पुन्हा सरकतो. उदाहरण BUY 4000, start 20, step 5: 4020 ला SL 4005; 4040 ला 4010.',
    hi: 'Trade इतने points फायदे में जाने पर trail शुरू होता है, और आगे हर इतनी बढ़त पर SL फिर खिसकता है. उदाहरण BUY 4000, start 20, step 5: 4020 पर SL 4005; 4040 पर 4010.',
  },
  tgTrailStep: {
    en: 'How many points the SL moves each time: upside for BUY trades, downside for SELL trades.',
    mr: 'प्रत्येक वेळी SL किती points सरकतो: BUY trades साठी upside, SELL trades साठी downside.',
    hi: 'हर बार SL कितने points खिसकता है: BUY trades के लिए upside, SELL trades के लिए downside.',
  },
  tgSmart: {
    en: 'Smart Order: besides the signal’s own order, place one more order at the signal entry with your own lot, SL and TP points. Signal edits never change it. Needs a hedging MT5 account.',
    mr: 'Smart Order: signal च्या order सोबत signal च्या entry वर आणखी एक order, तुमच्या स्वतःच्या lot, SL आणि TP points ने. Signal मधले बदल यावर लागत नाहीत. Hedging MT5 account लागतं.',
    hi: 'Smart Order: signal के order के साथ signal की entry पर एक और order, आपके अपने lot, SL और TP points से. Signal के बदलाव इस पर नहीं लगते. Hedging MT5 account चाहिए.',
  },
  tgSmartLevels: {
    en: 'Lot, SL and TP of the Smart Order. SL and TP are points from the signal entry. Example BUY entry 4000, SL 5, TP 10 → SL 3995, TP 4010.',
    mr: 'Smart Order चा lot, SL आणि TP. SL आणि TP signal च्या entry पासून points मध्ये. उदाहरण BUY entry 4000, SL 5, TP 10 → SL 3995, TP 4010.',
    hi: 'Smart Order का lot, SL और TP. SL और TP signal की entry से points में. उदाहरण BUY entry 4000, SL 5, TP 10 → SL 3995, TP 4010.',
  },
  tgLadderPct: {
    en: 'Share of the entry lots to close when the price reaches TP1 (or TP2). The rest keeps running toward the final TP.',
    mr: 'Price TP1 (किंवा TP2) ला पोहोचल्यावर entry lots पैकी किती % बंद करायचे. बाकीचे final TP कडे चालू राहतात.',
    hi: 'Price TP1 (या TP2) पर पहुँचने पर entry lots में से कितने % बंद करें. बाकी final TP की तरफ़ चलते रहते हैं.',
  },

  // ── Broker account: daily profit lock ──
  bkLockStart: {
    en: 'Daily profit lock: it starts once today’s profit on this account reaches this amount, then follows the day’s best profit. It covers every trade on the account. 0 = off.',
    mr: 'Daily profit lock: या account वरचा आजचा profit इतका झाला की lock सुरू होतो, आणि मग दिवसाच्या सगळ्यात जास्त profit च्या मागे जातो. Account वरच्या सगळ्या trades ना लागू. 0 = बंद.',
    hi: 'Daily profit lock: इस account का आज का profit इतना होते ही lock शुरू होता है, फिर दिन के सबसे ज़्यादा profit के पीछे चलता है. Account के सभी trades पर लागू. 0 = बंद.',
  },
  bkLockGiveback: {
    en: 'How much of the day’s best profit you allow to give back. Start $50, 30%: best $120 → if profit falls to $84, every trade closes and new trades stop until tomorrow (IST).',
    mr: 'दिवसाच्या सगळ्यात जास्त profit पैकी किती परत जाऊ द्यायचं. Start $50, 30%: सगळ्यात जास्त $120 → profit $84 पर्यंत आला की सगळे trades बंद आणि उद्यापर्यंत (IST) नवीन trades बंद.',
    hi: 'दिन के सबसे ज़्यादा profit में से कितना वापस जाने दें. Start $50, 30%: सबसे ज़्यादा $120 → profit $84 तक आया तो सब trades बंद और कल तक (IST) नए trades बंद.',
  },
  bkLockKeep: {
    en: 'On: when the lock is hit, open trades close once and the profit is booked, but new trades are not stopped; the lock re-arms lower at once.',
    mr: 'चालू: lock लागला की उघडे trades एकदा बंद होऊन profit book होतो, पण नवीन trades थांबत नाहीत; lock लगेच खालच्या level ला पुन्हा लागू होतो.',
    hi: 'चालू: lock लगने पर खुले trades एक बार बंद होकर profit book होता है, पर नए trades रुकते नहीं; lock तुरंत नीचे के level पर फिर लग जाता है.',
  },

  // ── Manual trade ──
  mtOrderType: {
    en: 'Market: opens now at the current price. Limit: waits for a better price (BUY below / SELL above the price). Stop: waits for a breakout (BUY above / SELL below). Stop limit: when the trigger price is hit, a limit order is placed.',
    mr: 'Market: आत्ताच सध्याच्या price ला उघडतो. Limit: चांगल्या price ची वाट (BUY price च्या खाली / SELL वर). Stop: breakout ची वाट (BUY वर / SELL खाली). Stop limit: trigger price लागली की limit order ठेवली जाते.',
    hi: 'Market: अभी मौजूदा price पर खुलता है. Limit: बेहतर price का इंतज़ार (BUY price के नीचे / SELL ऊपर). Stop: breakout का इंतज़ार (BUY ऊपर / SELL नीचे). Stop limit: trigger price लगते ही limit order रखा जाता है.',
  },

  // ── Fusion agent ──
  fuWeights: {
    en: 'How much each source counts in the Fusion score: Technical (chart), News and Social. The three together should make 1.0; a higher weight gives that source more say.',
    mr: 'Fusion score मध्ये प्रत्येक source किती मोजला जातो: Technical (chart), News आणि Social. तिघांची बेरीज 1.0 असावी; जास्त weight म्हणजे त्या source चं जास्त वजन.',
    hi: 'Fusion score में हर source कितना गिना जाता है: Technical (chart), News और Social. तीनों का जोड़ 1.0 होना चाहिए; ज़्यादा weight यानी उस source की ज़्यादा अहमियत.',
  },
  fuTimeframes: {
    en: 'The chart timeframes the auto scan checks for new BUY/SELL alerts. More timeframes = more alerts.',
    mr: 'Auto scan नवीन BUY/SELL alerts साठी कोणते chart timeframes तपासतो. जास्त timeframes = जास्त alerts.',
    hi: 'Auto scan नए BUY/SELL alerts के लिए कौन से chart timeframes देखता है. ज़्यादा timeframes = ज़्यादा alerts.',
  },
  fuMinStudy: {
    en: 'A journal pattern is used only after it has been studied at least this many times. Higher = only well-tested patterns.',
    mr: 'Journal मधला pattern किमान इतक्या वेळा study झाल्यावरच वापरला जातो. जास्त = फक्त चांगले तपासलेले patterns.',
    hi: 'Journal का pattern कम से कम इतनी बार study होने के बाद ही इस्तेमाल होता है. ज़्यादा = सिर्फ अच्छे से जाँचे patterns.',
  },
  fuIntelInterval: {
    en: 'How often, in minutes, the market direction and range (INTEL) is checked for a Telegram message.',
    mr: 'Telegram message साठी market ची दिशा आणि range (INTEL) किती मिनिटांनी तपासायची.',
    hi: 'Telegram message के लिए market की दिशा और range (INTEL) कितने मिनट में जाँचें.',
  },
  fuIntelCooldown: {
    en: 'The shortest gap, in minutes, between two messages about the same thing. Why: no repeated messages.',
    mr: 'एकाच गोष्टीबद्दलच्या दोन messages मध्ये कमीत कमी किती मिनिटांचं अंतर. का: तेच message पुन्हा पुन्हा येऊ नये.',
    hi: 'एक ही बात के दो messages के बीच कम से कम कितने मिनट का अंतर. क्यों: वही message बार-बार न आए.',
  },
  fuMt5: {
    en: 'When a new Fusion BUY/SELL alert is saved, place the trade on the MT5 accounts below, with their lots and the profit protection settings here.',
    mr: 'नवीन Fusion BUY/SELL alert save झाला की खालच्या MT5 accounts वर trade घेणे, त्यांच्या lots आणि इथल्या profit protection settings सह.',
    hi: 'नया Fusion BUY/SELL alert save होते ही नीचे के MT5 accounts पर trade लेना, उनके lots और यहाँ की profit protection settings के साथ.',
  },
} satisfies Record<string, Text>;

export type FieldHelpKey = keyof typeof HELP;

export function fieldHelp(key: FieldHelpKey, lang: AppLang): string {
  return HELP[key][lang] || HELP[key].en;
}

/** "What is this?" label of the info icon, for screen readers. */
export const INFO_TIP_LABEL: Text = { en: 'What is this?', mr: 'हे काय आहे?', hi: 'यह क्या है?' };
