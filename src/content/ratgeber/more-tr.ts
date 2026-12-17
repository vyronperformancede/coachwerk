import type { GuideArticleText } from "./types";
import type { GuideSlugMore } from "./registry";

/** Ek rehber yazıları, Türkçe (Aralık 2026). */
export const guideTrMore: Record<GuideSlugMore, GuideArticleText> = {
  "fitness-coaching-plattform": {
    title: "Fitness koçluk platformu: neler yapabilmeli ve maliyeti ne?",
    metaTitle: "Fitness koçluk platformu: özellikler ve maliyet",
    description: "Fitness ve beslenme koçları için bir koçluk platformunun neler yapması gerektiği, fiyat modelleri ve veri korumada nelere dikkat edileceği.",
    intro: "Bir koçluk platformu, bir antrenman uygulamasından fazlasıdır. Danışan yönetimini, antrenman ve beslenme planlarını, check-in'leri, mesajları ve ödemeleri tek bir sistemde birleştirir; danışanların ise platformu kendi uygulamaları üzerinden kullanır. Burada fitness ve beslenme koçları için bir platformun gerçekten hangi özelliklere ihtiyaç duyduğunu, hangi fiyat modellerinin olduğunu ve maliyeti nasıl gerçekçi tahmin edeceğini öğrenirsin.",
    sections: [
      {
        heading: "Koçluk platformu, koçluk yazılımı, koçluk uygulaması: hangisi ne?",
        paragraphs: [
          "Bu terimler çoğu zaman aynı anlamda kullanılır. Koçluk yazılımı genellikle koç olarak senin çalışma alanındır: danışanlar, planlar, randevular, raporlar. Koçluk uygulaması, danışanlarının telefonda gördüğü kısımdır. Koçluk platformu ikisini birleştirir; böylece veriler programlar arasında kopyalanmak zorunda kalmaz.",
          "Bunu iş ve liderlik koçluğu platformlarından ayırmak önemlidir. Bu platformlar genellikle koçları şirketlerle eşleştirir ve farklı odak noktalarına sahiptir. Fitness ve beslenme koçluğu için antrenman, beslenme ve ölçülebilir ilerleme araçlarına ihtiyacın var.",
        ],
      },
      {
        heading: "Bir fitness koçluk platformunun ihtiyaç duyduğu özellikler",
        paragraphs: [
          "Aşağıdaki yapı taşları, online koçların ve kişisel antrenörlerin çoğunun günlük işini karşılar. Biri eksikse kısa sürede yeniden tablolara ve mesajlaşma uygulamalarına dönersin.",
        ],
        list: [
          "Hedefler, notlar, durum ve görevlerle danışan yönetimi",
          "Egzersiz kütüphanesi, setler, tekrarlar, dinlenme süreleri ve şablonlarla antrenman planlayıcı",
          "Danışan uygulamasında internet bağlantısı olmadan da çalışan antrenman takibi",
          "Kalori ve makro hedefli beslenme planları ile beslenme günlüğü",
          "Sabit sorular, fotoğraflar ve ölçümlerle check-in formları",
          "Kilo grafiği, ölçüler ve fotoğraf karşılaştırmasıyla ilerleme görünümü",
          "Özel mesajlaşma uygulamaları yerine uygulama içi mesajlar",
          "Paketler, sözleşmeler ve ödemeler",
        ],
      },
      {
        heading: "Veri koruma: sağlık verilerini güvende tutmak",
        paragraphs: [
          "Kilo, fotoğraflar, sakatlıklar veya uyku sağlık verisidir ve GDPR'nin 9. maddesi kapsamında özel olarak korunur. Platformun bir veri işleme sözleşmesi sunduğundan, verileri AB'de sakladığından, ekipte rolleri ve yetkileri ayırdığından ve istek üzerine verileri dışa aktarıp sildiğinden emin ol.",
          "Anlık bildirimlerde ve e-postalarda ne yazdığını da kontrol et. İyi platformlar orada yalnızca “Yeni bir mesajın var” gibi genel bilgiler gönderir, içerik göndermez. {product} uygulamasının bu konuları nasıl ele aldığını [özellikler](/funktionen) sayfasında görebilirsin.",
        ],
      },
      {
        heading: "Fiyat modellerine genel bakış",
        paragraphs: [
          "Koçluk platformları genellikle aylık ücretlendirir. Modeller esas olarak fiyatı neyin yükselttiği konusunda farklılaşır. Bu yüzden yalnızca başlangıç fiyatını değil, bir yıl içinde beklediğin danışan sayısındaki fiyatı karşılaştır.",
        ],
        list: [
          "Aktif danışan sayısına göre kademeler: planlaması kolay, fiyat işinle birlikte büyür",
          "Danışan başına fiyat: başlangıçta ucuz, çok danışanla genellikle daha pahalı",
          "Özellik kademeleri: temel özellikler ucuz, beslenme, otomasyonlar veya ekip yalnızca üst paketlerde",
          "Ek maliyetler: kendi logolu uygulaman, ek ekip üyeleri, ödeme ücretleri",
        ],
      },
      {
        heading: "Maliyeti gerçekçi tahmin etmek",
        paragraphs: [
          "Platformu sana kazandırdığı zamanla karşılaştır. Varsayılan değerlerle bir örnek: Veri ve mesaj toplamak için danışan başına haftada on dakika kazanırsan, 20 danışanla ayda 14 saatten fazla eder. Bu zamanı yeni danışanlar veya daha iyi koçluk için kullanabilirsin.",
          "Geçişi de planla: danışan verilerini içe aktarmak, şablon oluşturmak ve danışanları davet etmek birkaç saat sürer. Ücretsiz bir deneme süresi bunu önceden denemene yardımcı olur. {product} paketlerini [fiyatlar](/preise) sayfasında bulabilirsin.",
        ],
      },
      {
        heading: "Bir platformu doğru şekilde test etmek",
        paragraphs: [
          "Deneme süresinde yalnızca menülere tıklamak yerine gerçek bir koçluk haftasını baştan sona dene. Bir test danışanı oluştur, bir plan hazırla, danışan olarak bir check-in doldur ve ona yanıt ver. İş akışlarının çalışma şekline uyup uymadığını hızla fark edersin.",
        ],
        list: [
          "Bir şablondan antrenman planı ne kadar hızlı oluşturuluyor?",
          "Uygulama danışanlarına, eski telefonlarda da nasıl hissettiriyor?",
          "Verilerini her zaman dışa aktarabiliyor musun?",
          "Kendi dilinde yardım ve rehberler var mı?",
        ],
      },
    ],
    faq: [
      { q: "Kişisel antrenör olarak bir koçluk platformuna ihtiyacım var mı?", a: "Danışanlarını seanslar arasında da destekliyorsan genellikle değer. Antrenman planları, ödevler ve ilerleme tek yerde olur ve danışanlar sen olmadan da plana göre antrenman yapar." },
      { q: "Bir platformla beslenme koçluğu da sunabilir miyim?", a: "Evet, makro hedefli beslenme planları ve bir beslenme günlüğü varsa. İzlenebilir kaynaklara sahip bir besin veritabanına ve danışanların için bir barkod tarayıcıya dikkat et." },
      { q: "Tablolardan bir platforma nasıl geçerim?", a: "Önce danışan listeni içe aktar, iki üç plan şablonu oluştur ve ardından danışanları adım adım davet et. Yeni danışanlara doğrudan platformda başla." },
    ],
  },

  "kunden-gewinnen-online-coaching": {
    title: "Online koç olarak danışan kazanmak: reklam bütçesi olmadan işe yarayan 8 yol",
    metaTitle: "Online koç olarak danışan kazanmak: 8 yol",
    description: "Fitness veya beslenme koçu olarak yeni online danışanlar kazanmanın yolları: niş, içerik, tavsiyeler, koç web sitesi ve net bir ön görüşme.",
    intro: "Çoğu online koç bilgi eksikliğinden değil, düzenli olarak yeni danışan bulamamaktan başarısız olur. İyi haber: İlk 10 ila 20 danışanın için büyük bir reklam bütçesine ihtiyacın yok. Net bir teklife, görünür bir çalışmaya ve ilk temastan rezervasyona kadar basit bir yola ihtiyacın var. Bu sekiz yol kendini kanıtlamıştır.",
    sections: [
      {
        heading: "1. Net bir niş seç",
        paragraphs: [
          "Herkese seslenen kimse tarafından bulunmaz. “40 yaş üstü çalışanlar için kuvvet antrenmanı” veya “vardiyalı çalışanlar için beslenme koçluğu” gibi bir niş, içeriklerini daha somut ve önerilerini daha isabetli yapar. Nişini daha sonra genişletebilirsin.",
        ],
      },
      {
        heading: "2. Nasıl çalıştığını gösteren içerikler",
        paragraphs: [
          "Önce-sonra fotoğrafları tek başına artık pek ikna etmiyor. Bunun yerine sürecini göster: bir check-in nasıl görünür, bir planı nasıl uyarlarsın, aksiliklere nasıl tepki verirsin. Kısa videolar ve tek bir ipucu içeren kaydırmalı gönderiler sosyal medyada iyi çalışır.",
          "Danışanlarının fotoğraflarını ve sonuçlarını yalnızca yazılı onaylarıyla paylaş. Sağlık vaatlerinden ve garanti edilen sonuçlardan kaçın. Bu hukuken daha güvenli ve daha inandırıcıdır.",
        ],
      },
      {
        heading: "3. Başlangıç olarak ücretsiz yardım sun",
        paragraphs: [
          "Faydalı bir araç insanların seninle ilgilenmesini sağlar. Örneğin bir [kalori hesaplayıcı](/rechner/kalorienbedarf) veya [makro hesaplayıcı](/rechner/makros) paylaş ve bir gönderide sonucun günlük hayatta nasıl kullanılacağını anlat. Sonrasında sorusu olanlar sana yazar.",
        ],
      },
      {
        heading: "4. Paketlerinle kendi koç web siten",
        paragraphs: [
          "Tek başına bir Instagram profili bir teklif değildir. Paketlerini, sürecini ve bir iletişim formunu içeren kendi sayfan, biri sana yazmadan önce en önemli soruları yanıtlar. {product} ile böyle bir sayfayı kod bilmeden oluşturursun; ilgilenenler doğrudan danışan yönetimine düşer.",
        ],
      },
      {
        heading: "5. Tavsiyeleri aktif olarak teşvik et",
        paragraphs: [
          "Memnun danışanlar seni seve seve tavsiye eder, sadece bunu nadiren kendiliğinden düşünürler. Bir danışan bir ara hedefe ulaştığında, koçluğunun yardımcı olabileceği birini tanıyıp tanımadığını sor. İki taraf için küçük bir bonus, örneğin ücretsiz bir ay, harekete geçirir.",
        ],
      },
      {
        heading: "6. Yerel olarak görünür ol",
        paragraphs: [
          "Online koçlar da bulundukları bölgeden faydalanır. Bir Google işletme profili, fizyoterapi merkezleri veya spor salonlarıyla iş birlikleri ve yüz yüze bir deneme antrenmanı güven oluşturur. Birçok danışan kişisel temasla başlar ve sonra online koçluğa geçer.",
        ],
      },
      {
        heading: "7. Ön görüşmeyi yapılandır",
        paragraphs: [
          "İlginin danışana dönüşüp dönüşmeyeceği ön görüşmede belirlenir. Konuştuğundan çok dinle ve sabit bir sırayı takip et.",
        ],
        list: [
          "Hedef ve sebep: Ne değişmeli ve neden şimdi?",
          "Önceki denemeler: Ne işe yaradı, ne yaramadı?",
          "Günlük hayat: zaman, iş, aile, antrenman imkânları",
          "Önerin: süreç ve fiyatla uygun bir paket",
          "Sonraki adım: başlangıç tarihi ve ön değerlendirme formu",
        ],
      },
      {
        heading: "8. Sadece kazanmak değil, danışanları tutmak",
        paragraphs: [
          "Kalan her danışanın yeniden kazanılması gerekmez. Düzenli [check-in'ler](/ratgeber/check-ins-im-online-coaching), görünür ilerleme ve hızlı yanıtlar danışanları her indirim kampanyasından daha uzun süre tutar. Bir dönem bitmeden önce nasıl devam edileceğini aktif olarak sor.",
        ],
      },
    ],
    faq: [
      { q: "Haftada kaç gönderi paylaşmalıyım?", a: "İki hafta boyunca her gün paylaşmaktansa aylarca haftada üç iyi gönderi daha iyidir. Düzenlilik miktardan daha önemlidir." },
      { q: "Başlangıçta ücretli reklam değer mi?", a: "Genellikle teklifin ve ön görüşmen işe yaradıktan sonra. Aksi halde danışana dönüşmeyen kişiler için ödeme yaparsın." },
      { q: "Hemen rezervasyon yapmayan ilgilenenlerle nasıl ilgilenirim?", a: "Onları ilgilenen olarak kaydet, uygun bir zamanı sor ve o zaman yeniden iletişime geç. Birçoğu ikinci veya üçüncü temastan sonra rezervasyon yapar." },
    ],
  },

  "online-coaching-preise-kalkulieren": {
    title: "Online koçlukta fiyat hesaplamak: doğru fiyatı böyle bulursun",
    metaTitle: "Online koçluk fiyatı hesaplama: adım adım rehber",
    description: "Online koçluğun için fiyat hesaplama: danışan başına zaman, saatlik ücret, sabit giderler, paketler ve süreler, hesaplama örneğiyle.",
    intro: "Birçok koç fiyatını sezgiyle belirler veya rakiplerinin fiyatını kopyalar. Bu çoğu zaman kendini karşılamayan fiyatlara yol açar. Zamanına, giderlerine ve hedefine dayanan basit bir hesaplama daha iyi çalışır. Burada senin ve danışanların için adil bir fiyatı nasıl hesaplayacağını öğrenirsin.",
    sections: [
      {
        heading: "1. Danışan başına zamanını ölç",
        paragraphs: [
          "İki hafta boyunca danışan başına ne kadar zaman harcadığını not et: check-in okumak ve yanıtlamak, planları uyarlamak, mesajlar, randevular. Başlangıçtaki tek seferlik eforu da ekle, örneğin ön değerlendirme ve ilk plan için.",
        ],
      },
      {
        heading: "2. Saatlik ücretini ve sabit giderlerini belirle",
        paragraphs: [
          "Ayda ne kazanmak istediğini ve gerçekte kaç saat koçluk yapabileceğini düşün. Haftada 40 saat koçlukla hesap yapma: içerik, danışan kazanımı, muhasebe ve eğitim de zaman alır.",
          "Sabit giderler arasında yazılım, web sitesi, sigortalar, vergi danışmanlığı ve eğitimler yer alır. Bunları gerçekçi olarak ilgilenebileceğin danışan sayısına böl.",
        ],
      },
      {
        heading: "3. Hesaplama örneği",
        paragraphs: [
          "Varsayılan değerlerle bir örnek: Danışan başına haftada 30 dakikaya, yani ayda yaklaşık 2 saate ihtiyacın var. 60 € saatlik ücretle bu 120 € eder. Aylık 300 € sabit giderin 20 danışana dağılır, yani danışan başına 15 €. Alt sınırın böylece vergiler hariç ayda yaklaşık 135 €'dur.",
          "Bu sayı senin alt sınırındır, fiyatın değil. Fiyatı ayrıca koçluğunun hedef kitlen için değeri ve ne kadar kişisel destek sunduğun belirler.",
        ],
      },
      {
        heading: "4. Tekil hizmetler yerine paketler",
        paragraphs: [
          "Paketler kararı kolaylaştırır ve planlanabilir gelir sağlar. İki üç paket yeterlidir. Bir paket her zaman yalnızca hizmetleri sıralamak yerine bir sonucu ve bir süreci anlatmalıdır.",
        ],
        list: [
          "Temel: antrenman planı, aylık check-in, mesajla yanıtlar",
          "Tam: antrenman ve beslenme, haftalık check-in, daha hızlı yanıt süreleri",
          "Premium: ek olarak video analizi veya yüz yüze seanslar",
        ],
      },
      {
        heading: "5. Süreler ve ödeme şekli",
        paragraphs: [
          "Üç ila altı aylık süreler gerçekçi hedeflere uyar ve sana planlama güvencesi verir. Aylık ödeme giriş engelini düşürür; peşin ödemeyi küçük bir avantajla ödüllendirebilirsin. İptal koşullarını yazılı olarak belirle.",
          "Ülkene bağlı olarak, sabit bir müfredata sahip online programlar uzaktan eğitim veya tüketici koruma kurallarına tabi olabilir. Sözleşmelerini kullanmadan önce bir uzmana kontrol ettir.",
        ],
      },
      {
        heading: "6. Vergileri unutma",
        paragraphs: [
          "KDV göstermek zorunda olup olmadığın, ülkendeki kurallara ve cirona bağlıdır. Örneğin Almanya'da küçük işletme kuralı 2025'ten beri önceki yıl 25.000 € ve içinde bulunulan yıl 100.000 € ciroya kadar geçerlidir. Fiyatları yayınlamadan önce bir vergi danışmanından destek al.",
        ],
      },
      {
        heading: "7. Fiyatlarını düzenli olarak gözden geçir",
        paragraphs: [
          "Fiyatlarını yılda iki kez gözden geçir. Kapasiten doluysa veya bir bekleme listen varsa, bu bir artış işaretidir. Mevcut danışanlarına eski fiyatlarından devam edebilir, yeni danışanları yeni fiyatla başlatabilirsin.",
        ],
      },
    ],
    faq: [
      { q: "Fiyatlarımı web sitemde göstermeli miyim?", a: "Genellikle evet. Görünür fiyatlar teklifine uymayan ilgilenenleri önceden eler ve ön görüşmelerde zaman kazandırır." },
      { q: "İndirimler mantıklı mı?", a: "Yalnızca hedefli olarak, örneğin tavsiyeler veya peşin ödeme için. Kalıcı indirimler koçluğunun algılanan değerini düşürür." },
      { q: "Danışanlar fiyatı yüksek bulursa ne yapmalıyım?", a: "Fiyatı düşürmek yerine süreci ve sonucu açıkla. Bütçe uymuyorsa daha küçük bir paket daha iyi bir çözüm olabilir." },
    ],
  },

  "makros-berechnen": {
    title: "Makro hesaplama: protein, yağ ve karbonhidratı doğru dağıtmak",
    metaTitle: "Makro hesaplama: protein, yağ ve karbonhidrat",
    description: "Makrolarını 4 adımda hesapla: kalori hedefi, kilogram başına protein, yağ oranı ve karbonhidratlar. Hesaplama örneği ve hesaplayıcı ile.",
    intro: "Makro besinler, kısaca makrolar, protein, yağ ve karbonhidrattır. Dağılımları ne kadar tok kaldığını, ne kadar iyi antrenman yaptığını ve kilo verirken ne kadar kas koruduğunu belirler. Burada makrolarını adım adım nasıl hesaplayacağını öğrenirsin. Hemen hesaplamak istersen ücretsiz [makro hesaplayıcımızı](/rechner/makros) kullan.",
    sections: [
      {
        heading: "Adım 1: Kalori hedefini belirle",
        paragraphs: [
          "Makrolar kalorilerinin dağılımıdır. Bu yüzden önce hedefin için bir kalori hedefine ihtiyacın var: kilo vermek, korumak veya kas kazanmak. Bunun nasıl yapıldığını [kalori ihtiyacı hesaplama](/ratgeber/kalorienbedarf-berechnen) rehberimiz açıklıyor.",
        ],
      },
      {
        heading: "Adım 2: Vücut ağırlığının kilogramı başına protein",
        paragraphs: [
          "Kuvvet antrenmanı yapan kişiler için uzman kuruluşlar günde vücut ağırlığının kilogramı başına yaklaşık 1,4 ila 2,0 g protein önerir. Kilo verirken üst aralıktaki bir miktar kasın korunmasına yardımcı olur. Belirgin fazla kiloda birçok koç mevcut kilo yerine hedef kiloyla hesaplar.",
          "Böbrek hastalığın veya başka sağlık sorunların varsa protein miktarını önce doktorunla konuş.",
        ],
      },
      {
        heading: "Adım 3: Yağı çok düşük tutma",
        paragraphs: [
          "Yağ esansiyel yağ asitleri sağlar ve yağda çözünen vitaminlerin emilimine yardımcı olur. Kalorilerin yaklaşık yüzde 25 ila 35'i çoğu insan için iyi bir aralıktır. Uzun süre çok düşük yağlı beslenmek mantıklı değildir.",
        ],
      },
      {
        heading: "Adım 4: Karbonhidratlar geri kalanı doldurur",
        paragraphs: [
          "Protein ve yağdan sonra kalan kaloriler karbonhidratlara gider. Yoğun antrenman için en önemli enerji kaynağıdır. Dönüşüm için şu değerler geçerlidir:",
        ],
        list: [
          "1 g protein: yaklaşık 4 kcal",
          "1 g karbonhidrat: yaklaşık 4 kcal",
          "1 g yağ: yaklaşık 9 kcal",
          "1 g alkol: yaklaşık 7 kcal",
        ],
      },
      {
        heading: "Hesaplama örneği",
        paragraphs: [
          "75 kg olan bir kişi kilo vermek istiyor ve kalori hedefi 2.000 kcal. Kilogram başına 2,0 g proteinle 150 g protein, yani 600 kcal eder. Yüzde 30 yağ 600 kcal, yani yaklaşık 67 g yağdır. Karbonhidratlar için 800 kcal, yani 200 g kalır.",
        ],
      },
      {
        heading: "Makroları günlük hayatta uygulamak",
        paragraphs: [
          "Kimse makrolarını her gün gramı gramına tutturamaz. Haftalık ortalama daha önemlidir. Önce her öğün için protein kaynaklarını planla, gerisi çoğu zaman kendiliğinden gelir. Barkod tarayıcılı bir beslenme günlüğü kayıt yapmayı hızlandırır ve nerede olduğunu gösterir.",
          "İki üç hafta sonra kilonun ve performansının istenen yönde gidip gitmediğini kontrol et ve ardından ayarla. Sapma olan tek tek günler normaldir.",
        ],
      },
    ],
    faq: [
      { q: "Kilo vermek için makro saymam gerekir mi?", a: "Hayır. Kilo vermek için belirleyici olan kalori dengesidir. Ancak makrolar tok kalmana ve kas korumana yardımcı olur." },
      { q: "Ne kadar protein çok fazladır?", a: "Sağlıklı yetişkinler için kilogram başına 2 g'ın üzerindeki miktarlar da güvenli kabul edilir, ancak kas gelişimi için genellikle ek fayda sağlamaz. Bir sağlık sorunun varsa doktorunla konuş." },
      { q: "Antrenman günlerinde farklı mı beslenmeliyim?", a: "Mantıklı olabilir, örneğin antrenman günlerinde daha fazla, dinlenme günlerinde daha az karbonhidrat. Başlangıç için tüm günlerde aynı hedef yeterlidir." },
    ],
  },

  "trainingsplan-erstellen": {
    title: "Antrenman planı oluşturmak: kuvvet ve kas gelişimi için yapı, hacim ve ilerleme",
    metaTitle: "Antrenman planı oluşturmak: yapı ve ilerleme",
    description: "6 adımda antrenman planı oluştur: hedef, antrenman bölünmesi, egzersiz seçimi, set ve tekrarlar, ilerleme ve deload haftaları.",
    intro: "İyi bir antrenman planı tesadüf değildir. Hedefe, ayrılabilen zamana ve antrenman deneyimine uyar ve zamanla zorlaşır. Bu rehberde kendin veya danışanların için kuvvet ve kas gelişimine yönelik bir antrenman planını nasıl oluşturacağını öğrenirsin.",
    sections: [
      {
        heading: "1. Hedefi ve çerçeveyi netleştir",
        paragraphs: [
          "Başlangıçta üç soru vardır: Hedef ne, haftada kaç gün gerçekçi ve hangi ekipmanlar mevcut? Gerçekten yapılan üç seanslık bir plan, düzenli olarak atlanan beş seanslık bir plandan daha fazlasını sağlar.",
        ],
      },
      {
        heading: "2. Doğru antrenman bölünmesini seç",
        paragraphs: [
          "Kas gelişimi için her kas grubunu haftada yaklaşık iki kez çalıştırmak kendini kanıtlamıştır. Ayrılabilen zamana göre farklı bölünmeler ortaya çıkar.",
        ],
        list: [
          "2 ila 3 gün: tüm vücut antrenmanı",
          "4 gün: dönüşümlü üst vücut ve alt vücut",
          "5 ila 6 gün: itme, çekme, bacak (push, pull, legs)",
        ],
      },
      {
        heading: "3. Egzersizleri seç",
        paragraphs: [
          "Her seansı squat, deadlift, bench press, row ve omuz press gibi birkaç temel egzersiz veya uygun makine varyasyonları etrafında kur. Küçük kaslar için izolasyon egzersizleri ekle. Kişinin güvenli ve ağrısız yapabileceği egzersizleri seç.",
        ],
      },
      {
        heading: "4. Setler, tekrarlar ve yoğunluk",
        paragraphs: [
          "Kas gelişimi için çalışmalar, kas grubu başına haftada yaklaşık 10 ila 20 zorlu setle iyi sonuçlar gösteriyor. Yeni başlayanlar daha azıyla yetinir. 6 ila 15 tekrar iyi çalışır; kuvvet için odak daha çok 3 ila 6 tekrardadır.",
          "Yoğunluğu RIR (yedekteki tekrar) veya RPE ile yönetirsin. 1 ila 3 tekrar yedekte bırakılan bir set zorlayıcıdır ama iyi kontrol edilir. Temel egzersizlerde 2 ila 3 dakikalık dinlenmeler performansı korumaya yardımcı olur.",
        ],
      },
      {
        heading: "5. İlerlemeyi planla",
        paragraphs: [
          "Kaslar, talep yavaşça arttığında büyür. Önce tekrarları bir aralık içinde artır, örneğin 8'den 12'ye, ardından ağırlığı. Son performansını bilmek için her seansı kaydet. Bir antrenman takip aracı bunu bir sonraki antrenmanda otomatik olarak gösterir.",
        ],
      },
      {
        heading: "6. Deload ve plan değişikliği",
        paragraphs: [
          "Dört ila sekiz haftalık yoğun çalışmadan sonra daha az setli daha hafif bir hafta yorgunluğu azaltmaya yardımcı olur. Ardından uyarlanmış bir planla devam edilir. Egzersizleri çok sık değiştirme: ilerleme ancak egzersizler birkaç hafta aynı kaldığında ölçülebilir.",
          "Koç olarak şablonlarla çalışıp onları her danışana uyarlayarak zaman kazanırsın. Hazır planları şablon kütüphanesinde bulursun, daha fazlası [özellikler](/funktionen) sayfasında.",
        ],
      },
    ],
    faq: [
      { q: "Bir antrenman ne kadar sürmeli?", a: "Çoğu kişi için 45 ila 75 dakika yeterlidir. Belirleyici olan salonda geçen süre değil, zorlu setlerin sayısıdır." },
      { q: "Antrenman planımı ne sıklıkla değiştirmeliyim?", a: "Yaklaşık dört ila sekiz haftada bir veya ilerleme birkaç hafta durduğunda. Daha fazla ağırlık gibi küçük ayarlamalar her haftaya aittir." },
      { q: "Yeni başlayan biri olarak bölünmüş programa ihtiyacım var mı?", a: "Hayır. Yeni başlayanlar için haftada iki üç seanslık tüm vücut planı genellikle en iyi seçimdir." },
    ],
  },
};
