import { Language, QueueState } from '../types/famease';

export interface FarmerTranslations {
  portalTag: string;
  navBookVisit: string;
  navMyBookings: string;
  navHelp: string;
  signOut: string;
  pageTitle: string;
  pageSubtitlePrefix: string;
  pageSubtitleSuffix: string;
  upcomingTokenTitle: string;
  noActiveTokenTitle: string;
  noActiveTokenBody: string;
  queueTokenLabel: string;
  lastRefreshed: string;
  paymentStartsAfter: string;
  refreshStatus: string;
  refreshing: string;
  postponeVisit: string;
  step1Title: string;
  centresCountSuffix: string;
  openSlotsToday: string;
  step2Title: string;
  fullLabel: string;
  openSuffix: string;
  visitsBooked: string;
  slotFullBtn: string;
  reserveSlotBtn: string;
  footerRule: string;
  needHelp: string;
  tzLabel: string;
  myBookingsTitle: string;
  myBookingsSubtitle: string;
  filterAll: string;
  filterActive: string;
  filterCompleted: string;
  filterArchive: string;
  noBookingsTitle: string;
  noBookingsBody: string;
  bookFirstVisit: string;
  replacedBy: string;
  replaces: string;
  procurementRecorded: string;
  paymentStatusLabel: string;
  trackingOnlyNote: string;
  evidenceRefLabel: string;
  postponeModalTitle: string;
  postponeModalSubtitle: string;
  currentBookingLabel: string;
  chooseReplacementSlot: string;
  confirmPostpone: string;
  cancel: string;
  reviewModalTitle: string;
  reviewModalSubtitle: string;
  confirmBooking: string;
  duplicateRuleNote: string;
  statusLabels: Record<QueueState, string>;
}

export const FARMER_I18N: Record<Language, FarmerTranslations> = {
  en: {
    portalTag: 'Farmer Portal',
    navBookVisit: 'Book Visit',
    navMyBookings: 'My Bookings',
    navHelp: 'Help',
    signOut: 'Sign out',
    pageTitle: 'Book a procurement visit',
    pageSubtitlePrefix: 'Welcome,',
    pageSubtitleSuffix:
      'Select a Nashik centre and an open time window to receive your visit token.',
    upcomingTokenTitle: 'Your upcoming visit token',
    noActiveTokenTitle: 'No active visit token yet',
    noActiveTokenBody:
      'Choose a procurement centre and an open slot below to reserve your visit and generate a queue token.',
    queueTokenLabel: 'Queue Token',
    lastRefreshed: 'Last refreshed:',
    paymentStartsAfter: 'Payment tracking starts after completion',
    refreshStatus: 'Refresh status',
    refreshing: 'Refreshing...',
    postponeVisit: 'Postpone visit',
    step1Title: '1. Choose procurement centre',
    centresCountSuffix: 'active centres in Nashik',
    openSlotsToday: 'open slots today',
    step2Title: '2. Select date & time slot',
    fullLabel: 'Full',
    openSuffix: 'open',
    visitsBooked: 'visits booked',
    slotFullBtn: 'Slot full',
    reserveSlotBtn: 'Reserve this slot',
    footerRule: 'One active booking per farmer per centre/date. Need help? Call Lasalgaon Desk:',
    needHelp: 'Need help?',
    tzLabel: 'IST (Asia/Kolkata)',
    myBookingsTitle: 'My bookings & payment tracking',
    myBookingsSubtitle:
      'Track your visit tokens, procurement weights, and verified external payment status.',
    filterAll: 'All',
    filterActive: 'Active',
    filterCompleted: 'Completed',
    filterArchive: 'Superseded / Skipped',
    noBookingsTitle: 'No bookings match this filter',
    noBookingsBody: 'Reserve a visit slot from the Book Visit screen to see your token here.',
    bookFirstVisit: 'Book a visit',
    replacedBy: 'Replaced by',
    replaces: 'Replaces',
    procurementRecorded: 'Recorded procurement',
    paymentStatusLabel: 'Payment status',
    trackingOnlyNote: 'Tracking only — no funds transferred inside FarmEase.',
    evidenceRefLabel: 'UTR / Evidence Ref',
    postponeModalTitle: 'Postpone visit to a new slot',
    postponeModalSubtitle:
      'Your current Waiting token will become Superseded and its capacity will be released atomically.',
    currentBookingLabel: 'Current reservation',
    chooseReplacementSlot: 'Select an available replacement slot',
    confirmPostpone: 'Confirm postponement',
    cancel: 'Cancel',
    reviewModalTitle: 'Review procurement visit booking',
    reviewModalSubtitle: 'Confirm your slot window to receive an official queue token.',
    confirmBooking: 'Confirm booking',
    duplicateRuleNote: 'Policy: One active booking allowed per farmer per centre and date.',
    statusLabels: {
      Waiting: 'Waiting',
      Called: 'Called',
      'In Progress': 'In Progress',
      Completed: 'Completed',
      Skipped: 'Skipped',
      Superseded: 'Superseded',
    },
  },
  mr: {
    portalTag: 'शेतकरी पोर्टल',
    navBookVisit: 'नोंदणी करा',
    navMyBookings: 'माझ्या नोंदी',
    navHelp: 'मदत',
    signOut: 'बाहेर पडा',
    pageTitle: 'खरेदी केंद्र भेट नोंदणी',
    pageSubtitlePrefix: 'स्वागत आहे,',
    pageSubtitleSuffix:
      'तुमचे टोकन मिळवण्यासाठी नाशिक केंद्र आणि उपलब्ध वेळ निवडा.',
    upcomingTokenTitle: 'तुमचे आगामी भेट टोकन',
    noActiveTokenTitle: 'सध्या कोणतेही सक्रिय टोकन नाही',
    noActiveTokenBody:
      'तुमची भेट नोंदवण्यासाठी आणि रांग टोकन मिळवण्यासाठी खालील खरेदी केंद्र आणि वेळ निवडा.',
    queueTokenLabel: 'रांग टोकन',
    lastRefreshed: 'शेवटचे अद्यतन:',
    paymentStartsAfter: 'खरेदी पूर्ण झाल्यावर पेमेंट स्थिती सुरू होते',
    refreshStatus: 'स्थिती ताजी करा',
    refreshing: 'ताजी करत आहे...',
    postponeVisit: 'भेट पुढे ढकला',
    step1Title: '१. खरेदी केंद्र निवडा',
    centresCountSuffix: 'नाशिकमधील सक्रिय केंद्रे',
    openSlotsToday: 'आज मोकळ्या जागा',
    step2Title: '२. तारीख आणि वेळ निवडा',
    fullLabel: 'पूर्ण भरले',
    openSuffix: 'मोकळ्या',
    visitsBooked: 'नोंदणी पूर्ण',
    slotFullBtn: 'जागा पूर्ण',
    reserveSlotBtn: 'ही वेळ आरक्षित करा',
    footerRule: 'प्रत्येक केंद्र व तारखेसाठी एकच सक्रिय नोंदणी. मदतीसाठी लासलगाव डेस्क:',
    needHelp: 'मदत हवी?',
    tzLabel: 'IST (आशिया/कोलकाता)',
    myBookingsTitle: 'माझ्या नोंदी आणि पेमेंट स्थिती',
    myBookingsSubtitle:
      'तुमची टोकन स्थिती, मालाचे वजन आणि सत्यापित पेमेंट स्थिती येथे पहा.',
    filterAll: 'सर्व',
    filterActive: 'सक्रिय',
    filterCompleted: 'पूर्ण झालेले',
    filterArchive: 'बदललेले / वगळलेले',
    noBookingsTitle: 'या गटात नोंदी आढळल्या नाहीत',
    noBookingsBody: 'टोकन मिळवण्यासाठी नोंदणी करा पानावरून वेळ आरक्षित करा.',
    bookFirstVisit: 'भेट नोंदवा',
    replacedBy: 'नवीन टोकन',
    replaces: 'मागील टोकन',
    procurementRecorded: 'नोंदवलेली खरेदी',
    paymentStatusLabel: 'पेमेंट स्थिती',
    trackingOnlyNote: 'केवळ स्थिती नोंद — FarmEase द्वारे पैसे पाठवले जात नाहीत.',
    evidenceRefLabel: 'UTR / पुरावा क्रमांक',
    postponeModalTitle: 'नवीन वेळेवर भेट पुढे ढकला',
    postponeModalSubtitle:
      'तुमचे सध्याचे प्रतीक्षा टोकन रद्द होऊन नवीन टोकन जारी केले जाईल.',
    currentBookingLabel: 'सध्याची नोंदणी',
    chooseReplacementSlot: 'उपलब्ध नवीन वेळ निवडा',
    confirmPostpone: 'बदल निश्चित करा',
    cancel: 'रद्द करा',
    reviewModalTitle: 'खरेदी केंद्र नोंदणी तपासा',
    reviewModalSubtitle: 'रांग टोकन मिळवण्यासाठी तुमची निवडलेली वेळ निश्चित करा.',
    confirmBooking: 'नोंदणी पक्की करा',
    duplicateRuleNote: 'नियम: एका तारखेला व केंद्रावर एका शेतकऱ्याची एकच सक्रिय नोंदणी राहते.',
    statusLabels: {
      Waiting: 'प्रतीक्षेत',
      Called: 'बोलावले',
      'In Progress': 'प्रक्रिया सुरू',
      Completed: 'पूर्ण झाले',
      Skipped: 'वगळले',
      Superseded: 'बदललेले',
    },
  },
};
