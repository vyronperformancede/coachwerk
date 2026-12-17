import type { GuideArticleText } from "./types";
import type { GuideSlugMore2 } from "./registry";

/** Third round of guides in English (December 2026). */
export const guideEnMore2: Record<GuideSlugMore2, GuideArticleText> = {
  "personal-trainer-online-coaching": {
    title: "From personal trainer to online coach: how hybrid coaching works",
    metaTitle: "Combining personal training and online coaching",
    description: "How to add online coaching as a personal trainer: hybrid packages, workflows between sessions, pricing and the right software.",
    intro: "As a personal trainer, your calendar is the limit: you cannot fit more than a certain number of sessions into a week. Online coaching removes this limit without giving up personal contact. For many trainers, a mix of both works best: hybrid coaching. Here you will learn how to set it up.",
    sections: [
      {
        heading: "What hybrid coaching means",
        paragraphs: [
          "With hybrid coaching you still train your clients in person, but less often. In between, they train on their own according to your plan, log their sessions in an app and report back through check-ins. You see what happens between sessions and can use the in-person time more effectively.",
        ],
      },
      {
        heading: "Three models that have proven themselves",
        paragraphs: [
          "Which model fits depends on your clients and your location. Many trainers offer two of them side by side.",
        ],
        list: [
          "In person plus app: sessions as before, plus a plan and tracking for workouts without you",
          "Hybrid: for example two sessions in person per month and weekly online check-ins",
          "Fully online coaching: for clients who live further away or want to train flexibly",
        ],
      },
      {
        heading: "Bringing existing clients along",
        paragraphs: [
          "The easiest way to start is with clients you already know. Offer them to log their workouts between sessions with a plan in the app. They get used to the app, and you learn the workflows before taking on new online clients.",
          "Explain the benefit concretely: the client knows what to do in every workout, sees their last performance and can send you questions without waiting for the next session.",
        ],
      },
      {
        heading: "Pricing hybrid packages",
        paragraphs: [
          "Hybrid packages usually sit between pure personal training and pure online coaching. Work out how much time an in-person session including travel takes and how much time online support needs per week. How to turn this into a price is explained in the guide [pricing online coaching](/ratgeber/online-coaching-preise-kalkulieren).",
        ],
      },
      {
        heading: "The right software",
        paragraphs: [
          "For hybrid coaching you need booking and online tools in one system: a calendar with availability, training plans, a workout tracker, check-ins and packages. Otherwise you manage appointments in one program and plans in another. The page [software for personal trainers](/fuer-personal-trainer) shows how {product} solves this.",
        ],
      },
    ],
    faq: [
      { q: "Will I lose clients if I offer fewer sessions in person?", a: "Not if you offer it as an addition. Clients who want in-person sessions keep them. Others appreciate the flexibility and the lower price." },
      { q: "How many online clients can I coach alongside the gym?", a: "That depends on your fixed sessions. Block fixed time slots for check-ins and messages instead of squeezing them in between sessions." },
      { q: "Do I need different training for online coaching?", a: "Not necessarily in terms of expertise. What is new is communicating at a distance, clear workflows and working with data from the app." },
    ],
  },

  "ernaehrungscoaching-online": {
    title: "Offering nutrition coaching online: process, tools and limits",
    metaTitle: "Offering nutrition coaching online: a guide",
    description: "How to offer nutrition coaching online: intake, a nutrition framework, food diary, feedback on meals and clear professional boundaries.",
    intro: "For many clients, nutrition is the hardest part of reaching their goal. Nutrition coaching works well online: clients log their meals, you spot patterns and give targeted feedback. For this to work, you need a clear process and the right tools, and you need to know where your professional limits are.",
    sections: [
      {
        heading: "1. Intake and starting point",
        paragraphs: [
          "Ask about goals, daily routine, eating habits, preferences, intolerances and previous diets. Before starting, have clients eat as usual for three to seven days and log everything. This shows you the real starting point instead of an idealised one.",
        ],
      },
      {
        heading: "2. A framework instead of a rigid plan",
        paragraphs: [
          "Rigid meal plans often fail in everyday life. A framework of calorie target, protein amount and a few basic rules is more flexible. You can estimate needs with the [calorie calculator](/rechner/kalorienbedarf) and split them with the guide [how to calculate macros](/ratgeber/makros-berechnen). Example days and recipes help with putting it into practice.",
        ],
      },
      {
        heading: "3. Logging with little effort",
        paragraphs: [
          "The easier it is to log, the longer clients stick with it. A food diary with a food database, barcode scanner and frequently eaten foods saves time. For some clients, photos of their meals that you comment on are enough instead of counting every gram.",
        ],
      },
      {
        heading: "4. Feedback that lands",
        paragraphs: [
          "Look at weekly patterns instead of individual days. Give one or two concrete tips per week, for example more protein at breakfast or a plan for after-work hunger. Too many changes at once are overwhelming.",
        ],
      },
      {
        heading: "5. Know your professional limits",
        paragraphs: [
          "Nutrition coaching for healthy people is different from medical nutrition therapy. With conditions such as diabetes, kidney disease or a suspected eating disorder, care belongs in the hands of doctors and qualified nutrition professionals. Do not make diagnoses and refer clients on in such cases.",
          "Your clients' health data is specially protected. Read more in the guide [data protection in fitness coaching](/ratgeber/datenschutz-im-fitness-coaching).",
        ],
      },
    ],
    faq: [
      { q: "Do I need a qualification as a nutrition coach?", a: "Requirements differ by country, and in Germany the title is not protected. Solid training still matters, for your clients and your credibility." },
      { q: "Should my clients log everything every day?", a: "A complete log helps at the beginning. Later, a simplified log focused on protein and meal photos is often enough." },
      { q: "How do I handle weekends?", a: "Plan them in instead of forbidding them. A flexible framework across the whole week lasts longer than strict weekdays and uncontrolled weekends." },
    ],
  },

  "abnehmen-ohne-muskelverlust": {
    title: "Losing weight without losing muscle: combining deficit, protein and strength training",
    metaTitle: "Losing weight without losing muscle: how it works",
    description: "Lose weight without losing muscle: the right calorie deficit, enough protein, strength training and sleep. Clearly explained with practical tips.",
    intro: "When you lose weight, you want to lose fat, not muscle. Muscle makes you stronger, improves your shape and helps you keep the new weight. Four levers protect it: a moderate deficit, enough protein, strength training and enough sleep.",
    sections: [
      {
        heading: "1. A moderate calorie deficit",
        paragraphs: [
          "The bigger the deficit, the higher the risk of losing muscle and not being able to keep the weight off. A good guideline is a weight loss of about 0.5 to 1 percent of body weight per week. Calculate your calorie target with the [calorie calculator](/rechner/kalorienbedarf).",
        ],
      },
      {
        heading: "2. Enough protein",
        paragraphs: [
          "Protein provides the building blocks for your muscles and keeps you full. In a deficit, an amount at the upper end of the recommendations makes sense, for many people about 1.6 to 2.2 g per kilogram of body weight. Spread it over three to five meals. The guide [how to calculate macros](/ratgeber/makros-berechnen) explains how to set the remaining macros.",
          "If you have kidney disease or other health conditions, discuss the amount of protein with your doctor first.",
        ],
      },
      {
        heading: "3. Keep strength training",
        paragraphs: [
          "Strength training is the most important signal for your body to keep its muscle. Train each muscle group at least twice a week and try to maintain your weights. Cardio is a good addition but does not replace strength training. The guide [how to create a training plan](/ratgeber/trainingsplan-erstellen) shows how a plan is structured.",
        ],
      },
      {
        heading: "4. Sleep and daily life",
        paragraphs: [
          "Too little sleep makes recovery harder and increases hunger for many people. At least seven hours of sleep per night is recommended for adults. Everyday movement such as walking also counts: it often drops unnoticed when dieting and shrinks the deficit.",
        ],
      },
      {
        heading: "5. Reading progress correctly",
        paragraphs: [
          "Weight fluctuates from day to day due to water and stomach contents. So look at the weekly average and add waist measurement, photos and your strength numbers. If your strength stays stable while your weight drops, that is a good sign. More in the guide [how to measure progress](/ratgeber/fortschritt-messen).",
        ],
      },
    ],
    faq: [
      { q: "Can you lose fat and build muscle at the same time?", a: "Yes, especially beginners, people returning to training and people with a higher body fat percentage. It gets harder with more training experience." },
      { q: "Should I train less while losing weight?", a: "Volume can drop a little, but intensity should stay. If you keep lifting the same weights, you give your body a reason to keep the muscle." },
      { q: "What if my weight stalls?", a: "First check the weekly average and your logs for two to three weeks. If the trend stays flat, lower calories slightly or increase everyday movement." },
    ],
  },

  "muskelaufbau-anfaenger": {
    title: "Building muscle for beginners: planning your first 12 weeks",
    metaTitle: "Building muscle for beginners: the first 12 weeks",
    description: "Building muscle for beginners: training plan, technique, progression, nutrition and recovery for your first 12 weeks of strength training.",
    intro: "Your first months of strength training are when you make progress fastest. You do not need a complicated plan for that, just a few basic exercises, clean technique and steady progression. This guide shows you how to structure your first twelve weeks.",
    sections: [
      {
        heading: "Weeks 1 to 4: technique and routine",
        paragraphs: [
          "Start with two to three full-body sessions per week. Learn the movements with light weights until they feel safe. Ideally have a trainer show you the technique, or film yourself to check.",
        ],
        list: [
          "Legs: squat or leg press",
          "Hips: Romanian deadlift or hip thrust",
          "Push: bench press, push-ups or chest press",
          "Pull: rows and lat pulldown",
          "Core: plank or dead bug",
        ],
      },
      {
        heading: "Weeks 5 to 8: progress steadily",
        paragraphs: [
          "Now it is about progression. Work within a rep range, for example 8 to 12. Once you manage 12 clean reps in all sets, increase the weight next time. Log every session so you know what you achieved last time.",
        ],
      },
      {
        heading: "Weeks 9 to 12: adjust volume",
        paragraphs: [
          "Once training has become routine, you can add a set per exercise or switch to four sessions per week, for example alternating upper and lower body. The guide [how to create a training plan](/ratgeber/trainingsplan-erstellen) explains what such a plan looks like.",
        ],
      },
      {
        heading: "Nutrition for building muscle",
        paragraphs: [
          "Muscles need building material and energy. A slight calorie surplus and enough protein, about 1.6 g per kilogram of body weight or a little more, support growth. Calculate your needs with the [calorie calculator](/rechner/kalorienbedarf) and the [macro calculator](/rechner/makros).",
        ],
      },
      {
        heading: "Recovery and common mistakes",
        paragraphs: [
          "Muscles grow during recovery. Plan at least one rest day between two full-body sessions and get enough sleep. These mistakes slow beginners down most often:",
        ],
        list: [
          "Changing the plan too often instead of progressing an exercise over weeks",
          "Weights that are too heavy at the expense of technique",
          "Irregular training",
          "Too little protein and sleep",
        ],
      },
    ],
    faq: [
      { q: "How quickly do beginners see results?", a: "Strength often increases in the first weeks, visible changes usually take a few months. Photos and measurements show progress earlier than the mirror." },
      { q: "Do I need supplements?", a: "Not necessarily. A balanced diet with enough protein is the foundation. Protein powder can help you reach the amount." },
      { q: "Can I build muscle at home?", a: "Yes. Dumbbells, resistance bands or your own body weight work well, as long as you make the exercises gradually harder." },
    ],
  },

  "fortschritt-messen": {
    title: "How to measure progress: weight, measurements, photos and strength",
    metaTitle: "How to measure progress: weight, measurements, photos",
    description: "How to measure training progress correctly: weekly average weight, measurements, progress photos, body fat and strength numbers at a glance.",
    intro: "The scale alone only tells part of the story. If you build muscle and lose fat at the same time, you may see no change on the scale for weeks and still make progress. With these five measures you can see what is really happening.",
    sections: [
      {
        heading: "1. Weekly average weight",
        paragraphs: [
          "Weigh yourself several times a week under the same conditions, ideally in the morning after using the toilet and before breakfast. Do not compare single days, compare the weekly average. Fluctuations of one to two kilograms due to water, salt and stomach contents are normal.",
        ],
      },
      {
        heading: "2. Measurements",
        paragraphs: [
          "Measure waist, hips, chest, upper arm and thigh every two to four weeks with a tape measure, always at the same spot and the same time of day. A shrinking waist is one of the most reliable signs of fat loss.",
        ],
      },
      {
        heading: "3. Progress photos",
        paragraphs: [
          "Photos show changes that numbers miss. Take them every two to four weeks from the front, side and back, with the same light, distance and clothing. An app that stores photos privately and compares them side by side makes this easy.",
        ],
      },
      {
        heading: "4. Body fat percentage",
        paragraphs: [
          "You can estimate your body fat percentage with a tape measure using the Navy method, for example with our [body fat calculator](/rechner/koerperfett). Body fat scales vary a lot depending on hydration. Every method is an estimate; what matters is the trend using the same method.",
        ],
      },
      {
        heading: "5. Strength and performance",
        paragraphs: [
          "If your weights or reps go up, you are building strength and usually muscle too. Log your workouts so you can spot personal bests. Endurance, energy in daily life and sleep quality are also part of progress.",
          "As a coach, you see all your clients' values in one timeline when they are recorded through check-ins. The guide [check-ins in online coaching](/ratgeber/check-ins-im-online-coaching) explains how to set them up.",
        ],
      },
    ],
    faq: [
      { q: "How often should I weigh myself?", a: "Daily or several times a week if the number does not stress you, then look at the weekly average. If weighing does not feel good, measure less often and use measurements and photos." },
      { q: "Why am I not losing weight despite training?", a: "Common reasons are a deficit that is too small, underestimated portions or water retention after new training. Check the trend over at least two to three weeks." },
      { q: "Which measure is the most important?", a: "None on its own. The combination of weight trend, waist measurement, photos and strength gives the most reliable picture." },
    ],
  },

  "kunden-motivieren-online-coaching": {
    title: "Keeping online coaching clients motivated: 7 strategies against drop-outs",
    metaTitle: "Motivating online coaching clients: 7 tips",
    description: "How to keep online coaching clients motivated: clear goals, small wins, quick replies, habits and spotting drop-outs early.",
    intro: "Most clients do not quit because of a bad plan, but because everyday life gets in the way and contact fades. You cannot prescribe motivation, but you can create conditions in which clients stick with it. These seven strategies help.",
    sections: [
      {
        heading: "1. Break goals into stages",
        paragraphs: [
          "A big goal like losing ten kilograms is far away. Break it into stages of four to six weeks, each with its own measurable milestone. Every stage reached is a success you celebrate together with your client.",
        ],
      },
      {
        heading: "2. Make progress visible",
        paragraphs: [
          "Clients often do not see their own progress. Show them trends, photo comparisons and new personal bests, especially in phases when the scale does not move. The guide [how to measure progress](/ratgeber/fortschritt-messen) explains how to capture progress fully.",
        ],
      },
      {
        heading: "3. Reply quickly and personally",
        paragraphs: [
          "Set fixed reply times and stick to them. A short, personal reply on the same day has more impact than a long message three days later. Voice messages can create closeness where text feels impersonal.",
        ],
      },
      {
        heading: "4. Habits instead of willpower",
        paragraphs: [
          "Willpower fluctuates, habits carry you. Agree on a few simple habits with your clients, such as daily steps or protein at breakfast, and have them tick them off. More in the guide [building habits](/ratgeber/gewohnheiten-aufbauen).",
        ],
      },
      {
        heading: "5. Spot warning signs early",
        paragraphs: [
          "Drop-outs announce themselves. Watch for these signs and get in touch before the client withdraws:",
        ],
        list: [
          "Check-ins arrive later, shorter or not at all",
          "Workouts are logged less often",
          "Replies get shorter",
          "The client hardly opens the app anymore",
        ],
      },
      {
        heading: "6. Use community",
        paragraphs: [
          "Challenges and a community group connect clients with each other. People who see that others face similar hurdles give up less often. Make sure nobody is pressured to share personal data publicly.",
        ],
      },
      {
        heading: "7. Plan the end of the term",
        paragraphs: [
          "Talk about the next stage well before the term ends: what has been achieved, what is the next goal? Clients are more likely to renew when they see a clear plan for what comes next.",
        ],
      },
    ],
    faq: [
      { q: "How often should I contact clients?", a: "At least once a week through the check-in. Additional short messages after successes or difficult weeks strengthen the relationship." },
      { q: "What if a client stops responding?", a: "Get in touch kindly and without blame, ask about the reason and offer a break or an adjusted programme." },
      { q: "Do rewards and badges help?", a: "They can make small wins visible. Real progress and personal contact with you remain more important." },
    ],
  },

  "datenschutz-im-fitness-coaching": {
    title: "Data protection in fitness coaching: a GDPR checklist for coaches",
    metaTitle: "Data protection in fitness coaching: GDPR checklist",
    description: "GDPR in fitness and nutrition coaching: health data, consent, data processing agreements, secure communication and deletion at a glance.",
    intro: "As a coach you process sensitive data: weight, photos, injuries, nutrition, sleep. Under the GDPR, this health data receives special protection. This checklist gives you an overview of the most important points. It does not replace legal advice: have your documents checked by a professional.",
    sections: [
      {
        heading: "1. What counts as health data?",
        paragraphs: [
          "Health data is any information from which something about a person's physical or mental health can be derived. In coaching this includes weight, body fat, progress photos, injuries, illnesses, medication, cycle or sleep. Stricter rules apply to it under Art. 9 GDPR.",
        ],
      },
      {
        heading: "2. Obtain explicit consent",
        paragraphs: [
          "For health data you generally need your clients' explicit consent. It must be voluntary, relate to a clear purpose and be revocable at any time. Document when and for what consent was given.",
        ],
      },
      {
        heading: "3. Inform and document",
        paragraphs: [
          "Your clients need to know which data you process for what purpose, who receives it and how long you store it. You need a privacy policy for this. Also keep a record of the processing activities in your coaching.",
        ],
      },
      {
        heading: "4. Service providers with a contract",
        paragraphs: [
          "If you use coaching software, an email service or cloud storage, these providers process data on your behalf. You need a data processing agreement under Art. 28 GDPR. Look for storage locations in the EU and make sure the provider only processes the data for you.",
        ],
      },
      {
        heading: "5. Secure communication",
        paragraphs: [
          "Private messengers, open groups and shared spreadsheets are unsuitable for health data. Use a solution where only authorised people have access, photos are stored privately and notifications show no content. The guide [fitness coaching platform](/ratgeber/fitness-coaching-plattform) explains what to look for.",
        ],
      },
      {
        heading: "6. Client rights and deletion",
        paragraphs: [
          "Clients have the right to access, rectification, erasure and data portability. You should be able to export and delete their data on request. Delete data as soon as you no longer need it. Exceptions apply to documents with a legal retention obligation, such as invoices.",
        ],
      },
      {
        heading: "7. If something happens",
        paragraphs: [
          "If data is lost or reaches unauthorised people, in many cases you must report it to the competent supervisory authority within 72 hours. If the risk is high, the affected clients must also be informed. Decide in advance who does what.",
        ],
      },
    ],
    faq: [
      { q: "May I show my clients' progress photos on Instagram?", a: "Only with separate, explicit, written consent for exactly this purpose. The client can withdraw it at any time." },
      { q: "Do I need a data protection officer?", a: "That depends on factors such as the size of your team and the type of processing. Have it checked by a professional in your case." },
      { q: "Is WhatsApp allowed for communicating with clients?", a: "For health data it is problematic from a data protection perspective, among other things because metadata is shared. A coaching app with its own chat is the safer solution." },
    ],
  },

  "gewohnheiten-aufbauen": {
    title: "Building habits: how to make training and nutrition a routine",
    metaTitle: "Building habits: making training a routine",
    description: "Building habits for training and nutrition: start small, use fixed triggers, if-then plans, habit stacking and realistic expectations.",
    intro: "Success in training and nutrition does not come from one perfect week, but from many ordinary weeks. Habits make the difference: once something is a routine, it hardly takes any effort. Here you will learn how to build new habits and how long that takes.",
    sections: [
      {
        heading: "1. Start small",
        paragraphs: [
          "The most common trap is wanting too much at once. Start with one or two habits that are so small they work even on bad days: a ten-minute walk, a glass of water with breakfast, two workouts a week. You can build on them later.",
        ],
      },
      {
        heading: "2. Use fixed triggers",
        paragraphs: [
          "Habits form when a certain moment always triggers the same action. Link the new habit to an existing one: stretch after brushing your teeth, go straight to the gym after work, plan lunch while having coffee.",
        ],
      },
      {
        heading: "3. Make if-then plans",
        paragraphs: [
          "Write concrete plans following the pattern “If situation X happens, then I do Y”. For example: “If it is past 7 pm and I have not trained yet, then I do 20 minutes at home.” Plans like this help you get ahead of excuses.",
        ],
      },
      {
        heading: "4. Tick it off and keep going",
        paragraphs: [
          "A visible tally or a tick in an app makes progress tangible. Missing a day is not a problem. What matters is not skipping two days in a row. One study on habit formation found an average of around 66 days until a behaviour became automatic, with large differences between people.",
        ],
      },
      {
        heading: "5. Shape your environment",
        paragraphs: [
          "Make the habit you want easy and the one you do not want hard. Pack your gym bag the evening before, put fruit where you can see it and sweets out of sight. Small changes to your environment often work better than good intentions.",
          "As a coach, you can assign habits to your clients and see how regularly they are ticked off. That is often more telling than individual measurements. The guide [motivating online coaching clients](/ratgeber/kunden-motivieren-online-coaching) explains how to support clients.",
        ],
      },
    ],
    faq: [
      { q: "How many habits should I build at once?", a: "One or two. Once they stick, add the next one. More at once often means none of them really lasts." },
      { q: "What do I do after a relapse?", a: "Simply carry on the next day, without guilt. A single miss does not break a habit." },
      { q: "Which habits bring the most for fitness?", a: "For most people: regular strength training, enough protein, daily movement and enough sleep." },
    ],
  },
};
