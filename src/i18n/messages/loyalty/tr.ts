import type { LoyaltyMessages } from "./de";

/** Müşteri bağlılığı: yıllık özet ve diğerleri (müşteri uygulaması). */
export const trLoyalty: LoyaltyMessages = {
  yearReview: {
    action: "Yıllık özet",
    title: "{year} yılın",
    subtitle: "Antrenman yılın {product} tarzında bir görsel olarak – hikâyen veya akışın için. Neyin görüneceğine sen karar verirsin.",
    year: "Yıl",
    statsLabel: "Neler görünsün?",
    statsHint: "Hiçbir şey önceden seçili değil. En fazla {max} değer seç. Yalnızca bu yıl kaydı olan değerler sunulur.",
    noStats: "Bu yıl için henüz gösterilecek bir şey yok. Bir antrenmanı tamamla ya da kardiyo, alışkanlık veya beslenme kaydet – yılın burada görünür.",
    privacy: "Vücut ağırlığı ve sağlık değerleri bilerek dahil edilmez. Görsel yalnızca senin için oluşturulur; saklamayız. Yalnızca herkese göstermek istediklerini paylaş.",
    previewAlt: "Yıllık özet önizlemesi",
    fileName: "yillik-ozet",
    shareText: "{product} ile {year} yılım",
    stats: {
      workouts: "Antrenman",
      training_hours: "Saat antrenman",
      volume_kg: "Kaldırılan ağırlık",
      records: "Yeni kişisel rekor",
      week_streak: "Art arda antrenman haftası",
      active_days: "Aktif gün",
      habit_checks: "Tamamlanan alışkanlık",
      activities: "Kardiyo seansı",
      activity_km: "Kardiyo mesafesi",
      nutrition_days: "Beslenme kaydedilen gün",
      checkins: "Check-in",
      badges: "Yeni rozet",
      top_exercise: "Favori egzersiz",
    },
    units: { kg: "kg", t: "ton", lb: "lb", km: "km", mi: "mil", sets: "{count} set" },
    card: {
      title: "{year} yılım",
      titleName: "{name} · {year}",
      empty: "Gelecek yıl çok güçlü olacak.",
      cta: "Yılına {product} ile başla",
    },
    teaser: {
      title: "{year} yılın tamamlandı",
      text: "Bu yıl neler başardığını gör ve hikâye olarak paylaş.",
      cta: "Yıllık özeti aç",
    },
  },
};
