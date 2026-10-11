import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const resources = {
  en: {
    translation: {
      nav: {
        brand: "MediCare 360",
        home: "Home",
        doctors: "Find Doctors",
        packages: "Health Packages",
        myAppointments: "My Appointments",
        liveQueue: "Live Queue",
        timeline: "Health Records",
        login: "Sign In",
        register: "Register",
        logout: "Sign Out",
        emergency: "Emergency 24x7: 1800-360-9999",
      },
      hero: {
        tagline: "Trusted Clinical Care Across India",
        title: "Your Health, Our Sacred Priority",
        subtitle:
          "Connect with top certified medical specialists, book conflict-free OPD appointments, and track your live queue in real-time.",
        bookNow: "Book Doctor Appointment",
        viewDoctors: "Explore 30+ Specialists",
        statsHappyPatients: "250,000+ Happy Patients",
        statsSpecialists: "50+ Super Specialists",
        statsWaitTime: "<15 Min Average OPD Wait",
      },
      departments: {
        title: "Clinical Centers of Excellence",
        subtitle:
          "Multidisciplinary medical departments equipped with advanced diagnostic technologies.",
      },
      doctors: {
        title: "Meet Our Senior Medical Specialists",
        subtitle:
          "Verified physicians committed to clinical excellence and personalized patient care.",
        searchPlaceholder: "Search by doctor name or specialty...",
        allDepartments: "All Departments",
        consultationFee: "Consultation Fee",
        experience: "years experience",
        bookAppointment: "Book Appointment",
        noDoctorsFound: "No doctors found matching your criteria.",
        selectDate: "Select Appointment Date",
        availableSlots: "Available Slots",
        morningSlots: "Morning Sessions",
        afternoonSlots: "Afternoon Sessions",
      },
      booking: {
        title: "Appointment Booking Wizard",
        stepSlot: "1. Slot Selection",
        stepDetails: "2. Patient Review",
        stepPayment: "3. Secure Payment",
        stepConfirmation: "4. Confirmation",
        holdNotice:
          "Slot is reserved for you for 5 minutes. Please complete payment before it expires.",
        holdExpired: "Your 5-minute hold has expired. Please select a slot again.",
        slotConflict:
          "This slot was just booked by another patient. Please pick an alternative slot.",
        payOnline: "Pay Online via Razorpay",
        payAtCounter: "Pay at Hospital Counter (Walk-in)",
        proceedPayment: "Proceed to Payment",
        confirmWalkin: "Confirm Walk-in Appointment",
        bookingSuccess: "Appointment Confirmed Successfully!",
        downloadIcs: "Add to Calendar (.ics)",
        viewQueue: "Track Live Queue Status",
      },
      queue: {
        title: "Live OPD Queue Tracker",
        currentToken: "Currently Serving Token",
        yourToken: "Your Token Number",
        patientsAhead: "Patients Ahead of You",
        estimatedWait: "Estimated Wait Time",
        minutes: "minutes",
        statusWaiting: "Waiting in Lobby",
        statusCalled: "Please Proceed to Doctor's Chamber",
        statusInConsultation: "Currently with Doctor",
        statusCompleted: "Consultation Completed",
        liveNotice: "Real-time updates active via Hospital OPD Event Mesh.",
      },
    },
  },
  hi: {
    translation: {
      nav: {
        brand: "मेडीकेयर 360",
        home: "होम",
        doctors: "डॉक्टर खोजें",
        packages: "स्वास्थ्य पैकेज",
        myAppointments: "मेरी नियुक्तियाँ",
        liveQueue: "लाइव कतार",
        timeline: "स्वास्थ्य रिकॉर्ड",
        login: "लॉग इन",
        register: "पंजीकरण",
        logout: "लॉग आउट",
        emergency: "आपातकालीन 24x7: 1800-360-9999",
      },
      hero: {
        tagline: "भारत का भरोसेमंद क्लिनिकल अस्पताल",
        title: "आपका स्वास्थ्य, हमारी सर्वोच्च प्राथमिकता",
        subtitle:
          "शीर्ष विशेषज्ञ डॉक्टरों से परामर्श लें, लाइव ओपीडी टोकन ट्रैक करें और डिजिटल स्वास्थ्य रिकॉर्ड सुरक्षित रखें।",
        bookNow: "अपॉइंटमेंट बुक करें",
        viewDoctors: "विशेषज्ञ डॉक्टर देखें",
        statsHappyPatients: "2,50,000+ संतुष्ट मरीज़",
        statsSpecialists: "50+ विशेषज्ञ",
        statsWaitTime: "<15 मिनट औसत ओपीडी प्रतीक्षा",
      },
      departments: {
        title: "हमारे प्रमुख चिकित्सा विभाग",
        subtitle: "अत्याधुनिक तकनीक और अनुभवी डॉक्टरों से सुसज्जित विभाग।",
      },
      doctors: {
        title: "हमारे वरिष्ठ विशेषज्ञ डॉक्टरों से मिलें",
        subtitle: "विश्वसनीय और अनुभवी विशेषज्ञ आपकी सेवा में सदैव तत्पर।",
        searchPlaceholder: "डॉक्टर का नाम या विशेषज्ञता खोजें...",
        allDepartments: "सभी विभाग",
        consultationFee: "परामर्श शुल्क",
        experience: "वर्षों का अनुभव",
        bookAppointment: "अपॉइंटमेंट बुक करें",
        noDoctorsFound: "कोई डॉक्टर नहीं मिला।",
        selectDate: "तारीख चुनें",
        availableSlots: "उपलब्ध स्लॉट",
        morningSlots: "सुबह का सत्र",
        afternoonSlots: "दोपहर का सत्र",
      },
      booking: {
        title: "अपॉइंटमेंट बुकिंग विज़ार्ड",
        stepSlot: "1. स्लॉट चयन",
        stepDetails: "2. मरीज़ विवरण",
        stepPayment: "3. सुरक्षित भुगतान",
        stepConfirmation: "4. पुष्टि",
        holdNotice:
          "यह स्लॉट आपके लिए 5 मिनट के लिए सुरक्षित है। कृपया समय समाप्त होने से पहले भुगतान करें।",
        holdExpired: "आपका 5 मिनट का समय समाप्त हो गया है। कृपया दोबारा स्लॉट चुनें।",
        slotConflict:
          "यह स्लॉट किसी अन्य मरीज़ द्वारा बुक कर लिया गया है। कृपया दूसरा स्लॉट चुनें।",
        payOnline: "रेज़रपे से ऑनलाइन भुगतान करें",
        payAtCounter: "अस्पताल काउंटर पर भुगतान करें",
        proceedPayment: "भुगतान करें",
        confirmWalkin: "अपॉइंटमेंट की पुष्टि करें",
        bookingSuccess: "अपॉइंटमेंट सफलतापूर्वक बुक हो गया!",
        downloadIcs: "कैलेंडर में जोड़ें (.ics)",
        viewQueue: "लाइव कतार स्थिति देखें",
      },
      queue: {
        title: "लाइव ओपीडी कतार ट्रैकर",
        currentToken: "वर्तमान में परामर्श ले रहा टोकन",
        yourToken: "आपका टोकन नंबर",
        patientsAhead: "आपसे आगे मरीज़",
        estimatedWait: "अनुमानित प्रतीक्षा समय",
        minutes: "मिनट",
        statusWaiting: "प्रतीक्षालय में प्रतीक्षा करें",
        statusCalled: "कृपया डॉक्टर के कक्ष में पधारें",
        statusInConsultation: "डॉक्टर के साथ परामर्श जारी",
        statusCompleted: "परामर्श संपन्न",
        liveNotice: "अस्पताल लाइव ओपीडी सिस्टम से रीयल-टाइम अपडेट जारी।",
      },
    },
  },
};

void i18n.use(initReactI18next).init({
  resources,
  lng: "en",
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
