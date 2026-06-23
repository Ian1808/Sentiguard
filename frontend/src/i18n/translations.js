// Foundation-scope translations only — covers navigation, page headers,
// and major section titles, NOT every description/help string in the
// app. This is a deliberate scope decision (see conversation history),
// not an oversight. Anything not in here falls back to the English key
// itself via t(), so missing strings show as readable English rather
// than a raw key name or blank text.
export const translations = {
  en: {
    // Nav
    nav_inbox: 'Inbox Scanner',
    nav_dashboard: 'Dashboard',
    nav_settings: 'Settings',
    nav_admin: 'Admin',
    nav_about: 'About',
    sign_out: 'Sign Out',
    mailbox: 'MAILBOX',
    refresh: 'Refresh',
    load_full_inbox: 'Load full inbox',
    show_emails: 'SHOW EMAILS',
    export_report: 'Export Report',

    // Dashboard
    security_dashboard: 'Security Dashboard',
    customise: 'Customise',

    // Settings
    settings_title: 'Settings',
    notifications: 'Notifications',
    appearance: 'Appearance',
    data_on_device: 'Data on This Device',
    danger_zone: 'Danger Zone',
    delete_account: 'Delete account',
    help: 'Help',
    language: 'Language',

    // Landing
    welcome_title: 'Welcome to SentiGuard',
    sign_in_google: 'Sign in with Google',
    connect_mailbox: 'Connect Mailbox',
    continue_guest: 'Continue as Guest',

    // About
    about_title: 'About SentiGuard',
  },
  ms: {
    nav_inbox: 'Pengesan Peti Mel',
    nav_dashboard: 'Papan Pemuka',
    nav_settings: 'Tetapan',
    nav_admin: 'Admin',
    nav_about: 'Tentang',
    sign_out: 'Log Keluar',
    mailbox: 'PETI MEL',
    refresh: 'Muat Semula',
    load_full_inbox: 'Muatkan keseluruhan peti mel',
    show_emails: 'PAPAR E-MEL',
    export_report: 'Eksport Laporan',

    security_dashboard: 'Papan Pemuka Keselamatan',
    customise: 'Sesuaikan',

    settings_title: 'Tetapan',
    notifications: 'Pemberitahuan',
    appearance: 'Rupa',
    data_on_device: 'Data Pada Peranti Ini',
    danger_zone: 'Zon Bahaya',
    delete_account: 'Padam akaun',
    help: 'Bantuan',
    language: 'Bahasa',

    welcome_title: 'Selamat Datang ke SentiGuard',
    sign_in_google: 'Log Masuk dengan Google',
    connect_mailbox: 'Sambungkan Peti Mel',
    continue_guest: 'Teruskan sebagai Tetamu',

    about_title: 'Tentang SentiGuard',
  },
};
