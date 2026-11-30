import { useEffect } from "react";

const hi = {
  "Overview": "अवलोकन", "Orders": "ऑर्डर", "Members": "सदस्य", "Work allocation": "काम का वितरण",
  "Quality checks": "गुणवत्ता जाँच", "Earnings": "कमाई", "YOUR GROUP": "आपका समूह",
  "YOUR WORKSPACE": "आपका कार्यक्षेत्र", "Group workspace": "समूह कार्यक्षेत्र", "Online": "ऑनलाइन", "Offline": "ऑफ़लाइन",
  "Search orders and members…": "ऑर्डर और सदस्य खोजें…", "Sign in": "लॉग इन", "Switch workspace": "कार्य क्षेत्र बदलें",
  "Namaste": "नमस्ते", "Your group’s real orders, production and earnings in one place.": "आपके समूह के ऑर्डर, उत्पादन और कमाई एक ही जगह।",
  "Create an order": "ऑर्डर बनाएँ", "Active orders": "चालू ऑर्डर", "Total members": "कुल सदस्य",
  "Accepted production": "स्वीकृत उत्पादन", "Orders at risk": "जोखिम वाले ऑर्डर", "Pending earnings": "बाकी कमाई",
  "Orders in progress": "जारी ऑर्डर", "available today": "आज उपलब्ध", "of order volume": "ऑर्डर का हिस्सा",
  "Based on recorded deadlines": "दर्ज अंतिम तारीख के आधार पर", "From the group ledger": "समूह के खाते से",
  "Production overview": "उत्पादन का विवरण", "Accepted progress on recorded orders": "दर्ज ऑर्डर की स्वीकृत प्रगति",
  "View orders": "ऑर्डर देखें", "No orders yet": "अभी कोई ऑर्डर नहीं", "When your group records its first buyer order, production progress will appear here.": "पहला ग्राहक ऑर्डर दर्ज होने पर उत्पादन की प्रगति यहाँ दिखेगी।",
  "Recent orders": "हाल के ऑर्डर", "Buyer commitments recorded by your group": "आपके समूह के ग्राहक ऑर्डर",
  "All orders": "सभी ऑर्डर", "ORDER": "ऑर्डर", "BUYER": "ग्राहक", "QUANTITY": "मात्रा", "DEADLINE": "अंतिम तारीख", "STATUS": "स्थिति",
  "Work needing attention": "ध्यान देने वाला काम", "Incomplete tasks from your recorded orders": "अधूरे काम", "Nothing waiting here": "अभी कुछ बाकी नहीं",
  "Incomplete production tasks will appear when your group has work in progress.": "समूह का काम शुरू होने पर अधूरे काम यहाँ दिखेंगे।",
  "Order management": "ऑर्डर प्रबंधन", "Create and follow buyer orders": "ग्राहक ऑर्डर बनाएँ और देखें", "Members": "सदस्य",
  "Member directory": "सदस्य सूची", "Capacity and skill profiles used for work allocation": "काम बाँटने के लिए क्षमता और कौशल की जानकारी",
  "Find a member": "सदस्य खोजें", "MEMBER": "सदस्य", "SKILLS": "कौशल", "HOURS / DAY": "घंटे / दिन", "CAPACITY / DAY": "क्षमता / दिन", "LANGUAGE": "भाषा", "AVAILABILITY": "उपलब्धता",
  "Available": "उपलब्ध", "Unavailable": "अनुपलब्ध", "Mark available": "उपलब्ध दर्ज करें", "Mark unavailable": "अनुपलब्ध दर्ज करें",
  "Invite member": "सदस्य को आमंत्रित करें", "Invite an SHG member": "समूह सदस्य को आमंत्रित करें", "Full name": "पूरा नाम", "Email address": "ईमेल पता", "Phone number": "फ़ोन नंबर", "Preferred language": "पसंदीदा भाषा", "Member code": "सदस्य कोड", "Skills (comma separated)": "कौशल (कॉमा से अलग करें)", "Units per day": "प्रतिदिन इकाइयाँ", "Hours per day": "प्रतिदिन घंटे", "Cancel": "रद्द करें", "Create and invite": "बनाएँ और आमंत्रित करें",
  "Work allocation": "काम का वितरण", "Allocate work fairly": "काम का उचित वितरण", "Quality checks": "गुणवत्ता जाँच", "Record and review quality": "गुणवत्ता दर्ज करें और जाँचें",
  "Earnings & payments": "कमाई और भुगतान", "Every rupee links back to accepted production and a disclosed rate.": "हर रुपये का हिसाब स्वीकृत काम और तय दर से जुड़ा है।",
  "Earnings and payments": "कमाई और भुगतान", "GROUP EARNINGS LEDGER": "समूह की कमाई का खाता", "Paid": "भुगतान हुआ", "Pending": "बाकी", "Total earned": "कुल कमाई", "My earning passbook": "कमाई की पासबुक",
  "Group earning records": "समूह की कमाई का रिकॉर्ड", "Accepted work only": "केवल स्वीकृत काम", "Prepare settlement": "भुगतान विवरण तैयार करें", "Draft payout statements from accepted work.": "स्वीकृत काम के आधार पर भुगतान का मसौदा बनाएँ।",
  "Completed order": "पूरा हुआ ऑर्डर", "Choose order": "ऑर्डर चुनें", "Generate settlement draft": "भुगतान विवरण बनाएँ", "Group settlements": "समूह भुगतान", "Approval and payment reconciliation history": "मंज़ूरी और भुगतान का इतिहास",
  "SETTLEMENT": "भुगतान", "ORDER": "ऑर्डर", "MEMBERS": "सदस्य", "TOTAL": "कुल", "APPROVALS": "मंज़ूरी", "ACTION": "कार्य", "Approve": "मंज़ूर करें", "Details": "विवरण",
  "No ledger entries": "अभी कोई खाता प्रविष्टि नहीं", "Accepted task quantities will appear here after inspection.": "जाँच पूरी होने पर स्वीकृत काम यहाँ दिखेगा।",
  "Need help with your work?": "काम में मदद चाहिए?", "Ask Sakhi": "सखी से पूछें", "Send": "भेजें", "Type your question…": "अपना सवाल लिखें…",
  "Preparing your workspace": "आपका कार्यक्षेत्र तैयार हो रहा है", "Connecting to SakhiSarthi services…": "सखी सारथी से जुड़ रहे हैं…",
  "Create your SakhiSarthi account": "अपना सखी सारथी खाता बनाएँ", "Create your group leader account": "अपने समूह प्रमुख का खाता बनाएँ", "Create your member account": "अपना सदस्य खाता बनाएँ", "Create account": "खाता बनाएँ", "Password": "पासवर्ड",
  "Group leader": "समूह प्रमुख", "SHG member": "समूह सदस्य", "WORK · TRUST · GROWTH": "काम · भरोसा · विकास",
  "Today's availability": "आज की उपलब्धता", "Available today": "आज उपलब्ध", "Not available today": "आज उपलब्ध नहीं",
  "My work": "मेरा काम", "Assignments and agreed rates": "काम और तय दरें", "No recorded work yet": "अभी काम दर्ज नहीं है",
  "Your SHG leader needs to invite this email to connect you to the group.": "अपने समूह से जुड़ने के लिए समूह प्रमुख से इस ईमेल पर आमंत्रण भेजने को कहें।",
  "Update my progress": "मेरी प्रगति दर्ज करें", "Save progress update": "प्रगति सहेजें", "Speak update": "बोलकर बताएँ",
  "Listen to my earnings": "अपनी कमाई सुनें", "Sign out": "लॉग आउट", "Community": "समुदाय",
  "Sign in": "लॉग इन", "Group workspace": "समूह कार्यक्षेत्र", "Group workspace": "समूह कार्यक्षेत्र",
  "Namaste,": "नमस्ते,", "Group accounts": "समूह का हिसाब", "GROUP ACCOUNTS": "समूह का हिसाब",
  "Earnings and payments": "कमाई और भुगतान", "Clear records of accepted work, agreed rates and group payments.": "स्वीकृत काम, तय दर और समूह भुगतान का साफ रिकॉर्ड।",
  "Download statement": "विवरण डाउनलोड करें", "GROUP EARNINGS": "समूह की कमाई", "MY EARNINGS": "मेरी कमाई",
  "Total recorded earnings across members in this group.": "समूह के सभी सदस्यों की कुल दर्ज कमाई।", "Your approved earnings from accepted work.": "स्वीकृत काम से आपकी मंज़ूर कमाई।",
  "Member earnings": "सदस्यों की कमाई", "Earnings created from accepted production": "स्वीकृत उत्पादन से बनी कमाई", "My passbook": "मेरी पासबुक",
  "Your private earnings record": "आपकी निजी कमाई का रिकॉर्ड", "Recorded work": "दर्ज काम", "No earnings recorded yet": "अभी कमाई दर्ज नहीं है",
  "Once completed work passes inspection, its approved amount will appear here.": "काम की जाँच पूरी होने पर मंज़ूर राशि यहाँ दिखेगी।",
  "Prepare a payment": "भुगतान तैयार करें", "Create a draft from accepted work.": "स्वीकृत काम से भुगतान का मसौदा बनाएँ।",
  "Completed order": "पूरा हुआ ऑर्डर", "Choose an order": "ऑर्डर चुनें", "Prepare payment draft": "भुगतान का मसौदा बनाएँ",
  "The group reviews and approves the draft before a payment is recorded.": "भुगतान दर्ज करने से पहले समूह मसौदे की जाँच और मंज़ूरी करता है।",
  "Group payments": "समूह भुगतान", "Approval and payment history": "मंज़ूरी और भुगतान का इतिहास", "Group approval": "समूह की मंज़ूरी",
  "REFERENCE": "संदर्भ", "APPROVALS": "मंज़ूरी", "STATUS": "स्थिति", "ACTION": "कार्य", "Record payment": "भुगतान दर्ज करें",
  "Payment details": "भुगतान का विवरण", "Member amounts and approval record": "सदस्यों की राशि और मंज़ूरी का रिकॉर्ड", "Approvals": "मंज़ूरी",
  "Photo review": "फ़ोटो जाँच", "PHOTO CHECK": "फ़ोटो जाँच", "Upload a production photo to highlight possible issues for the inspector to check.": "उत्पादन की तस्वीर डालें ताकि निरीक्षक संभावित समस्याएँ देख सकें।",
  "Quality decisions stay with your group.": "गुणवत्ता का अंतिम निर्णय आपका समूह लेता है।", "Production overview": "उत्पादन का विवरण",
  "Order management": "ऑर्डर प्रबंधन", "Create and follow buyer orders": "ग्राहक ऑर्डर बनाएँ और देखें", "Create order": "ऑर्डर बनाएँ",
  "Buyer name": "ग्राहक का नाम", "Product name": "उत्पाद का नाम", "Quantity": "मात्रा", "Delivery date": "डिलीवरी की तारीख",
  "Save order": "ऑर्डर सहेजें", "Update order": "ऑर्डर अपडेट करें", "Add order": "ऑर्डर जोड़ें", "Search": "खोजें",
  "Work allocation": "काम का वितरण", "Allocate work fairly": "काम का उचित वितरण", "Generate allocation": "काम बाँटें", "Choose order": "ऑर्डर चुनें",
  "No members found": "कोई सदस्य नहीं मिला", "No members yet": "अभी कोई सदस्य नहीं", "Invite member": "सदस्य को आमंत्रित करें",
  "Quality check": "गुणवत्ता जाँच", "Quality checks": "गुणवत्ता जाँच", "New inspection": "नई जाँच", "Submit for review": "जाँच के लिए भेजें",
  "Today's availability": "आज की उपलब्धता", "Available today": "आज उपलब्ध", "Not available today": "आज उपलब्ध नहीं",
  "Group leader": "समूह प्रमुख", "SHG member": "समूह सदस्य", "Member capacity": "सदस्य क्षमता", "Capacity per day": "प्रतिदिन क्षमता",
  "Hours per day": "प्रतिदिन घंटे", "Save capacity": "क्षमता सहेजें", "Your work capacity": "आपकी काम की क्षमता",
  "Help": "सहायता", "Sakhi help": "सखी सहायता", "Preparing a reply…": "जवाब तैयार हो रहा है…",
  "Your profile is ready. Ask your group leader to invite this same email to connect you to your SHG.": "आपकी प्रोफ़ाइल तैयार है। अपने समूह से जुड़ने के लिए समूह प्रमुख से इसी ईमेल पर आमंत्रण भेजने को कहें।",
  "Accept this assignment": "यह काम स्वीकार करें", "Update": "अपडेट करें", "Details": "विवरण", "Approve": "मंज़ूर करें",

  "Member capacity": "सदस्य क्षमता", "Member profiles": "सदस्य प्रोफ़ाइल", "Daily capacity, accepted output and availability": "रोज़ की क्षमता, स्वीकृत काम और उपलब्धता",
  "Group members": "समूह के सदस्य", "Member profiles": "सदस्य प्रोफ़ाइल", "Available today": "आज उपलब्ध", "Skills recorded": "दर्ज कौशल",
  "Ready to take work": "काम लेने के लिए तैयार", "Across the group": "पूरे समूह में", "Find a member": "सदस्य खोजें", "Loading member profiles…": "सदस्य प्रोफ़ाइल लोड हो रही हैं…",
  "Daily capacity": "रोज़ की क्षमता", "Accepted output": "स्वीकृत काम", "Available hours": "उपलब्ध घंटे", "Available for work": "काम के लिए उपलब्ध", "Not available today": "आज उपलब्ध नहीं",
  "work items": "काम", "Skills not added": "कौशल नहीं जोड़े गए", "No matching members": "कोई मेल खाता सदस्य नहीं", "Invite a member or change your search to see group profiles.": "समूह के सदस्य देखने के लिए किसी सदस्य को आमंत्रित करें या खोज बदलें।",
  "WORK SHARING": "काम का बँटवारा", "Smart allocation": "स्मार्ट काम वितरण", "Quality check": "गुणवत्ता जाँच", "Earnings": "कमाई", "Orders": "ऑर्डर", "Overview": "मुख्य पृष्ठ",
  "ORDER ATTENTION": "ऑर्डर पर ध्यान दें", "Review work allocation": "काम का बँटवारा देखें", "Create first order": "पहला ऑर्डर बनाएँ",
  "Online help available": "ऑनलाइन सहायता उपलब्ध", "Offline help": "ऑफ़लाइन सहायता", "Preparing a reply…": "जवाब तैयार हो रहा है…", "Type your question…": "अपना सवाल लिखें…",
  "Create your SakhiSarthi account": "अपना सखी सारथी खाता बनाएँ", "Create your group leader account": "अपने समूह प्रमुख का खाता बनाएँ", "Create your member account": "अपना सदस्य खाता बनाएँ", "Create account": "खाता बनाएँ", "Full name": "पूरा नाम", "Email address": "ईमेल पता", "Phone number": "फ़ोन नंबर", "State": "राज्य", "District": "ज़िला", "Password": "पासवर्ड",
  "Join SakhiSarthi as": "सखी सारथी से जुड़ें", "SHG member": "समूह सदस्य", "SHG / group leader": "समूह प्रमुख", "Create and invite": "बनाएँ और आमंत्रित करें", "Invite member": "सदस्य को आमंत्रित करें",
  "Sign out": "लॉग आउट", "Your workspace": "आपका कार्यक्षेत्र", "Your group": "आपका समूह", "Group workspace": "समूह कार्यक्षेत्र", "Work allocation": "काम का वितरण", "Quality checks": "गुणवत्ता जाँच", "Earnings & payments": "कमाई और भुगतान",
  "Collective work. Fair earnings.": "सामूहिक काम। उचित कमाई।", "Production overview": "उत्पादन का विवरण", "Recent orders": "हाल के ऑर्डर", "Work needing attention": "ध्यान देने वाला काम", "View orders": "ऑर्डर देखें", "All orders": "सभी ऑर्डर",
};

const kn = {
  "Overview": "ಅವಲೋಕನ", "Orders": "ಆದೇಶಗಳು", "Members": "ಸದಸ್ಯರು", "Work allocation": "ಕೆಲಸದ ಹಂಚಿಕೆ",
  "Quality checks": "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ", "Earnings": "ಆದಾಯ", "YOUR GROUP": "ನಿಮ್ಮ ಗುಂಪು",
  "YOUR WORKSPACE": "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ", "Group workspace": "ಗುಂಪಿನ ಕಾರ್ಯಕ್ಷೇತ್ರ", "Online": "ಆನ್‌ಲೈನ್", "Offline": "ಆಫ್‌ಲೈನ್",
  "Search orders and members…": "ಆದೇಶಗಳು ಮತ್ತು ಸದಸ್ಯರನ್ನು ಹುಡುಕಿ…", "Sign in": "ಲಾಗಿನ್", "Switch workspace": "ಕಾರ್ಯಕ್ಷೇತ್ರ ಬದಲಿಸಿ",
  "Create an order": "ಆದೇಶ ರಚಿಸಿ", "Active orders": "ಸಕ್ರಿಯ ಆದೇಶಗಳು", "Total members": "ಒಟ್ಟು ಸದಸ್ಯರು",
  "Accepted production": "ಅಂಗೀಕೃತ ಉತ್ಪಾದನೆ", "Orders at risk": "ಅಪಾಯದಲ್ಲಿರುವ ಆದೇಶಗಳು", "Pending earnings": "ಬಾಕಿ ಆದಾಯ",
  "Production overview": "ಉತ್ಪಾದನೆಯ ವಿವರ", "Recent orders": "ಇತ್ತೀಚಿನ ಆದೇಶಗಳು", "All orders": "ಎಲ್ಲಾ ಆದೇಶಗಳು",
  "ORDER": "ಆದೇಶ", "BUYER": "ಖರೀದಿದಾರರು", "QUANTITY": "ಪ್ರಮಾಣ", "DEADLINE": "ಕೊನೆಯ ದಿನಾಂಕ", "STATUS": "ಸ್ಥಿತಿ",
  "Member directory": "ಸದಸ್ಯರ ಪಟ್ಟಿ", "Find a member": "ಸದಸ್ಯರನ್ನು ಹುಡುಕಿ", "MEMBER": "ಸದಸ್ಯ", "SKILLS": "ಕೌಶಲ್ಯಗಳು",
  "LANGUAGE": "ಭಾಷೆ", "AVAILABILITY": "ಲಭ್ಯತೆ", "Available": "ಲಭ್ಯವಿದೆ", "Unavailable": "ಲಭ್ಯವಿಲ್ಲ",
  "Earnings & payments": "ಆದಾಯ ಮತ್ತು ಪಾವತಿಗಳು", "Paid": "ಪಾವತಿಸಲಾಗಿದೆ", "Pending": "ಬಾಕಿ", "Total earned": "ಒಟ್ಟು ಆದಾಯ",
  "Prepare settlement": "ಪಾವತಿ ವಿವರ ಸಿದ್ಧಪಡಿಸಿ", "Completed order": "ಪೂರ್ಣಗೊಂಡ ಆದೇಶ", "Choose order": "ಆದೇಶ ಆಯ್ಕೆಮಾಡಿ",
  "Generate settlement draft": "ಪಾವತಿ ಕರಡು ರಚಿಸಿ", "Group settlements": "ಗುಂಪಿನ ಪಾವತಿಗಳು", "Approve": "ಅನುಮೋದಿಸಿ", "Details": "ವಿವರಗಳು",
  "No ledger entries": "ಇನ್ನೂ ಲೆಕ್ಕದ ದಾಖಲೆಗಳಿಲ್ಲ", "Accepted task quantities will appear here after inspection.": "ಪರಿಶೀಲನೆಯ ನಂತರ ಅಂಗೀಕೃತ ಕೆಲಸ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.",
  "Ask Sakhi": "ಸಖಿಯನ್ನು ಕೇಳಿ", "Send": "ಕಳುಹಿಸಿ", "Type your question…": "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ…",
  "Preparing your workspace": "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ", "Connecting to SakhiSarthi services…": "ಸಖಿಸಾರಥಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ…",
  "Create account": "ಖಾತೆ ರಚಿಸಿ", "Password": "ಪಾಸ್‌ವರ್ಡ್", "Group leader": "ಗುಂಪಿನ ನಾಯಕಿ", "SHG member": "ಗುಂಪಿನ ಸದಸ್ಯೆ",
  "Today's availability": "ಇಂದಿನ ಲಭ್ಯತೆ", "Available today": "ಇಂದು ಲಭ್ಯವಿದೆ", "Not available today": "ಇಂದು ಲಭ್ಯವಿಲ್ಲ",
  "My work": "ನನ್ನ ಕೆಲಸ", "Assignments and agreed rates": "ಕೆಲಸ ಮತ್ತು ಒಪ್ಪಿದ ದರಗಳು", "No recorded work yet": "ಇನ್ನೂ ಕೆಲಸ ದಾಖಲಾಗಿಲ್ಲ",
  "Update my progress": "ನನ್ನ ಪ್ರಗತಿ ನವೀಕರಿಸಿ", "Save progress update": "ಪ್ರಗತಿ ಉಳಿಸಿ", "Speak update": "ಮಾತನಾಡಿ ತಿಳಿಸಿ",
  "Sign out": "ಸೈನ್ ಔಟ್", "Community": "ಸಮುದಾಯ",
  "Namaste,": "ನಮಸ್ಕಾರ,", "Group accounts": "ಗುಂಪಿನ ಲೆಕ್ಕ", "GROUP ACCOUNTS": "ಗುಂಪಿನ ಲೆಕ್ಕ",
  "Earnings and payments": "ಆದಾಯ ಮತ್ತು ಪಾವತಿಗಳು", "Clear records of accepted work, agreed rates and group payments.": "ಅಂಗೀಕೃತ ಕೆಲಸ, ಒಪ್ಪಿದ ದರ ಮತ್ತು ಗುಂಪಿನ ಪಾವತಿಗಳ ಸ್ಪಷ್ಟ ದಾಖಲೆ.",
  "Download statement": "ವಿವರ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ", "GROUP EARNINGS": "ಗುಂಪಿನ ಆದಾಯ", "MY EARNINGS": "ನನ್ನ ಆದಾಯ",
  "Total recorded earnings across members in this group.": "ಈ ಗುಂಪಿನ ಸದಸ್ಯರ ಒಟ್ಟು ದಾಖಲಾಗಿರುವ ಆದಾಯ.", "Your approved earnings from accepted work.": "ಅಂಗೀಕೃತ ಕೆಲಸದಿಂದ ನಿಮ್ಮ ಅನುಮೋದಿತ ಆದಾಯ.",
  "Member earnings": "ಸದಸ್ಯರ ಆದಾಯ", "Earnings created from accepted production": "ಅಂಗೀಕೃತ ಉತ್ಪಾದನೆಯಿಂದ ಬಂದ ಆದಾಯ", "My passbook": "ನನ್ನ ಪಾಸ್‌ಬುಕ್",
  "Your private earnings record": "ನಿಮ್ಮ ಖಾಸಗಿ ಆದಾಯದ ದಾಖಲೆ", "Recorded work": "ದಾಖಲಾದ ಕೆಲಸ", "No earnings recorded yet": "ಇನ್ನೂ ಆದಾಯ ದಾಖಲಾಗಿಲ್ಲ",
  "Once completed work passes inspection, its approved amount will appear here.": "ಕೆಲಸದ ಪರಿಶೀಲನೆ ಪೂರ್ಣವಾದ ನಂತರ ಅನುಮೋದಿತ ಮೊತ್ತ ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತದೆ.",
  "Prepare a payment": "ಪಾವತಿ ಸಿದ್ಧಪಡಿಸಿ", "Create a draft from accepted work.": "ಅಂಗೀಕೃತ ಕೆಲಸದಿಂದ ಪಾವತಿ ಕರಡು ರಚಿಸಿ.",
  "Completed order": "ಪೂರ್ಣಗೊಂಡ ಆದೇಶ", "Choose an order": "ಆದೇಶ ಆಯ್ಕೆಮಾಡಿ", "Prepare payment draft": "ಪಾವತಿ ಕರಡು ಸಿದ್ಧಪಡಿಸಿ",
  "The group reviews and approves the draft before a payment is recorded.": "ಪಾವತಿ ದಾಖಲಿಸುವ ಮೊದಲು ಗುಂಪು ಕರಡನ್ನು ಪರಿಶೀಲಿಸಿ ಅನುಮೋದಿಸುತ್ತದೆ.",
  "Group payments": "ಗುಂಪಿನ ಪಾವತಿಗಳು", "Approval and payment history": "ಅನುಮೋದನೆ ಮತ್ತು ಪಾವತಿ ಇತಿಹಾಸ", "Group approval": "ಗುಂಪಿನ ಅನುಮೋದನೆ",
  "REFERENCE": "ಉಲ್ಲೇಖ", "APPROVALS": "ಅನುಮೋದನೆಗಳು", "STATUS": "ಸ್ಥಿತಿ", "ACTION": "ಕಾರ್ಯ", "Record payment": "ಪಾವತಿ ದಾಖಲಿಸಿ",
  "Payment details": "ಪಾವತಿ ವಿವರಗಳು", "Member amounts and approval record": "ಸದಸ್ಯರ ಮೊತ್ತ ಮತ್ತು ಅನುಮೋದನೆ ದಾಖಲೆ", "Approvals": "ಅನುಮೋದನೆಗಳು",
  "Photo review": "ಚಿತ್ರ ಪರಿಶೀಲನೆ", "PHOTO CHECK": "ಚಿತ್ರ ಪರಿಶೀಲನೆ", "Upload a production photo to highlight possible issues for the inspector to check.": "ಪರಿಶೀಲಕರು ಗಮನಿಸಬೇಕಾದ ಸಮಸ್ಯೆಗಳನ್ನು ಗುರುತಿಸಲು ಉತ್ಪಾದನೆಯ ಚಿತ್ರವನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.",
  "Quality decisions stay with your group.": "ಗುಣಮಟ್ಟದ ಅಂತಿಮ ನಿರ್ಧಾರವನ್ನು ನಿಮ್ಮ ಗುಂಪು ತೆಗೆದುಕೊಳ್ಳುತ್ತದೆ.", "Create order": "ಆದೇಶ ರಚಿಸಿ",
  "Buyer name": "ಖರೀದಿದಾರರ ಹೆಸರು", "Product name": "ಉತ್ಪನ್ನದ ಹೆಸರು", "Quantity": "ಪ್ರಮಾಣ", "Delivery date": "ವಿತರಣಾ ದಿನಾಂಕ",
  "Save order": "ಆದೇಶ ಉಳಿಸಿ", "Update order": "ಆದೇಶ ನವೀಕರಿಸಿ", "Add order": "ಆದೇಶ ಸೇರಿಸಿ",
  "Generate allocation": "ಕೆಲಸ ಹಂಚಿಕೆ ರಚಿಸಿ", "No members found": "ಸದಸ್ಯರು ಕಂಡುಬಂದಿಲ್ಲ", "No members yet": "ಇನ್ನೂ ಸದಸ್ಯರಿಲ್ಲ",
  "Invite member": "ಸದಸ್ಯರನ್ನು ಆಹ್ವಾನಿಸಿ", "Quality check": "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ", "New inspection": "ಹೊಸ ಪರಿಶೀಲನೆ",
  "Submit for review": "ಪರಿಶೀಲನೆಗೆ ಸಲ್ಲಿಸಿ", "Member capacity": "ಸದಸ್ಯರ ಸಾಮರ್ಥ್ಯ", "Capacity per day": "ದಿನದ ಸಾಮರ್ಥ್ಯ",
  "Save capacity": "ಸಾಮರ್ಥ್ಯ ಉಳಿಸಿ", "Help": "ಸಹಾಯ", "Sakhi help": "ಸಖಿ ಸಹಾಯ", "Preparing a reply…": "ಉತ್ತರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…",
  "Accept this assignment": "ಈ ಕೆಲಸವನ್ನು ಒಪ್ಪಿಕೊಳ್ಳಿ", "Update": "ನವೀಕರಿಸಿ", "Details": "ವಿವರಗಳು", "Approve": "ಅನುಮೋದಿಸಿ",

  "Member capacity": "ಸದಸ್ಯರ ಸಾಮರ್ಥ್ಯ", "Member profiles": "ಸದಸ್ಯರ ಪ್ರೊಫೈಲ್", "Daily capacity, accepted output and availability": "ದೈನಂದಿನ ಸಾಮರ್ಥ್ಯ, ಅಂಗೀಕೃತ ಕೆಲಸ ಮತ್ತು ಲಭ್ಯತೆ",
  "Group members": "ಗುಂಪಿನ ಸದಸ್ಯರು", "Available today": "ಇಂದು ಲಭ್ಯವಿದೆ", "Skills recorded": "ದಾಖಲಾದ ಕೌಶಲ್ಯಗಳು", "Ready to take work": "ಕೆಲಸ ಸ್ವೀಕರಿಸಲು ಸಿದ್ಧ", "Across the group": "ಗುಂಪಿನಾದ್ಯಂತ",
  "Loading member profiles…": "ಸದಸ್ಯರ ಪ್ರೊಫೈಲ್ ಲೋಡ್ ಆಗುತ್ತಿದೆ…", "Daily capacity": "ದೈನಂದಿನ ಸಾಮರ್ಥ್ಯ", "Accepted output": "ಅಂಗೀಕೃತ ಕೆಲಸ", "Available hours": "ಲಭ್ಯವಿರುವ ಗಂಟೆಗಳು",
  "Available for work": "ಕೆಲಸಕ್ಕೆ ಲಭ್ಯವಿದೆ", "Not available today": "ಇಂದು ಲಭ್ಯವಿಲ್ಲ", "Skills not added": "ಕೌಶಲ್ಯಗಳನ್ನು ಸೇರಿಸಿಲ್ಲ", "No matching members": "ಹೊಂದುವ ಸದಸ್ಯರು ಕಂಡುಬಂದಿಲ್ಲ",
  "Invite a member or change your search to see group profiles.": "ಸದಸ್ಯರ ವಿವರಗಳನ್ನು ನೋಡಲು ಆಹ್ವಾನಿಸಿ ಅಥವಾ ಹುಡುಕಾಟ ಬದಲಿಸಿ.", "WORK SHARING": "ಕೆಲಸದ ಹಂಚಿಕೆ", "Smart allocation": "ಸ್ಮಾರ್ಟ್ ಹಂಚಿಕೆ", "ORDER ATTENTION": "ಆದೇಶದ ಗಮನ", "Review work allocation": "ಕೆಲಸದ ಹಂಚಿಕೆ ಪರಿಶೀಲಿಸಿ", "Create first order": "ಮೊದಲ ಆದೇಶ ರಚಿಸಿ",
  "Online help available": "ಆನ್‌ಲೈನ್ ಸಹಾಯ ಲಭ್ಯ", "Offline help": "ಆಫ್‌ಲೈನ್ ಸಹಾಯ", "Preparing a reply…": "ಉತ್ತರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ…", "Type your question…": "ನಿಮ್ಮ ಪ್ರಶ್ನೆ ಬರೆಯಿರಿ…",
  "Create your SakhiSarthi account": "ನಿಮ್ಮ ಸಖಿಸಾರಥಿ ಖಾತೆ ರಚಿಸಿ", "Create your group leader account": "ನಿಮ್ಮ ಗುಂಪಿನ ನಾಯಕಿಯ ಖಾತೆ ರಚಿಸಿ", "Create your member account": "ನಿಮ್ಮ ಸದಸ್ಯರ ಖಾತೆ ರಚಿಸಿ", "Create account": "ಖಾತೆ ರಚಿಸಿ", "Full name": "ಪೂರ್ಣ ಹೆಸರು", "Email address": "ಇಮೇಲ್ ವಿಳಾಸ", "Phone number": "ದೂರವಾಣಿ ಸಂಖ್ಯೆ", "State": "ರಾಜ್ಯ", "District": "ಜಿಲ್ಲೆ", "Password": "ಪಾಸ್‌ವರ್ಡ್",
  "Join SakhiSarthi as": "ಸಖಿಸಾರಥಿಗೆ ಸೇರಿ", "SHG member": "ಸ್ವಸಹಾಯ ಸಂಘದ ಸದಸ್ಯೆ", "SHG / group leader": "ಗುಂಪಿನ ನಾಯಕಿ", "Create and invite": "ರಚಿಸಿ ಆಹ್ವಾನಿಸಿ", "Invite member": "ಸದಸ್ಯರನ್ನು ಆಹ್ವಾನಿಸಿ",
  "Sign out": "ಲಾಗ್ ಔಟ್", "Your workspace": "ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರ", "Your group": "ನಿಮ್ಮ ಗುಂಪು", "Group workspace": "ಗುಂಪಿನ ಕಾರ್ಯಕ್ಷೇತ್ರ", "Work allocation": "ಕೆಲಸದ ಹಂಚಿಕೆ", "Quality checks": "ಗುಣಮಟ್ಟ ಪರಿಶೀಲನೆ", "Earnings & payments": "ಆದಾಯ ಮತ್ತು ಪಾವತಿಗಳು",
  "Collective work. Fair earnings.": "ಸಾಮೂಹಿಕ ಕೆಲಸ. ನ್ಯಾಯಯುತ ಆದಾಯ.", "Production overview": "ಉತ್ಪಾದನೆಯ ವಿವರ", "Recent orders": "ಇತ್ತೀಚಿನ ಆದೇಶಗಳು", "Work needing attention": "ಗಮನ ಬೇಕಾದ ಕೆಲಸ", "View orders": "ಆದೇಶಗಳನ್ನು ನೋಡಿ", "All orders": "ಎಲ್ಲಾ ಆದೇಶಗಳು",
};

const originalText = new WeakMap();
const lastTextOutput = new WeakMap();
const originalAttrs = new WeakMap();
const lastAttrOutput = new WeakMap();

function translated(value, language) {
  const table = language === "hi" ? hi : language === "kn" ? kn : null;
  return table?.[value] ?? value;
}

function translateTextNode(node, language) {
  const current = node.nodeValue;
  const last = lastTextOutput.get(node);
  if (!originalText.has(node) || (last !== undefined && current !== last)) originalText.set(node, current);
  const raw = originalText.get(node);
  const leading = raw.match(/^\s*/)?.[0] || "";
  const trailing = raw.match(/\s*$/)?.[0] || "";
  const core = raw.slice(leading.length, raw.length - trailing.length);
  const output = `${leading}${translated(core, language)}${trailing}`;
  lastTextOutput.set(node, output);
  if (current !== output) node.nodeValue = output;
}

function translateAttribute(element, name, language) {
  let saved = originalAttrs.get(element);
  if (!saved) { saved = {}; originalAttrs.set(element, saved); }
  let outputs = lastAttrOutput.get(element);
  if (!outputs) { outputs = {}; lastAttrOutput.set(element, outputs); }
  const current = element.getAttribute(name);
  const last = outputs[name];
  if (!(name in saved) || (last !== undefined && current !== last)) saved[name] = current;
  const output = translated(saved[name] || "", language);
  outputs[name] = output;
  if (current !== output) element.setAttribute(name, output);
}

export function useDocumentLanguage(language) {
  useEffect(() => {
    document.documentElement.lang = language === "hi" ? "hi" : language === "kn" ? "kn" : "en";
    const root = document.getElementById("root");
    if (!root) return undefined;
    let scheduled = false;
    const apply = () => {
      scheduled = false;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(parent.tagName) || parent.closest("[data-no-translate]")) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      });
      let node;
      while ((node = walker.nextNode())) translateTextNode(node, language);
      root.querySelectorAll("input[placeholder],textarea[placeholder],button[aria-label],input[aria-label],select[aria-label],[title]").forEach(element => {
        ["placeholder", "aria-label", "title"].forEach(attribute => {
          if (element.hasAttribute(attribute)) translateAttribute(element, attribute, language);
        });
      });
    };
    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(apply);
    };
    apply();
    const observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title"] });
    return () => observer.disconnect();
  }, [language]);
}
