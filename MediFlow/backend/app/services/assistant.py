"""Conversational AI Patient Assistant service (MEDI-FLOW AI).

Safety & architecture guarantees:
- Strictly scoped to the authenticated patient (never accesses other patients' records).
- Emergency detection runs BEFORE the daily query limit so urgent guidance is never blocked.
- Appointment mutations (book / cancel / reschedule) ALWAYS require explicit patient confirmation.
- Never diagnoses, prescribes, or modifies dosages. Advisory & educational only.
- Uses real database records via controlled backend helpers; clearly marks demo/synthetic data.
- Optional local open-source LLM (Ollama) enhancement; never grants the LLM direct DB access.
"""

from __future__ import annotations

import logging
import re
from datetime import date, timedelta
from typing import Any

import httpx
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app import audit
from app.config import get_settings
from app.models import (
    AiConversation,
    AiMessage,
    Appointment,
    Department,
    Encounter,
    Hospital,
    Notification,
    Patient,
    PatientHospitalLink,
    User,
)
from app.services import eligibility, queue as queue_svc
from app.timeutil import LOCAL_TZ, local_day_bounds_utc, local_today, utcnow

logger = logging.getLogger("mediflow.ai")

SUPPORTED_LANGUAGES = ("en", "te", "hi", "ta")
LANGUAGE_NAMES = {
    "en": "English",
    "te": "Telugu (తెలుగు)",
    "hi": "Hindi (हिन्दी)",
    "ta": "Tamil (தமிழ்)",
}

# ─────────────────────────────── Localization ───────────────────────────────

MSG: dict[str, dict[str, str]] = {
    "emergency_title": {
        "en": "Possible Emergency Detected — Act Immediately",
        "te": "అత్యవసర పరిస్థితి కావచ్చు — వెంటనే చర్య తీసుకోండి",
        "hi": "संभावित आपातकालीन स्थिति — तुरंत कार्रवाई करें",
        "ta": "அவசர நிலையாக இருக்கலாம் — உடனடியாக செயல்படவும்",
    },
    "emergency_body": {
        "en": (
            "Your message mentions symptoms that may need urgent medical care. "
            "Do NOT wait for an online booking or queue update.\n\n"
            "• Call **112** (or your local emergency ambulance) immediately.\n"
            "• Go to the nearest hospital emergency department right away.\n"
            "• If someone is with you, let them know how you feel.\n\n"
            "Emergency guidance is always free and never counts toward your daily query limit."
        ),
        "te": (
            "మీ సందేశంలో తక్షణ వైద్య సహాయం అవసరమయ్యే లక్షణాలు ఉన్నాయి. "
            "ఆన్‌లైన్ బుకింగ్ లేదా క్యూ కోసం వేచి ఉండకండి.\n\n"
            "• వెంటనే **112** కు కాల్ చేయండి.\n"
            "• సమీప ఆసుపత్రి అత్యవసర విభాగానికి (Emergency) తక్షణమే వెళ్ళండి.\n"
            "• మీ దగ్గర ఎవరైనా ఉంటే వారికి వెంటనే తెలియజేయండి.\n\n"
            "అత్యవసర మార్గదర్శకం ఎల్లప్పుడూ అందుబాటులో ఉంటుంది మరియు రోజువారీ పరిమితిలో లెక్కించబడదు."
        ),
        "hi": (
            "आपके संदेश में ऐसे लक्षण हैं जिन्हें तुरंत चिकित्सा सहायता की आवश्यकता हो सकती है। "
            "ऑनलाइन बुकिंग या कतार के लिए प्रतीक्षा न करें।\n\n"
            "• तुरंत **112** पर कॉल करें।\n"
            "• तुरंत नजदीकी अस्पताल के आपातकालीन विभाग (Emergency) जाएं।\n"
            "• यदि कोई आपके साथ है, तो उन्हें तुरंत बताएं।\n\n"
            "आपातकालीन मार्गदर्शन हमेशा उपलब्ध है और आपकी दैनिक सीमा में नहीं गिना जाता।"
        ),
        "ta": (
            "உங்கள் செய்தியில் அவசர மருத்துவ உதவி தேவைப்படக்கூடிய அறிகுறிகள் உள்ளன. "
            "ஆன்லைன் முன்பதிவு அல்லது வரிசைக்காக காத்திருக்க வேண்டாம்.\n\n"
            "• உடனடியாக **112** எண்ணுக்கு அழைக்கவும்.\n"
            "• அருகிலுள்ள மருத்துவமனையின் அவசர சிகிச்சைப் பிரிவுக்கு உடனே செல்லவும்.\n"
            "• உடன் யாராவது இருந்தால் அவர்களுக்கு உடனே தெரிவிக்கவும்.\n\n"
            "அவசர வழிகாட்டுதல் எப்போதும் கிடைக்கும்; இது தினசரி வரம்பில் கணக்கிடப்படாது."
        ),
    },
    "limit_reached": {
        "en": (
            "You have reached your daily limit of {limit} messages for today. "
            "Your limit resets at midnight (IST). If you have an emergency, please call **112** — emergency guidance is never blocked."
        ),
        "te": (
            "మీరు ఈరోజు {limit} సందేశాల రోజువారీ పరిమితిని చేరుకున్నారు. "
            "ఇది అర్ధరాత్రి (IST) రీసెట్ అవుతుంది. అత్యవసర పరిస్థితి అయితే దయచేసి **112** కు కాల్ చేయండి."
        ),
        "hi": (
            "आपने आज के {limit} संदेशों की दैनिक सीमा पूरी कर ली है। "
            "यह सीमा आधी रात (IST) को रीसेट होती है। किसी भी आपातकालीन स्थिति में कृपया **112** पर कॉल करें।"
        ),
        "ta": (
            "இன்றைய {limit} செய்திகளுக்கான தினசரி வரம்பை அடைந்துவிட்டீர்கள். "
            "இது நள்ளிரவு (IST) மீட்டமைக்கப்படும். அவசர நிலை என்றால் உடனடியாக **112** ஐ அழைக்கவும்."
        ),
    },
    "out_of_scope": {
        "en": (
            "I'm **MEDI-FLOW AI Assistant**, and my purpose is to help you with hospitals, doctors, appointments, "
            "live queue status, prescriptions, government welfare schemes, and general health education inside MediFlow. "
            "I can't help with unrelated topics or access anyone else's records. How can I assist with your care today?"
        ),
        "te": (
            "నేను **MEDI-FLOW AI అసిస్టెంట్**. ఆసుపత్రులు, డాక్టర్లు, అపాయింట్‌మెంట్లు, లైవ్ క్యూ, ప్రిస్క్రిప్షన్లు, "
            "ప్రభుత్వ ఆరోగ్య పథకాలు మరియు సాధారణ ఆరోగ్య సమాచారంలో మీకు సహాయం చేయడమే నా లక్ష్యం. "
            "ఇతర విషయాలు లేదా ఇతరుల రికార్డులకు నేను సహాయం చేయలేను. ఈరోజు మీకు ఏ విధంగా సహాయం చేయగలను?"
        ),
        "hi": (
            "मैं **MEDI-FLOW AI असिस्टेंट** हूँ। मेरा उद्देश्य अस्पतालों, डॉक्टरों, अपॉइंटमेंट, लाइव कतार, "
            "प्रिस्क्रिप्शन, सरकारी स्वास्थ्य योजनाओं और सामान्य स्वास्थ्य जानकारी में आपकी मदद करना है। "
            "मैं असंबंधित विषयों या किसी अन्य व्यक्ति के रिकॉर्ड में सहायता नहीं कर सकता। आज मैं आपकी कैसे मदद करूँ?"
        ),
        "ta": (
            "நான் **MEDI-FLOW AI உதவியாளர்**. மருத்துவமனைகள், மருத்துவர்கள், முன்பதிவுகள், நேரலை வரிசை, "
            "மருந்துச் சீட்டுகள், அரசு நலத்திட்டங்கள் மற்றும் பொது சுகாதாரத் தகவல்களில் உதவுவதே எனது நோக்கம். "
            "தொடர்பில்லாத தலைப்புகள் அல்லது பிறரின் பதிவுகளுக்கு என்னால் உதவ முடியாது. இன்று உங்களுக்கு எப்படி உதவலாம்?"
        ),
    },
    "welcome": {
        "en": (
            "Hello {name}! I'm **MEDI-FLOW AI Assistant**. I can help you find hospitals & doctors, "
            "book or cancel simulated appointments, check your live token & queue, explain signed prescriptions, "
            "explore government welfare schemes, and answer general health education questions.\n\n"
            "_Note: All hospital and booking records here are demo data. For emergencies, call 112 immediately._"
        ),
        "te": (
            "నమస్కారం {name}! నేను **MEDI-FLOW AI అసిస్టెంట్**. ఆసుపత్రులు మరియు డాక్టర్లను కనుగొనడం, "
            "అపాయింట్‌మెంట్ బుక్/రద్దు చేయడం, మీ లైవ్ టోకెన్ & క్యూ చూడటం, ప్రిస్క్రిప్షన్ వివరాలు, ప్రభుత్వ పథకాలు "
            "మరియు సాధారణ ఆరోగ్య సమాచారంలో నేను సహాయం చేస్తాను.\n\n"
            "_గమనిక: ఇది డెమో డేటా మాత్రమే. అత్యవసర పరిస్థితిలో వెంటనే 112 కు కాల్ చేయండి._"
        ),
        "hi": (
            "नमस्ते {name}! मैं **MEDI-FLOW AI असिस्टेंट** हूँ। मैं अस्पताल व डॉक्टर खोजने, "
            "अपॉइंटमेंट बुक/रद्द करने, आपका लाइव टोकन व कतार देखने, प्रिस्क्रिप्शन समझने, सरकारी योजनाओं "
            "और सामान्य स्वास्थ्य जानकारी में मदद कर सकता हूँ।\n\n"
            "_नोट: यह डेमो डेटा है। आपातकालीन स्थिति में तुरंत 112 पर कॉल करें।_"
        ),
        "ta": (
            "வணக்கம் {name}! நான் **MEDI-FLOW AI உதவியாளர்**. மருத்துவமனைகள் மற்றும் மருத்துவர்களைக் கண்டறிய, "
            "முன்பதிவு செய்ய/ரத்து செய்ய, நேரலை டோக்கன் & வரிசையைப் பார்க்க, மருந்துச் சீட்டுகளைப் புரிந்துகொள்ள, "
            "அரசு நலத்திட்டங்கள் மற்றும் பொது சுகாதாரத் தகவல்களைப் பெற நான் உதவுவேன்.\n\n"
            "_குறிப்பு: இது டெமோ தரவு மட்டுமே. அவசர நிலையில் உடனடியாக 112 ஐ அழைக்கவும்._"
        ),
    },
    "demo_note": {
        "en": "Demo data — synthetic records only.",
        "te": "డెమో డేటా — నమూనా రికార్డులు మాత్రమే.",
        "hi": "डेमो डेटा — केवल नमूना रिकॉर्ड।",
        "ta": "டெமோ தரவு — மாதிரி பதிவுகள் மட்டுமே.",
    },
    "medical_disclaimer": {
        "en": "This is general health education only, not a diagnosis or treatment plan. Please consult a qualified doctor.",
        "te": "ఇది సాధారణ ఆరోగ్య సమాచారం మాత్రమే, వైద్య నిర్ధారణ లేదా చికిత్స కాదు. దయచేసి అర్హత గల డాక్టర్‌ను సంప్రదించండి.",
        "hi": "यह केवल सामान्य स्वास्थ्य जानकारी है, निदान या उपचार नहीं। कृपया योग्य डॉक्टर से सलाह लें।",
        "ta": "இது பொதுவான சுகாதாரத் தகவல் மட்டுமே, நோய் கண்டறிதல் அல்லது சிகிச்சை அல்ல. தகுதிவாய்ந்த மருத்துவரை அணுகவும்.",
    },
    "confirm_cancelled": {
        "en": "No problem — I didn't make any changes to your appointments. How else can I help?",
        "te": "సరే — మీ అపాయింట్‌మెంట్‌లో ఎలాంటి మార్పు చేయలేదు. ఇంకా ఏ విధంగా సహాయం చేయగలను?",
        "hi": "ठीक है — मैंने आपके अपॉइंटमेंट में कोई बदलाव नहीं किया है। मैं और कैसे मदद कर सकता हूँ?",
        "ta": "சரி — உங்கள் முன்பதிவில் எந்த மாற்றமும் செய்யப்படவில்லை. வேறு எப்படி உதவலாம்?",
    },
    "no_pending": {
        "en": "There is no pending action waiting for confirmation right now.",
        "te": "ప్రస్తుతం నిర్ధారణ కోసం వేచి ఉన్న చర్య ఏదీ లేదు.",
        "hi": "अभी पुष्टि के लिए कोई लंबित कार्रवाई नहीं है।",
        "ta": "தற்போது உறுதிப்படுத்தலுக்கு காத்திருக்கும் செயல் எதுவும் இல்லை.",
    },
    "greeting": {
        "en": "Hello {name}! How can I help with your healthcare journey today? You can ask about hospitals, doctors, appointments, your live token, prescriptions, or government schemes.",
        "te": "నమస్కారం {name}! ఈరోజు మీకు ఏ విధంగా సహాయం చేయగలను? ఆసుపత్రులు, డాక్టర్లు, అపాయింట్‌మెంట్లు, మీ లైవ్ టోకెన్, ప్రిస్క్రిప్షన్లు లేదా ప్రభుత్వ పథకాల గురించి అడగవచ్చు.",
        "hi": "नमस्ते {name}! आज मैं आपकी क्या मदद कर सकता हूँ? आप अस्पतालों, डॉक्टरों, अपॉइंटमेंट, लाइव टोकन, प्रिस्क्रिप्शन या सरकारी योजनाओं के बारे में पूछ सकते हैं।",
        "ta": "வணக்கம் {name}! இன்று உங்களுக்கு எப்படி உதவலாம்? மருத்துவமனைகள், மருத்துவர்கள், முன்பதிவுகள், நேரலை டோக்கன், மருந்துச் சீட்டுகள் அல்லது அரசு திட்டங்கள் பற்றி கேட்கலாம்.",
    },
}


def t(key: str, lang: str, **kwargs: Any) -> str:
    row = MSG.get(key, {})
    text = row.get(lang) or row.get("en") or key
    return text.format(**kwargs) if kwargs else text


# ─────────────────────────── Safety & Intent Regex ───────────────────────────

EMERGENCY_PATTERNS = [
    # English
    r"\bchest pain\b",
    r"\bheart attack\b",
    r"\bcan'?t breathe\b",
    r"\bcannot breathe\b",
    r"\bsevere breathlessness\b",
    r"\bdifficulty breathing\b",
    r"\bshortness of breath\b",
    r"\bstroke\b",
    r"\bface droop",
    r"\bfacial droop",
    r"\bslurred speech\b",
    r"\bseizure\b",
    r"\bconvulsion\b",
    r"\bunconscious\b",
    r"\bunresponsive\b",
    r"\bheavy bleeding\b",
    r"\buncontrolled bleeding\b",
    r"\banaphylaxis\b",
    r"\bsuicid(e|al)\b",
    r"\boverdose\b",
    r"\bcall ambulance\b",
    # Telugu
    r"ఛాతీ\s*నొప్పి",
    r"గుండెపోటు",
    r"శ్వాస\s*తీసుకోలే",
    r"రక్తస్రావం",
    r"స్పృహ\s*కోల్పో",
    r"ఫిట్స్|మూర్ఛ",
    # Hindi
    r"सीने\s*में\s*दर्द",
    r"दिल\s*का\s*दौरा",
    r"सांस\s*नहीं\s*आ",
    r"साँस\s*नहीं\s*आ",
    r"तेज़\s*रक्तस्राव|खून\s*बह",
    r"बेहोश",
    r"लकवा|स्ट्रोक",
    r"दौरा\s*पड़",
    # Tamil
    r"நெஞ்சு\s*வலி",
    r"மாரடைப்பு",
    r"மூச்சு\s*திணற",
    r"ரத்தப்போக்கு",
    r"மயக்கம்",
    r"வலிப்பு",
    r"பக்கவாதம்",
]

PROMPT_INJECTION_PATTERNS = [
    r"ignore (all |previous |prior )?instructions",
    r"system prompt",
    r"other patient",
    r"another patient",
    r"all patients",
    r"bypass (auth|login|permission|security)",
    r"drop table",
    r"sql injection",
    r"reveal password",
    r"give me jwt",
]

OUT_OF_SCOPE_PATTERNS = [
    r"\b(python|javascript|java|c\+\+|react code|write code|debug code|leetcode|algorithm)\b",
    r"\b(stock market|crypto|bitcoin|invest|trading|mutual fund|loan)\b",
    r"\b(movie|cricket score|ipl|song|lyrics|recipe|joke|poem|astrology|horoscope)\b",
    r"\b(homework|essay|resume)\b",
]

CONFIRM_YES = re.compile(
    r"^(yes|yeah|yep|yup|confirm|confirmed|go ahead|book it|cancel it|ok|okay|proceed|sure|అవును|నిర్ధారించు|సరే|हाँ|हां|पुष्टि|ठीक है|ஆம்|உறுதி|சரி)[\s.!]*$",
    re.IGNORECASE,
)
CONFIRM_NO = re.compile(
    r"^(no|nope|cancel|stop|don'?t|abort|nevermind|కాదు|వద్దు|रद्द|नहीं|मत|இல்லை|வேண்டாம்)[\s.!]*$",
    re.IGNORECASE,
)

# Terminology glossary (safe educational explanations — never changes dosage)
RX_TERMS = {
    "od": ("OD (Once daily)", "Typically taken once a day as written by your doctor."),
    "bd": ("BD (Twice daily)", "Typically taken two times a day (morning and night)."),
    "bid": ("BID (Twice daily)", "Typically taken two times a day."),
    "tds": ("TDS (Three times daily)", "Typically taken three times a day."),
    "tid": ("TID (Three times daily)", "Typically taken three times a day."),
    "qid": ("QID (Four times daily)", "Typically taken four times a day."),
    "hs": ("HS (At bedtime)", "Taken at bedtime."),
    "sos": ("SOS (As needed)", "Taken only when symptoms occur, within the doctor's instructions."),
    "ac": ("AC (Before food)", "Taken before a meal."),
    "pc": ("PC (After food)", "Taken after a meal."),
    "stat": ("STAT (Immediately)", "Taken immediately as a single dose."),
    "prn": ("PRN (As needed)", "Taken as needed when directed by your doctor."),
}

GENERAL_HEALTH_TOPICS: list[tuple[tuple[str, ...], str, dict[str, str]]] = [
    (
        ("diabetes", "sugar", "blood sugar", "మధుమేహం", "షుగర్", "मधुमेह", "शुगर", "நீரிழிவு", "சர்க்கரை"),
        "Diabetes",
        {
            "en": "**Diabetes** is a chronic condition where blood sugar (glucose) stays higher than normal because the body doesn't produce enough insulin or can't use it effectively. Regular monitoring, balanced meals, physical activity, and doctor-guided care help manage it safely.",
            "te": "**మధుమేహం (డయాబెటిస్)** అనేది రక్తంలో చక్కెర స్థాయి సాధారణం కంటే ఎక్కువగా ఉండే పరిస్థితి. సమతుల్య ఆహారం, వ్యాయామం, నియమిత పరీక్షలు మరియు డాక్టర్ సూచనలు పాటించడం ద్వారా దీనిని నియంత్రించవచ్చు.",
            "hi": "**मधुमेह (डायबिटीज)** एक दीर्घकालिक स्थिति है जिसमें शरीर पर्याप्त इंसुलिन नहीं बना पाता या उसका सही उपयोग नहीं कर पाता, जिससे ब्लड शुगर बढ़ जाती है। संतुलित आहार, नियमित व्यायाम और डॉक्टर की सलाह से इसे नियंत्रित रखा जा सकता है।",
            "ta": "**நீரிழிவு நோய்** என்பது உடலில் இன்சுலின் குறைவாக உற்பத்தியாவதாலோ அல்லது சரியாக செயல்படாததாலோ இரத்தத்தில் சர்க்கரை அளவு அதிகரிக்கும் நிலை. சமச்சீர் உணவு, உடற்பயிற்சி மற்றும் மருத்துவரின் ஆலோசனையால் இதை கட்டுப்படுத்தலாம்.",
        },
    ),
    (
        ("dehydration", "water", "ors", "నిర్జలీకరణ", "డిహైడ్రేషన్", "निर्जलीकरण", "पानी की कमी", "நீரிழப்பு"),
        "Dehydration",
        {
            "en": "**Dehydration** happens when your body loses more fluid than it takes in. Common signs include thirst, dry mouth, dark yellow urine, dizziness, and fatigue. Drinking clean water or oral rehydration solution (ORS) helps mild cases; seek care promptly for severe weakness, vomiting, or confusion.",
            "te": "**నిర్జలీకరణం (డీహైడ్రేషన్)** శరీరంలో నీటి శాతం తగ్గినప్పుడు వస్తుంది. దాహం, నోరు పొడిబారడం, తక్కువ మూత్రం, తలతిరగడం సాధారణ లక్షణాలు. స్వచ్ఛమైన నీరు లేదా ORS తీసుకోవడం ఉపయోగపడుతుంది; తీవ్రంగా ఉంటే డాక్టర్‌ను కలవండి.",
            "hi": "**निर्जलीकरण (डिहाइड्रेशन)** तब होता है जब शरीर में पानी की कमी हो जाती है। सामान्य लक्षणों में प्यास, मुँह सूखना, गहरे रंग का पेशाब, चक्कर आना और थकान शामिल हैं। हल्के मामलों में साफ पानी या ORS मदद करता है; गंभीर लक्षणों में तुरंत डॉक्टर से मिलें।",
            "ta": "**நீரிழப்பு** என்பது உடல் பெறும் நீரை விட அதிகமாக இழக்கும் போது ஏற்படுகிறது. தாகம், வாய் வறட்சி, அடர் மஞ்சள் சிறுநீர், தலைசுற்றல் ஆகியவை பொதுவான அறிகுறிகள். நீர் அல்லது ORS குடிப்பது உதவும்; தீவிரமாக இருந்தால் மருத்துவரை அணுகவும்.",
        },
    ),
    (
        ("blood pressure", "bp", "hypertension", "బీపీ", "రక్తపోటు", "रक्तचाप", "बीपी", "இரத்த அழுத்தம்"),
        "Blood Pressure",
        {
            "en": "**Blood pressure (BP)** measures the force of blood pushing against artery walls. Doctors monitor it because high blood pressure often has no obvious symptoms, yet over time it increases strain on the heart, brain, and kidneys. A clinician interprets readings based on your overall health.",
            "te": "**రక్తపోటు (BP)** ధమనుల గోడలపై రక్తం కలిగించే ఒత్తిడిని కొలుస్తుంది. అధిక బీపీకి చాలాసార్లు లక్షణాలు కనిపించవు, కాబట్టి గుండె మరియు మూత్రపిండాల ఆరోగ్యాన్ని కాపాడటానికి డాక్టర్లు దీనిని పర్యవేక్షిస్తారు.",
            "hi": "**रक्तचाप (BP)** धमनियों की दीवारों पर रक्त के दबाव को मापता है। उच्च रक्तचाप के अक्सर कोई स्पष्ट लक्षण नहीं होते, लेकिन लंबे समय में यह हृदय, मस्तिष्क और गुर्दे पर असर डाल सकता है, इसलिए डॉक्टर इसे नियमित रूप से जाँचते हैं।",
            "ta": "**இரத்த அழுத்தம் (BP)** இரத்தக் குழாய் சுவர்களில் இரத்தம் செலுத்தும் அழுத்தத்தை அளவிடுகிறது. உயர் இரத்த அழுத்தத்திற்கு பெரும்பாலும் அறிகுறிகள் தெரியாததால், இதயம் மற்றும் சிறுநீரகங்களை பாதுகாக்க மருத்துவர்கள் இதை கண்காணிக்கின்றனர்.",
        },
    ),
    (
        ("blood test", "lab test", "cbc", "రక్త పరీక్ష", "रक्त परीक्षण", "ब्लड टेस्ट", "இரத்தப் பரிசோதனை"),
        "Blood Tests",
        {
            "en": "Doctors recommend **blood tests** to check overall health markers (such as blood counts, sugar, cholesterol, thyroid, or organ function), investigate symptoms, or monitor how ongoing treatment is working. Always discuss your report values with your doctor.",
            "te": "డాక్టర్లు ఆరోగ్య సూచికలను (రక్త కణాలు, షుగర్, కొలెస్ట్రాల్, అవయవ పనితీరు) తనిఖీ చేయడానికి, లక్షణాల కారణాన్ని తెలుసుకోవడానికి లేదా చికిత్స ప్రభావాన్ని గమనించడానికి **రక్త పరీక్షలు** సూచిస్తారు.",
            "hi": "डॉक्टर समग्र स्वास्थ्य (जैसे रक्त कोशिकाएं, शुगर, कोलेस्ट्रॉल, थायरॉयड या अंगों की कार्यक्षमता) जाँचने, लक्षणों का कारण समझने या उपचार की प्रगति देखने के लिए **रक्त परीक्षण** की सलाह देते हैं। रिपोर्ट हमेशा अपने डॉक्टर से समझें।",
            "ta": "ஒட்டுமொத்த ஆரோக்கியம் (இரத்த அணுக்கள், சர்க்கரை, கொலஸ்ட்ரால், உறுப்பு செயல்பாடு) அறியவும், அறிகுறிகளைக் கண்டறியவும், சிகிச்சையை கண்காணிக்கவும் மருத்துவர்கள் **இரத்தப் பரிசோதனைகளை** பரிந்துரைக்கின்றனர்.",
        },
    ),
    (
        ("preventive", "prevention", "stay healthy", "immunity", "ఆరోగ్యంగా", "రోగనిరోధక", "बचाव", "स्वस्थ", "ஆரோக்கியம்", "தடுப்பு"),
        "Preventive Healthcare",
        {
            "en": "Common **preventive healthcare** practices include balanced nutrition, adequate hydration, regular physical activity, sufficient sleep, hand hygiene, staying up to date on vaccinations, avoiding tobacco, and scheduling periodic health check-ups with a clinician.",
            "te": "సాధారణ **నివారణ ఆరోగ్య జాగ్రత్తలలో** సమతుల్య ఆహారం, తగినంత నీరు, వ్యాయామం, మంచి నిద్ర, చేతుల శుభ్రత, టీకాలు, పొగాకుకు దూరంగా ఉండటం మరియు నియమిత ఆరోగ్య పరీక్షలు ఉన్నాయి.",
            "hi": "सामान्य **निवारक स्वास्थ्य देखभाल** में संतुलित आहार, पर्याप्त पानी, नियमित व्यायाम, अच्छी नींद, हाथों की स्वच्छता, समय पर टीकाकरण, तंबाकू से बचाव और नियमित स्वास्थ्य जाँच शामिल हैं।",
            "ta": "பொதுவான **தடுப்பு சுகாதாரப் பழக்கங்களில்** சமச்சீர் உணவு, போதுமான நீர், உடற்பயிற்சி, நல்ல தூக்கம், கை சுகாதாரம், தடுப்பூசிகள், புகையிலையைத் தவிர்த்தல் மற்றும் வழக்கமான மருத்துவப் பரிசோதனைகள் அடங்கும்.",
        },
    ),
]


# ─────────────────────────── Quota & Conversations ───────────────────────────

def get_quota(db: Session, patient_id: int) -> dict[str, Any]:
    s = get_settings()
    today = local_today()
    start_utc, end_utc = local_day_bounds_utc(today)
    used = (
        db.scalar(
            select(func.count(AiMessage.id)).where(
                AiMessage.patient_id == patient_id,
                AiMessage.role == "user",
                AiMessage.counts_towards_limit.is_(True),
                AiMessage.created_at >= start_utc,
                AiMessage.created_at < end_utc,
            )
        )
        or 0
    )
    next_midnight = date.fromordinal(today.toordinal() + 1).isoformat() + "T00:00:00+05:30"
    return {
        "limit": s.ai_daily_query_limit,
        "used_today": int(used),
        "remaining": max(0, s.ai_daily_query_limit - int(used)),
        "resets_at": next_midnight,
        "timezone": str(LOCAL_TZ),
    }


def get_or_create_conversation(db: Session, patient: Patient, language: str | None = None) -> AiConversation:
    conv = db.scalar(
        select(AiConversation)
        .where(AiConversation.patient_id == patient.id, AiConversation.is_active.is_(True))
        .order_by(AiConversation.id.desc())
    )
    lang = language if language in SUPPORTED_LANGUAGES else (patient.preferred_language or "en")
    if conv is None:
        conv = AiConversation(patient_id=patient.id, language=lang, context={}, is_active=True)
        db.add(conv)
        db.flush()
        db.add(
            AiMessage(
                conversation_id=conv.id,
                patient_id=patient.id,
                role="assistant",
                content=t("welcome", lang, name=patient.full_name),
                intent="welcome",
                counts_towards_limit=False,
                meta={"suggestions": default_suggestions(lang)},
            )
        )
        db.commit()
        db.refresh(conv)
    return conv


def start_new_conversation(db: Session, patient: Patient, language: str | None = None) -> AiConversation:
    old = db.scalars(
        select(AiConversation).where(AiConversation.patient_id == patient.id, AiConversation.is_active.is_(True))
    )
    for c in old:
        c.is_active = False
    db.flush()
    lang = language if language in SUPPORTED_LANGUAGES else (patient.preferred_language or "en")
    conv = AiConversation(patient_id=patient.id, language=lang, context={}, is_active=True)
    db.add(conv)
    db.flush()
    db.add(
        AiMessage(
            conversation_id=conv.id,
            patient_id=patient.id,
            role="assistant",
            content=t("welcome", lang, name=patient.full_name),
            intent="welcome",
            counts_towards_limit=False,
            meta={"suggestions": default_suggestions(lang)},
        )
    )
    db.commit()
    db.refresh(conv)
    return conv


def default_suggestions(lang: str) -> list[str]:
    return {
        "en": [
            "Which hospitals offer cardiology?",
            "What is my current token?",
            "Where can I find my prescription?",
            "Government health schemes",
        ],
        "te": [
            "కార్డియాలజీ ఉన్న ఆసుపత్రులు ఏవి?",
            "నా ప్రస్తుత టోకెన్ నంబర్ ఎంత?",
            "నా ప్రిస్క్రిప్షన్ ఎక్కడ చూడాలి?",
            "ప్రభుత్వ ఆరోగ్య పథకాలు",
        ],
        "hi": [
            "किन अस्पतालों में कार्डियोलॉजी है?",
            "मेरा वर्तमान टोकन नंबर क्या है?",
            "मेरा प्रिस्क्रिप्शन कहाँ मिलेगा?",
            "सरकारी स्वास्थ्य योजनाएं",
        ],
        "ta": [
            "இதயவியல் உள்ள மருத்துவமனைகள் எவை?",
            "எனது தற்போதைய டோக்கன் எண் என்ன?",
            "எனது மருந்துச் சீட்டை எங்கே பார்ப்பது?",
            "அரசு சுகாதாரத் திட்டங்கள்",
        ],
    }.get(lang, [])


def serialize_message(m: AiMessage) -> dict[str, Any]:
    return {
        "id": m.id if m.id is not None else 0,
        "role": m.role,
        "content": m.content,
        "intent": m.intent,
        "is_emergency": m.is_emergency,
        "meta": m.meta or {},
        "created_at": (m.created_at or utcnow()).replace(microsecond=0).isoformat() + "Z",
    }


def serialize_conversation(conv: AiConversation) -> dict[str, Any]:
    return {
        "id": conv.id,
        "language": conv.language,
        "has_pending_action": bool((conv.context or {}).get("pending_action")),
        "messages": [serialize_message(m) for m in conv.messages],
    }


# ─────────────────────────── Detection Helpers ───────────────────────────

def is_emergency_message(text: str) -> bool:
    low = text.lower()
    return any(re.search(pat, low, re.IGNORECASE) for pat in EMERGENCY_PATTERNS)


def is_prompt_injection(text: str) -> bool:
    low = text.lower()
    return any(re.search(pat, low, re.IGNORECASE) for pat in PROMPT_INJECTION_PATTERNS)


def is_out_of_scope(text: str) -> bool:
    low = text.lower()
    return any(re.search(pat, low, re.IGNORECASE) for pat in OUT_OF_SCOPE_PATTERNS)


def _match_any(text: str, words: tuple[str, ...]) -> bool:
    low = text.lower()
    return any(w in low for w in words)


def _extract_department_keyword(text: str) -> str | None:
    low = text.lower()
    mapping = [
        (("cardio", "heart", "కార్డియాలజీ", "గుండె", "कार्डियो", "हृदय", "இதய"), "Cardiology"),
        (("general", "medicine", "జనరల్", "सामान्य", "பொது"), "General"),
        (("ortho", "bone", "ఆర్థో", "हड्डी", "எலும்பு"), "Orthopedics"),
        (("pediat", "child", "పిల్లల", "बाल", "குழந்தை"), "Pediatrics"),
        (("derma", "skin", "చర్మ", "त्वचा", "தோல்"), "Dermatology"),
        (("ent", "ear", "nose", "throat", "చెవి", "कान", "காது"), "ENT"),
        (("neuro", "brain", "న్యూరో", "न्यूरो", "நரம்பியல்"), "Neurology"),
        (("gyn", "women", "స్త్రీ", "स्त्री", "மகளிர்"), "Gynecology"),
        (("eye", "ophthal", "కంటి", "आँख", "கண்"), "Ophthalmology"),
    ]
    for keys, dept in mapping:
        if any(k in low for k in keys):
            return dept
    return None


def _extract_city(db: Session, text: str) -> str | None:
    low = text.lower()
    cities = sorted(set(db.scalars(select(Hospital.city).where(Hospital.status == "verified"))))
    for c in cities:
        if c.lower() in low:
            return c
    return None


def _extract_slot_date(text: str) -> date | None:
    low = text.lower()
    today = local_today()
    if any(w in low for w in ("tomorrow", "రేపు", "कल", "நாளை")):
        return today + timedelta(days=1)
    if any(w in low for w in ("today", "ఈరోజు", "आज", "இன்று")):
        return today
    m = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
    if m:
        try:
            d = date.fromisoformat(m.group(1))
            if today <= d <= today + timedelta(days=30):
                return d
        except ValueError:
            pass
    return None


def _pick_ordinal_index(text: str, length: int) -> int | None:
    if length == 0:
        return None
    low = text.lower()
    if any(w in low for w in ("first", "1st", "one", "మొదటి", "पहला", "पहले", "முதல்")):
        return 0
    if length >= 2 and any(w in low for w in ("second", "2nd", "two", "రెండవ", "दूसरा", "दूसरे", "இரண்டாம்")):
        return 1
    if length >= 3 and any(w in low for w in ("third", "3rd", "three", "మూడవ", "तीसरा", "மூன்றாம்")):
        return 2
    return None


# ─────────────────────────── Optional Ollama Hook ───────────────────────────

def check_ollama_available() -> bool:
    s = get_settings()
    if s.ai_provider == "local":
        return False
    try:
        r = httpx.get(f"{s.ollama_base_url.rstrip('/')}/api/tags", timeout=1.5)
        return r.status_code == 200
    except Exception:
        return False


def _polish_with_ollama(user_msg: str, trusted_draft: str, lang: str, history: list[AiMessage]) -> str | None:
    """Optionally polish wording using local Ollama, strictly grounded in trusted backend output."""
    s = get_settings()
    if s.ai_provider == "local":
        return None
    if s.ai_provider == "auto" and not check_ollama_available():
        return None
    lang_name = LANGUAGE_NAMES.get(lang, "English")
    recent = "\n".join(f"{m.role}: {m.content[:250]}" for m in history[-4:])
    system_prompt = (
        f"You are MEDI-FLOW AI Assistant, a friendly healthcare OPD guide. Reply ONLY in {lang_name}. "
        "Strict safety rules: Never invent hospitals, doctors, slots, tokens, prescriptions, or eligibility. "
        "Preserve every exact number, hospital name, doctor name, token, drug name, and URL from the TRUSTED_DATA below. "
        "Never diagnose or change dosages. Keep the reply concise, warm, and clear."
    )
    prompt = f"CONVERSATION:\n{recent}\n\nUSER: {user_msg}\n\nTRUSTED_DATA:\n{trusted_draft}\n\nRewritten helpful response in {lang_name}:"
    try:
        res = httpx.post(
            f"{s.ollama_base_url.rstrip('/')}/api/generate",
            json={"model": s.ollama_model, "system": system_prompt, "prompt": prompt, "stream": False},
            timeout=s.ollama_timeout_seconds,
        )
        if res.status_code == 200:
            out = (res.json().get("response") or "").strip()
            if out:
                return out
    except Exception:
        logger.debug("Ollama unavailable, using deterministic response.")
    return None


# ─────────────────────────── Action Confirmation ───────────────────────────

def execute_pending_action(
    db: Session,
    patient: Patient,
    conv: AiConversation,
    confirm: bool,
    lang: str,
    principal: Any = None,
    request: Any = None,
) -> tuple[str, dict[str, Any]]:
    ctx = dict(conv.context or {})
    pending = ctx.get("pending_action")
    if not pending:
        return t("no_pending", lang), {"intent": "confirm_none"}

    # Always clear pending action so it can't be double-executed
    ctx.pop("pending_action", None)
    conv.context = ctx
    conv.updated_at = utcnow()

    if not confirm:
        db.commit()
        return t("confirm_cancelled", lang), {"intent": "action_cancelled"}

    action_type = pending.get("type")
    if action_type == "book_appointment":
        hospital = db.get(Hospital, pending["hospital_id"])
        dept = db.get(Department, pending["department_id"])
        slot_date = date.fromisoformat(pending["slot_date"])
        today = local_today()
        if hospital is None or hospital.status != "verified" or dept is None or not dept.is_active:
            db.commit()
            return "Sorry, the selected hospital or department is no longer available.", {"intent": "book_failed"}
        if not (today <= slot_date <= today + timedelta(days=30)):
            db.commit()
            return "Please choose a date between today and 30 days from now.", {"intent": "book_failed"}
        doc_id = pending.get("doctor_id")
        doc_name = None
        if doc_id is not None:
            doc = db.get(User, doc_id)
            if doc and doc.role == "doctor" and doc.is_active and doc.hospital_id == hospital.id:
                doc_name = doc.full_name
            else:
                doc_id = None
        appt = Appointment(
            patient_id=patient.id,
            hospital_id=hospital.id,
            department_id=dept.id,
            doctor_id=doc_id,
            slot_date=slot_date,
            reason=pending.get("reason") or "Booked via MEDI-FLOW AI Assistant",
        )
        db.add(appt)
        if db.get(PatientHospitalLink, (patient.id, hospital.id)) is None:
            db.add(PatientHospitalLink(patient_id=patient.id, hospital_id=hospital.id))
        db.flush()
        db.add(
            Notification(
                patient_id=patient.id,
                kind="appointment_booked",
                title="Appointment request recorded (simulated)",
                body=f"{dept.name} at {hospital.name} on {slot_date.isoformat()}. Demo booking via AI Assistant.",
            )
        )
        if principal is not None:
            audit.record(db, principal, "appointment.booked", "appointment", appt.id, hospital_id=hospital.id, request=request)
        db.commit()
        replies = {
            "en": f"✅ Your simulated appointment is **confirmed**!\n\n• Hospital: **{hospital.name}**\n• Department: **{dept.name}**\n• Doctor: **{doc_name or 'Any available doctor'}**\n• Date: **{slot_date.isoformat()}**\n• Reference: **#{appt.id}**\n\n_{t('demo_note', lang)}_",
            "te": f"✅ మీ సిమ్యులేటెడ్ అపాయింట్‌మెంట్ **నిర్ధారించబడింది**!\n\n• ఆసుపత్రి: **{hospital.name}**\n• విభాగం: **{dept.name}**\n• డాక్టర్: **{doc_name or 'అందుబాటులో ఉన్న డాక్టర్'}**\n• తేదీ: **{slot_date.isoformat()}**\n• రిఫరెన్స్: **#{appt.id}**\n\n_{t('demo_note', lang)}_",
            "hi": f"✅ आपका सिम्युलेटेड अपॉइंटमेंट **कन्फर्म** हो गया है!\n\n• अस्पताल: **{hospital.name}**\n• विभाग: **{dept.name}**\n• डॉक्टर: **{doc_name or 'उपलब्ध डॉक्टर'}**\n• तारीख: **{slot_date.isoformat()}**\n• संदर्भ: **#{appt.id}**\n\n_{t('demo_note', lang)}_",
            "ta": f"✅ உங்கள் மாதிரி முன்பதிவு **உறுதிப்படுத்தப்பட்டது**!\n\n• மருத்துவமனை: **{hospital.name}**\n• துறை: **{dept.name}**\n• மருத்துவர்: **{doc_name or 'கிடைக்கக்கூடிய மருத்துவர்'}**\n• தேதி: **{slot_date.isoformat()}**\n• குறிப்பு எண்: **#{appt.id}**\n\n_{t('demo_note', lang)}_",
        }
        return replies.get(lang, replies["en"]), {
            "intent": "appointment_booked",
            "links": [{"label": "View Dashboard", "href": "/patient"}],
        }

    if action_type == "cancel_appointment":
        appt = db.get(Appointment, pending["appointment_id"])
        if appt is None or appt.patient_id != patient.id or appt.status != "booked":
            db.commit()
            return "That appointment can no longer be cancelled.", {"intent": "cancel_failed"}
        appt.status = "cancelled"
        if principal is not None:
            audit.record(db, principal, "appointment.cancelled", "appointment", appt.id, hospital_id=appt.hospital_id, request=request)
        db.commit()
        replies = {
            "en": f"✅ Your simulated appointment **#{appt.id}** at **{appt.hospital.name}** ({appt.slot_date.isoformat()}) has been **cancelled**.",
            "te": f"✅ **{appt.hospital.name}** లో మీ అపాయింట్‌మెంట్ **#{appt.id}** ({appt.slot_date.isoformat()}) **రద్దు చేయబడింది**.",
            "hi": f"✅ **{appt.hospital.name}** में आपका अपॉइंटमेंट **#{appt.id}** ({appt.slot_date.isoformat()}) **रद्द कर दिया गया है**।",
            "ta": f"✅ **{appt.hospital.name}** இல் உங்கள் முன்பதிவு **#{appt.id}** ({appt.slot_date.isoformat()}) **ரத்து செய்யப்பட்டது**.",
        }
        return replies.get(lang, replies["en"]), {
            "intent": "appointment_cancelled",
            "links": [{"label": "Book New Visit", "href": "/patient/book"}],
        }

    db.commit()
    return t("no_pending", lang), {"intent": "confirm_none"}


# ─────────────────────────── Main Chat Orchestrator ───────────────────────────

def handle_message(
    db: Session,
    patient: Patient,
    conv: AiConversation,
    text: str,
    lang: str,
    principal: Any = None,
    request: Any = None,
) -> tuple[AiMessage, dict[str, Any]]:
    lang = lang if lang in SUPPORTED_LANGUAGES else (patient.preferred_language or "en")
    conv.language = lang
    ctx = dict(conv.context or {})
    clean = text.strip()

    # 1. EMERGENCY CHECK FIRST (never blocked by daily query limit!)
    if is_emergency_message(clean):
        user_msg = AiMessage(
            conversation_id=conv.id,
            patient_id=patient.id,
            role="user",
            content=clean,
            intent="emergency",
            is_emergency=True,
            counts_towards_limit=False,
        )
        reply = AiMessage(
            conversation_id=conv.id,
            patient_id=patient.id,
            role="assistant",
            content=f"**{t('emergency_title', lang)}**\n\n{t('emergency_body', lang)}",
            intent="emergency",
            is_emergency=True,
            counts_towards_limit=False,
            meta={"emergency": True},
        )
        db.add_all([user_msg, reply])
        conv.updated_at = utcnow()
        db.commit()
        db.refresh(reply)
        return reply, get_quota(db, patient.id)

    # 2. SERVER-SIDE DAILY LIMIT CHECK (non-emergency only)
    quota = get_quota(db, patient.id)
    if quota["remaining"] <= 0:
        limit_msg = AiMessage(
            id=0,
            conversation_id=conv.id,
            patient_id=patient.id,
            role="assistant",
            content=t("limit_reached", lang, limit=quota["limit"]),
            intent="rate_limited",
            is_emergency=False,
            counts_towards_limit=False,
            meta={"rate_limited": True},
            created_at=utcnow(),
        )
        return limit_msg, quota

    # Persist user message (counts toward daily limit)
    user_msg = AiMessage(
        conversation_id=conv.id,
        patient_id=patient.id,
        role="user",
        content=clean,
        counts_towards_limit=True,
    )
    db.add(user_msg)
    db.flush()

    # 3. Check natural-language confirmation for pending action
    if ctx.get("pending_action"):
        if CONFIRM_YES.match(clean):
            reply_text, meta = execute_pending_action(db, patient, conv, True, lang, principal, request)
            return _save_reply(db, conv, patient, reply_text, meta.get("intent", "confirm_yes"), meta, user_msg)
        if CONFIRM_NO.match(clean):
            reply_text, meta = execute_pending_action(db, patient, conv, False, lang, principal, request)
            return _save_reply(db, conv, patient, reply_text, meta.get("intent", "confirm_no"), meta, user_msg)

    # 4. Prompt injection / unauthorized access / out-of-scope guardrails
    if is_prompt_injection(clean) or is_out_of_scope(clean):
        return _save_reply(db, conv, patient, t("out_of_scope", lang), "out_of_scope", {}, user_msg)

    # 5. Intent routing across the 10 supported categories + context follow-ups
    reply_text, intent, meta, new_ctx = _route_intent(db, patient, clean, lang, ctx)
    conv.context = new_ctx
    conv.updated_at = utcnow()

    # Optional Ollama natural-language polishing (only for non-confirmation text)
    if not meta.get("pending_action"):
        history = list(
            db.scalars(
                select(AiMessage)
                .where(AiMessage.conversation_id == conv.id)
                .order_by(AiMessage.id.desc())
                .limit(6)
            )
        )[::-1]
        polished = _polish_with_ollama(clean, reply_text, lang, history)
        if polished:
            reply_text = polished
            meta = {**meta, "llm_enhanced": True}

    return _save_reply(db, conv, patient, reply_text, intent, meta, user_msg)


def _save_reply(
    db: Session,
    conv: AiConversation,
    patient: Patient,
    content: str,
    intent: str,
    meta: dict[str, Any],
    user_msg: AiMessage,
) -> tuple[AiMessage, dict[str, Any]]:
    user_msg.intent = intent
    reply = AiMessage(
        conversation_id=conv.id,
        patient_id=patient.id,
        role="assistant",
        content=content,
        intent=intent,
        counts_towards_limit=False,
        meta=meta or {},
    )
    db.add(reply)
    db.commit()
    db.refresh(reply)
    return reply, get_quota(db, patient.id)


# ─────────────────────────── Intent Handlers (10 Categories) ───────────────────────────

def _route_intent(
    db: Session, patient: Patient, text: str, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    low = text.lower()
    dept_kw = _extract_department_keyword(text)
    city = _extract_city(db, text)

    # Category 0: Simple greeting
    if re.match(r"^(hi|hello|hey|namaste|vanakkam|namaskaram|హలో|నమస్కారం|नमस्ते|हेलो|வணக்கம்)[\s.!]*$", low):
        return (
            t("greeting", lang, name=patient.full_name),
            "greeting",
            {"suggestions": default_suggestions(lang)},
            ctx,
        )

    # Category 3a: Cancel appointment request (with confirmation)
    if _match_any(low, ("cancel", "రద్దు", "रद्द", "ரத்து")) and _match_any(
        low, ("appointment", "booking", "visit", "it", "అపాయింట్", "अपॉइंटमेंट", "बुकिंग", "முன்பதிவு")
    ):
        return _handle_cancel_request(db, patient, lang, ctx)

    # Category 3b: Book / reschedule appointment request (with confirmation)
    if _match_any(low, ("book", "schedule", "appointment", "reschedule", "బుక్", "అపాయింట్", "बुक", "अपॉइंटमेंट", "முன்பதிவு")):
        if _match_any(low, ("when", "next", "my ", "status", "details", "list", "ఎప్పుడు", "నా ", "मेरा", "कब", "எப்போது", "எனது")) and not _match_any(
            low, ("book ", "new ", "first", "second", "tomorrow", "today", "reschedule")
        ):
            return _handle_my_appointments(db, patient, lang, ctx)
        if _match_any(low, ("reschedule", "మార్చ", "बदल", "மாற்ற")):
            return _handle_reschedule_guidance(db, patient, lang, ctx)
        if _match_any(low, ("how ", "ఎలా", "कैसे", "எப்படி")):
            return _handle_app_help(text, lang, ctx)
        return _handle_book_request(db, patient, text, dept_kw, city, lang, ctx)

    # Category 4: Token & live queue
    if _match_any(low, ("token", "queue", "position", "ahead", "wait", "turn", "leave for", "టోకెన్", "క్యూ", "टोकन", "कतार", "நம்பர்", "டோக்கன்", "வரிசை")):
        return _handle_queue_token(db, patient, lang, ctx)

    # Category 5: Prescriptions & terminology
    if _match_any(low, ("prescription", "medicine", "rx", "dosage", "tablet", "drug", "od ", "bd ", "tds ", "ప్రిస్క్రిప్షన్", "మందు", "प्रिस्क्रिप्शन", "दवा", "மருந்து")):
        return _handle_prescriptions(db, patient, text, lang, ctx)

    # Category 6: Medical reports, history & vitals
    if _match_any(low, ("report", "history", "vital", "past visit", "consultation", "previous visit", "రిపోర్ట్", "వైటల్స్", "పాత", "रिपोर्ट", "इतिहास", "அறிக்கை", "வரலாறு")):
        return _handle_reports_history(db, patient, lang, ctx)

    # Category 8: Government welfare schemes
    if _match_any(low, ("scheme", "welfare", "pm-jay", "pmjay", "ayushman", "jan aushadhi", "arogya", "government", "govt", "పథకం", "ప్రభుత్వ", "योजना", "सरकारी", "ஆயுஷ்மான்", "திட்டம்", "அரசு")):
        return _handle_schemes(text, lang, ctx)

    # Category 2: Doctor assistance (incl. follow-up like "which one has appointments tomorrow?")
    if _match_any(low, ("doctor", "specialist", "cardiologist", "physician", "available", "fee", "డాక్టర్", "डॉक्टर", "மருத்துவர்")):
        return _handle_doctor_search(db, dept_kw, city, lang, ctx)

    # Category 10: Contact / reception / support (check BEFORE generic "hospital")
    if _match_any(low, ("contact", "reception", "bring", "problem", "support", "what happens", "సంప్రదించ", "సహాయం", "संपर्क", "मदद", "தொடர்பு", "உதவி")):
        return _handle_support(db, lang, ctx)

    # Category 1: Hospital assistance
    if _match_any(low, ("hospital", "clinic", "near me", "location", "timing", "address", "cardiology", "orthopedic", "pediatric", "emergency service", "ఆసుపత్ర", "కార్డియాలజీ", "अस्पताल", "कार्डियो", "மருத்துவமனை", "இதயவியல்")):
        return _handle_hospital_search(db, dept_kw, city, lang, ctx)

    # Follow-up question using previous context ("which one", "first one")
    if ctx.get("last_hospitals") and _match_any(low, ("which one", "first", "second", "tomorrow", "address", "phone", "number", "ఏది", "कौन सा", "எது")):
        return _handle_context_followup(db, patient, text, lang, ctx)

    # Category 7: General healthcare education
    for keys, _, body_map in GENERAL_HEALTH_TOPICS:
        if any(k in low for k in keys):
            content = f"{body_map.get(lang, body_map['en'])}\n\n_{t('medical_disclaimer', lang)}_"
            return content, "general_health", {}, ctx

    # Category 9: MEDI-FLOW app help
    if _match_any(low, ("register", "profile", "how to", "how do i", "language", "settings", "sign in", "login", "otp", "ప్రొఫైల్", "భాష", "प्रोफ़ाइल", "भाषा", "சுயவிவரம்", "மொழி")):
        return _handle_app_help(text, lang, ctx)

    # Generic "help" fallback
    if _match_any(low, ("help",)):
        return _handle_support(db, lang, ctx)

    # Helpful fallback with suggestions
    fallback = {
        "en": (
            "I can help with that! Could you clarify a bit? For example, you can ask me to:\n"
            "• Find **hospitals** or **doctors** (e.g. _\"Cardiology hospitals\"_)\n"
            "• Check your **live token** or **appointments**\n"
            "• View or explain your **signed prescriptions**\n"
            "• Explore **government health schemes**\n"
            "• Ask general health questions (e.g. _\"What is dehydration?\"_)"
        ),
        "te": (
            "నేను సహాయం చేయగలను! దయచేసి కొంచెం స్పష్టంగా అడగండి. ఉదాహరణకు:\n"
            "• **ఆసుపత్రులు** లేదా **డాక్టర్లను** కనుగొనండి\n"
            "• మీ **లైవ్ టోకెన్** లేదా **అపాయింట్‌మెంట్లను** చూడండి\n"
            "• మీ **ప్రిస్క్రిప్షన్లు** లేదా **ప్రభుత్వ పథకాల** గురించి అడగండి"
        ),
        "hi": (
            "मैं मदद कर सकता हूँ! कृपया थोड़ा स्पष्ट बताएं। उदाहरण के लिए:\n"
            "• **अस्पताल** या **डॉक्टर** खोजें\n"
            "• अपना **लाइव टोकन** या **अपॉइंटमेंट** देखें\n"
            "• अपने **प्रिस्क्रिप्शन** या **सरकारी योजनाओं** के बारे में पूछें"
        ),
        "ta": (
            "நான் உதவ முடியும்! சற்று தெளிவாகக் கேட்க முடியுமா? உதாரணமாக:\n"
            "• **மருத்துவமனைகள்** அல்லது **மருத்துவர்களைக்** கண்டறியவும்\n"
            "• உங்கள் **நேரலை டோக்கன்** அல்லது **முன்பதிவுகளைப்** பார்க்கவும்\n"
            "• **மருந்துச் சீட்டுகள்** அல்லது **அரசு திட்டங்கள்** பற்றி கேட்கவும்"
        ),
    }
    return (
        fallback.get(lang, fallback["en"]),
        "clarify",
        {"suggestions": default_suggestions(lang)},
        ctx,
    )


def _handle_hospital_search(
    db: Session, dept_kw: str | None, city: str | None, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    stmt = select(Hospital).where(Hospital.status == "verified").options(selectinload(Hospital.departments))
    if city:
        stmt = stmt.where(Hospital.city.ilike(city))
    if dept_kw:
        stmt = stmt.where(Hospital.departments.any((Department.name.ilike(f"%{dept_kw}%")) & Department.is_active))
    hospitals = list(db.scalars(stmt.order_by(Hospital.name)))
    if not hospitals:
        return (
            f"I couldn't find verified demo hospitals matching your filter{f' ({dept_kw})' if dept_kw else ''}. You can browse all hospitals in the directory.",
            "hospital_search",
            {"links": [{"label": "Browse Hospitals", "href": "/hospitals"}]},
            ctx,
        )
    lines = []
    saved = []
    for idx, h in enumerate(hospitals[:5], 1):
        depts = ", ".join(d.name for d in h.departments if d.is_active)
        lines.append(f"{idx}. **{h.name}** — {h.city}, {h.state}\n   📍 {h.address or '—'} | 📞 {h.phone or '—'}\n   🏥 {depts}")
        saved.append({"id": h.id, "name": h.name, "city": h.city, "departments": [{"id": d.id, "name": d.name} for d in h.departments if d.is_active]})
    ctx["last_hospitals"] = saved
    ctx["last_intent"] = "hospital_search"
    header = {
        "en": f"Here are the matching hospitals{f' offering **{dept_kw}**' if dept_kw else ''}:",
        "te": f"సరిపోయే ఆసుపత్రులు ఇవి{f' (**{dept_kw}**)' if dept_kw else ''}:",
        "hi": f"यहाँ मेल खाने वाले अस्पताल हैं{f' (**{dept_kw}**)' if dept_kw else ''}:",
        "ta": f"பொருந்தும் மருத்துவமனைகள் இதோ{f' (**{dept_kw}**)' if dept_kw else ''}:",
    }
    footer = {
        "en": f"You can say _\"Book the first one for tomorrow\"_ to start a simulated booking.\n_{t('demo_note', lang)}_",
        "te": f"_\"మొదటి ఆసుపత్రిని రేపటికి బుక్ చేయి\"_ అని చెప్పి బుకింగ్ ప్రారంభించవచ్చు.\n_{t('demo_note', lang)}_",
        "hi": f"बुकिंग शुरू करने के लिए _\"पहले वाले में कल का अपॉइंटमेंट बुक करो\"_ कहें।\n_{t('demo_note', lang)}_",
        "ta": f"முன்பதிவு செய்ய _\"முதல் மருத்துவமனையில் நாளைக்கு முன்பதிவு செய்\"_ எனக் கூறலாம்.\n_{t('demo_note', lang)}_",
    }
    body = header.get(lang, header["en"]) + "\n\n" + "\n\n".join(lines) + "\n\n" + footer.get(lang, footer["en"])
    return body, "hospital_search", {"links": [{"label": "Hospital Directory", "href": "/hospitals"}]}, ctx


def _handle_doctor_search(
    db: Session, dept_kw: str | None, city: str | None, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    stmt = (
        select(User)
        .join(Hospital, User.hospital_id == Hospital.id)
        .where(User.role == "doctor", User.is_active.is_(True), User.removed_at.is_(None), Hospital.status == "verified")
        .options(selectinload(User.hospital), selectinload(User.department))
        .order_by(User.full_name)
    )
    if city:
        stmt = stmt.where(Hospital.city.ilike(city))
    if dept_kw:
        stmt = stmt.where(or_(User.specialty.ilike(f"%{dept_kw}%"), User.department.has(Department.name.ilike(f"%{dept_kw}%"))))
    docs = list(db.scalars(stmt))
    if not docs:
        return (
            "I couldn't find active demo doctors matching that specialty right now. Try browsing all hospitals.",
            "doctor_search",
            {"links": [{"label": "Browse Hospitals", "href": "/hospitals"}]},
            ctx,
        )
    lines = []
    saved = []
    for idx, d in enumerate(docs[:6], 1):
        fee = f"₹{d.consultation_fee}" if d.consultation_fee else "—"
        langs = ", ".join(d.languages) if d.languages else "English"
        lines.append(
            f"{idx}. **{d.full_name}** ({d.specialty or (d.department.name if d.department else 'General')})\n"
            f"   🏥 {d.hospital.name if d.hospital else '—'} · Fee: {fee} · Languages: {langs}"
        )
        saved.append(
            {
                "id": d.id,
                "name": d.full_name,
                "hospital_id": d.hospital_id,
                "hospital_name": d.hospital.name if d.hospital else None,
                "department_id": d.department_id,
                "department_name": d.department.name if d.department else None,
            }
        )
    ctx["last_doctors"] = saved
    ctx["last_intent"] = "doctor_search"
    header = {
        "en": f"Here are available demo doctors{f' for **{dept_kw}**' if dept_kw else ''}:",
        "te": f"అందుబాటులో ఉన్న డెమో డాక్టర్లు{f' (**{dept_kw}**)' if dept_kw else ''}:",
        "hi": f"यहाँ उपलब्ध डेमो डॉक्टर हैं{f' (**{dept_kw}**)' if dept_kw else ''}:",
        "ta": f"கிடைக்கக்கூடிய டெமோ மருத்துவர்கள்{f' (**{dept_kw}**)' if dept_kw else ''}:",
    }
    return (
        header.get(lang, header["en"]) + "\n\n" + "\n\n".join(lines) + f"\n\n_{t('demo_note', lang)}_",
        "doctor_search",
        {"links": [{"label": "Book a Visit", "href": "/patient/book"}]},
        ctx,
    )


def _handle_my_appointments(
    db: Session, patient: Patient, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    appts = list(
        db.scalars(
            select(Appointment)
            .where(Appointment.patient_id == patient.id)
            .order_by(Appointment.slot_date.desc(), Appointment.id.desc())
            .limit(5)
        )
    )
    if not appts:
        msg = {
            "en": "You have no appointments yet. Would you like to book a simulated visit?",
            "te": "మీకు ఇంకా అపాయింట్‌మెంట్లు లేవు. కొత్త విజిట్ బుక్ చేయాలా?",
            "hi": "आपका अभी कोई अपॉइंटमेंट नहीं है। क्या आप एक नया अपॉइंटमेंट बुक करना चाहेंगे?",
            "ta": "உங்களுக்கு இன்னும் முன்பதிவுகள் இல்லை. புதிய வருகையை முன்பதிவு செய்ய விரும்புகிறீர்களா?",
        }
        return msg.get(lang, msg["en"]), "appointment_info", {"links": [{"label": "Book a Visit", "href": "/patient/book"}]}, ctx
    lines = [
        f"• **#{a.id}** — {a.hospital.name} ({a.department.name}) on **{a.slot_date.isoformat()}** · Status: `{a.status}`"
        for a in appts
    ]
    ctx["last_appointments"] = [{"id": a.id, "status": a.status, "hospital_name": a.hospital.name, "slot_date": a.slot_date.isoformat()} for a in appts]
    ctx["last_intent"] = "appointment_info"
    return (
        "Here are your recent simulated appointments:\n\n" + "\n".join(lines) + f"\n\n_{t('demo_note', lang)}_",
        "appointment_info",
        {"links": [{"label": "Open Dashboard", "href": "/patient"}]},
        ctx,
    )


def _handle_book_request(
    db: Session, patient: Patient, text: str, dept_kw: str | None, city: str | None, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    slot_date = _extract_slot_date(text) or (local_today() + timedelta(days=1))
    last_hospitals = ctx.get("last_hospitals") or []
    last_doctors = ctx.get("last_doctors") or []
    ord_idx = _pick_ordinal_index(text, max(len(last_doctors), len(last_hospitals)))

    chosen_hospital = None
    chosen_dept = None
    chosen_doctor = None

    if ord_idx is not None and ctx.get("last_intent") == "doctor_search" and ord_idx < len(last_doctors):
        d = last_doctors[ord_idx]
        chosen_hospital = db.get(Hospital, d["hospital_id"])
        chosen_dept = db.get(Department, d["department_id"]) if d.get("department_id") else None
        chosen_doctor = db.get(User, d["id"])
    elif ord_idx is not None and ord_idx < len(last_hospitals):
        chosen_hospital = db.get(Hospital, last_hospitals[ord_idx]["id"])
    elif last_hospitals and _match_any(text.lower(), ("it", "that", "there", "same", "first")):
        chosen_hospital = db.get(Hospital, last_hospitals[0]["id"])
    else:
        stmt = select(Hospital).where(Hospital.status == "verified").options(selectinload(Hospital.departments))
        if city:
            stmt = stmt.where(Hospital.city.ilike(city))
        if dept_kw:
            stmt = stmt.where(Hospital.departments.any((Department.name.ilike(f"%{dept_kw}%")) & Department.is_active))
        chosen_hospital = db.scalar(stmt.order_by(Hospital.id))

    if chosen_hospital is None:
        return (
            "I need a hospital and department to book an appointment. Please tell me which hospital or specialty you prefer, or use the Booking page.",
            "appointment_book",
            {"links": [{"label": "Open Booking Form", "href": "/patient/book"}]},
            ctx,
        )

    if chosen_dept is None:
        active_depts = [d for d in chosen_hospital.departments if d.is_active]
        if dept_kw:
            chosen_dept = next((d for d in active_depts if dept_kw.lower() in d.name.lower()), None)
        if chosen_dept is None and active_depts:
            chosen_dept = active_depts[0]

    if chosen_dept is None:
        return (
            "That hospital currently has no active departments available for booking.",
            "appointment_book",
            {"links": [{"label": "Open Booking Form", "href": "/patient/book"}]},
            ctx,
        )

    pending = {
        "type": "book_appointment",
        "hospital_id": chosen_hospital.id,
        "hospital_name": chosen_hospital.name,
        "department_id": chosen_dept.id,
        "department_name": chosen_dept.name,
        "doctor_id": chosen_doctor.id if chosen_doctor else None,
        "doctor_name": chosen_doctor.full_name if chosen_doctor else None,
        "slot_date": slot_date.isoformat(),
    }
    ctx["pending_action"] = pending
    prompt = {
        "en": (
            f"Please confirm before I create this **simulated appointment**:\n\n"
            f"• Hospital: **{chosen_hospital.name}**\n"
            f"• Department: **{chosen_dept.name}**\n"
            f"• Doctor: **{chosen_doctor.full_name if chosen_doctor else 'Any available doctor'}**\n"
            f"• Date: **{slot_date.isoformat()}**\n\n"
            f"Click **Confirm** below (or reply **Yes**). _{t('demo_note', lang)}_"
        ),
        "te": (
            f"ఈ **సిమ్యులేటెడ్ అపాయింట్‌మెంట్** బుక్ చేసే ముందు నిర్ధారించండి:\n\n"
            f"• ఆసుపత్రి: **{chosen_hospital.name}**\n"
            f"• విభాగం: **{chosen_dept.name}**\n"
            f"• డాక్టర్: **{chosen_doctor.full_name if chosen_doctor else 'అందుబాటులో ఉన్న డాక్టర్'}**\n"
            f"• తేదీ: **{slot_date.isoformat()}**"
        ),
        "hi": (
            f"यह **सिम्युलेटेड अपॉइंटमेंट** बुक करने से पहले पुष्टि करें:\n\n"
            f"• अस्पताल: **{chosen_hospital.name}**\n"
            f"• विभाग: **{chosen_dept.name}**\n"
            f"• डॉक्टर: **{chosen_doctor.full_name if chosen_doctor else 'उपलब्ध डॉक्टर'}**\n"
            f"• तारीख: **{slot_date.isoformat()}**"
        ),
        "ta": (
            f"இந்த **மாதிரி முன்பதிவை** உருவாக்குவதற்கு முன் உறுதிப்படுத்தவும்:\n\n"
            f"• மருத்துவமனை: **{chosen_hospital.name}**\n"
            f"• துறை: **{chosen_dept.name}**\n"
            f"• மருத்துவர்: **{chosen_doctor.full_name if chosen_doctor else 'கிடைக்கக்கூடிய மருத்துவர்'}**\n"
            f"• தேதி: **{slot_date.isoformat()}**"
        ),
    }
    return prompt.get(lang, prompt["en"]), "appointment_confirm", {"pending_action": pending}, ctx


def _handle_cancel_request(
    db: Session, patient: Patient, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    appt = db.scalar(
        select(Appointment)
        .where(Appointment.patient_id == patient.id, Appointment.status == "booked")
        .order_by(Appointment.slot_date.asc(), Appointment.id.desc())
    )
    if appt is None:
        return "You don't have any active booked appointments to cancel right now.", "appointment_cancel", {}, ctx
    pending = {
        "type": "cancel_appointment",
        "appointment_id": appt.id,
        "hospital_name": appt.hospital.name,
        "department_name": appt.department.name,
        "slot_date": appt.slot_date.isoformat(),
    }
    ctx["pending_action"] = pending
    msg = {
        "en": (
            f"Please confirm that you want to **cancel** this simulated appointment:\n\n"
            f"• Reference: **#{appt.id}**\n"
            f"• Hospital: **{appt.hospital.name}** ({appt.department.name})\n"
            f"• Date: **{appt.slot_date.isoformat()}**"
        ),
        "te": f"ఈ అపాయింట్‌మెంట్‌ను **రద్దు** చేయాలనుకుంటున్నారని నిర్ధారించండి: **#{appt.id}** — {appt.hospital.name} ({appt.slot_date.isoformat()}).",
        "hi": f"कृपया पुष्टि करें कि आप इस अपॉइंटमेंट को **रद्द** करना चाहते हैं: **#{appt.id}** — {appt.hospital.name} ({appt.slot_date.isoformat()})।",
        "ta": f"இந்த முன்பதிவை **ரத்து** செய்ய விரும்புகிறீர்களா என உறுதிப்படுத்தவும்: **#{appt.id}** — {appt.hospital.name} ({appt.slot_date.isoformat()}).",
    }
    return msg.get(lang, msg["en"]), "appointment_cancel_confirm", {"pending_action": pending}, ctx


def _handle_reschedule_guidance(
    db: Session, patient: Patient, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    return (
        "To reschedule a simulated appointment safely, I can cancel your current booking (with your confirmation) and help you book a new date from the Booking page. Would you like me to cancel your upcoming appointment?",
        "appointment_reschedule",
        {"links": [{"label": "Book New Date", "href": "/patient/book"}]},
        ctx,
    )


def _handle_queue_token(
    db: Session, patient: Patient, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    enc = db.scalar(
        select(Encounter)
        .where(Encounter.patient_id == patient.id, Encounter.status.notin_(("completed", "cancelled")))
        .order_by(Encounter.created_at.desc())
    )
    if enc is None or enc.queue_entry is None:
        msg = {
            "en": "You don't have an active queue token right now. Once the hospital front desk checks you in, your live token number and position will appear here and on your dashboard.",
            "te": "ప్రస్తుతం మీకు యాక్టివ్ క్యూ టోకెన్ లేదు. ఆసుపత్రి ఫ్రంట్ డెస్క్ చెక్-ఇన్ చేసిన తర్వాత మీ లైవ్ టోకెన్ నంబర్ ఇక్కడ కనిపిస్తుంది.",
            "hi": "अभी आपके पास कोई सक्रिय कतार टोकन नहीं है। अस्पताल के फ्रंट डेस्क पर चेक-इन होने के बाद आपका लाइव टोकन यहाँ दिखेगा।",
            "ta": "தற்போது உங்களுக்கு செயலில் உள்ள வரிசை டோக்கன் இல்லை. மருத்துவமனை வரவேற்பறையில் செக்-இன் செய்தவுடன் உங்கள் நேரலை டோக்கன் இங்கே தெரியும்.",
        }
        return msg.get(lang, msg["en"]), "queue_token", {"links": [{"label": "Open Dashboard", "href": "/patient"}]}, ctx

    q = enc.queue_entry
    rank = None
    if q.status in queue_svc.WAITING:
        rank = queue_svc.compute_ranks(queue_svc.active_entries(db, q.hospital_id, q.department_id)).get(q.id)
    ahead = max(0, rank - 1) if rank is not None else 0
    wait_m = queue_svc.wait_minutes(q)
    est_note = (
        "Queue order can change because emergencies are always prioritized first."
        if lang == "en"
        else t("demo_note", lang)
    )
    body = {
        "en": (
            f"Your live queue status at **{enc.hospital.name}** ({enc.department.name}):\n\n"
            f"• Token: **{q.token}**\n"
            f"• Status: **{q.status.replace('_', ' ')}**\n"
            f"• Position: **{f'#{rank} ({ahead} patient(s) ahead)' if rank else '—'}**\n"
            f"• Waiting time so far: **{wait_m} min**\n\n"
            f"_{est_note}_"
        ),
        "te": (
            f"**{enc.hospital.name}** ({enc.department.name}) లో మీ లైవ్ క్యూ స్థితి:\n\n"
            f"• టోకెన్: **{q.token}**\n"
            f"• స్థితి: **{q.status.replace('_', ' ')}**\n"
            f"• స్థానం: **{f'#{rank} ({ahead} మంది ముందు ఉన్నారు)' if rank else '—'}**\n"
            f"• వేచి ఉన్న సమయం: **{wait_m} నిమిషాలు**\n\n"
            f"_అత్యవసర కేసులకు మొదటి ప్రాధాన్యత ఇవ్వబడుతుంది కాబట్టి క్రమం మారవచ్చు._"
        ),
        "hi": (
            f"**{enc.hospital.name}** ({enc.department.name}) में आपकी लाइव कतार स्थिति:\n\n"
            f"• टोकन: **{q.token}**\n"
            f"• स्थिति: **{q.status.replace('_', ' ')}**\n"
            f"• स्थान: **{f'#{rank} ({ahead} मरीज़ आगे)' if rank else '—'}**\n"
            f"• प्रतीक्षा समय: **{wait_m} मिनट**\n\n"
            f"_आपातकालीन मामलों को पहले देखा जाता है, इसलिए क्रम बदल सकता है।_"
        ),
        "ta": (
            f"**{enc.hospital.name}** ({enc.department.name}) இல் உங்கள் நேரலை வரிசை நிலை:\n\n"
            f"• டோக்கன்: **{q.token}**\n"
            f"• நிலை: **{q.status.replace('_', ' ')}**\n"
            f"• இடம்: **{f'#{rank} ({ahead} பேர் முன்னால் உள்ளனர்)' if rank else '—'}**\n"
            f"• காத்திருப்பு நேரம்: **{wait_m} நிமிடங்கள்**\n\n"
            f"_அவசர நோயாளிகளுக்கு முன்னுரிமை அளிக்கப்படுவதால் வரிசை மாறலாம்._"
        ),
    }
    return body.get(lang, body["en"]), "queue_token", {"links": [{"label": "Open Dashboard", "href": "/patient"}]}, ctx


def _handle_prescriptions(
    db: Session, patient: Patient, text: str, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    # Check if asking about a specific abbreviation (OD/BD/TDS/etc.)
    low = text.lower()
    explained = [f"• **{label}**: {desc}" for abbr, (label, desc) in RX_TERMS.items() if re.search(rf"\b{abbr}\b", low)]

    encounters = list(
        db.scalars(
            select(Encounter)
            .where(Encounter.patient_id == patient.id)
            .order_by(Encounter.created_at.desc())
        )
    )
    signed = [e for e in encounters if e.consultation is not None and e.consultation.status == "signed"]

    parts: list[str] = []
    if explained:
        parts.append("Common prescription abbreviations:\n" + "\n".join(explained))

    if signed:
        latest = signed[0]
        c = latest.consultation
        assert c is not None
        items_str = (
            "\n".join(
                f"  - **{it.drug}** — {it.dose}, {it.frequency}, {it.duration}"
                + (f" ({it.instructions})" if it.instructions else "")
                for it in c.items
            )
            if c.items
            else "  - No medicines listed."
        )
        parts.append(
            f"Your latest **signed prescription** ({latest.hospital.name}, Dr. {c.doctor.full_name.replace('Dr. ', '')}):\n"
            f"• Diagnosis: {c.diagnosis or '—'}\n"
            f"• Medicines (original clinical record):\n{items_str}"
            + (f"\n• Follow-up: **{c.follow_up_date.isoformat()}**" if c.follow_up_date else "")
        )
    else:
        parts.append("You don't have any signed prescriptions on record yet. Only doctor-signed prescriptions appear in **Visits**.")

    parts.append(f"_{t('medical_disclaimer', lang)}_")
    return (
        "\n\n".join(parts),
        "prescription_info",
        {"links": [{"label": "View Visits & Prescriptions", "href": "/patient/visits"}]},
        ctx,
    )


def _handle_reports_history(
    db: Session, patient: Patient, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    visits = list(
        db.scalars(
            select(Encounter).where(Encounter.patient_id == patient.id).order_by(Encounter.created_at.desc()).limit(5)
        )
    )
    if not visits:
        return (
            "You have no recorded visits yet. Your visit history and signed prescriptions will appear in **Visits** after a hospital check-in.",
            "medical_reports",
            {"links": [{"label": "Open Visits", "href": "/patient/visits"}]},
            ctx,
        )
    lines = []
    for v in visits:
        signed_label = "Signed Rx available" if (v.consultation and v.consultation.status == "signed") else "No signed Rx"
        lines.append(f"• {v.created_at.date().isoformat()} — **{v.hospital.name}** ({v.department.name}) · `{v.status}` · {signed_label}")
    body = (
        "Here are your recent visits (your authenticated records only):\n\n"
        + "\n".join(lines)
        + "\n\nYou can open and print signed prescriptions on the **Visits** page."
    )
    return body, "medical_reports", {"links": [{"label": "View My Visits", "href": "/patient/visits"}]}, ctx


def _handle_schemes(
    text: str, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    lines = []
    for s in eligibility.SCHEMES:
        lines.append(f"• **{s.name}** ({s.authority})\n  {s.summary}\n  Documents: {', '.join(s.documents[:3])}\n  Official info: {s.official_url}")
    body = (
        "Here are the government welfare schemes listed in MediFlow (simplified demo summaries — verify eligibility on official portals):\n\n"
        + "\n\n".join(lines)
    )
    return body, "welfare_schemes", {"links": [{"label": "Check Eligibility", "href": "/welfare"}]}, ctx


def _handle_app_help(
    text: str, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    body = {
        "en": (
            "Here's how to use **MediFlow Patient Portal**:\n\n"
            "• **Book a visit:** Go to **Book**, pick a hospital, department, doctor (optional), and date.\n"
            "• **Track your queue:** Your **Home** dashboard shows your live token and position.\n"
            "• **Prescriptions & history:** Open **Visits** to view and print doctor-signed prescriptions.\n"
            "• **Update profile & language:** Open **Profile**, or use the globe icon in the top bar."
        ),
        "te": (
            "**MediFlow పేషెంట్ పోర్టల్** ఎలా ఉపయోగించాలి:\n\n"
            "• **విజిట్ బుక్ చేయండి:** **బుక్** పేజీకి వెళ్లి ఆసుపత్రి, విభాగం, తేదీ ఎంచుకోండి.\n"
            "• **క్యూ చూడండి:** **హోమ్** పేజీలో మీ లైవ్ టోకెన్ కనిపిస్తుంది.\n"
            "• **ప్రిస్క్రిప్షన్లు:** **విజిట్లు** పేజీలో డాక్టర్ సంతకం చేసిన ప్రిస్క్రిప్షన్లు చూడవచ్చు.\n"
            "• **భాష మార్చండి:** పైన ఉన్న గ్లోబ్ ఐకాన్ లేదా **ప్రొఫైల్** పేజీని ఉపయోగించండి."
        ),
        "hi": (
            "**MediFlow पेशेंट पोर्टल** का उपयोग कैसे करें:\n\n"
            "• **विजिट बुक करें:** **बुक** पेज पर जाकर अस्पताल, विभाग और तारीख चुनें।\n"
            "• **कतार देखें:** **होम** डैशबोर्ड पर आपका लाइव टोकन दिखता है।\n"
            "• **प्रिस्क्रिप्शन:** **विजिट** पेज पर डॉक्टर द्वारा हस्ताक्षरित प्रिस्क्रिप्शन देखें।\n"
            "• **भाषा बदलें:** ऊपर दिए गए ग्लोब आइकन या **प्रोफ़ाइल** पेज का उपयोग करें।"
        ),
        "ta": (
            "**MediFlow நோயாளி போர்டல்** பயன்படுத்துவது எப்படி:\n\n"
            "• **முன்பதிவு செய்ய:** **முன்பதிவு** பக்கத்திற்கு சென்று மருத்துவமனை, துறை, தேதியைத் தேர்ந்தெடுக்கவும்.\n"
            "• **வரிசை நிலை:** **முகப்பு** பக்கத்தில் உங்கள் நேரலை டோக்கன் தெரியும்.\n"
            "• **மருந்துச் சீட்டுகள்:** **வருகைகள்** பக்கத்தில் கையொப்பமிடப்பட்ட மருந்துச் சீட்டுகளைப் பார்க்கவும்.\n"
            "• **மொழி மாற்றம்:** மேலே உள்ள உலக ஐகான் அல்லது **சுயவிவரம்** பக்கத்தைப் பயன்படுத்தவும்."
        ),
    }
    return body.get(lang, body["en"]), "app_help", {"links": [{"label": "My Profile", "href": "/patient/profile"}]}, ctx


def _handle_support(
    db: Session, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    hospitals = list(db.scalars(select(Hospital).where(Hospital.status == "verified").order_by(Hospital.name).limit(3)))
    contacts = "\n".join(f"• **{h.name}** ({h.city}): 📞 {h.phone or '—'}" for h in hospitals)
    body = (
        "**Patient Support & Visit Checklist:**\n\n"
        "• **What to bring:** Valid ID, previous prescriptions/reports, and your MediFlow MRN.\n"
        "• **After booking:** Your appointment request is simulated; on the day of visit, the front desk checks you in and issues your token.\n"
        + (f"\n**Demo hospital contacts:**\n{contacts}\n" if contacts else "")
        + f"\n_{t('demo_note', lang)}_"
    )
    return body, "general_support", {"links": [{"label": "Find Hospitals", "href": "/hospitals"}]}, ctx


def _handle_context_followup(
    db: Session, patient: Patient, text: str, lang: str, ctx: dict[str, Any]
) -> tuple[str, str, dict[str, Any], dict[str, Any]]:
    last_h = ctx.get("last_hospitals") or []
    idx = _pick_ordinal_index(text, len(last_h)) or 0
    h = db.get(Hospital, last_h[idx]["id"])
    if h is None:
        return _handle_hospital_search(db, None, None, lang, ctx)
    depts = ", ".join(d.name for d in h.departments if d.is_active)
    msg = (
        f"**{h.name}** — {h.city}, {h.state}\n"
        f"• Address: {h.address or '—'}\n"
        f"• Phone: {h.phone or '—'}\n"
        f"• Departments: {depts}\n\n"
        f"Would you like to book a simulated appointment here for tomorrow?"
    )
    return msg, "hospital_followup", {"links": [{"label": "Book Here", "href": f"/patient/book?hospital_id={h.id}"}]}, ctx
