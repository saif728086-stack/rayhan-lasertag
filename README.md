# LaserTag — রায়হানের camera laser tag

ARCore লাগে না, শুধু camera। সব phone-এ চলবে।

## চালানো
```
npm install
npm start          # http://localhost:3000
```
Camera localhost-এ চলে। Phone-এ test করতে HTTPS লাগবে (deploy — Embarko/Render/Railway/Cloudflare tunnel)।

## Mode
- **Online room:** Room বানাও → ৪ অক্ষরের code বন্ধুদের দাও (২–৬ জন) → host match শুরু (৩ মিনিট, HP ৫❤️)। FIRE দিলে ছবি ওঠে, কে hit হলো বেছে নাও; শেষে winner + ছবির gallery যাচাইয়ের জন্য।
- **Offline Solo Drone (world-anchored):** ৬০ সেকেন্ড। Drone আসল একটা দিকে (bearing+elevation) থাকে — DeviceOrientation sensor দিয়ে phone ঘোরালে drone screen-এ সরে/বাইরে যায়, screen-এর ভিতরে ভাসে না। বাইরে থাকলে edge arrow + কত degree দূরে দেখায়। Crosshair drone-এর উপর এনে FIRE (tap-ও চলে), +10, ছবি gallery-তে। Sensor না পেলে screen-space target fallback + note। Math: `public/aim.js`, test: `node test-aim.js`।

## সীমা (MVP)
- Hit নিজে claim করতে হয় (ছবি প্রমাণ) — automatic detection নেই।
- Room/photo memory-তে; server restart হলে মুছে যাবে। Database নেই।
- একই ঘরে/মাঠে খেলতে হবে; দূরের বন্ধুর সাথে online shooter না।
