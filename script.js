// =========================================================================
// LOJİSTİK SABİTLERİ VE GLOBAL DEĞİŞKENLER
// =========================================================================
// Standart kamyon emisyon katsayısı (Ton başına, kilometre başına kg CO2)
const EMISYON_FAKTORU = 0.063;

// Hesaplanan güncel değerleri hafızada tutup Kaizen fonksiyonuyla paylaşmak için global değişkenler
let aktifMesafe = 0;
let aktifMevcutCO2 = 0;

// =========================================================================
// DOM ELEMANLARINI SEÇME
// =========================================================================
const baslangicSecim = document.getElementById('baslangic');
const varisSecim = document.getElementById('varis');
const yukGirdisi = document.getElementById('yuk');
const hesaplaButon = document.querySelector('button[type="submit"]');

const secenekler = document.querySelectorAll('fieldset input[type="checkbox"]');

// Sonuçların yazdırılacağı kartların içindeki yazı alanları (DOM Elementleri)
const mesafeYazisi = document.querySelector('.border-blue-500\\/40 p:nth-child(1)');
const sureYazisi = document.querySelector('.border-blue-500\\/40 p:nth-child(2)');
const mevcutCO2Yazisi = document.querySelector('.border-red-500\\/40 p:nth-child(1)');
const verimlilikYazisi = document.querySelector('.border-emerald-500\\/40 p:nth-child(1)');
const tasarrufYazisi = document.querySelector('.border-emerald-500\\/40 p:nth-child(2)');

// =========================================================================
// ADIM 1: GERÇEK API'DEN ŞEHİRLERİ FETCH ETMEK VE DOM'A YÜKLEMEK
// =========================================================================
async function sehirleriApiIleYukle() {
  try {
    // Türkiye'nin illerini listeleyen ücretsiz, açık kaynak bir API'ye POST isteği atıyoruz
    const response = await fetch('https://countriesnow.space/api/v0.1/countries/states', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ country: "Turkey" })
    });
    
    const data = await response.json();
   // NOT: console.log(data) ile tarayıcı konsolunu incelediğimizde; 
// API'yi tasarlayanların Türkiye illerini içeren listeyi, objenin içindeki "data" 
// anahtarının altına ve küresel bir terim olan "states" (bölge/il) ismiyle 
// bir dizi (array) olarak koyduğunu gördük. Bu yüzden "data.data.states" şeklinde ulaştık.
    const iller = data.data.states;

    // İller listesini Türkçe karakterlere duyarlı olarak alfabetik sıraya diziyoruz
    iller.sort((a, b) => a.name.localeCompare(b.name, 'tr'));

    // DOM'A ÇEVİRME: Gelen array verisini döngüyle HTML elementine dönüştürüp ekrana basıyoruz
    iller.forEach(function(il) {
      // API'den gelen isimdeki "Province" ekini temizliyoruz (Örn: "Bursa Province" -> "Bursa")
      const temizIlAdi = il.name.replace(" Province", "");

      const opt1 = document.createElement('option');
      const opt2 = document.createElement('option');

      opt1.value = temizIlAdi.toLowerCase();
      opt1.textContent = temizIlAdi;
      
      opt2.value = temizIlAdi.toLowerCase();
      opt2.textContent = temizIlAdi;

      // NOT: textContent ile kullanıcıya arayüzde temiz şehir adını gösteriyoruz.
      // value kısmında ise ".toLowerCase()" kullanarak ismi tamamen küçük harfe çeviriyoruz.
      // Böylece Adım 2'deki harita/mesafe API'sine şehir ismini gönderirken 
      // büyük harf veya Türkçe karakter uyuşmazlığı yaşanmasını kesin olarak önlüyoruz.

      // DOM elementlerini select kutularına çocuk eleman olarak bağlıyoruz (Append)
      baslangicSecim.appendChild(opt1);
      varisSecim.appendChild(opt2);
    });

  } catch (error) {
    console.error("Şehirler API'den çekilirken bir hata oluştu:", error);
  }
}

// =========================================================================
// ADIM 2: İKİ ŞEHİR ARASINDAKİ GERÇEK KARAYOLU MESAFESİNİ API İLE FETCH ETMEK
// =========================================================================
async function gercekMesafeFetchEt(kalkis, varis) {
  const k = kalkis.toLowerCase().trim();
  const v = varis.toLowerCase().trim();

  // Eğer kullanıcı aynı şehri seçtiyse API'ye gitmeden kısa bir şehir içi rota dönüyoruz
  if (k === v) {
    return { mesafe: 20, sure: 0.5 };
  }

  try {
    // 1. Koordinat Bulma (Geocoding): Şehir isimlerini OpenStreetMap API'sine sorup enlem/boylam alıyoruz
    const kalkisKoordinatResponse = await fetch(`https://nominatim.openstreetmap.org/search?q=${k},Turkey&format=json&limit=1`);
    const varisKoordinatResponse = await fetch(`https://nominatim.openstreetmap.org/search?q=${v},Turkey&format=json&limit=1`);
    
    const kalkisData = await kalkisKoordinatResponse.json();
    const varisData = await varisKoordinatResponse.json();

    if (kalkisData.length > 0 && varisData.length > 0) {
      const lon1 = kalkisData[0].lon;
      const lat1 = kalkisData[0].lat;
      const lon2 = varisData[0].lon;
      const lat2 = varisData[0].lat;

      // 2. Rota Hesaplama: Aldığımız koordinatları küresel OSRM karayolu rota API'sine gönderiyoruz
      const rotaResponse = await fetch(`https://router.project-osrm.org/route/v1/driving/${lon1},${lat1};${lon2},${lat2}?overview=false`);
      const rotaData = await rotaResponse.json();

      if (rotaData.routes && rotaData.routes.length > 0) {
        // API'den gelen metre cinsini km'ye, saniye cinsini saate çeviriyoruz
        const metre = rotaData.routes[0].distance;
        const saniye = rotaData.routes[0].duration;

        const km = Math.round(metre / 1000);
        const saat = parseFloat((saniye / 3600).toFixed(1));

        return { mesafe: km, sure: saat };
      }
    }
  } catch (error) {
    console.error("Mesafe hesaplama API hatasi, yedek sisteme geçiliyor:", error);
  }

  // İnternet kesilmesi veya API çökmesi durumunda projenin bozulmaması için Güvenli Yedek Plan (Fallback)
  return { mesafe: 450, sure: 6.0 };
}

// =========================================================================
// ADIM 3: ROTAYI HESAPLA BUTONU TETİKLEYİCİSİ 
// =========================================================================
hesaplaButon.addEventListener('click', async function(event) {
  event.preventDefault(); // HTML butonlar doğası gereği tıklanınca sayfayı yeniliyor.bunu engelledik.

  const kalkis = baslangicSecim.value;
  const varis = varisSecim.value;
  const yukMiktari = parseFloat(yukGirdisi.value) || 0;

  // Şehir seçilmediyse kullanıcıyı uyar
  if (!kalkis || !varis) {
    alert("Lütfen başlangıç ve varış şehirlerini seçiniz!");
    return;
  }

  // Kullanıcı deneyimi (UX) için yükleme durumunu arayüze yansıtıyoruz
  hesaplaButon.textContent = "API VERİSİ ÇEKİLİYOR...";
  hesaplaButon.disabled = true;

  // Çift zincirli asenkron API fonksiyonumuzu çağırıp cevabı bekliyoruz (await)
  const rotaBilgisi = await gercekMesafeFetchEt(kalkis, varis);

  // API'den veri başarıyla gelince butonu eski aktif haline döndürüyoruz
  hesaplaButon.textContent = "ROTAYI HESAPLA";
  hesaplaButon.disabled = false;

  // Global değişkenlerimizi güncel coğrafi verilerle dolduruyoruz
  aktifMesafe = rotaBilgisi.mesafe;
  const aktifSure = rotaBilgisi.sure;

  // Lojistik Karbon Ayak İzi Standart Formülü: Mesafe (km) * Yük (Ton) * Emisyon Katsayısı
  aktifMevcutCO2 = Math.round(aktifMesafe * yukMiktari * EMISYON_FAKTORU);

  // DOM Güncellemesi: Çekilen ve hesaplanan verileri Mavi ve Kırmızı kartların içine yazıyoruz
  mesafeYazisi.textContent = `${aktifMesafe} km`;
  sureYazisi.textContent = `${aktifSure} Saat`;
  mevcutCO2Yazisi.textContent = `${aktifMevcutCO2} kg CO2`;

  // Ana değerler her güncellendiğinde yeşil Kaizen kartını da otomatik tetikliyoruz
  kaizenHesapla();
});

// =========================================================================
// ADIM 4: YALIN İYİLEŞTİRME (KAIZEN) HESAPLAMA VE ANLIK DOM GÜNCELLEME
// =========================================================================
function kaizenHesapla() {
  let toplamVerimlilikYuzdesi = 0;

  // Eğer ana yalın iyileştirme checkbox'ı aktif ise seçilen alt kutuların oranlarını topla

    if (secenekler[0] && secenekler[0].checked) toplamVerimlilikYuzdesi += 5; // Grupaj
    if (secenekler[1] && secenekler[1].checked) toplamVerimlilikYuzdesi += 10; // Backhaul
    if (secenekler[2] && secenekler[2].checked) toplamVerimlilikYuzdesi += 5; // Eco-Driving

  // NOT: Burada bu yazım şeklini tercih etmemizin sebebi var "&&" ile yapılan iki aşamalı kontrol (Short-Circuit), tarayıcının 
 // yüklenme hızından kaynaklı milisaniyelik gecikme sadece "secenekler[0].checked" çalışmasını engelleyebilir kod patlar. 
 // Ayrıca ortak çalışılan büyük projelerde, başka bir yazılımcı HTML tasarımını değiştirip 
 // bu kutuları silse bile kodun "null" hatası verip tamamen çökmesini engeller .
 // O yüzden önce orada o öğe var mı bakıyorz sonra işaretlenmiş mi diye bakıyoruz(Defensive Programming).

  // API'den gelen dinamik ve güncel CO2 değeri üzerinden kazanılan tasarrufu buluyoruz
  const tasarrufEdilenCO2 = Math.round((aktifMevcutCO2 * toplamVerimlilikYuzdesi) / 100);

  // Yeşil Kaizen kartının içindeki DOM metinlerini canlı olarak güncelliyoruz
  verimlilikYazisi.textContent = `%${toplamVerimlilikYuzdesi} Verimlilik`;
  tasarrufYazisi.textContent = `${tasarrufEdilenCO2} kg CO2 Tasarruf`;
}

// Checkbox'lara tıklandığında veya tık kaldırıldığında butona basmayı beklemeden anlık tetikle

secenekler.forEach(function(checkbox) {
  checkbox.addEventListener('change', kaizenHesapla);
});

// Proje ilk defa tarayıcıda açıldığında Adım 1'deki Şehirleri Dolduran API fonksiyonunu otomatik başlat
sehirleriApiIleYukle();