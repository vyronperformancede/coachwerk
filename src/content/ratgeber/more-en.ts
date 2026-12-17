import type { GuideArticleText } from "./types";
import type { GuideSlugMore } from "./registry";

/** More guide articles in English (December 2026). */
export const guideEnMore: Record<GuideSlugMore, GuideArticleText> = {
  "fitness-coaching-plattform": {
    title: "Fitness coaching platform: what it needs to do and what it costs",
    metaTitle: "Fitness coaching platform: features and costs",
    description: "What a coaching platform for fitness and nutrition coaches needs to do, which pricing models exist and what to check for data protection.",
    intro: "A coaching platform is more than a training app. It connects client management, training and nutrition plans, check-ins, messages and payments in one system, and your clients use it through their own app. Here you will learn which features a platform for fitness and nutrition coaches really needs, which pricing models exist and how to estimate the costs realistically.",
    sections: [
      {
        heading: "Coaching platform, coaching software, coaching app: what is what?",
        paragraphs: [
          "The terms are often used interchangeably. Coaching software usually means your workspace as a coach: clients, plans, appointments, reports. The coaching app is what your clients see on their phone. A coaching platform connects both, so data does not have to be copied between programs.",
          "It is important to distinguish this from platforms for business and leadership coaching. Those often match coaches with companies and have a different focus. For fitness and nutrition coaching you need tools for training, nutrition and measurable progress.",
        ],
      },
      {
        heading: "Features a fitness coaching platform needs",
        paragraphs: [
          "The following building blocks cover the daily work of most online coaches and personal trainers. If one of them is missing, you quickly end up back in spreadsheets and messengers.",
        ],
        list: [
          "Client management with goals, notes, status and tasks",
          "Training planner with exercise library, sets, reps, rest times and templates",
          "Workout tracker in the client app that also works without an internet connection",
          "Nutrition plans with calorie and macro targets plus a food diary",
          "Check-in forms with fixed questions, photos and measurements",
          "Progress view with weight trend, measurements and photo comparison",
          "Messages inside the app instead of private messengers",
          "Packages, contracts and payments",
        ],
      },
      {
        heading: "Data protection: keeping health data safe",
        paragraphs: [
          "Weight, photos, injuries or sleep are health data and receive special protection under Art. 9 GDPR. Make sure the platform offers a data processing agreement (DPA), stores data in the EU, separates roles and permissions in the team and exports and deletes data on request.",
          "Also check what push notifications and emails contain. Good platforms only send general notices such as “You have a new message” and no content. You can see how {product} handles these points on the [features](/funktionen) page.",
        ],
      },
      {
        heading: "Pricing models at a glance",
        paragraphs: [
          "Coaching platforms usually bill monthly. The models differ mainly in what makes the price go up. So do not only compare the entry price, but the price at the number of clients you expect within a year.",
        ],
        list: [
          "Tiers by number of active clients: easy to plan, the price grows with your business",
          "Price per client: cheap at the start, often more expensive with many clients",
          "Feature tiers: basics are cheap, nutrition, automations or team only in higher plans",
          "Extra costs: your own branded app, additional team members, payment fees",
        ],
      },
      {
        heading: "Estimating costs realistically",
        paragraphs: [
          "Weigh the platform against the time it saves you. An example with assumed values: if you save ten minutes per client per week on gathering data and messages, that is more than 14 hours a month with 20 clients. You can use that time for new clients or better coaching.",
          "Also plan for the switch: importing client data, creating templates and inviting clients takes a few hours. A free trial helps you try this out first. You can find the plans of {product} on the [pricing](/preise) page.",
        ],
      },
      {
        heading: "How to test a platform properly",
        paragraphs: [
          "During the trial, play through a real coaching week instead of just clicking through menus. Create a test client, build a plan, fill in a check-in as the client and reply to it. You will quickly notice whether the workflows fit the way you work.",
        ],
        list: [
          "How quickly can you create a training plan from a template?",
          "How does the app feel for your clients, including on older phones?",
          "Can you export your data at any time?",
          "Are help and guides available in your language?",
        ],
      },
    ],
    faq: [
      { q: "Do I need a coaching platform as a personal trainer?", a: "As soon as you also support clients between sessions, it usually pays off. Training plans, homework and progress are then in one place, and clients train according to plan even without you." },
      { q: "Can I offer nutrition coaching with a platform?", a: "Yes, if it has nutrition plans with macro targets and a food diary. Look for a food database with traceable sources and a barcode scanner for your clients." },
      { q: "How do I switch from spreadsheets to a platform?", a: "Import your client list first, create two or three plan templates and then invite clients step by step. Start new clients directly on the platform." },
    ],
  },

  "kunden-gewinnen-online-coaching": {
    title: "Getting clients as an online coach: 8 ways that work without an ad budget",
    metaTitle: "Getting clients as an online coach: 8 ways",
    description: "How to win new online clients as a fitness or nutrition coach: niche, content, referrals, a coach website and a clear discovery call.",
    intro: "Most online coaches do not fail because of a lack of expertise, but because they struggle to find new clients regularly. The good news: for your first 10 to 20 clients you do not need a big ad budget. You need a clear offer, visible work and a simple path from first contact to booking. These eight ways have proven themselves.",
    sections: [
      {
        heading: "1. Choose a clear niche",
        paragraphs: [
          "If you speak to everyone, nobody finds you. A niche such as “strength training for professionals over 40” or “nutrition coaching for shift workers” makes your content more concrete and your recommendations more accurate. You can widen the niche later.",
        ],
      },
      {
        heading: "2. Content that shows how you work",
        paragraphs: [
          "Before-and-after pictures alone hardly convince anyone anymore. Instead, show your process: what a check-in looks like, how you adjust a plan, how you react to setbacks. Short videos and carousel posts with a single tip work well on social media.",
          "Only show client photos and results with their written consent. Avoid health claims and guaranteed results. That is legally safer and more credible.",
        ],
      },
      {
        heading: "3. Offer free help as an entry point",
        paragraphs: [
          "A useful tool gets people to engage with you. For example, link a [calorie calculator](/rechner/kalorienbedarf) or a [macro calculator](/rechner/makros) and explain in a post how to use the result in everyday life. People who have questions afterwards will write to you.",
        ],
      },
      {
        heading: "4. Your own coach website with packages",
        paragraphs: [
          "An Instagram profile alone is not an offer. A page of your own with your packages, your process and a contact form answers the most important questions before anyone writes. In {product} you create such a page without coding, and prospects land directly in your client management.",
        ],
      },
      {
        heading: "5. Actively encourage referrals",
        paragraphs: [
          "Happy clients like to recommend you, they just rarely think of it on their own. When a client reaches a milestone, ask whether they know someone your coaching would help. A small bonus for both sides, such as a free month, gives the nudge.",
        ],
      },
      {
        heading: "6. Become visible locally",
        paragraphs: [
          "Online coaches also benefit from their region. A Google business profile, partnerships with physiotherapy practices or gyms and a trial session in person build trust. Many clients start with personal contact and then move to online coaching.",
        ],
      },
      {
        heading: "7. Structure the discovery call",
        paragraphs: [
          "The discovery call decides whether interest turns into a client. Listen more than you talk, and follow a fixed order.",
        ],
        list: [
          "Goal and reason: what should change, and why now?",
          "Previous attempts: what has worked, what has not?",
          "Everyday life: time, work, family, training options",
          "Your proposal: a suitable package with process and price",
          "Next step: start date and intake questionnaire",
        ],
      },
      {
        heading: "8. Keep clients instead of only winning them",
        paragraphs: [
          "Every client who stays does not have to be won again. Regular [check-ins](/ratgeber/check-ins-im-online-coaching), visible progress and quick replies keep clients longer than any discount campaign. Before a term ends, actively ask how things should continue.",
        ],
      },
    ],
    faq: [
      { q: "How many posts should I publish per week?", a: "Better three good posts a week for months than one every day for two weeks. Consistency matters more than volume." },
      { q: "Is paid advertising worth it at the start?", a: "Usually only once your offer and your discovery call work. Otherwise you pay for contacts that do not turn into clients." },
      { q: "How do I handle prospects who do not book right away?", a: "Keep them as leads, ask for a suitable time and get back in touch then. Many book after the second or third contact." },
    ],
  },

  "online-coaching-preise-kalkulieren": {
    title: "Pricing online coaching: how to find the right price",
    metaTitle: "How to price online coaching: a step-by-step guide",
    description: "How to calculate prices for your online coaching: time per client, hourly rate, fixed costs, packages and terms, with a worked example.",
    intro: "Many coaches set their price by gut feeling or copy their competitors. That often leads to prices that do not pay off. A simple calculation based on your time, your costs and your goal works better. Here you will learn how to calculate a price that is fair for you and your clients.",
    sections: [
      {
        heading: "1. Measure your time per client",
        paragraphs: [
          "For two weeks, write down how much time you spend per client: reading and answering check-ins, adjusting plans, messages, appointments. Add the one-off effort at the start, for example for the intake and the first plan.",
        ],
      },
      {
        heading: "2. Set your hourly rate and fixed costs",
        paragraphs: [
          "Think about what you want to earn per month and how many hours you can actually coach. Do not plan with 40 hours of coaching a week: content, client acquisition, bookkeeping and further training take time too.",
          "Fixed costs include software, website, insurance, tax advice and training. Divide them by the number of clients you can realistically look after.",
        ],
      },
      {
        heading: "3. Worked example",
        paragraphs: [
          "An example with assumed values: you need 30 minutes per client per week, so about 2 hours a month. At an hourly rate of €60, that is €120. Your fixed costs of €300 a month are spread over 20 clients, so €15 per client. Your lower limit is therefore around €135 a month, before tax.",
          "This number is your lower limit, not your price. The price also depends on the value of your coaching for your audience and how much personal support you offer.",
        ],
      },
      {
        heading: "4. Packages instead of single services",
        paragraphs: [
          "Packages make the decision easier and create predictable income. Two to three packages are enough. A package should always describe an outcome and a process, not just list services.",
        ],
        list: [
          "Basic: training plan, monthly check-in, replies by message",
          "Complete: training and nutrition, weekly check-in, faster reply times",
          "Premium: additionally video analysis or sessions in person",
        ],
      },
      {
        heading: "5. Terms and payment",
        paragraphs: [
          "Terms of three to six months match realistic goals and give you planning security. Monthly payment lowers the entry barrier, and you can reward payment in advance with a small benefit. Put the cancellation terms in writing.",
          "Depending on your country, online programmes with a fixed curriculum can fall under distance learning or consumer protection rules. Have your contracts checked by a professional before you use them.",
        ],
      },
      {
        heading: "6. Do not forget taxes",
        paragraphs: [
          "Whether you have to charge VAT depends on the rules in your country and on your turnover. In Germany, for example, the small business rule has applied since 2025 up to €25,000 turnover in the previous year and €100,000 in the current year. Get advice from a tax advisor before publishing prices.",
        ],
      },
      {
        heading: "7. Review your prices regularly",
        paragraphs: [
          "Review your prices twice a year. If your capacity is full or you have a waiting list, that is a sign to raise them. You can keep existing clients at their current price while new clients start at the new price.",
        ],
      },
    ],
    faq: [
      { q: "Should I show my prices on my website?", a: "Usually yes. Visible prices filter out prospects who do not fit your offer and save you time in discovery calls." },
      { q: "Do discounts make sense?", a: "Only in a targeted way, for example for referrals or payment in advance. Permanent discounts lower the perceived value of your coaching." },
      { q: "What if clients think the price is too high?", a: "Explain the process and the outcome instead of lowering the price. If the budget does not fit, a smaller package may be the better solution." },
    ],
  },

  "makros-berechnen": {
    title: "How to calculate macros: splitting protein, fat and carbs correctly",
    metaTitle: "How to calculate macros: protein, fat and carbs",
    description: "Calculate your macros in 4 steps: calorie target, protein per kg of body weight, fat share and carbohydrates. With a worked example and calculator.",
    intro: "Macronutrients, or macros for short, are protein, fat and carbohydrates. How you split them affects how full you feel, how well you train and how much muscle you keep while losing weight. Here you will learn step by step how to calculate your macros. If you want to calculate right away, use our free [macro calculator](/rechner/makros).",
    sections: [
      {
        heading: "Step 1: Set your calorie target",
        paragraphs: [
          "Macros are the split of your calories. So first you need a calorie target for your goal: losing weight, maintaining or building muscle. Our guide [calculating calorie needs](/ratgeber/kalorienbedarf-berechnen) explains how.",
        ],
      },
      {
        heading: "Step 2: Protein per kilogram of body weight",
        paragraphs: [
          "For people who do strength training, professional societies recommend about 1.4 to 2.0 g of protein per kilogram of body weight per day. When losing weight, an amount at the upper end helps preserve muscle. With significant overweight, many coaches use the target weight instead of the current weight.",
          "If you have kidney disease or other health conditions, discuss the amount of protein with your doctor first.",
        ],
      },
      {
        heading: "Step 3: Do not set fat too low",
        paragraphs: [
          "Fat provides essential fatty acids and helps absorb fat-soluble vitamins. A share of about 25 to 35 percent of calories is a good range for most people. A very low-fat diet over a long period does not make sense.",
        ],
      },
      {
        heading: "Step 4: Carbohydrates fill the rest",
        paragraphs: [
          "The calories left after protein and fat go to carbohydrates. They are the most important energy source for intense training. Use these values for the conversion:",
        ],
        list: [
          "1 g protein: approx. 4 kcal",
          "1 g carbohydrates: approx. 4 kcal",
          "1 g fat: approx. 9 kcal",
          "1 g alcohol: approx. 7 kcal",
        ],
      },
      {
        heading: "Worked example",
        paragraphs: [
          "A person weighing 75 kg wants to lose weight and has a calorie target of 2,000 kcal. With 2.0 g of protein per kg, that is 150 g of protein, or 600 kcal. 30 percent fat is 600 kcal, or about 67 g of fat. That leaves 800 kcal for carbohydrates, or 200 g.",
        ],
      },
      {
        heading: "Putting macros into practice",
        paragraphs: [
          "Nobody hits their macros to the gram every day. The weekly average matters more. Plan the protein sources for each meal first, and the rest often falls into place. A food diary with a barcode scanner makes logging quick and shows you where you stand.",
          "After two to three weeks, check whether weight and performance are moving in the desired direction, and adjust then. Individual days with deviations are normal.",
        ],
      },
    ],
    faq: [
      { q: "Do I have to count macros to lose weight?", a: "No. For weight loss, the calorie balance is what counts. Macros help you stay full and preserve muscle, though." },
      { q: "How much protein is too much?", a: "For healthy adults, amounts above 2 g per kg are considered safe, but usually bring no extra benefit for muscle growth. If you have a health condition, talk to your doctor." },
      { q: "Should I eat differently on training days?", a: "That can make sense, for example more carbohydrates on training days and fewer on rest days. To start with, the same target on all days is enough." },
    ],
  },

  "trainingsplan-erstellen": {
    title: "How to create a training plan: structure, volume and progression for strength and muscle",
    metaTitle: "How to create a training plan: structure and progress",
    description: "Create a training plan in 6 steps: goal, training split, exercise selection, sets and reps, progression and deload weeks. For yourself or clients.",
    intro: "A good training plan is no accident. It fits the goal, the available time and the training experience, and it gets harder over time. In this guide you will learn how to create a training plan for strength and muscle growth, for yourself or for your clients.",
    sections: [
      {
        heading: "1. Clarify the goal and the framework",
        paragraphs: [
          "It starts with three questions: what is the goal, how many days per week are realistic, and what equipment is available? A plan with three sessions that actually happen achieves more than one with five that are regularly skipped.",
        ],
      },
      {
        heading: "2. Choose the right training split",
        paragraphs: [
          "For muscle growth, training each muscle group about twice a week has proven effective. Depending on the time available, this results in different splits.",
        ],
        list: [
          "2 to 3 days: full-body training",
          "4 days: alternating upper body and lower body",
          "5 to 6 days: push, pull, legs",
        ],
      },
      {
        heading: "3. Select exercises",
        paragraphs: [
          "Build each session around a few compound exercises, such as squats, deadlifts, bench press, rows and overhead press, or suitable machine variants. Add isolation exercises for smaller muscles. Choose exercises the person can perform safely and without pain.",
        ],
      },
      {
        heading: "4. Sets, reps and intensity",
        paragraphs: [
          "For muscle growth, studies show good results with about 10 to 20 hard sets per muscle group per week. Beginners need fewer. Reps between 6 and 15 work well; for strength, the focus is more on 3 to 6.",
          "You control intensity with RIR (reps in reserve) or RPE. A set with 1 to 3 reps in reserve is challenging but well controlled. Rest periods of 2 to 3 minutes for compound exercises help maintain performance.",
        ],
      },
      {
        heading: "5. Plan for progression",
        paragraphs: [
          "Muscles grow when the demand slowly increases. First increase the reps within a range, for example from 8 to 12, and then the weight. Record every session so you know your last performance. A workout tracker shows it automatically in the next session.",
        ],
      },
      {
        heading: "6. Deload and plan changes",
        paragraphs: [
          "After four to eight weeks of hard work, a lighter week with fewer sets helps reduce fatigue. Then continue with an adjusted plan. Do not change exercises too often: progress can only be measured if the exercises stay the same for a few weeks.",
          "As a coach, you save time by working with templates and adapting them per client. You will find ready-made plans in the template library, more on the [features](/funktionen) page.",
        ],
      },
    ],
    faq: [
      { q: "How long should a workout take?", a: "For most people, 45 to 75 minutes is enough. What matters is the number of hard sets, not the time in the gym." },
      { q: "How often should I change my training plan?", a: "About every four to eight weeks, or when progress stalls for several weeks. Small adjustments such as adding weight belong in every week." },
      { q: "Do I need a split as a beginner?", a: "No. For beginners, a full-body plan with two to three sessions per week is usually the best choice." },
    ],
  },
};
