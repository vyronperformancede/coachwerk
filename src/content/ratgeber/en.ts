import type { GuideTexts } from "./types";
import { guideEnMore } from "./more-en";
import { guideEnMore2 } from "./more2-en";

export const guideEn: GuideTexts = {
  "online-coaching-starten": {
    title: "How to start online coaching: a guide for fitness and nutrition coaches",
    metaTitle: "How to start online coaching in 7 steps",
    description: "How to start online coaching as a fitness or nutrition coach: offer, pricing, processes, data protection and the right software – step by step.",
    intro: "Online coaching frees you from fixed session times and from one location. To make it work you need more than a training app and a messenger: a clear offer, fixed processes and a structure that still holds with 30 or 50 clients. This guide walks you through the most important steps.",
    sections: [
      {
        heading: "1. Define your audience and offer",
        paragraphs: [
          "The better you know who you coach, the easier your copy, pricing and plans become. \"Everyone who wants to get fitter\" is too broad. Better audiences are busy professionals with little time, women after pregnancy or strength athletes planning their first competition.",
          "Describe your offer as an outcome and a routine: what does the client achieve in 12 weeks, and what do they get every week? Typical elements are an individual training plan, a nutrition framework, a weekly check-in and message replies within a fixed time.",
        ],
      },
      {
        heading: "2. Plan packages and prices",
        paragraphs: [
          "Offer a few clearly separated packages, for example a starter package with a training plan and a monthly check-in, and a complete package with training, nutrition and a weekly check-in. Terms of three to six months fit realistic goals well.",
          "Work out your price from your time: how many minutes do you spend per client per week on check-ins, plan changes and messages? That time, your hourly rate and your fixed costs give you the lower limit.",
        ],
      },
      {
        heading: "3. Standardise your processes",
        paragraphs: [
          "The biggest time sink in online coaching is unplanned one-off work. Decide how a new client starts and how every week runs. A fixed routine also makes the experience better for the client.",
        ],
        list: [
          "Intro call and intake questionnaire with goals, training experience, injuries and daily life",
          "Starting data: weight, measurements, progress photos",
          "First training plan and nutrition framework within a few days",
          "Weekly check-in on a fixed day with fixed questions",
          "Plan review every four to six weeks",
        ],
      },
      {
        heading: "4. Build training and nutrition plans efficiently",
        paragraphs: [
          "You don't need to reinvent every plan. Work with templates that you adapt per client: exercise selection, volume and intensity change, the basic structure stays. In {product} you can start with ready-made plans from the [template library](/funktionen) and edit them freely.",
          "For nutrition, a framework of calorie and macro targets is often enough. Estimate the requirement with our free [calorie calculator](/rechner/kalorienbedarf) and split it with the [macro calculator](/rechner/makros).",
        ],
      },
      {
        heading: "5. Don't forget data protection and the law",
        paragraphs: [
          "In coaching you often process health data: weight, photos, injuries, sleep. Under the GDPR this data is specially protected. You need your clients' explicit consent, a privacy policy and a data processing agreement with your software provider.",
          "WhatsApp groups and shared spreadsheets are not suitable for this. Depending on how your programme is set up, distance learning rules or tax obligations may also apply. Have your contract and pricing checked by a professional.",
        ],
      },
      {
        heading: "6. Choose the right software",
        paragraphs: [
          "Separate tools are fine at the beginning. From around ten clients, jumping between app, spreadsheet, chat and payment provider costs noticeable time. Coaching software brings client management, plans, check-ins, messages and payments together in one place. What to look for is explained in our guide [Choosing coaching software](/ratgeber/coaching-software-auswaehlen).",
        ],
      },
      {
        heading: "7. Win and keep clients",
        paragraphs: [
          "At the start, new clients usually come through referrals and social media. Show real routines instead of only before-and-after pictures: what a check-in looks like, how you adjust plans, how you can be reached. Your own coach website with packages and a contact form makes it easy to get started.",
          "Keeping clients is cheaper than winning new ones. Regular check-ins, visible progress and fast replies matter more than any discount campaign.",
        ],
      },
    ],
    faq: [
      { q: "How many clients can I coach online?", a: "It depends on the package. With standardised processes and weekly check-ins, many coaches look after 20 to 40 clients alongside other work. What matters is the time per client per week." },
      { q: "Do I need my own app for my coaching?", a: "No. Coaching software with a client app is enough. Your clients see their plans there, log workouts and meals and send check-ins without you building your own app." },
      { q: "What does it cost to start online coaching?", a: "Fixed costs are low: software, website, possibly insurance and advice. Above all, plan for your own time until the first clients arrive." },
    ],
  },

  "coaching-software-auswaehlen": {
    title: "Choosing coaching software: 10 criteria for fitness and nutrition coaches",
    metaTitle: "Choosing coaching software: 10 criteria",
    description: "Which coaching software suits you? 10 criteria from training plans and check-ins to data protection, with a checklist for your comparison.",
    intro: "There are many apps for coaches, but not every one fits your business model. A personal trainer with studio sessions needs something different from a pure online coach with 40 clients. These ten criteria help you find the software that fits.",
    sections: [
      { heading: "1. Client management", paragraphs: ["All information about a client should be in one place: goals, intake, notes, contracts, progress and messages. Make sure internal notes are separate from content the client can see and that you can filter and group clients."] },
      { heading: "2. Training plans", paragraphs: ["Check how flexible the builder is: weeks and days, sets, reps, RPE or RIR, rest, supersets, tempo. A large exercise library and reusable templates save you hours every week."] },
      { heading: "3. Workout tracking for clients", paragraphs: ["Your clients train with their phone in hand. The app should show their last performance, have a rest timer and work without signal in a basement gym."] },
      { heading: "4. Nutrition", paragraphs: ["If you coach nutrition you need macro targets, a food diary with a good food database and ideally a barcode scanner. For some clients it makes sense to hide calorie numbers. That should be possible too."] },
      { heading: "5. Check-ins and progress", paragraphs: ["Check-ins are the heart of online coaching. Good software reminds clients automatically, collects answers, weight, measurements and photos and clearly shows you who is still outstanding. More in our guide [Check-ins in online coaching](/ratgeber/check-ins-im-online-coaching)."] },
      { heading: "6. Communication", paragraphs: ["Messages belong with the client, not in your private messenger. Voice messages, broadcasts to groups and notifications that don't reveal sensitive content are practical."] },
      { heading: "7. Payments and contracts", paragraphs: ["Recurring payments, invoices and contract terms should be linked directly to the client. That way you see at a glance who has paid and whose contract ends soon."] },
      { heading: "8. Data protection and server location", paragraphs: ["For coaches in the EU this is a must. Ask about the server location, a data processing agreement, two-factor sign-in and how photos and health data are protected."] },
      { heading: "9. Your own brand", paragraphs: ["Your clients should experience your coaching, not the software provider's logo. Look for your own logo, your own colours and a coach website where prospects can request or book packages."] },
      { heading: "10. Price and growth", paragraphs: ["Don't only compare the entry price but also what happens at 30 or 60 clients and which features only come in more expensive plans. A free trial is the fastest way to see whether the workflows suit you."] },
      {
        heading: "Checklist for your comparison",
        paragraphs: ["Test every tool with a real workflow: create a test client, assign a plan, train one session yourself in the client app and send a check-in. You will quickly notice what works day to day."],
        list: [
          "How long does it take to set up a client completely?",
          "How does the client app feel on a phone?",
          "Does training work without internet?",
          "Is there a data processing agreement and EU hosting?",
          "What does the software cost at your planned number of clients?",
        ],
      },
    ],
    faq: [
      { q: "What is coaching software?", a: "Coaching software combines client management, training and nutrition plans, check-ins, messages and often payments in one system. Clients use their own app for it." },
      { q: "When is coaching software worth it?", a: "From around ten clients at the latest it saves noticeable time. Many coaches start earlier because they want professional processes from day one." },
      { q: "Can I try {product} for free?", a: "Yes. You can try {product} free for 7 days. You'll find the plans on the [pricing page](/preise)." },
    ],
  },

  "kalorienbedarf-berechnen": {
    title: "Calculate your calorie needs: BMR, TDEE and calorie target",
    metaTitle: "How to calculate your calorie needs",
    description: "Calculate your calorie needs in 3 steps: BMR with Mifflin-St Jeor, TDEE with an activity factor and the right target for fat loss or muscle gain.",
    intro: "How many calories do you need per day? The answer has three parts: your basal metabolic rate, your activity level and your goal. Here you'll learn how the calculation works and how to use the result day to day. If you want to calculate right away, use our free [calorie calculator](/rechner/kalorienbedarf).",
    sections: [
      {
        heading: "Step 1: Calculate your basal metabolic rate",
        paragraphs: ["Your basal metabolic rate (BMR) is the energy your body needs at complete rest for breathing, heartbeat, organs and body temperature. A well-studied estimation formula is the Mifflin-St Jeor equation:"],
        list: [
          "Men: 10 × weight in kg + 6.25 × height in cm − 5 × age + 5",
          "Women: 10 × weight in kg + 6.25 × height in cm − 5 × age − 161",
        ],
      },
      {
        heading: "Step 2: Total daily energy expenditure with an activity factor",
        paragraphs: ["On top of your BMR comes all your movement: work, daily life and training. Multiply your BMR by an activity factor (PAL value). The result is your total daily energy expenditure (TDEE), the intake at which your weight stays roughly the same."],
        list: [
          "approx. 1.2: mostly sitting, little movement",
          "approx. 1.375: light activity or 1–3 training sessions per week",
          "approx. 1.55: moderately active, 3–5 sessions per week",
          "approx. 1.725: very active, training almost daily or physical work",
        ],
      },
      {
        heading: "Step 3: Set your calorie target",
        paragraphs: [
          "To lose fat, eat a little less than your TDEE; to build muscle, a little more. A moderate deficit of about 300 to 500 kcal per day for fat loss and a small surplus of about 200 to 300 kcal for muscle gain have proven themselves. Bigger jumps often lead to hunger and lost performance when dieting and to unnecessary fat gain when building.",
          "Split your calorie target into protein, carbs and fat with the [macro calculator](/rechner/makros).",
        ],
      },
      {
        heading: "A worked example",
        paragraphs: ["A 30-year-old woman, 168 cm tall, 65 kg, trains three times a week. BMR: 10 × 65 + 6.25 × 168 − 5 × 30 − 161 = 1,389 kcal. TDEE with a factor of 1.55: about 2,150 kcal. For fat loss a sensible target is around 1,700 to 1,850 kcal per day."],
      },
      {
        heading: "Why the calculated value is only a starting point",
        paragraphs: [
          "Every formula is an estimate. Real needs can differ by several hundred calories, for example due to muscle mass, everyday movement or sleep. Use the calculated value as a start and watch your weekly average weight for two to three weeks.",
          "If your weight stays the same despite a deficit, lower the target slightly. If you lose faster than planned, raise it. This is exactly how coaches work with their clients: a starting value and regular adjustments at the check-in.",
        ],
      },
      {
        heading: "Tracking calories day to day",
        paragraphs: ["A food diary helps you actually hit your target. In the {product} app you log meals by search or barcode scanner and see your weekly summary. If you work with a coach, they see your entries directly and can adjust your target."],
      },
    ],
    faq: [
      { q: "How accurate is the Mifflin-St Jeor equation?", a: "It is considered one of the more accurate estimation formulas for healthy adults, but it remains an estimate. Individuals can differ considerably." },
      { q: "Should I eat more on training days?", a: "You can, but you don't have to. The weekly average is what counts. Some people put more carbs on training days because it feels better." },
      { q: "Is the calorie calculator medical advice?", a: "No. If you have a medical condition, are pregnant or have an eating disorder, please talk to a doctor or a registered dietitian." },
    ],
  },

  "check-ins-im-online-coaching": {
    title: "Check-ins in online coaching: questions, process and template",
    metaTitle: "Online coaching check-ins: questions and template",
    description: "How to set up weekly check-ins: the best questions, measurements and photos, a fixed process and tips for giving fast, personal feedback.",
    intro: "In online coaching you rarely see your clients live. The check-in replaces the conversation in the gym: this is where you learn how the week went and decide what changes. Good check-ins are short for the client and meaningful for you.",
    sections: [
      { heading: "How often should a check-in happen?", paragraphs: ["For most clients a weekly check-in is ideal. It is frequent enough to spot problems early and rare enough not to become a chore. Advanced clients also do well with a check-in every two weeks. What matters is a fixed day, for example every Sunday."] },
      {
        heading: "The best questions for the weekly check-in",
        paragraphs: ["Combine scales (quick to answer and comparable) with open questions (personal and revealing). Eight to twelve questions are enough."],
        list: [
          "How satisfied are you with your week? (1–10)",
          "How many of your planned workouts did you complete?",
          "How well did you stick to your nutrition plan? (1–10)",
          "How did you sleep? (1–10)",
          "How high was your stress? (1–10)",
          "How was your hunger? (1–10)",
          "Did you have any pain or discomfort?",
          "What went especially well this week?",
          "Where do you need support?",
        ],
      },
      {
        heading: "Measurements and progress photos",
        paragraphs: [
          "Weight fluctuates from day to day. The weekly average of several morning measurements is more meaningful. Add measurements such as waist and hips every two to four weeks.",
          "Progress photos show changes the scale doesn't. To make them comparable, keep light, place, clothing and pose the same. Photos are sensitive data: they belong in protected software, not in a messenger.",
        ],
      },
      {
        heading: "A process that saves time",
        paragraphs: ["A fixed process makes check-ins predictable for you:"],
        list: [
          "The client is reminded automatically on check-in day.",
          "You see at a glance who has submitted and who is still outstanding.",
          "You read answers, measurements and photos on one page, with the history of recent weeks.",
          "You give short feedback: one piece of praise, one observation, one concrete task for next week.",
          "If needed, you adjust training or the calorie target right away.",
        ],
      },
      {
        heading: "Feedback that lands",
        paragraphs: [
          "Clients read your feedback closely. Start with something positive, address one topic clearly and give no more than one or two tasks for the next week. A short voice message often feels more personal than a long text.",
          "With many clients, an AI assistant can help prepare a first draft. {product} offers a check-in assistant in the Business plan. You always review and edit the draft yourself before it goes to the client.",
        ],
      },
      { heading: "Check-ins with {product}", paragraphs: ["In {product} you create check-in templates with scales, free text, measurements and photos, schedule them per client and see all submissions in one overview. More on the [features](/funktionen) page or in the [help centre](/hilfe/coach)."] },
    ],
    faq: [
      { q: "What is a check-in in coaching?", a: "A check-in is regular feedback from the client to the coach, usually weekly, with questions about the week, measurements and often photos. The coach replies with feedback and adjusts the plan." },
      { q: "How long should a check-in take the client?", a: "About five to ten minutes. If it takes longer, clients become less willing to fill it in every week." },
      { q: "What if a client doesn't send a check-in?", a: "Send a friendly reminder and ask why. Often there was a difficult week behind it, and that is exactly when contact matters most." },
    ],
  },
  ...guideEnMore,
  ...guideEnMore2,
};
