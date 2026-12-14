import type { DemoMessages } from "./en";

export const trDemo: DemoMessages = {
  banner: "Demo erişimi: Tüm içerikler kurgusaldır ve düzenli olarak sıfırlanır. Ödemeler, e-postalar, davetler, yapay zekâ özellikleri ve hesap ayarları devre dışıdır.",
  blocked: "Demo erişiminde kullanılamaz. Kendi hesabın için ücretsiz kaydol.",
  linkInvalid: "Bu demo bağlantısı geçerli değil (artık geçerli değil).",
  securityHint: "Demo erişiminde şifre, iki adımlı giriş ve hesap silme devre dışıdır.",
  admin: {
    nav: "Demo bağlantıları",
    title: "Bağlantı ile demo erişimi",
    subtitle: "Şifresiz doğrudan demo hesaplarına giriş – sunumlar ve ilgilenenler için. Bağlantılar yalnızca demo organizasyonlarındaki hesaplar için geçerlidir.",
    enableShort: "Kısa bağlantıyı etkinleştir",
    shortActive: "Kısa bağlantı etkin (gizli kod yok – adresi bilen herkes demoya girer):",
    shortCreated: "Kısa bağlantı etkinleştirildi.",
    howTo: "Bağlantı yalnızca oluşturulduğunda gösterilir (yalnızca bir sağlama değeri saklanır). „Yeni bağlantı“ mevcut olanı hemen değiştirir, „Engelle“ geçersiz kılar. Her girişte demo hesabının e-posta adresi, engeli ve iki adımlı doğrulaması sıfırlanır. „Kısa bağlantıyı etkinleştir“ bunun yerine /demo-coach gibi okunabilir bir adresi açar.",
    roles: {
      coach: "Koç",
      client: "Danışan (danışan uygulaması)",
      self: "Kendi takipçisi",
    },
    target: {
      coach: "koç portalını açar",
      client: "koçluk alan bir danışanın uygulamasını açar",
      self: "koçu olmayan bir kendi takipçisinin uygulamasını açar",
    },
    account: "Demo hesabı",
    noAccount: "Bu rol için demo hesabı bulunamadı. Lütfen önce demo verilerini oluştur (scripts/demo/ içindeki betik).",
    statusActive: "Bağlantı {date} tarihinden beri etkin",
    statusNone: "Etkin bağlantı yok",
    lastUsed: "Son kullanım: {date} · {count} giriş",
    neverUsed: "Henüz kullanılmadı",
    create: "Bağlantı oluştur",
    rotate: "Yeni bağlantı",
    revoke: "Engelle",
    created: "Yeni bağlantı oluşturuldu. Şimdi kopyala – tekrar gösterilmeyecek.",
    revoked: "Bağlantı engellendi.",
    copy: "Bağlantıyı kopyala",
    errors: {
      noAccount: "Bu rol için demo hesabı yok.",
    },
  },
};
