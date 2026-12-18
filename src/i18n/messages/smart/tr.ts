import type { deSmart } from "./de";

export const trSmart: typeof deSmart = {
  training: {
    moreOptions: "Diğer başlatma seçenekleri",
    short: {
      button: "15 dakikalık sürümü başlat",
      hint: "Vaktin mi az? 3 egzersiz, her biri 2 set, kısa molalar. Hiç yapmamaktan iyidir.",
      notice: "15 dakikalık sürüm: {n} egzersiz, her biri 2 set, en fazla 60 sn mola.",
    },
    comeback: {
      title: "Geri dönüş planı",
      lead: "{days} gün antrenmana ara verdin. Yumuşak bir dönüş yap: sonraki antrenmanlar daha az ağırlıkla başlar ve kendiliğinden artar.",
      step: "Sonraki antrenman: {n} / {total}, ağırlıklar −%{pct}",
      steps: "Adımlar: −%30, −%20, −%20, −%10, −%10, sonra plana göre devam.",
      start: "Geri dönüş planıyla başlat",
      notice: "Geri dönüş planı, antrenman {n} / {total}: ağırlıklar %{pct} azaltıldı.",
    },
    travel: {
      title: "Seyahat modu",
      lead: "Otelde ya da yolda mısın? Elinde ne varsa seç. Eksik ekipman gerektiren egzersizler aynı kas için başka egzersizlerle değiştirilir.",
      start: "Bu ekipmanla başlat",
      notice: "Seyahat modu: {n} egzersiz ekipmanına uyarlandı.",
      noticeNone: "Seyahat modu: tüm egzersizler zaten ekipmanına uygun.",
    },
    ghost: {
      title: "Geçmişteki ben ile yarış",
      off: "Kapalı",
      weeks: "{n} hf. önce",
      column: "{n} hf. önce",
      ahead: "{n} daha iyi",
      even: "{n} eşit",
      behind: "{n} daha zayıf",
      volume: "Hacim bugün {me} kg · o zaman {then} kg",
      empty: "Bu döneme ait bu egzersizlerle yapılmış bir antrenman henüz yok.",
      hint: "Setleri işaretle ve {n} hafta öncesinden daha güçlü olup olmadığını gör.",
    },
  },
};
