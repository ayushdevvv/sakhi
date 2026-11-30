const replies = {
  en: {
    task: "Your group leader shares work after an order is confirmed. Open My Work to see assignments. If nothing appears, ask your leader to invite the email you use here into the SHG.",
    progress: "Open your assignment and choose Update my progress. Enter only the quantity you have completed. Your update is saved to this device when offline and sent when the connection returns.",
    earnings: "Your earnings are calculated from accepted work and the agreed rate. Payouts appear after the group completes its approval process. Financial balances need an internet connection to refresh.",
    availability: "Use Today's availability to tell your group whether you can take work today. Set your daily capacity and available hours in your profile first.",
    order: "A group leader records the buyer, product, quantity and delivery date. The group reviews the cost and quote before accepting the order.",
    allocation: "The group leader chooses an order and planning window to prepare a fair work proposal. Members review and accept their own assignments. The leader activates the plan after the required acceptances.",
    quality: "A group inspector checks submitted work. Only the quantity marked as accepted is added to the official earnings record. Photo suggestions do not replace a human quality decision.",
    invite: "A member can create a profile with their own email first. The group leader must then invite that same email. Open the invitation link and sign in again to connect the profile to the group.",
    offline: "You can view the last saved task list and record progress without a connection. Updates wait on this device and sync when internet returns. New assignments and current earnings need a connection.",
    language: "Choose English, Hindi or Kannada from the language menu at the top of the workspace. Your choice is saved to your account for the next visit.",
    login: "Use the email address and password you registered with. If your leader invited you, open the invitation link first, set your password and then sign in.",
    help: "I can help with orders, fair work sharing, quality checks, progress updates, availability and earnings. Tell me which part you need help with.",
  },
  hi: {
    task: "ऑर्डर तय होने के बाद आपकी समूह प्रमुख आपको काम बाँटती हैं। अपना काम देखने के लिए मेरा काम खोलें। काम न दिखे तो समूह प्रमुख से कहें कि वे इसी ईमेल को अपने समूह में आमंत्रित करें।",
    progress: "अपना काम खोलें और मेरी प्रगति दर्ज करें चुनें। केवल उतनी मात्रा लिखें जितना काम पूरा हुआ है। इंटरनेट न होने पर अपडेट इसी फ़ोन में सुरक्षित रहेगा और कनेक्शन लौटने पर भेज दिया जाएगा।",
    earnings: "आपकी कमाई स्वीकृत काम और तय दर के आधार पर निकलती है। समूह की मंज़ूरी के बाद भुगतान दिखेगा। सही राशि देखने के लिए इंटरनेट कनेक्शन ज़रूरी है।",
    availability: "आज की उपलब्धता में बताएं कि आप आज काम कर सकती हैं या नहीं। पहले अपनी रोज़ की क्षमता और काम के घंटे दर्ज करें।",
    order: "समूह प्रमुख ग्राहक, उत्पाद, मात्रा और डिलीवरी तारीख दर्ज करती हैं। ऑर्डर स्वीकार करने से पहले समूह लागत और कीमत की जाँच करता है।",
    allocation: "समूह प्रमुख ऑर्डर और समय चुनकर काम बाँटने का प्रस्ताव बनाती हैं। हर सदस्य अपना काम देखकर उसे स्वीकार करती हैं। ज़रूरी स्वीकृति मिलने के बाद समूह प्रमुख काम शुरू करती हैं।",
    quality: "समूह की अधिकृत जाँचकर्ता जमा किए गए काम की जाँच करती हैं। केवल स्वीकृत मात्रा ही कमाई के आधिकारिक खाते में जुड़ती है। तस्वीर से मिली सलाह अंतिम गुणवत्ता जाँच की जगह नहीं लेती।",
    invite: "सदस्य पहले अपने ईमेल से प्रोफ़ाइल बना सकती हैं। इसके बाद समूह प्रमुख को उसी ईमेल पर आमंत्रण भेजना होगा। आमंत्रण लिंक खोलें और समूह से जुड़ने के बाद दोबारा लॉग इन करें।",
    offline: "बिना इंटरनेट के आप पहले से सहेजी गई काम की सूची देख सकती हैं और प्रगति दर्ज कर सकती हैं। अपडेट इसी फ़ोन में रुके रहेंगे और इंटरनेट आने पर भेजे जाएँगे। नए काम और ताज़ी कमाई देखने के लिए इंटरनेट चाहिए।",
    language: "कार्य क्षेत्र के ऊपर दिए भाषा मेनू से हिन्दी, English या ಕನ್ನಡ चुनें। आपकी पसंद अगले उपयोग के लिए खाते में सहेजी जाती है।",
    login: "अपने पंजीकृत ईमेल और पासवर्ड से लॉग इन करें। आमंत्रण मिला है तो पहले लिंक खोलें, पासवर्ड बनाएँ और फिर लॉग इन करें।",
    help: "मैं ऑर्डर, उचित काम बाँटने, गुणवत्ता जाँच, प्रगति, उपलब्धता और कमाई में मदद कर सकती हूँ। बताएं किस चीज़ में सहायता चाहिए।",
  },
  kn: {
    task: "ಆದೇಶ ದೃಢವಾದ ನಂತರ ನಿಮ್ಮ ಗುಂಪಿನ ನಾಯಕಿ ಕೆಲಸ ಹಂಚುತ್ತಾರೆ. ನಿಮ್ಮ ಕೆಲಸ ನೋಡಲು ನನ್ನ ಕೆಲಸ ತೆರೆಯಿರಿ. ಕೆಲಸ ಕಾಣದಿದ್ದರೆ ನಿಮ್ಮ ಇಮೇಲ್‌ಗೆ ಗುಂಪಿನ ಆಹ್ವಾನ ಕಳುಹಿಸಲು ನಾಯಕಿಗೆ ತಿಳಿಸಿ.",
    progress: "ನಿಮ್ಮ ಕೆಲಸವನ್ನು ತೆರೆಯಿರಿ ಮತ್ತು ನನ್ನ ಪ್ರಗತಿಯನ್ನು ನವೀಕರಿಸಿ ಆಯ್ಕೆಮಾಡಿ. ಪೂರ್ಣಗೊಳಿಸಿದ ಪ್ರಮಾಣವನ್ನಷ್ಟೇ ನಮೂದಿಸಿ. ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದರೆ ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿಯುತ್ತದೆ ಮತ್ತು ಸಂಪರ್ಕ ಬಂದಾಗ ಕಳುಹಿಸಲಾಗುತ್ತದೆ.",
    earnings: "ನಿಮ್ಮ ಆದಾಯ ಅಂಗೀಕೃತ ಕೆಲಸ ಮತ್ತು ಒಪ್ಪಿದ ದರದ ಆಧಾರದ ಮೇಲೆ ಲೆಕ್ಕಿಸಲಾಗುತ್ತದೆ. ಗುಂಪಿನ ಅನುಮೋದನೆಯ ನಂತರ ಪಾವತಿ ಕಾಣಿಸುತ್ತದೆ. ಹೊಸ ಹಣಕಾಸು ವಿವರಗಳಿಗೆ ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯವಿದೆ.",
    availability: "ಇಂದಿನ ಲಭ್ಯತೆಯಲ್ಲಿ ನೀವು ಕೆಲಸಕ್ಕೆ ಲಭ್ಯವಿದ್ದೀರಾ ಎಂದು ತಿಳಿಸಿ. ಮೊದಲು ದಿನದ ಸಾಮರ್ಥ್ಯ ಮತ್ತು ಕೆಲಸದ ಗಂಟೆಗಳನ್ನು ನಮೂದಿಸಿ.",
    order: "ಗುಂಪಿನ ನಾಯಕಿ ಖರೀದಿದಾರರು, ಉತ್ಪನ್ನ, ಪ್ರಮಾಣ ಮತ್ತು ವಿತರಣಾ ದಿನಾಂಕವನ್ನು ದಾಖಲಿಸುತ್ತಾರೆ. ಆದೇಶ ಸ್ವೀಕರಿಸುವ ಮೊದಲು ಗುಂಪು ವೆಚ್ಚ ಮತ್ತು ಬೆಲೆಯನ್ನು ಪರಿಶೀಲಿಸುತ್ತದೆ.",
    allocation: "ಗುಂಪಿನ ನಾಯಕಿ ಆದೇಶ ಮತ್ತು ಸಮಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ ನ್ಯಾಯಯುತ ಕೆಲಸ ಹಂಚಿಕೆಯ ಪ್ರಸ್ತಾವನೆ ಸಿದ್ಧಪಡಿಸುತ್ತಾರೆ. ಪ್ರತಿಯೊಬ್ಬ ಸದಸ್ಯೆ ತನ್ನ ಕೆಲಸವನ್ನು ಪರಿಶೀಲಿಸಿ ಒಪ್ಪಿಕೊಳ್ಳುತ್ತಾರೆ. ಅಗತ್ಯ ಒಪ್ಪಿಗೆಗಳ ನಂತರ ನಾಯಕಿ ಕೆಲಸ ಸಕ್ರಿಯಗೊಳಿಸುತ್ತಾರೆ.",
    quality: "ಗುಂಪಿನ ಅಧಿಕೃತ ಪರಿಶೀಲಕರು ಸಲ್ಲಿಸಿದ ಕೆಲಸವನ್ನು ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ಅಂಗೀಕರಿಸಿದ ಪ್ರಮಾಣ ಮಾತ್ರ ಅಧಿಕೃತ ಆದಾಯದ ದಾಖಲೆಗೆ ಸೇರುತ್ತದೆ. ಚಿತ್ರದ ಸಲಹೆ ಮಾನವ ಪರಿಶೀಲನೆಗೆ ಬದಲಿಯಲ್ಲ.",
    invite: "ಸದಸ್ಯೆ ಮೊದಲು ತನ್ನ ಇಮೇಲ್ ಬಳಸಿ ಪ್ರೊಫೈಲ್ ರಚಿಸಬಹುದು. ನಂತರ ನಾಯಕಿ ಅದೇ ಇಮೇಲ್‌ಗೆ ಆಹ್ವಾನ ಕಳುಹಿಸಬೇಕು. ಆಹ್ವಾನ ಲಿಂಕ್ ತೆರೆಯಿರಿ ಮತ್ತು ಗುಂಪಿಗೆ ಸೇರಿದ ನಂತರ ಮತ್ತೆ ಲಾಗಿನ್ ಮಾಡಿ.",
    offline: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದರೂ ಕೊನೆಯದಾಗಿ ಉಳಿಸಿದ ಕೆಲಸದ ಪಟ್ಟಿಯನ್ನು ನೋಡಬಹುದು ಮತ್ತು ಪ್ರಗತಿ ದಾಖಲಿಸಬಹುದು. ನವೀಕರಣಗಳು ಈ ಸಾಧನದಲ್ಲಿ ಉಳಿದು ಸಂಪರ್ಕ ಬಂದಾಗ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಹೊಸ ಕೆಲಸ ಮತ್ತು ಇತ್ತೀಚಿನ ಆದಾಯಕ್ಕೆ ಇಂಟರ್ನೆಟ್ ಅಗತ್ಯ.",
    language: "ಕಾರ್ಯಕ್ಷೇತ್ರದ ಮೇಲಿನ ಭಾಷಾ ಮೆನುವಿನಿಂದ ಕನ್ನಡ, हिन्दी ಅಥವಾ English ಆಯ್ಕೆಮಾಡಿ. ಮುಂದಿನ ಬಳಕೆಗಾಗಿ ನಿಮ್ಮ ಆಯ್ಕೆ ಖಾತೆಯಲ್ಲಿ ಉಳಿಯುತ್ತದೆ.",
    login: "ನೀವು ನೋಂದಾಯಿಸಿದ ಇಮೇಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ಬಳಸಿ ಲಾಗಿನ್ ಮಾಡಿ. ಆಹ್ವಾನ ಬಂದಿದ್ದರೆ ಮೊದಲು ಲಿಂಕ್ ತೆರೆಯಿರಿ, ಪಾಸ್‌ವರ್ಡ್ ಹೊಂದಿಸಿ ನಂತರ ಲಾಗಿನ್ ಮಾಡಿ.",
    help: "ಆದೇಶಗಳು, ನ್ಯಾಯಯುತ ಕೆಲಸ ಹಂಚಿಕೆ, ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ, ಪ್ರಗತಿ, ಲಭ್ಯತೆ ಮತ್ತು ಆದಾಯದ ಬಗ್ಗೆ ನಾನು ಸಹಾಯ ಮಾಡಬಹುದು. ಯಾವ ವಿಷಯದಲ್ಲಿ ಸಹಾಯ ಬೇಕು ಎಂದು ತಿಳಿಸಿ.",
  },
};

export function offlineGuideReply(message, language = "en") {
  const text = String(message || "").toLocaleLowerCase();
  const table = replies[language] || replies.en;
  if (/quality|inspect|inspection|defect|गुणवत्ता|जाँच|जांच|निरीक्षण|ಗುಣಮಟ್ಟ|ಪರಿಶೀಲನೆ|ದೋಷ/.test(text)) return table.quality;
  if (/allocat|fair work|share work|work distribution|बाँट|वितरण|काम बाँट|ಹಂಚಿಕೆ|ಹಂಚಿ/.test(text)) return table.allocation;
  if (/invite|invitation|join group|same email|आमंत्रण|निमंत्रण|समूह से जुड़|ಆಹ್ವಾನ|ಗುಂಪಿಗೆ ಸೇರ/.test(text)) return table.invite;
  if (/offline|no internet|without internet|sync|connection|इंटरनेट|ऑफलाइन|बिना नेटवर्क|जुड़ाव|ಸಂಪರ್ಕ|ಇಂಟರ್ನೆಟ್|ಆಫ್‌ಲೈನ್/.test(text)) return table.offline;
  if (/language|हिन्दी|हिंदी|कन्नड़|ಭಾಷೆ|ಕನ್ನಡ/.test(text)) return table.language;
  if (/login|log in|password|sign in|पासवर्ड|लॉग.?इन|ಲಾಗಿನ್|ಗುಪ್ತಪದ/.test(text)) return table.login;
  if (/task|work|assignment|काम|कार्य|ಕೆಲಸ|ಅಸೈನ್/.test(text)) return table.task;
  if (/progress|update|quantity|complete|प्रगति|मात्रा|पूरा|ಪ್ರಗತಿ|ಪ್ರಮಾಣ/.test(text)) return table.progress;
  if (/earning|money|payment|payout|कमाई|पैसा|भुगतान|आय|ಆದಾಯ|ಹಣ|ಪಾವತಿ/.test(text)) return table.earnings;
  if (/available|availability|capacity|उपलब्ध|क्षमता|ಲಭ್ಯ|ಸಾಮರ್ಥ್ಯ/.test(text)) return table.availability;
  if (/order|buyer|ऑर्डर|ग्राहक|आदेश|ಆದೇಶ|ಖರೀದಿದಾರ/.test(text)) return table.order;
  return table.help;
}
