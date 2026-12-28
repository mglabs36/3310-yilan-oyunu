# 3310 Yılan

Tuş takımlı klasik telefon tarzında yılan oyunu. Saf HTML, CSS ve JavaScript; tarayıcı sürümü derleme veya bağımlılık istemez.

## Oynanış
- **2 4 6 8:** yön. **1:** yukarı veya sola, **9:** aşağı veya sağa döner.
- Ekranda parmağını kaydırarak ya da klavyede ok tuşları ve WASD ile de oynanır.
- **5:** başlat, duraklat, sürdür. **\*:** yeni oyun. **#:** duraklat. **0:** tam ekran (destekleyen tarayıcılarda).
- Yem 10 puandır. Her beş yemde bir, 5 saniye duran 50 puanlık bonus çıkar. Her 50 puanda yılan hızlanır.
- Kesik çizgili kenardan karşıya geçilir, düz çizgili kenar duvardır.

Duvar modu, zorluk, ekran rengi, ses, titreşim ve en iyi 10 skor Ayarlar'dadır ve cihazda saklanır.

## Dosyalar
| Dosya | Görevi |
|---|---|
| `js/game.js` | Oyun kuralları, tarayıcıdan bağımsız |
| `js/lcd.js` | LCD paneli, piksel yazı tipi |
| `js/renderer.js` | Oyunun ve menülerin çizimi |
| `js/app.js` | Ekran akışı, tuşlar, kaydırma, ayarlar |
| `js/feedback.js` | Ses ve titreşim |
| `js/store.js` | Ayarlar ve skorlar |
| `sw.js` | Çevrimdışı çalışma |

## Bilgisayarda çalıştırma
`npx http-server .` ile açın (dosyaya çift tıklamak yetmez, JavaScript modülleri sunucu ister). Kuralların testi: `npm test`.

## Yayınlama
- **Web:** GitHub Pages, `main` dalının kökünden yayınlar.
- **iPhone paketi:** her değişiklikte GitHub Actions imzasız bir `.ipa` üretir (Actions → Build iOS app → Artifacts, 7 gün saklanır). Sürüm numarası `package.json` dosyasından gelir.

Titreşim Android tarayıcılarında ve iPhone paketinde çalışır; iPhone'da web sayfası olarak açılınca Safari desteklemediği için çalışmaz.

## iPhone'a web uygulaması olarak ekleme
Sayfayı Safari'de açın, Paylaş → Ana Ekrana Ekle deyin. Oyun tam ekran ve internetsiz açılır.
