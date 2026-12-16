import type { ChatReplyMessages } from "./de";

export const trChatReply: ChatReplyMessages = {
  button: "Yanıt öner (YZ)",
  title: "Senin tarzında yanıt önerileri",
  loading: "Öneriler yazılıyor …",
  use: "Kullan",
  again: "Yeni öneriler",
  disclaimer: "YZ önerisi – kontrol et ve düzenle. Gönder'e kendin basana kadar hiçbir şey gönderilmez.",
  noConsentHint: "Bu danışan sohbette YZ desteğine henüz onay vermedi. Onayı kendi uygulamasında Ayarlar bölümünden verir.",
  toSettings: "Sohbet ayarlarına git",
  settings: {
    title: "Sohbette YZ yanıt önerileri",
    text: "Bir danışanla sohbette YZ sana kendi üslubunla yazılmış üç yanıt önerir. Seçer, düzenler ve kendin gönderirsin.",
    notes: "YZ tarzını hazır metinlerinden, üslup notlarından ve onay vermiş danışanlara gönderdiğin önceki mesajlardan öğrenir. Yalnızca metin aktarılır; isimler ve iletişim bilgileri önce yer tutucularla değiştirilir. Fotoğraf, video, dosya ve sesli mesajlar aktarılmaz. Her danışan kendisi onay vermelidir. Her öneri paketinin YZ kotasından bir kez düşer.",
    accept: "Açıklamaları okudum. Onay veren danışanların sohbet metinleri takma adlarla YZ hizmeti Anthropic'e (Claude, işleme ABD'de olabilir) aktarılır; önerileri göndermeden önce kendim kontrol ederim.",
    trial: "Bu YZ özelliği deneme süresinde kilitlidir (maliyet koruması). Özelliği içeren bir paket alındığında kullanılabilir.",
    styleLabel: "Üslup notların",
    styleHint: "Örneğin hitap şekli, uzunluk, emoji veya sevdiğin ifadeler. Yalnızca senin önerilerin için geçerlidir.",
    stylePlaceholder: "Samimi ve kısa yazarım, emojiyi nadiren kullanırım. Sık sık „Sen yaparsın!“ diye bitiririm.",
  },
  consent: {
    title: "Sohbette YZ desteği",
    text: "Koçun sohbet yanıtları için YZ önerileri kullanıyor. Bunun için aranızdaki son metin mesajları isim ve iletişim bilgisi olmadan YZ hizmetine aktarılır. Koçun her yanıtı göndermeden önce kendisi okur.",
    accept: "Koçuma yanıt önerileri gösterilebilmesi için benimle koçum arasındaki son metin mesajlarının takma adlarla YZ hizmeti Anthropic'e (Claude) aktarılmasına onay veriyorum. Onayımı istediğim zaman „Onaylar“ bölümünden geri alabilirim.",
    granted: "Onay verdin. İstediğin zaman aşağıda „Onaylar“ bölümünden geri alabilirsin.",
  },
  errors: {
    unavailable: "YZ yanıt önerileri kuruluşun için kullanılamıyor.",
    orgDisabled: "YZ yanıt önerileri henüz etkin değil. Sahipler veya yöneticiler bunları sohbet ayarlarından etkinleştirir.",
    noConsent: "Bu danışan sohbette YZ desteğine henüz onay vermedi.",
    noClientMessage: "Henüz yanıtlanacak bir danışan mesajı yok.",
    prohibited: "Sohbette tıbbi konular, ilaçlar veya maddeler geçiyor. Bunun için YZ önerisi yok, lütfen kendin yanıtla.",
    quota: "Paketinin bu ayki YZ kotası doldu.",
    refused: "Bu sohbet için öneri oluşturulamadı.",
    provider: "YZ hizmetine şu anda ulaşılamıyor. Lütfen birazdan tekrar dene.",
  },
};
