// Yaarana settings. Fill these in to go live.

// 1) Firebase web app settings: paste between the curly brackets, replacing null.
//    Leave as null for demo mode (two tabs on one device).
self.FIREBASE_CONFIG = {
  apiKey: "AIzaSyCyFWhCfZn_td6hp7WwIB_MdWUJuOQpDoQ",
  authDomain: "yaarana-942eb.firebaseapp.com",
  databaseURL: "https://yaarana-942eb-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "yaarana-942eb",
  storageBucket: "yaarana-942eb.firebasestorage.app",
  messagingSenderId: "428824053255",
  appId: "1:428824053255:web:c9b34d80b0e0370047cca2"
};

// 2) YouTube Data API key: paste between the quotes to switch on song search.
self.YT_API_KEY = "AIzaSyD45pLNMiNlMNGfPRe3AQv6ta-8MN7rpgE";

// 3) Firebase "Web Push certificate" key pair (for notifications).
self.VAPID_KEY = "BAv0tRjnULvfpDHgg5sKfCXnys2TQtRetjwX2rr1LyJlBs8bZai356PA-ILqL9A-vjXeC2n90kh3IvPpWinHKk0";

// 4) Address of your Cloudflare helper, e.g. "https://yaarana.yourname.workers.dev"
//    (sends notifications and helps calls connect on strict mobile networks).
self.WORKER_URL = "https://yaarana.junejainc.workers.dev";
